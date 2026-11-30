# Chartform Studio

Chartform Studio is a browser-based editor for making, annotating, animating, and exporting charts.

[Open the live studio](https://pragalbhshandilya.github.io/chartform-studio/)

Start from the intro page or open the [studio directly](https://pragalbhshandilya.github.io/chartform-studio/#studio). The studio keeps the chart between the data tools and Inspector on desktop. Chat opens in an overlay. Valid spreadsheet edits preview live, and Apply saves them to the project.

## What you can do

- Browse 14 editable [chart templates](https://pragalbhshandilya.github.io/chartform-studio/#templates).
- Inspect values with the pointer or arrow keys. Drag across a line chart or hold Shift while moving with the arrow keys to compare points.
- Set series and individual point colors in the Inspector’s Format section.

- Create a chart from a supported prompt, CSV file or URL, or supported World Bank indicator.
- Edit chart data and appearance, save reusable styles, and compare a revision with a pinned reference.
- Trace points from an uploaded image to reconstruct an editable chart.
- Scrub the data timeline, add annotations, and preview reveal, fade, or point-by-point animations.
- Export PNG, SVG, animated SVG, HTML with a data table, CSV, or an editable Chartform project.

## Work with larger datasets

In Studio, choose **Datasets** in the left dock, then add CSV, XLSX, or XLS files or a folder. Chartform reads files in the browser and keeps the data in that tab. The 25 MB file, 250,000 row per table, and 4 million total cell limits apply to this workflow. Export the resulting chart project to retain its data after closing the tab.

Chat supports commands such as `sum Sales by Region`, `compare sum Sales by Region`, and `sum Revenue by Region joining on Customer ID`. Ask `dataset columns` to see the loaded fields. The chart assistant uses rule-based commands and Chat keeps the latest 150 messages in browser storage. Project state, spreadsheet drafts, and saved styles use browser storage. Export a project file to keep a portable copy. Data requests require a network connection. CSV URLs must allow browser access from the studio.

## Run locally

The app uses `index.html` for markup, `styles.css` for layout, and `app.js` for browser logic. Node.js runs the local development server. The project has no package dependencies.

```sh
npm run dev
npm run check
```

Open [localhost:4173](http://localhost:4173).

## Deploy updates

GitHub Pages serves the root of the `main` branch. Update the site files on `main` and let Pages finish deploying. The live URL stays the same.

[GitHub Pages settings](https://github.com/PragalbhShandilya/chartform-studio/settings/pages)
