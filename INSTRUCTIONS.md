# Chartform repository map

[Learn Chartform by changing one chart](LEARN.md) · Follow a cell edit through the code, try a design change and test the result.

## Jump to the code

| What you want to change | Source |
| --- | --- |
| Homepage heading and prompt | [index.html · line 49](index.html#L49) |
| Walkthrough layout, colours and responsive rules | [home.css · line 207](home.css#L207) |
| Six walkthrough steps and scroll timing | [app.js · line 9777](app.js#L9777) |
| Studio workflow diagram | [index.html](index.html#L230) |
| Default 3D chart for a fresh session | [app.js · line 9606](app.js#L9606) |
| Page switching and workspace reset | [app.js · line 5286](app.js#L5286) |
| Value & comparison controls | [app.js · line 1765](app.js#L1765) |
| Value and comparison export layer | [app.js · line 2339](app.js#L2339) |
| Chart drawing and labels | [app.js · line 3049](app.js#L3049) |
| Infographic rendering | [infographics.js · line 608](infographics.js#L608) |
| AI request routing | [app.js · line 4693](app.js#L4693) |
| Hosted model instructions and verification | [scripts/chart-ai.mjs · line 1375](scripts/chart-ai.mjs#L1375) |
| Data editor | [app.js · line 9949](app.js#L9949) |
| Slide exports | [deck-export.js · line 450](deck-export.js#L450) |

These links point to the current revision. If a line moves, search for the corresponding feature name or function below. Search for `initHomeScrollStory` to edit the scroll sequence and `cfFlow` for the Studio workflow illustration.

### Files best read alongside their source

- [package.json](package.json) holds the commands. Run `node --run dev` to preview, `node --run version-assets` to refresh bundled code and browser cache keys, then `node --run check` to test. The other commands run Python checks, analyze data and build the hosted version. JSON does not allow inline comments.
- [Excel date fixture](tests/fixtures/excel-dates.xlsx.b64) contains encoded workbook bytes for [the import test](tests/excel-import.cjs). The test explains what those bytes exercise.
- [vendor](vendor/) contains third-party libraries. SheetJS reads Excel, PptxGenJS writes presentations and jsPDF writes PDF files. Their license files and the Bebas Neue font license stay with the originals. Look in [datasets-worker.js](datasets-worker.js) and [deck-export.js](deck-export.js) for Chartform’s use of these libraries.
- In `app.js`, sections marked BEGIN and END for recovery and infographics are synchronized copies. Edit [studio-recovery.js](studio-recovery.js), [metric-formulas.js](metric-formulas.js) or [infographics.js](infographics.js) first. Run the version command above to update the copies.

## Website map


Chartform is a single-page application built with HTML, CSS, and browser JavaScript. The URL fragment selects which view to show. Start with the relevant section in `index.html`, search for its ID in `styles.css` and `app.js`, and use the anchors below to find the feature logic.

| Website view | Markup in `index.html` | Search terms in `app.js` |
| --- | --- | --- |
| Home (`#intro` or the bare URL) | `homeView` | `homeExampleProject` for the landing-page example charts |
| Templates (`#templates`) | `templatesView` | `templateEntries` and `renderTemplateLibrary` for chart cards, `renderInfographicTemplates` for infographic cards, `filterTemplateLibrary` for search and filters |
| Studio (`#studio`) | `studioView` and `chatPanel` | `renderSlideStrip` for slide navigation, `svg` for chart rendering, `assistant` for Studio chat, `drawDatasetBin` for uploaded files |
| Full Data editor (`#data`) | `studioView` in full-data mode | `showRoute` to enter that mode, `drawSheet` for the editable grid, `renderDataSummary` for descriptive statistics |
| Chartform AI (`#ai`) | `aiView` | `renderAIConversation` and `renderAIChart` for the interface, `aiRequestPayload` for requests, `applyAIAppearanceEdits` for applying formatting |

## Root files

| File | Role |
| --- | --- |
| [index.html](index.html) | Page shell, navigation, view markup, editor controls, dialogs, and browser script references. |
| [styles.css](styles.css) | Layout, typography, responsive behavior, and visual styling for the public pages and editors. |
| [app.js](app.js) | Main browser application. It switches views through `showRoute`, manages project and slide state, draws charts and previews, connects editor controls, handles chat and imports, and coordinates exports. |
| [category-layout.js](category-layout.js) | Category ordering and grouping used by chart layouts. |
| [datasets-worker.js](datasets-worker.js) | Background processing for uploaded CSV and Excel data, including parsing, profiling, aggregation and joins used by the Datasets panel. |
| [deck-export.js](deck-export.js) | Exports ordered project slides to PowerPoint and PDF using the libraries in `vendor/`. |
| [infographics.js](infographics.js) | Editable infographic blocks, layout, rendering, and interactive export behavior. The browser copy is embedded in `app.js` under `BEGIN INFOGRAPHIC ENGINE`. |
| [metric-formulas.js](metric-formulas.js) | Parses and evaluates calculations for infographic metric cards. It is embedded with the infographic engine and also imported by the AI backend. |
| [motion-build.js](motion-build.js) | Plans the order and timing of chart and infographic animation builds. |
| [statistics.js](statistics.js) | Descriptive statistics used in the data summary and chart calculations. |
| [studio-recovery.js](studio-recovery.js) | Browser storage and recovery for working projects, drafts, and saved project revisions. A generated fallback is embedded in `app.js`. |
| [package.json](package.json) | Defines the development, verification, and asset-version scripts. Browser libraries are checked in under `vendor/`. |
| [README.md](README.md) | Product overview, usage notes, live links, and deployment overview. |
| [IMPROVEMENTS.md](IMPROVEMENTS.md) | Notes on planned and shipped product improvements. |
| [QA_PROGRESS.md](QA_PROGRESS.md) | Verification history and outstanding QA items. |
| [.gitignore](.gitignore) | Excludes machine-local environment files and local AI host files from Git. |
| [INSTRUCTIONS.md](INSTRUCTIONS.md) | This map of website views, source files, and maintenance commands. |

## Scripts

| File in `scripts/` | Role |
| --- | --- |
| [chart-ai.mjs](scripts/chart-ai.mjs) | Server-side AI requests and response validation. `generateChart` handles structured chart and infographic generation, source evidence, blank-chat context, ordered request planning, outcome checks, and validated edits. |
| [chart-design-guide.mjs](scripts/chart-design-guide.mjs) | Shared AI prompt guidance for chart and infographic formatting, palettes, and readability. |
| [serve.mjs](scripts/serve.mjs) | Local Compatibility launcher for the Python preview server. |
| [version-assets.mjs](scripts/version-assets.mjs) | Compatibility launcher for Python asset versioning. |

## Python and hosting source

| Path | Role |
| --- | --- |
| [PYTHON_MIGRATION.md](PYTHON_MIGRATION.md) | Migration decisions, runtime boundaries, analysis behavior and commands. |
| [scripts/serve.py](scripts/serve.py) | Local HTTP server, static routes, origin/body/rate limits, streaming and child-process cleanup. |
| [scripts/ai_bridge.mjs](scripts/ai_bridge.mjs) | Server-only JSON-lines bridge from Python to the shared JavaScript AI engine. |
| [scripts/version_assets.py](scripts/version_assets.py) | Canonical asset hashes and synchronization of embedded browser modules. |
| [scripts/build_host.py](scripts/build_host.py) | Reproducible Python build of the JavaScript hosting Worker and browser assets. |
| [hosting/worker.mjs](hosting/worker.mjs) | Production Worker request handler and streaming AI route. |
| [scripts/analyze_data.py](scripts/analyze_data.py) | CLI for offline CSV and exported-project analysis. |
| [python/chartform_data/__init__.py](python/chartform_data/__init__.py) | Streaming data-quality counts and precise decimal summaries. |
| [scripts/chart-capabilities.mjs](scripts/chart-capabilities.mjs) | Schema-derived AI capability reference, separating engine actions from Studio tools. |
| [tests/test_server.py](tests/test_server.py) | Python HTTP, streaming, validation and subprocess lifecycle tests. |
| [tests/test_build_tools.py](tests/test_build_tools.py) | Asset parity and deterministic hosting bundle tests. |
| [tests/test_data_analysis.py](tests/test_data_analysis.py) | Independent exact-decimal and data-quality tests. |
| [tests/chart-capabilities.mjs](tests/chart-capabilities.mjs) | Capability reference and provider-prompt integration checks. |

## Tests

The `tests/` folder contains Node checks. The fixture supplies a workbook to Excel import tests.

| File in `tests/` | Coverage |
| --- | --- |
| [ai-appearance.cjs](tests/ai-appearance.cjs) | Applying AI formatting across charts and infographic panels, including typography, legend placement, and data preservation. |
| [category-layout.cjs](tests/category-layout.cjs) | Category grouping, sorting, provenance, and color identity after reordering. |
| [chart-ai.mjs](tests/chart-ai.mjs) | AI request and response contracts, sources, conversation, streaming, transitions, and annotations using a mock provider. |
| [chart-design-guide.mjs](tests/chart-design-guide.mjs) | Formatting guidance for palettes, accessibility, and brand-aware edits. |
| [chart-keyboard.cjs](tests/chart-keyboard.cjs) | Keyboard chart-value editing and value constraints. |
| [cross-slide-ai.mjs](tests/cross-slide-ai.mjs) | AI references to other slides and isolation of new-slide edits. |
| [data-quality.cjs](tests/data-quality.cjs) | Missing or partial data, percentages, and chart-specific input rules. |
| [datasets.cjs](tests/datasets.cjs) | Dataset aggregation, comparison, joins, and cancellation. |
| [deck-export.cjs](tests/deck-export.cjs) | PowerPoint and PDF output, slide ordering, aspect ratios, and image fallbacks. |
| [excel-import.cjs](tests/excel-import.cjs) | Spreadsheet date, formula, raw value, and worksheet handling. |
| [fixtures/excel-dates.xlsx.b64](tests/fixtures/excel-dates.xlsx.b64) | Base64-encoded Excel workbook used by the import tests. |
| [infographic-ai.mjs](tests/infographic-ai.mjs) | AI infographic layout, column binding, metric formulas, animation, and transparency. |
| [infographics.cjs](tests/infographics.cjs) | Infographic templates, block calculations, editing, word clouds, animation, and exports. |
| [legend-layout.cjs](tests/legend-layout.cjs) | Legend wrapping, placement, overflow, and chart geometry. |
| [metric-formulas.cjs](tests/metric-formulas.cjs) | Formula parsing, calculation rules, filters, and behavior in standalone HTML exports. |
| [motion-build.cjs](tests/motion-build.cjs) | Build timing, animation order, and individual chart elements. |
| [point-comparison.cjs](tests/point-comparison.cjs) | Chart point comparisons, units, and handling of missing or zero baselines. |
| [public-routing.cjs](tests/public-routing.cjs) | Public assistant routing, publisher and frequency preservation, and local chart actions. |
| [slides.cjs](tests/slides.cjs) | Creating, editing, ordering, and saving project slides. |
| [statcan.mjs](tests/statcan.mjs) | Statistics Canada series selection, exact values, and handling of flagged or duplicate observations. |
| [statistics.cjs](tests/statistics.cjs) | Statistical calculations and edge cases. |
| [studio-recovery.cjs](tests/studio-recovery.cjs) | Browser refresh recovery, project revisions, and storage fallback behavior. |

## Editable PowerPoint exports

The `deck-export.js` script handles the conversion of Studio units to inches and points via `nativePage`. Each native chart includes an embedded Excel workbook. The `assembleSlide` function restores nested groups while `animationXml` preserves timing data. Custom graphics can become editable shapes, though hover values remain static.

Some grouped chart fades use extra off-slide shapes named Chart reveal. When repositioning a chart, you must move the reveal shape by the same amount. To modify chart data, use the **Chart Design > Edit Data** menu within PowerPoint.

## Third-party libraries

| File in `vendor/` | Role |
| --- | --- |
| [xlsx.full.min.js](vendor/xlsx.full.min.js) | SheetJS Community Edition bundle for Excel import. |
| [pptxgen.bundle.js](vendor/pptxgen.bundle.js) | PptxGenJS bundle for PowerPoint export. |
| [jspdf.umd.min.js](vendor/jspdf.umd.min.js) | jsPDF bundle for PDF export. |
| [NOTICE.txt](vendor/NOTICE.txt) | Upstream versions, source locations, checksums, and redistribution notices. |
| [LICENSE.sheetjs.txt](vendor/LICENSE.sheetjs.txt) | SheetJS license. |
| [LICENSE.pptxgenjs.txt](vendor/LICENSE.pptxgenjs.txt) | PptxGenJS license. |
| [LICENSE.jspdf.txt](vendor/LICENSE.jspdf.txt) | jsPDF license. |

## Run and publish

With Python 3.9+ and Node.js 24+ installed, start the Python local server from the repository root with `node --run dev` and open [localhost:4173](http://localhost:4173). Run `node --run check` for syntax and automated tests. After changing browser assets or the source of an embedded module, run `node --run version-assets`. To verify asset versions without updating files, use `python3 scripts/version_assets.py --check`.

`node --run check` includes Python HTTP tests and needs loopback sockets. `python3 scripts/build_host.py` produces the production Worker in `dist/server/index.js`.

The public website is served as static files from the root of the GitHub Pages `main` branch. The public site can run browser-side workflows. Open-ended AI generation runs on the separate, invite-only Chartform Studio host. Backend changes require deployment to that host. Keep credentials in the local environment or hosting secrets. The local `.env.local` file is ignored by Git. [Public Chartform](https://pragalbhshandilya.github.io/chartform-studio/) · [Protected Studio](https://chartform-studio.shandilya-pragalbh.chatgpt.site/)

## Template interaction checks

[TEMPLATE_FLEXIBILITY.md](TEMPLATE_FLEXIBILITY.md) maps the shared editing controls across all gallery presets. `tests/template-flexibility.cjs` renders every template and verifies colour, overlay and tooltip targets. `tests/image-recreation.cjs` checks that recreated images retain AI-returned per-mark colours and annotations.


### Reference-recreation engine

- `infographics.js` owns the shared native infographic renderer, including condensed text with embedded font metrics, source-image crops and circular masks, directional hub flows, data-bound tables, and styled diagram shapes. `scripts/version_assets.py` embeds the same renderer in `app.js`; run it after renderer changes.
- `vendor/OFL.BebasNeue.txt` is the license for the bundled condensed display font.
- `tests/hub-flow.cjs`, `tests/infographic-table.cjs`, and `tests/infographic-shape-text.cjs` validate independent directional flows, live table values, and diagram styling. `tests/image-recreation.cjs` covers conservative screenshot-artwork trimming.
- Reference screenshots are test inputs, not ground truth for unseen data. Preserve printed values and qualifications, keep undisclosed values missing, and do not turn qualitative diagram positions into measured scores.


### Value & comparison

In Studio, expand **Value & comparison** in the Inspector and enable **Show on canvas**. Choose a measure and category. Use quarter labels such as Q1 2025 or Q1 ’25 for automatic year-over-year comparisons. Previous row follows table order. Selected category uses a named baseline. Missing and zero baselines suppress percentage changes. Set decimals, affixes, size, colour, backing and position for each slide. Manual text works without a table and stays fixed when values change.

The homepage keeps the latest quarter fixed. In Studio and AI, hover changes the preview only. Select a category in Studio to keep it in the exported image or deck. The export layer is SVG artwork. Edit the saved Chartform project to change the underlying figures.

## Working together in Studio

Open **Share → Create link** in the hosted Studio. Copy the link to a trusted workspace member. Opening the link asks before replacing the current draft. Shared content includes slide data and embedded images. Raw upload libraries, private chat history and undo history stay local. Save a separate copy before joining if you need to keep your draft.

- In `app.js`, the sharing controller assigns each slide a stable ID, paints other editors’ names on their slides and checks for remote changes every 800 ms. Local changes queue after 160 ms of inactivity. Chart titles update while the field is focused. Spreadsheet drafts stay local until Apply. Wait for **Changes saved** before leaving. The 18-second presence timeout cleans up disconnected tabs.
- `mergeShared` compares the last shared version with both editors’ changes. Separate edits can merge. In a conflict, **Leave** keeps a local copy, while **Load shared version** replaces your edits. Save your copy separately before reconciling.
- `hosting/worker.mjs` handles the private link and compares file versions before saving. The hosted Site requires an R2 binding named BUCKET and platform-provided identity headers. GitHub Pages alone cannot run this handler. The limit is 30 slides and 8 MB per request. Stop sharing deletes the hosted copy. It cannot erase copies another editor already saved.
- `gallery.css` lays out the name tags and splits the outline between editors. `tests/shared-projects.mjs` simulates concurrent requests with no live credentials. Run it with `node tests/shared-projects.mjs`.

### Live movement

- A drag broadcasts geometry in slide coordinates after snapping. The listening editor draws a temporary copy using its own local artwork. Only the drop enters the project and undo history.
- The hosted Worker needs a D1 binding named DB for these previews. The migration in `drizzle/0000_drag_previews.sql` creates one slot per connected session. Out-of-order frames are ignored and previews expire after 2.1 seconds without an update. Normal slide saves continue if the preview service is unavailable.
- Run `node tests/drag-previews.mjs` with Node 24 for the SQLite checks covering isolation, cancellation, expiry and access revocation.

### Studio edit playback and individual elements

- In **app.js**, start at the Studio prompt form. Its progress callback supplies a preview function. The assistant builds a proposed patch, a small object of changed fields. The standalone AI page can use the same command parser without opting into Studio playback.
- **studioEditSteps** groups dependent fields together. For example, the new rows and column headings must arrive in the same frame. **previewStudioEdits** renders temporary SVG frames, measures where matching elements moved and animates between them. Skip ends the wait. Stop cancels before saving. Normal undo and project sharing receive the completed edit.
- **slideParts** lists visible SVG primitives and excludes interaction handles. **paintParts** applies saved visual overrides when rendering the slide. A label override affects display only. Clear it to see the original data again. The key includes the containing block, mark, role and occurrence. Changing layout or replacing categories can change these identifiers. A photo is one item.
- **index.html** contains the Elements fields. **gallery.css** controls selection, the inspector and Skip. **mergeShared** handles independently added overlays and the first two simultaneous element edits. Run `node tests/shared-projects.mjs` for playback and merge checks.

### Watching another editor’s Studio AI steps

- In `app.js`, `previewStudioEdits` supplies each rendered chart or infographic step to `beginSharedPlayback`. This converts the visible artwork into a bounded picture. The private prompt, conversation and raw data files stay out of the preview.
- In `hosting/worker.mjs`, `motionRequest` uses the existing drag preview table. A session can replace its own last frame. Watchers must be in the room and request the matching slide and revision. Sequence numbers reject late uploads, including those arriving after Stop.
- `showPlayback` crossfades the pictures over the viewer’s chart. The image never enters the exported SVG or undo stack. An interrupted preview expires after 3.2 seconds. A slow connection can skip a step. The ordinary save still sends the editable result.
- Run `node tests/drag-previews.mjs` for identity checks, slide isolation, cancellation, expiry and unchanged saved data. For a visual check, share a sample chart, ask for several changes separated by semicolons, then ask “Make this an infographic” and watch the second editor’s slide.

### Manual edits during Studio AI playback

- Each editor publishes their own final slide changes. While an AI request runs, its editor holds incoming revisions until the assistant finishes. The regular three-way merge compares both versions against their shared starting slide. A new annotation and a position change to an existing annotation can coexist.
- If both edits change the same field, **Resolve edits** lets you keep the shared field values and merge the remaining work. Structural conflicts such as deleting a panel while another editor edits it still require choosing a version. **carryHistory** keeps compatible Undo entries while preserving remote edits.
- The left strip shows slide borders and initials. **queuePointer** sends relative canvas coordinates only. **paintPointers** shows other editors on this slide by name and matches each thumbnail colour. The markers live outside the SVG. The storage migration in **drizzle/0001_canvas_cursor.sql** adds a single cursor to each editor lease, with a sequence independent of AI steps and drag previews.
- Run **node tests/shared-projects.mjs** and **node tests/drag-previews.mjs** to check conflict handling, permission boundaries, pointer expiry, cancellation and independent motion updates.

### Simultaneous editing walkthrough

1. **Capture** — In the sharing section of `app.js`, the window sees pointer moves before infographic handles consume them. Coordinates are relative to the slide. The browser moves the label using a CSS transform in `gallery.css`. This keeps zoom differences between editors from affecting cursor locations.
2. **Preview** — `publishGeometry` sends the newest gesture sample. `locallyHeld` protects the object under your own pointer. Other objects can move at the same time. `previewShape` interpolates dimensions between samples without putting temporary values in Undo. Target 49999 represents a new shape, whose artwork is built from the local shape catalogue.
3. **Save** — In `hosting/worker.mjs`, a successful save replaces the editor’s preview with a revision notice. The watch loop then fetches the saved changes. A different editor’s ongoing gesture can survive that save when `motionKey` identifies the same overlay, panel or axis. Index-only previews expire on revision changes to avoid moving the wrong object.
4. **Merge** — `mergeShared` matches shapes and panels by ID. When you Undo your own insertion, the peer’s additions remain. A deletion that overlaps an edit to that very object requires review. Independent text changes are batched during typing. Two people replacing the same text may need to resolve the conflict.
5. **Assistant** — `showPlayback` shows up to three concurrent preview images. Each viewer acknowledges the sequence numbers already displayed. A single preview becomes compact alongside another preview or a drag. Local changes are merged after assistant playback completes.
6. **Check** — With two editors and an observer, drag one object while resizing a different one. Release one first. Check the remaining preview, then compare the final positions in all three windows. Repeat with two new shapes and undo separately. Ask one assistant to “Set title to Sales; add an arrow” and the other to “Set subtitle to Forecast; add a rectangle”. Check for both steps from each editor and confirm that all four edits are saved.

### Reviewing competing edits

**Resolve edits** compares each property separately. The shared version is initially selected. Choose **My version** for any individual value you want to retain, then **Apply and merge**. A full property path identifies the field so two text boxes can use different colour decisions. The final save checks the reviewed version again. Deletions, reordered data and other incompatible changes still require a full-version decision.

**Selected elements** support direct Studio assistant commands. Try “Move selected overlay right 82” or “Set selected block text to Annual revenue”. You can combine commands with semicolons. For example, “Resize selected block to 600 x 66; set selected block font size to 26”. Chart geometry uses percentages internally. The assistant converts the requested distances from slide units.

**Text layout** lives in infographics.js and is embedded in app.js by scripts/version_assets.py. Right-click a text overlay or infographic text block for Auto size and Auto rotate. New text boxes start with both enabled. A tall box can turn text by 90 degrees if doing so improves readability. A nonzero manual angle takes priority. The fitting algorithm measures words, wraps long strings and keeps the original size limit so a shorter replacement can grow again. Live values are measured after substitution.

### Six-window collaboration lab

Run `node tests/collaboration-lab/serve.mjs` from the checkout with Node 24 and Python 3, then open http://127.0.0.1:49851/run. The local test uses the built Worker, six isolated origins, in-memory data and simulated identities. It does not connect to the hosted model. Stop it with Ctrl+C.

- **serve.mjs** starts the local servers. **run.html** lays out six Studio sessions. **bench.js** synchronises simulated gestures, assistant commands and observer measurements.
- Start a new Chart or Infographic for each scenario. Wait for all six sessions to join. Try **Two conflicts**, then **Keep mix**. Compare the final text or geometry and colour across all six windows. The third editor’s axis title should survive.
- **Transform** combines assistant geometry changes with manual colour changes. **Auto text** measures short, long and short labels inside a narrow box. **Move + resize** measures cursor movement and preview visibility during overlapping edits.

Keep the lab tab at http://127.0.0.1:49851/run open during development. Refresh it after restarting the server for a new build. The lab creates a disposable chart room on load. The three observers are independent clients and can also edit. Use the arrow in a session header to enlarge it and the return arrow to restore the grid. The lab does not store any edits after the server stops.

### Editing with six sessions

Run `node tests/collaboration-lab/serve.mjs` and open http://127.0.0.1:49851/run. The six local sessions have separate test identities. **3 AI + 3 manual** submits three built-in Studio commands and edits the same slide from the other windows during playback. PASS checks the saved properties on each client. The peak counts simultaneous remote previews, excluding the viewer’s own request. This test does not call a hosted model.

- **Typing** samples short-lived slide text previews. The cursor message carries the last 160 characters of an allowed slide field. Private prompts are excluded. The worker stops returning the text after 2.2 seconds.
- **Layer test** selects a covered item by its stable ID, sends it behind the other items, brings it forward and turns it 90°. Layer ranks control paint order without changing data indices. Drag the rotation handle for a custom angle or hold Shift for 15° steps.
- **Auto text** changes the content of a narrow box. The renderer measures at the author’s font size and wraps or rotates the lines. A manual resize sets the available space. Font size remains a separate control.
- **Panel test** opens an embedded chart by double-clicking, edits the subtitle and axis title and checks the saved subtitle on the infographic. Use a fresh Chart or Infographic before independent tests to reset earlier edits.

### Directing motion with a prompt

On an existing visual try “Fade the headline first, then reveal the other blocks in a cascade, 400 ms each, with a gentle finish”. The hosted assistant sees a numbered list of available tracks. The list is limited to 80 entries and 1,980 characters to keep prompts short. In scripts/chart-ai.mjs the model returns structured appearance edits. In motion-build.js, planMotionCues checks the requested effects and converts track numbers to stable keys. A disabled track stays visible. The model cannot supply executable animation code.

Studio’s Motion inspector accepts 0.10–12 seconds per entrance. Choose **Cascade** to start each entrance 35% of a duration after the previous one starts. With three tracks at 0.4 seconds, the start times are 0, 0.14 and 0.28 seconds. The last track finishes at 0.68 seconds. Click builds keep separate steps. Speed curve presets use the same keyframe as Advanced timing, so changing a preset remains editable.

### Custom motion paths

In Studio choose **Motion → Animate elements → Custom path** on the element you want. The editor uses slide units. The centre cross is the original location. Positive X moves right and positive Y moves down. Drag a point, enter an offset, or click the grid to append a point. Use **Return to origin** to finish on the original layout. Apply, then preview. An animation does not move the underlying data or change static export coordinates.

Try “Animate just the third bar along a smooth arc, 40 units right and 30 up, then return home over two seconds.” The AI sends a numbered track with 2–20 relative waypoints. In motion-build.js, motionRoute samples straight segments or a smooth curve and measures the distance travelled. motionOffset maps elapsed progress to the corresponding location. The mark and its label receive the same translation. The animated SVG uses sampled keyframes and the click-through player reuses the same sampling function. Each coordinate is limited to ±1,600 units. A path may intentionally extend outside the slide.

### Comparison boxes, live cursors and custom paths

- In Studio, open **Value & comparison** and turn on **Show on canvas**. Drag the value, caption or change independently. Double-click or right-click to edit. Shift-click adds objects to a selection. Clearing its text restores the calculated result. Reset removes the selected box’s custom position and style too.
- In app.js, valueReadout calculates the three strings and readoutLayer places them. comparisonEditing saves just the changed properties under readout.boxes, keeping automatic values live during formatting. Both slide types use this renderer. Only editable slides receive pointer targets.
- The Edit together scene in createHomeCinema draws two labelled cursors from scroll progress. These are illustrative. Studio receives real pointer positions through collaboration events.
- In motion-build.js, planMotionCues interprets coordinates as offsets from the element’s resting position. A square needs five positions including the start and finish. The motion tests cover a missing starting point and an arc that would otherwise look like a straight line.

### Slide editing

- Click a plotted mark or the grid, then drag the frame or resize with its grips. The measured bounds in plotBox include tick labels. The title, subtitle, legend, axis titles and annotations live outside the transformed group. Double-click the frame to reset it.
- Right-click an element to change its stacking order. Native blocks and overlays keep numeric layer ranks. The plot and its supporting labels use slideOrder for front and back moves.
- resizeFrame in infographics.js uses the grip direction and rotation to keep the opposite edge fixed. The circular rotation control snaps within four degrees of a quarter turn. Shift snaps to 15-degree steps and Alt disables snapping.
- Templates shows a mixed selection of 12 slides and searches the entire library. The stored project still uses its original rendering format for compatibility.
- For analysis, ask for takeaways from the existing slides. slideEvidence in scripts/chart-ai.mjs calculates comparisons from complete columns. analysisOnly guards against accidentally modifying the deck when a reply is enough.

### Ribbon and table selections

- slideRibbon at the end of app.js defines the five tabs. Its actions call existing commands. Select a shape, live caption or panel before opening Format. Fill and outline are independent. Zero weight removes the outline.
- frameOptions in infographics.js validates frame settings. frameMarkup uses SVG strokes and an inset copy for double lines. Text, overlay shapes and slide panels use the same options when rendered for export.
- paintCellSelection in app.js marks edges of the selected rectangle and the copied rectangle separately. The four letters t, r, b and l identify top, right, bottom and left. The rules at the bottom of styles.css draw only those edges. Escape clears the copy highlight.

### Building a comparison slide with the ribbon

1. Add a blank slide and paste a category column followed by two numeric columns into Data. Apply the sheet. Choose Insert → Chart twice. The first panel shows the first measure as columns and the second shows the next measure as a line.
2. In app.js, nextSlideFrame tries positions beside existing panels and floating objects. It tries smaller frames before accepting an overlap on a crowded slide. addInfoBlock binds the selected data column to the new frame.
3. Shift-click panels in order and use Arrange → Match size. The first panel supplies the dimensions. Alignment moves the frames while distribution equalizes the space between at least three.
4. Use Home → Copy style, select a different object and choose Paste style. The ribbon keeps appearance separate from content, data and placement. outlineWeight accounts for shapes with an implicit default stroke.
5. Insert → Chart type opens the selected panel. finishInfoChartEdit maps its data back to the original sheet. Explicit layout edits such as positioning a legend require the full chart frame. Simple chart type edits retain the shared heading.
6. Run node tests/template-flexibility.cjs after changing placement or default outlines. In Studio, resize the second chart, match both sizes, change its type, undo, then present and check for duplicate titles or legends.

### Moving a set of slide elements as one

Shift-click chart panels, text boxes, live values or shapes. In Arrange choose Group. Drag any member to move the set, pull a corner to resize proportionally, or turn the circular handle. Shift rotates in 15° increments and Alt bypasses snapping. Ungroup restores individual editing. The shortcuts are Ctrl or Command with G to group and Shift with the same keys to ungroup.

In app.js, setSlideGroup gives the selected elements a shared groupId. Each level stores the outer groupId and an ordered list of subgroups, up to 16 levels. Older single-level slides still work. measureGroup reads the geometry once per gesture. groupTransform maps each centre around one pivot and converts the result into the units used by its renderer. The preview moves SVG elements directly, then one update saves all the positions for a single Undo. infographics.js preserves the identifier when it normalizes a panel. The group frame only exists in Studio.


### Editing inside a group

Click a group to select it. Click again on the target to step into a child group or select that member. Alt-click (Option-click on Mac) goes straight to one member. Use its normal controls to edit it. Press Escape or use Arrange → Parent group to step up one level. Shift-click two whole groups and choose Group to nest them. Ungroup removes just the selected level.

In app.js, groupPath reads membership from the outermost level inward. exactGroup compares the selected keys with the complete set at each level. A drag transforms the selected level. Releasing without dragging goes one level deeper. Membership stays on each object, so opening the chart editor or changing a caption does not detach it. tests/template-flexibility.cjs checks the hierarchy and the panel normalization used during recovery.

### Clipboard, snapping and ribbon

To copy an entire slide, right-click its thumbnail and choose Copy slide. In the destination project, right-click a thumbnail and choose Paste slide after. Selecting a thumbnail also enables Ctrl or Command with C, V and D for copy, paste and duplicate. The clipboard holds the latest slide or object selection. A copied slide keeps its title and gets a separate history within the destination project.

In app.js, slideSnapshot takes a deep copy of one slide. It preserves nested group IDs, chart tables, overlays, motion order and element paths. It excludes the source deck, project name and collaboration identity. slideClipboardAction checks the destination again after storage responds and inserts through addProjectSlides. This prevents a delayed read from landing in another slide.

Home → Copy stores the selected objects for one hour. Open another slide, project or tab on the same site in the same browser profile and choose Home → Paste. Ctrl or Command with C, V or D works too. Duplicate creates a copy on the current slide and leaves the clipboard alone. Cell and text editing use the normal system clipboard.

In app.js, objectClipboard keeps one snapshot in IndexedDB. Paste reads the latest copy, even after a reload. Expired snapshots are discarded on timer or on the next read. Isolated tests use a separate database. If storage fails, copying still works within the current tab. This operation keeps the snapshot local to the browser.

copySlideObjects keeps complete nested branches. cloneBranch assigns new identifiers on each paste. clipboardTable collects the selected charts’ data. A blank slide adopts compatible columns as its worksheet. Charts with conflicting measures or different categories keep independent tables. Pasting onto a populated slide keeps its existing worksheet and attaches copied data to the incoming panels.

In app.js, copySlideObjects snapshots complete branches. cloneBranch uses one old-to-new ID map per paste so siblings stay together without joining the original group. A blank destination adopts the source worksheet. On a populated slide, copied charts keep a localTable edited through Chart type → Save and return to slide. infographics.js reads that table when rendering. One update records a paste for Undo.

alignmentTargets gathers stationary objects, other groups, margins and slide centres at pointer-down. snapAlignment searches within six screen pixels and draws guides. Hold Shift to bypass movement snapping. Group corner resizing chooses a single scale so text and charts keep their proportions.

The slideRibbon module builds the tabs, packRibbon puts the existing controls into labelled command groups, and gallery.css controls spacing. Chart → Calculations and Motion → Effects open temporary tools. Close them with the cross to restore the wider canvas.

## Slides, selection and tools

- Click a thumbnail to select a slide. Shift-click selects a range. Command-click or Ctrl-click toggles individual slides. Shift with Up or Down extends a range. Command or Ctrl with A selects the whole deck when a thumbnail has focus. Escape returns to the displayed slide.
- Copy and paste with Command or Ctrl with C and V, or right-click a thumbnail. Slides arrive after the last selected destination slide in their original deck order. Paste refuses the entire batch if it would exceed 30 slides. The local clipboard works for one hour across tabs of the same site and browser profile. Text and cell editing keep their native shortcuts.
- Drag thumbnails to an insertion line. In app.js, chooseThumbnail tracks the range anchor. reorderedSlides removes the chosen entries before computing the new insertion point. Keeping each entry intact preserves history and shared slide identity. Pasting creates new entries instead. The original internal IDs stay local to each slide to preserve groups, object references and animation order.
- Undo and Redo apply to edits on the current slide. Reorder slides by dragging them back. The navigation arrows above the canvas change the active slide.
- Home → Library saves a reusable slide or group on this browser. studio-library.js stores named snapshots, renders previews and inserts independent copies. When a group is pasted on a blank canvas it can carry its build timing. Existing slides keep their own timing.
- Arrange → Lock / unlock protects selected objects from accidental manual changes. studio-arrange.js treats a whole group as one unit for alignment and spacing. Locks are editing aids, not permissions. The underlying worksheet remains editable.
- Review → Find & replace searches slide text. Replacements can be undone per slide. Check layout flags possible boundary and text collisions using approximate geometry. Intentional overlaps can appear here too. See deck-review.js.
- Slide Show starts from the beginning or current slide. Hidden slides stay in the deck and exports but are skipped when presenting in Studio. Speaker notes are private to this browser profile. Only a random reference travels with the slide, never the note text. Clearing browser data removes the notes and local library.
- Alt or Option with / opens tool search. Ctrl+F1 collapses the ribbon. On Home, Templates and AI, / focuses the visible composer or search field. In template search, Enter focuses the first result and Escape clears the filters.
- Run node --run check for the full suite. tests/slides.cjs checks all 186 five-slide reorder combinations. tests/template-flexibility.cjs checks batch paste and data independence. The three new Studio modules each have a matching test file under tests/.

### Reusing layouts in a presentation

- Insert a saved comparison from Home → Library. Use the three-dot menu beside a library entry to rename or remove it. An inserted slide is independent of the library and the original.
- Review → Find & replace defaults to All slides. Choose This slide to edit repeated text on the current layout alone. The preview and replacement use the same scope. Clicking a result or pressing Enter in Find opens that slide. Worksheet values and live bindings stay intact. Locked matches are listed but protected.
- Arrange shows Lock or Unlock based on the selection. For several grouped cards, choose Space across slide horizontally and then Slide middle to keep group members together while evening out the gaps.
- The PowerPoint exporter sets the native hidden-slide flag for slides omitted from presentation mode. The PDF deliberately contains the complete deck. Hiding a slide does not protect its contents.
