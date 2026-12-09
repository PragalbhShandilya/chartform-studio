# Python migration

Chartform uses Python where file processing, local services and batch analysis benefit from it. The interactive editor remains browser JavaScript. The production model is configured separately; changing application language does not train or change the model.

| Area | Implementation | Reason |
| --- | --- | --- |
| Local HTTP preview and API transport | `scripts/serve.py` | Python owns static serving, request validation, streaming, limits and AI child-process cleanup. |
| Asset versions and embedded fallbacks | `scripts/version_assets.py` | Python hashes files and synchronizes the infographic and recovery copies. The output is checked against the previous implementation. |
| Hosted-site packaging | `scripts/build_host.py` | A reproducible Python build bundles the browser assets and shared AI dependencies. It replaces the machine-specific build preparation. |
| Offline CSV/project analysis | `python/chartform_data/`, `scripts/analyze_data.py` | Streams CSV rows, distinguishes zero/missing/invalid cells and calculates decimal totals without binary rounding. This is a batch/data-preparation tool. |
| Browser UI, chart rendering, dragging and motion | JavaScript | These run locally in the browser, including exported interactive documents. Moving them to a remote Python service would add network dependencies. |
| Browser uploads, joins and live calculations | `datasets-worker.js`, `statistics.js`, `metric-formulas.js` | Preserve in-browser file processing and immediate updates. Python analysis is an independent offline path, not a replacement for the browser's calculation engine. |
| AI orchestration and response validation | `scripts/chart-ai.mjs` | The same implementation serves preview and production; `ai_bridge.mjs` forwards Python preview requests to it. Keeping one validated engine avoids two versions of the editing rules. |
| Live hosted request handler | `hosting/worker.mjs` | The existing hosting contract takes a JavaScript Worker at `dist/server/index.js`. Python builds this artifact; it does not run as a Python web service on that host. |
| PowerPoint/PDF and browser exports | JavaScript | Preserve interactive SVG, client-side downloads and existing export libraries. |

## Requirements and commands

Python 3.9+ and Node.js 24+ are tested. No third-party Python or npm packages are required. Python-only analysis and asset versioning do not need Node; AI generation and the hosting Worker still do.

```sh
node --run dev
node --run check
node --run version-assets
python3 scripts/version_assets.py --check
node --run build:host
```

`dev` now starts the Python preview on `127.0.0.1:4173`. `check` runs the JavaScript checks and Python tests. Python HTTP integration tests need permission to bind a loopback socket. Older commands using `node scripts/serve.mjs` or `node scripts/version-assets.mjs` forward to Python.

The preview reads `OPENAI_API_KEY`, `OPENAI_MODEL` and `PORT` from the existing environment or ignored `.env.local` file. The key is passed only to the server-side AI child process. Static file routes do not expose environment or Python source files. Provider requests retain the existing validation and cancellation behavior. No key is copied into the hosting bundle.

## Offline data analysis

```sh
python3 scripts/analyze_data.py --input data.csv --format csv --output report.json
python3 scripts/analyze_data.py --input data.csv --format csv --numeric-columns Revenue Cost
python3 scripts/analyze_data.py --input project.json --format project
```

CSV input is read as a stream. By default a column is analyzed if it contains at least one valid numeric literal; use `--numeric-columns` when a numeric identifier or year is not a measure. Blank cells are missing; invalid nonblank cells are counted separately. Currency signs, percentages and grouping separators are not silently interpreted as numbers. Column names must be nonblank and unique.

Totals, means and bounds are JSON strings so decimal precision survives serialization. Sums and terminating means are exact; recurring means use 34 significant digits. Finite numeric literals outside the supported exponent range are rejected. Project JSON analysis uses the active chart table and retains missing cells. Reports are developer/batch artifacts; they are not automatically shown in the website's Data summary panel.

## Hosting build

Run `python3 scripts/build_host.py` from a checkout containing the source files. Publishing additionally requires the existing hosting manifest for the selected Site. The script creates `dist/server/index.js` and leaves the manifest and source assets unchanged. Its dependency allowlist rejects unknown AI imports, and tests load the resulting Worker and exercise static serving, API status, streaming, request limits, formulas and capability instructions without a live API key.

GitHub Pages still serves the root static files. The protected AI workspace is published separately from the Python-built Worker. Its audience and production secrets are preserved.

## AI capability reference

`scripts/chart-capabilities.mjs` builds the planning and generation capability reference from the engine's chart types, fields, blocks and limits. It distinguishes executable edits from Studio-only tools. This is runtime instruction/context, not model fine-tuning. Capability tests check that the reference stays aligned with supported operations.
