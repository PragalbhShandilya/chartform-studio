# Chartform Studio

Chartform Studio is a browser-based editor for making, annotating, animating, and exporting charts.

[Open the live studio](https://pragalbhshandilya.github.io/chartform-studio/)

## What you can do

- Create a chart from a supported prompt, CSV file or URL, or supported World Bank indicator.
- Edit chart data and appearance, save reusable styles, and compare a revision with a pinned reference.
- Trace points from an uploaded image to reconstruct an editable chart.
- Scrub the data timeline, add annotations, and preview reveal, fade, or point-by-point animations.
- Export PNG, SVG, animated SVG, interactive HTML, CSV, or an editable Chartform project.

The chart assistant uses rule-based commands. Project state and saved styles use browser storage. Export a project file to keep a portable copy. Data requests require a network connection. CSV URLs must allow browser access from the studio.

## Run locally

The app lives in `index.html` and requires no build step. From the repository root, serve it with Python:

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000).

## Deploy updates

GitHub Pages serves the root of the `main` branch. Update `index.html` on `main` and let Pages finish deploying. The live URL stays the same.

[GitHub Pages settings](https://github.com/PragalbhShandilya/chartform-studio/settings/pages)
