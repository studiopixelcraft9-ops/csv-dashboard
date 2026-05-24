# CSV Dashboard Studio

A static web application that turns a CSV file into an automatic dashboard.

## What it does

- Reads CSV headers and rows in the browser.
- Uses the first populated value plus sampled column evidence to infer `number`, `date`, `common text`, `text`, and `boolean` fields.
- Calculates statistically correct summaries including mean, median, sample variance, sample standard deviation, quartiles, IQR, completeness, category share, time aggregates, and Pearson correlation.
- Builds and ranks up to 40 chart recommendations from a library of chart patterns.
- Renders charts with Chart.js and parses CSV files with Papa Parse.

## Run

Open `index.html` in a browser, or serve the folder with any static server.
