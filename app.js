const fileInput = document.querySelector("#csvFile");
const dropzone = document.querySelector("#dropzone");
const fileTitle = document.querySelector("#fileTitle");
const fileMeta = document.querySelector("#fileMeta");
const statusPill = document.querySelector("#statusPill");
const metricsGrid = document.querySelector("#metricsGrid");
const columnList = document.querySelector("#columnList");
const columnCount = document.querySelector("#columnCount");
const chartsGrid = document.querySelector("#chartsGrid");
const chartCount = document.querySelector("#chartCount");
const formulaList = document.querySelector("#formulaList");
const formulaCount = document.querySelector("#formulaCount");
const previewTable = document.querySelector("#previewTable");
const rowCount = document.querySelector("#rowCount");
const loadSample = document.querySelector("#loadSample");
const segmentButtons = [...document.querySelectorAll(".segment")];

const CHART_LIMIT_BEST = 18;
const CHART_LIMIT_ALL = 40;
const SAMPLE_LIMIT = 700;
const charts = [];
let currentState = null;
let chartMode = "best";

const palette = [
  "#176b87",
  "#c45b35",
  "#5b7c38",
  "#8b5d9a",
  "#d09c2f",
  "#2f8f83",
  "#a13d63",
  "#4d6fba",
  "#7a6b35",
  "#2d8c55"
];

const sampleCsv = `Order Date,Region,Product,Segment,Sales,Profit,Units,Discount,Returned
2026-01-03,North,Analytics Pro,Enterprise,12500,3300,5,0.05,No
2026-01-10,West,Insight Lite,Small Business,4200,840,14,0.10,No
2026-01-14,South,Data Hub,Enterprise,18800,4200,8,0.00,Yes
2026-02-02,East,Analytics Pro,Mid Market,9800,2100,4,0.08,No
2026-02-13,North,Forecast AI,Enterprise,22600,6900,10,0.02,No
2026-02-21,West,Data Hub,Small Business,7600,1520,9,0.12,No
2026-03-04,South,Insight Lite,Mid Market,5300,1110,18,0.15,Yes
2026-03-17,East,Forecast AI,Enterprise,24800,7600,12,0.03,No
2026-04-05,North,Data Hub,Small Business,6700,940,7,0.10,No
2026-04-18,West,Analytics Pro,Mid Market,11900,2700,6,0.05,No
2026-05-09,South,Forecast AI,Enterprise,20300,5600,9,0.04,No
2026-05-22,East,Insight Lite,Small Business,4800,780,16,0.18,Yes
2026-06-03,North,Analytics Pro,Enterprise,13700,3900,6,0.04,No
2026-06-19,West,Data Hub,Mid Market,9100,1900,11,0.07,No
2026-07-11,South,Forecast AI,Enterprise,27500,8100,13,0.02,No
2026-07-20,East,Insight Lite,Small Business,5100,860,17,0.16,No`;

const formulas = [
  ["Mean", "mean(x) = sum(x_i) / n"],
  ["Median", "median(x) = sorted(x)[floor(n/2)] or average of the two middle values"],
  ["Sample standard deviation", "s = sqrt(sum((x_i - mean)^2) / (n - 1))"],
  ["Variance", "s^2 = sum((x_i - mean)^2) / (n - 1)"],
  ["Quartiles", "Q_p = sorted(x)[(n - 1) * p], linearly interpolated"],
  ["Interquartile range", "IQR = Q3 - Q1"],
  ["Distinct ratio", "distinct_ratio = unique(non_empty_values) / non_empty_values"],
  ["Completeness", "completeness = non_empty_values / total_rows"],
  ["Category share", "share(category) = count(category) / total_rows"],
  ["Weighted aggregate", "sum_by_group = sum(measure where group = g)"],
  ["Time bucket total", "total(period) = sum(value where date is inside period)"],
  ["Pearson correlation", "r = cov(x, y) / (stddev(x) * stddev(y))"],
  ["Histogram bin width", "width = (max(x) - min(x)) / number_of_bins"],
  ["Bubble radius", "radius = 4 + 18 * sqrt(value / max(value))"],
  ["Outlier fence", "outlier if x < Q1 - 1.5 * IQR or x > Q3 + 1.5 * IQR"]
];

fileInput.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) parseFile(file);
});

dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("is-dragging");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("is-dragging");
});

dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("is-dragging");
  const file = event.dataTransfer.files?.[0];
  if (file) parseFile(file);
});

loadSample.addEventListener("click", () => {
  parseCsv(sampleCsv, "sample-sales.csv");
});

segmentButtons.forEach((button) => {
  button.addEventListener("click", () => {
    chartMode = button.dataset.mode;
    segmentButtons.forEach((item) => item.classList.toggle("active", item === button));
    if (currentState) renderCharts(currentState);
  });
});

renderEmpty();

function parseFile(file) {
  statusPill.textContent = "Parsing";
  fileTitle.textContent = file.name;
  fileMeta.textContent = `${formatBytes(file.size)} selected`;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      parseRows(parseCsvText(String(reader.result || "")), file.name);
    } catch (error) {
      showError(error.message);
    }
  });
  reader.addEventListener("error", () => showError("Could not read this file."));
  reader.readAsText(file);
}

function parseCsv(csv, name) {
  statusPill.textContent = "Parsing";
  fileTitle.textContent = name;
  parseRows(parseCsvText(csv), name);
}

function parseCsvText(csv) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    const next = csv[i + 1];

    if (char === "\"" && quoted && next === "\"") {
      cell += "\"";
      i += 1;
    } else if (char === "\"") {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell);
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  if (!rows.length) throw new Error("No CSV rows found.");

  const headers = rows[0].map((header, index) => header.trim() || `Column ${index + 1}`);
  return rows.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

function parseRows(rows, name) {
  const normalizedRows = rows.map(cleanRow).filter((row) => Object.values(row).some((value) => value !== ""));
  const headers = Object.keys(normalizedRows[0] || {});

  if (!headers.length || !normalizedRows.length) {
    showError("No usable rows found.");
    return;
  }

  const columns = headers.map((header) => analyzeColumn(header, normalizedRows));
  const state = {
    name,
    rows: normalizedRows,
    headers,
    columns,
    charts: recommendCharts(normalizedRows, columns)
  };

  currentState = state;
  statusPill.textContent = "Ready";
  fileTitle.textContent = name;
  fileMeta.textContent = `${normalizedRows.length.toLocaleString()} rows, ${headers.length} columns`;
  renderDashboard(state);
}

function cleanRow(row) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key.trim(), value == null ? "" : String(value).trim()]));
}

function analyzeColumn(header, rows) {
  const rawValues = rows.map((row) => row[header] ?? "");
  const nonEmpty = rawValues.filter((value) => value !== "");
  const firstValue = nonEmpty[0] ?? "";
  const numberValues = nonEmpty.map(parseNumber).filter((value) => Number.isFinite(value));
  const dateValues = nonEmpty.map(parseDateValue).filter(Boolean);
  const booleanValues = nonEmpty.map(parseBooleanValue).filter((value) => value !== null);
  const unique = new Set(nonEmpty.map((value) => value.toLowerCase()));
  const numericRatio = safeRatio(numberValues.length, nonEmpty.length);
  const dateRatio = safeRatio(dateValues.length, nonEmpty.length);
  const booleanRatio = safeRatio(booleanValues.length, nonEmpty.length);
  const uniqueRatio = safeRatio(unique.size, nonEmpty.length);
  const firstSignal = inferValueType(firstValue);
  const nameHint = inferHeaderHint(header);

  let type = "text";
  if ((nameHint === "date" && dateRatio >= 0.55) || dateRatio >= 0.82 || firstSignal === "date" && dateRatio >= 0.7) {
    type = "date";
  } else if ((nameHint === "number" && numericRatio >= 0.55) || numericRatio >= 0.82 || firstSignal === "number" && numericRatio >= 0.7) {
    type = "number";
  } else if (booleanRatio >= 0.9) {
    type = "boolean";
  } else if (unique.size <= 30 || uniqueRatio <= 0.28) {
    type = "commonText";
  }

  const stats = {
    total: rows.length,
    nonEmpty: nonEmpty.length,
    missing: rows.length - nonEmpty.length,
    unique: unique.size,
    completeness: safeRatio(nonEmpty.length, rows.length),
    firstValue,
    firstSignal
  };

  if (type === "number") Object.assign(stats, numericStats(numberValues));
  if (type === "date") Object.assign(stats, dateStats(dateValues));
  if (type === "commonText" || type === "boolean") stats.topValues = topCounts(nonEmpty, 10);
  if (type === "text") stats.averageLength = average(nonEmpty.map((value) => value.length));

  return { header, type, stats, values: rawValues };
}

function inferHeaderHint(header) {
  const h = header.toLowerCase();
  if (/(date|time|created|updated|month|year|day)/.test(h)) return "date";
  if (/(amount|sales|price|cost|revenue|profit|qty|quantity|units|count|total|score|rate|ratio|percent|discount|age|salary|income|balance)/.test(h)) return "number";
  return "text";
}

function inferValueType(value) {
  if (value === "") return "empty";
  if (parseBooleanValue(value) !== null) return "boolean";
  if (Number.isFinite(parseNumber(value))) return "number";
  if (parseDateValue(value)) return "date";
  return "text";
}

function parseNumber(value) {
  if (typeof value === "number") return value;
  const cleaned = String(value)
    .trim()
    .replace(/[$,]/g, "")
    .replace(/%$/, "");
  if (cleaned === "" || cleaned === "-" || /^0\d+$/.test(cleaned)) return NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function parseDateValue(value) {
  const text = String(value).trim();
  if (!text || Number.isFinite(parseNumber(text)) && !/[/-]/.test(text)) return null;
  const parsed = Date.parse(text);
  if (!Number.isFinite(parsed)) return null;
  const date = new Date(parsed);
  return date.getFullYear() >= 1900 && date.getFullYear() <= 2200 ? date : null;
}

function parseBooleanValue(value) {
  const text = String(value).trim().toLowerCase();
  if (["true", "yes", "y", "1"].includes(text)) return true;
  if (["false", "no", "n", "0"].includes(text)) return false;
  return null;
}

function numericStats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const meanValue = average(sorted);
  const varianceValue = sorted.length > 1
    ? sorted.reduce((sum, value) => sum + (value - meanValue) ** 2, 0) / (sorted.length - 1)
    : 0;
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  return {
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    sum: sorted.reduce((sum, value) => sum + value, 0),
    mean: meanValue,
    median: quantile(sorted, 0.5),
    variance: varianceValue,
    stddev: Math.sqrt(varianceValue),
    q1,
    q3,
    iqr: q3 - q1,
    negatives: sorted.filter((value) => value < 0).length,
    zeros: sorted.filter((value) => value === 0).length
  };
}

function dateStats(values) {
  const times = values.map((date) => date.getTime()).sort((a, b) => a - b);
  return {
    minDate: new Date(times[0]),
    maxDate: new Date(times[times.length - 1]),
    spanDays: Math.round((times[times.length - 1] - times[0]) / 86400000)
  };
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function quantile(sortedValues, p) {
  if (!sortedValues.length) return 0;
  const index = (sortedValues.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sortedValues[lower];
  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (index - lower);
}

function topCounts(values, limit = 12) {
  const counts = new Map();
  values.forEach((value) => counts.set(value || "(blank)", (counts.get(value || "(blank)") || 0) + 1));
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, value]) => ({ label, value }));
}

function recommendCharts(rows, columns) {
  const numbers = columns.filter((column) => column.type === "number");
  const categories = columns.filter((column) => ["commonText", "boolean"].includes(column.type));
  const dates = columns.filter((column) => column.type === "date");
  const text = columns.filter((column) => column.type === "text");
  const candidates = [];

  categories.forEach((category) => {
    candidates.push(chart("Category frequency", "bar", 92, [category], () => categoricalCounts(rows, category), "Distribution by count"));
    candidates.push(chart("Category share", "doughnut", 88, [category], () => categoricalCounts(rows, category), "Percent of records"));
    candidates.push(chart("Category mix", "polarArea", 78, [category], () => categoricalCounts(rows, category), "Relative category weight"));
  });

  numbers.forEach((measure) => {
    candidates.push(chart("Numeric distribution", "bar", 86, [measure], () => histogram(rows, measure), "Histogram"));
    candidates.push(chart("Sorted values", "line", 74, [measure], () => sortedLine(rows, measure), "Ranked numeric trend"));
    candidates.push(chart("Box summary", "bar", 70, [measure], () => boxSummary(measure), "Min, quartiles, max"));
  });

  dates.forEach((date) => {
    candidates.push(chart("Records over time", "line", 90, [date], () => timeCount(rows, date), "Row count by period", true));
    numbers.forEach((measure) => {
      candidates.push(chart("Measure over time", "line", 96, [date, measure], () => timeMeasure(rows, date, measure, "sum"), "Sum by period", true));
      candidates.push(chart("Average over time", "line", 88, [date, measure], () => timeMeasure(rows, date, measure, "avg"), "Average by period", true));
      candidates.push(chart("Cumulative total", "line", 84, [date, measure], () => cumulativeTime(rows, date, measure), "Running sum", true));
    });
  });

  categories.forEach((category) => {
    numbers.forEach((measure) => {
      candidates.push(chart("Top categories by sum", "bar", 98, [category, measure], () => groupedMeasure(rows, category, measure, "sum"), "Sum by category"));
      candidates.push(chart("Average by category", "bar", 91, [category, measure], () => groupedMeasure(rows, category, measure, "avg"), "Mean by category"));
      candidates.push(chart("Category contribution", "pie", 82, [category, measure], () => groupedMeasure(rows, category, measure, "sum"), "Share of total"));
      candidates.push(chart("Radar profile", "radar", 72, [category, measure], () => groupedMeasure(rows, category, measure, "avg", 8), "Category profile"));
    });
  });

  for (let i = 0; i < numbers.length; i += 1) {
    for (let j = i + 1; j < numbers.length; j += 1) {
      const x = numbers[i];
      const y = numbers[j];
      candidates.push(chart("Numeric relationship", "scatter", 89, [x, y], () => scatter(rows, x, y), "Scatter plot"));
      candidates.push(chart("Bubble relationship", "bubble", 76, [x, y], () => bubble(rows, x, y, numbers[j + 1] || numbers[0]), "Bubble plot"));
      candidates.push(chart("Correlation bars", "bar", 73, [x, y], () => correlationBars(rows, x, y), "Centered comparison"));
    }
  }

  categories.forEach((category) => {
    dates.forEach((date) => {
      candidates.push(chart("Category timeline", "bar", 84, [date, category], () => categoryTimeline(rows, date, category), "Stack-ready count by period", true));
    });
  });

  text.forEach((column) => {
    candidates.push(chart("Text length distribution", "bar", 66, [column], () => textLengthHistogram(rows, column), "Length histogram"));
  });

  return candidates
    .map((item) => ({ ...item, score: item.score + completenessScore(item.columns) + uniquenessScore(item.columns) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, CHART_LIMIT_ALL);
}

function chart(title, type, score, columns, buildData, subtitle, wide = false) {
  return { title, type, score, columns, buildData, subtitle, wide };
}

function completenessScore(columns) {
  return average(columns.map((column) => column.stats.completeness || 0)) * 8;
}

function uniquenessScore(columns) {
  return columns.some((column) => column.type === "commonText" && column.stats.unique > 1) ? 4 : 0;
}

function categoricalCounts(rows, category) {
  return toChartData(topCounts(rows.map((row) => row[category.header]), 12));
}

function groupedMeasure(rows, category, measure, mode, limit = 12) {
  const groups = aggregate(rows, category, measure);
  const points = [...groups.entries()].map(([label, values]) => ({
    label,
    value: mode === "avg" ? average(values) : values.reduce((sum, value) => sum + value, 0)
  }));
  return toChartData(points.sort((a, b) => b.value - a.value).slice(0, limit));
}

function aggregate(rows, category, measure) {
  const groups = new Map();
  rows.forEach((row) => {
    const key = row[category.header] || "(blank)";
    const value = parseNumber(row[measure.header]);
    if (!Number.isFinite(value)) return;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(value);
  });
  return groups;
}

function histogram(rows, measure, bins = 10) {
  const values = rows.map((row) => parseNumber(row[measure.header])).filter(Number.isFinite);
  if (!values.length) return toChartData([]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const width = max === min ? 1 : (max - min) / bins;
  const counts = Array.from({ length: bins }, (_, index) => ({
    label: `${formatNumber(min + index * width)}-${formatNumber(min + (index + 1) * width)}`,
    value: 0
  }));
  values.forEach((value) => {
    const index = Math.min(bins - 1, Math.floor((value - min) / width));
    counts[index].value += 1;
  });
  return toChartData(counts);
}

function sortedLine(rows, measure) {
  const values = rows.map((row) => parseNumber(row[measure.header])).filter(Number.isFinite).sort((a, b) => a - b);
  const sampled = downsample(values, 40).map((value, index) => ({ label: `#${index + 1}`, value }));
  return toChartData(sampled);
}

function boxSummary(measure) {
  const s = measure.stats;
  return toChartData([
    { label: "Min", value: s.min },
    { label: "Q1", value: s.q1 },
    { label: "Median", value: s.median },
    { label: "Q3", value: s.q3 },
    { label: "Max", value: s.max }
  ]);
}

function timeCount(rows, dateColumn) {
  const groups = new Map();
  rows.forEach((row) => {
    const date = parseDateValue(row[dateColumn.header]);
    if (!date) return;
    const key = monthKey(date);
    groups.set(key, (groups.get(key) || 0) + 1);
  });
  return toChartData([...groups.entries()].sort().map(([label, value]) => ({ label, value })));
}

function timeMeasure(rows, dateColumn, measure, mode) {
  const groups = new Map();
  rows.forEach((row) => {
    const date = parseDateValue(row[dateColumn.header]);
    const value = parseNumber(row[measure.header]);
    if (!date || !Number.isFinite(value)) return;
    const key = monthKey(date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(value);
  });
  return toChartData([...groups.entries()].sort().map(([label, values]) => ({
    label,
    value: mode === "avg" ? average(values) : values.reduce((sum, value) => sum + value, 0)
  })));
}

function cumulativeTime(rows, dateColumn, measure) {
  let total = 0;
  const periodTotals = timeMeasure(rows, dateColumn, measure, "sum");
  const data = periodTotals.labels.map((label, index) => {
    total += periodTotals.datasets[0].data[index];
    return { label, value: total };
  });
  return toChartData(data);
}

function categoryTimeline(rows, dateColumn, category) {
  const groups = new Map();
  rows.forEach((row) => {
    const date = parseDateValue(row[dateColumn.header]);
    if (!date) return;
    const key = `${monthKey(date)} | ${row[category.header] || "(blank)"}`;
    groups.set(key, (groups.get(key) || 0) + 1);
  });
  return toChartData([...groups.entries()].sort().slice(0, 18).map(([label, value]) => ({ label, value })));
}

function scatter(rows, xColumn, yColumn) {
  return {
    datasets: [{
      label: `${xColumn.header} vs ${yColumn.header}`,
      data: rows.slice(0, SAMPLE_LIMIT).map((row) => ({
        x: parseNumber(row[xColumn.header]),
        y: parseNumber(row[yColumn.header])
      })).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y)),
      borderColor: palette[0],
      backgroundColor: hexToRgba(palette[0], 0.68)
    }]
  };
}

function bubble(rows, xColumn, yColumn, radiusColumn) {
  const radiusValues = rows.map((row) => Math.abs(parseNumber(row[radiusColumn.header]))).filter(Number.isFinite);
  const maxRadius = Math.max(...radiusValues, 1);
  return {
    datasets: [{
      label: `${xColumn.header} vs ${yColumn.header}`,
      data: rows.slice(0, SAMPLE_LIMIT).map((row) => {
        const radiusValue = Math.abs(parseNumber(row[radiusColumn.header]));
        return {
          x: parseNumber(row[xColumn.header]),
          y: parseNumber(row[yColumn.header]),
          r: Number.isFinite(radiusValue) ? 4 + 18 * Math.sqrt(radiusValue / maxRadius) : 5
        };
      }).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y)),
      borderColor: palette[3],
      backgroundColor: hexToRgba(palette[3], 0.45)
    }]
  };
}

function correlationBars(rows, xColumn, yColumn) {
  const pairs = rows.map((row) => [parseNumber(row[xColumn.header]), parseNumber(row[yColumn.header])])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const xs = pairs.map(([x]) => x);
  const ys = pairs.map(([, y]) => y);
  return toChartData([
    { label: "Correlation", value: pearson(xs, ys) },
    { label: `${xColumn.header} mean`, value: average(xs) },
    { label: `${yColumn.header} mean`, value: average(ys) }
  ]);
}

function textLengthHistogram(rows, column) {
  const values = rows.map((row) => (row[column.header] || "").length);
  return toChartData(topCounts(values.map((value) => `${Math.floor(value / 10) * 10}-${Math.floor(value / 10) * 10 + 9}`), 12));
}

function pearson(xs, ys) {
  if (xs.length !== ys.length || xs.length < 2) return 0;
  const meanX = average(xs);
  const meanY = average(ys);
  const numerator = xs.reduce((sum, value, index) => sum + (value - meanX) * (ys[index] - meanY), 0);
  const sx = Math.sqrt(xs.reduce((sum, value) => sum + (value - meanX) ** 2, 0));
  const sy = Math.sqrt(ys.reduce((sum, value) => sum + (value - meanY) ** 2, 0));
  return sx && sy ? numerator / (sx * sy) : 0;
}

function toChartData(points) {
  return {
    labels: points.map((point) => String(point.label)),
    datasets: [{
      label: "Value",
      data: points.map((point) => point.value),
      borderColor: palette[0],
      backgroundColor: points.map((_, index) => hexToRgba(palette[index % palette.length], 0.78)),
      tension: 0.32,
      borderWidth: 2
    }]
  };
}

function downsample(values, limit) {
  if (values.length <= limit) return values;
  return Array.from({ length: limit }, (_, index) => values[Math.floor(index * (values.length - 1) / (limit - 1))]);
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function renderDashboard(state) {
  renderMetrics(state);
  renderColumns(state.columns);
  renderCharts(state);
  renderFormulas();
  renderPreview(state);
}

function renderMetrics(state) {
  const numberColumns = state.columns.filter((column) => column.type === "number");
  const dateColumns = state.columns.filter((column) => column.type === "date");
  const categoryColumns = state.columns.filter((column) => column.type === "commonText");
  const completeness = average(state.columns.map((column) => column.stats.completeness));
  metricsGrid.innerHTML = [
    metric("Rows", state.rows.length.toLocaleString(), `${state.headers.length} columns detected`),
    metric("Numeric fields", numberColumns.length, "Measures and quantities"),
    metric("Date fields", dateColumns.length, "Timeline-ready columns"),
    metric("Completeness", `${Math.round(completeness * 100)}%`, `${categoryColumns.length} common text fields`)
  ].join("");
}

function metric(label, value, note) {
  return `<article class="metric-card"><p class="metric-label">${label}</p><p class="metric-value">${value}</p><p class="metric-note">${note}</p></article>`;
}

function renderColumns(columns) {
  columnCount.textContent = columns.length;
  columnList.innerHTML = columns.map((column) => {
    const stats = column.stats;
    const detail = column.type === "number"
      ? `Mean ${formatNumber(stats.mean)} | Median ${formatNumber(stats.median)}`
      : column.type === "date"
        ? `${formatDate(stats.minDate)} to ${formatDate(stats.maxDate)}`
        : `${stats.unique} unique | First: ${escapeHtml(String(stats.firstValue).slice(0, 32))}`;
    return `<article class="column-card">
      <header>
        <h3>${escapeHtml(column.header)}</h3>
        <span class="type-pill type-${column.type}">${labelType(column.type)}</span>
      </header>
      <div class="column-stats">
        <span>${Math.round(stats.completeness * 100)}% filled</span>
        <span>${stats.unique} unique</span>
        <span>${stats.missing} missing</span>
        <span>${escapeHtml(stats.firstSignal)}</span>
      </div>
      <p class="metric-note">${detail}</p>
    </article>`;
  }).join("");
}

function renderCharts(state) {
  destroyCharts();
  const visibleCharts = state.charts.slice(0, chartMode === "all" ? CHART_LIMIT_ALL : CHART_LIMIT_BEST);
  chartCount.textContent = `${visibleCharts.length} of ${state.charts.length} recommended charts`;
  if (!visibleCharts.length) {
    chartsGrid.innerHTML = `<div class="empty-state">No chartable patterns found</div>`;
    return;
  }

  chartsGrid.innerHTML = visibleCharts.map((item, index) => `
    <article class="chart-card ${item.wide ? "wide" : ""}">
      <div class="chart-title-row">
        <div>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.subtitle)}</p>
        </div>
        <span class="chart-rank">${Math.round(item.score)}</span>
      </div>
      <div class="chart-canvas-wrap"><canvas id="chart-${index}"></canvas></div>
      <div class="chart-foot">${item.columns.map((column) => `<span class="mini-tag">${escapeHtml(column.header)}</span>`).join("")}</div>
    </article>
  `).join("");

  visibleCharts.forEach((item, index) => {
    const canvas = document.querySelector(`#chart-${index}`);
    const data = item.buildData();
    charts.push(new DashboardChart(canvas, {
      type: item.type,
      data,
      options: chartOptions(item)
    }));
  });
}

function chartOptions(item) {
  const isCircular = ["pie", "doughnut", "polarArea", "radar"].includes(item.type);
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: isCircular || item.type === "scatter" || item.type === "bubble", position: "bottom" },
      tooltip: {
        callbacks: {
          label: (context) => {
            const value = context.parsed?.y ?? context.parsed ?? context.raw?.y ?? context.raw;
            return `${context.dataset.label || "Value"}: ${typeof value === "number" ? formatNumber(value) : value}`;
          }
        }
      }
    },
    scales: isCircular ? {} : {
      x: { ticks: { maxRotation: 0, autoSkip: true, color: "#65706a" }, grid: { color: "rgba(101,112,106,0.12)" } },
      y: { beginAtZero: item.type !== "scatter", ticks: { color: "#65706a" }, grid: { color: "rgba(101,112,106,0.12)" } }
    }
  };
}

function renderFormulas() {
  formulaCount.textContent = formulas.length;
  formulaList.innerHTML = formulas.map(([title, body]) => `
    <article class="formula-card">
      <h3>${title}</h3>
      <code>${escapeHtml(body)}</code>
    </article>
  `).join("");
}

function renderPreview(state) {
  rowCount.textContent = `${state.rows.length.toLocaleString()} rows`;
  const rows = state.rows.slice(0, 50);
  previewTable.innerHTML = `
    <thead><tr>${state.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead>
    <tbody>
      ${rows.map((row) => `<tr>${state.headers.map((header) => `<td>${escapeHtml(row[header] ?? "")}</td>`).join("")}</tr>`).join("")}
    </tbody>
  `;
}

function renderEmpty() {
  metricsGrid.innerHTML = [
    metric("Rows", "0", "Upload a CSV"),
    metric("Numeric fields", "0", "Measures and quantities"),
    metric("Date fields", "0", "Timeline-ready columns"),
    metric("Completeness", "0%", "Column fill rate")
  ].join("");
  columnList.innerHTML = `<div class="empty-state">No columns loaded</div>`;
  chartsGrid.innerHTML = `<div class="empty-state">No dashboard loaded</div>`;
  formulaList.innerHTML = "";
  previewTable.innerHTML = "";
}

function destroyCharts() {
  while (charts.length) charts.pop().destroy();
}

function showError(message) {
  statusPill.textContent = "Error";
  fileMeta.textContent = message;
}

function safeRatio(a, b) {
  return b ? a / b : 0;
}

function labelType(type) {
  return {
    number: "Number",
    date: "Date",
    commonText: "Common text",
    text: "Text",
    boolean: "Boolean"
  }[type] || type;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("en", { maximumFractionDigits: Math.abs(value) < 10 ? 2 : 0 }).format(value);
}

function formatDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "n/a";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function hexToRgba(hex, alpha) {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

class DashboardChart {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.config = config;
    this.resizeObserver = new ResizeObserver(() => this.draw());
    this.resizeObserver.observe(canvas.parentElement);
    this.draw();
  }

  destroy() {
    this.resizeObserver.disconnect();
  }

  draw() {
    const parent = this.canvas.parentElement;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(parent.clientWidth, 280);
    const height = Math.max(parent.clientHeight, 240);
    this.canvas.width = width * dpr;
    this.canvas.height = height * dpr;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    const ctx = this.canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = "12px Inter, system-ui, sans-serif";
    ctx.lineWidth = 2;

    const type = this.config.type;
    if (["pie", "doughnut", "polarArea"].includes(type)) return this.drawCircle(ctx, width, height, type);
    if (type === "radar") return this.drawRadar(ctx, width, height);
    if (type === "scatter" || type === "bubble") return this.drawScatter(ctx, width, height, type);
    return this.drawAxisChart(ctx, width, height, type);
  }

  points() {
    const data = this.config.data;
    if (data.labels) {
      return data.labels.map((label, index) => ({ label, value: Number(data.datasets[0].data[index]) || 0 }));
    }
    return [];
  }

  drawAxisChart(ctx, width, height, type) {
    const points = this.points();
    const pad = { top: 16, right: 18, bottom: 52, left: 54 };
    const chartWidth = width - pad.left - pad.right;
    const chartHeight = height - pad.top - pad.bottom;
    const values = points.map((point) => point.value);
    const min = Math.min(0, ...values);
    const max = Math.max(1, ...values);
    const scale = (value) => pad.top + chartHeight - ((value - min) / (max - min || 1)) * chartHeight;

    this.grid(ctx, pad, chartWidth, chartHeight, min, max);

    if (type === "line") {
      ctx.beginPath();
      points.forEach((point, index) => {
        const x = pad.left + (points.length === 1 ? chartWidth / 2 : index * chartWidth / (points.length - 1));
        const y = scale(point.value);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = palette[0];
      ctx.stroke();
      points.forEach((point, index) => {
        const x = pad.left + (points.length === 1 ? chartWidth / 2 : index * chartWidth / (points.length - 1));
        this.dot(ctx, x, scale(point.value), 3.4, palette[index % palette.length]);
      });
    } else {
      const gap = 6;
      const barWidth = Math.max(8, (chartWidth - gap * (points.length - 1)) / Math.max(points.length, 1));
      points.forEach((point, index) => {
        const x = pad.left + index * (barWidth + gap);
        const y = scale(Math.max(point.value, 0));
        const zero = scale(0);
        ctx.fillStyle = palette[index % palette.length];
        ctx.fillRect(x, Math.min(y, zero), barWidth, Math.max(2, Math.abs(zero - y)));
      });
    }

    this.labels(ctx, points, pad, chartWidth, height);
  }

  drawScatter(ctx, width, height, type) {
    const dataset = this.config.data.datasets[0];
    const points = dataset.data || [];
    const pad = { top: 16, right: 18, bottom: 42, left: 54 };
    const chartWidth = width - pad.left - pad.right;
    const chartHeight = height - pad.top - pad.bottom;
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs, 0);
    const maxX = Math.max(...xs, 1);
    const minY = Math.min(...ys, 0);
    const maxY = Math.max(...ys, 1);
    this.grid(ctx, pad, chartWidth, chartHeight, minY, maxY);
    points.forEach((point, index) => {
      const x = pad.left + ((point.x - minX) / (maxX - minX || 1)) * chartWidth;
      const y = pad.top + chartHeight - ((point.y - minY) / (maxY - minY || 1)) * chartHeight;
      this.dot(ctx, x, y, type === "bubble" ? point.r : 4, palette[index % palette.length], 0.58);
    });
  }

  drawCircle(ctx, width, height, type) {
    const points = this.points().filter((point) => point.value > 0);
    const total = points.reduce((sum, point) => sum + point.value, 0) || 1;
    const cx = width * 0.42;
    const cy = height * 0.48;
    const radius = Math.min(width, height) * 0.28;
    let start = -Math.PI / 2;

    points.forEach((point, index) => {
      const angle = (point.value / total) * Math.PI * 2;
      const r = type === "polarArea" ? radius * Math.sqrt(point.value / Math.max(...points.map((p) => p.value))) : radius;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + angle);
      ctx.closePath();
      ctx.fillStyle = palette[index % palette.length];
      ctx.fill();
      start += angle;
    });

    if (type === "doughnut") {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
    }
    this.legend(ctx, points, width, height);
  }

  drawRadar(ctx, width, height) {
    const points = this.points().slice(0, 8);
    const max = Math.max(...points.map((point) => point.value), 1);
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.3;
    ctx.strokeStyle = "rgba(101,112,106,0.18)";
    for (let ring = 1; ring <= 4; ring += 1) {
      this.radarPath(ctx, points.length, cx, cy, radius * ring / 4);
      ctx.stroke();
    }
    ctx.beginPath();
    points.forEach((point, index) => {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / points.length;
      const r = radius * point.value / max;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = hexToRgba(palette[0], 0.22);
    ctx.strokeStyle = palette[0];
    ctx.fill();
    ctx.stroke();
    this.legend(ctx, points, width, height);
  }

  radarPath(ctx, count, cx, cy, radius) {
    ctx.beginPath();
    for (let index = 0; index < count; index += 1) {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / count;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  grid(ctx, pad, chartWidth, chartHeight, min, max) {
    ctx.strokeStyle = "rgba(101,112,106,0.14)";
    ctx.fillStyle = "#65706a";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let tick = 0; tick <= 4; tick += 1) {
      const y = pad.top + chartHeight - tick * chartHeight / 4;
      const value = min + tick * (max - min) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + chartWidth, y);
      ctx.stroke();
      ctx.fillText(formatNumber(value), pad.left - 8, y);
    }
  }

  labels(ctx, points, pad, chartWidth, height) {
    ctx.fillStyle = "#65706a";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const step = Math.max(1, Math.ceil(points.length / 6));
    points.forEach((point, index) => {
      if (index % step !== 0) return;
      const x = pad.left + (points.length === 1 ? chartWidth / 2 : index * chartWidth / Math.max(points.length - 1, 1));
      ctx.save();
      ctx.translate(x, height - 28);
      ctx.rotate(-Math.PI / 7);
      ctx.fillText(String(point.label).slice(0, 18), 0, 0);
      ctx.restore();
    });
  }

  legend(ctx, points, width, height) {
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const startX = width * 0.68;
    let y = Math.max(28, height * 0.2);
    points.slice(0, 8).forEach((point, index) => {
      ctx.fillStyle = palette[index % palette.length];
      ctx.fillRect(startX, y - 5, 10, 10);
      ctx.fillStyle = "#65706a";
      ctx.fillText(String(point.label).slice(0, 20), startX + 16, y);
      y += 20;
    });
  }

  dot(ctx, x, y, radius, color, alpha = 0.85) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = color.startsWith("rgba") ? color : hexToRgba(color, alpha);
    ctx.fill();
  }
}
