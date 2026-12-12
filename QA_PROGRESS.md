# Quality audit checkpoint

Current GitHub Pages release: b414d8883db6296cb3e29f060bb9f95cb7b386a2. The scheduled five-pass batch began at03e384a461a8a39a253acd5f6faafebe3134e2cc; refresh recovery was published early as a data-loss fix.
Working-preview passes in the current scheduled batch: **4 of 5**. The next GitHub batch must include all changed client assets, helpers, server code, package scripts, asset versions, QA notes and tests, including point-comparison.cjs and chart-keyboard.cjs. The restricted Site is published after every pass.

## Verified current pass

- Added Data summary: finite count, missing count, mean, min, inclusive quartiles, median, max, sample standard deviation and downloadable CSV. Summary explicitly uses applied chart rows, excludes blanks, and documents the quartile method and n−1 denominator.
- Independent fixture [1,2,3,4,100,null]: n=5, missing=1, mean=22, Q1=2, median=3, Q3=4, sample SD=sqrt(1902.5). Helper tests include empty/singleton/constant series and extreme finite values.
- Browser path A: paste range, Apply, box plot, inspect summary, export summary CSV and project JSON. Outlier 100 displayed; quartiles match.
- Browser path B in duplicate tab: import exported project, switch to histogram. Same summary retained; bins have counts 4,0,1, totaling 5; missing value retained.
- Pending edit preserves applied summary. Apply changes mean to 23.8; Undo restores 22.
- Full editor summary visually checked at 928 CSS px; no horizontal page overflow. Project-round-trip tab has no console errors.
- Fixed preview server asset allowlist for new statistics helper.

Tested workflow ratings: correctness 8.5/10, usability 8/10, reuse 8.5/10. These scores cover the fixtures above, not every statistical chart or import format.

## Earlier verified passes

23 chart templates render without NaN/Infinity geometry, runtime errors or page overflow on tested desktop. Focus chart and Escape restoration verified locally and on production. Template navigation resets scroll. Heatmap/histogram/waterfall captions no longer overlap default legends. Home, Templates, Studio and Full editor navigation/layout checked.

## Outstanding coverage

Joined/compared datasets, aggregation denominators and missing data; normalized chart zero totals; financial invalid rows; animation/video export; broader keyboard/accessibility and narrow/mobile layout audits. Preserve original user feature requirements; do not declare the overall goal achieved from the current fixtures alone.

## Pass 2: dataset integrity and comparison layout

- Added Analysis details with operation, sources, exclusions and per-group source counts. Removes itself after manual data changes; Undo restores it. Saved JSON retains metadata.
- Fixed cancellation-sensitive totals with compensated summation. `count Sales` now counts nonblank values, including text; `count rows` counts all grouped rows.
- Browser duplicate paths: join sales to region lookup vs prejoined CSV; both yield North mean150 and South100 with n2 each. Seven source rows: join excludes one missing measure, one blank group, one unmatched key. Prejoined version excludes one missing measure and two blank groups.
- Browser comparison of two periods: North20 vs100 with n2 vs1; South missing vs100 with n0 vs2. Pooled North140/3 and South100, rather than averaging group means. Named count North3/South2; row count North3/South3.
- Worker regression tests cover duplicate lookup rejection, pooled means, missing groups and compensated sum [1e16,1,-1e16]=1.
- User-requested Compare two points moved below Data editor into independent grey panel (#111, matching editor), 12px gap. Browser verified layout order, background and no horizontal overflow. Display shortened decimals; downloaded CSV retains raw values and unrounded computed change/percentage.
- Screenshots reviewed; current workflow browser error logs empty.
- Tested output correctness8.5/10, transparency8.5/10, comparison layout8.5/10. Full objective remains active.

## Pass 3: invalid chart data and correction navigation

- Added Data checks listing chart-specific issues with direct cell buttons for financial prices, undefined/negative/partial percentage categories, bubble coordinates/sizes and negative composition/radar values. Reuses the price-validation helper for rendering and checking.
- Fixed draft-row targeting for duplicate category names by mapping rows in order rather than choosing the first matching category.
- Percentage chart fixture: zero0/0 and negative−2/5 omitted; incomplete10/blank flagged and rendered as known-value100%; valid10/30 renders25%/75%. Chart caption explicitly identifies omissions/incomplete data. No NaN/Infinity geometry.
- Browser corrections update checks during pending edits; Apply clears them; Undo restores prior issues. Caption clear of default legends with measured gap greater than8px.
- Financial duplicate-tab workflow: high below open/close (C2), duplicate Mon label with invalid low(D3), missing close(E4). Correct cell jumps verified, only2 of5 valid candles rendered, repairs restored5 of5 and cleared checks.
- Visual review of issue buttons, editor and separate grey comparison card. Browser error logs empty in both tabs.
- Regression tests in tests/data-quality.cjs cover percentage, price, bubble and negative composition validation. Include this file in the next GitHub checkpoint.
- Tested handling8.5/10; correction usability8/10. Broader all-zero composition, animation/video, keyboard/accessibility and narrow/mobile audits remain open.

## Pass 4: animation and export

- Added video export progress, Cancel export/Escape cancellation, and a playable post-export preview. Cancelling releases recorder/tracks and clears preview URLs; Close releases preview media/URL.
- Duplicate-browser workflow: customize revenue reveal to2 seconds, keyframe25% time/75% effect; measured clip width615 of820 at25%. Export animated SVG, editable JSON and video. Reopen JSON in another tab; effect/duration/keyframe restored.
- Actual MP4 playback verified in app:820x480, readyState4, duration2.046733s, no media error; first frame empty plot, final frame complete Actual/Plan lines. Preview does not autoplay.
- Cancelled5-second exports by click and Escape; dialog closed, cancellation message shown, export re-enabled. Immediate fade retry exported valid820x480 clip of0.568033s.
- Stagger timing preview tested; static PNG exported at1640x960. Animated SVG XML parses, has2s custom timing and reduced-motion CSS. Both workflow console error logs empty.
- Current browser prefers-reduced-motion=false. Source handling reviewed; OS-level reduced-motion runtime remains unverified.
- Tested animation output8.5/10; export usability8.5/10. Broader keyboard, accessibility, narrow/mobile and cross-browser final release checks remain.

## Pass 5 and user-directed editing improvements

- Rebuilt animation around selected elements: independent bars rising from baseline, individual line series drawing from their first point, per-element rise/draw/fade effects, include/static checkboxes, reordering, per-element duration, automatic/together sequencing, click/Space advancement, restart/exit and inline presentation view. Advanced keyframe timing collapsed by default.
- Duplicate browser tests: reordered South Current first, North Current fade second, North Previous static. First South bar grew independently from its baseline; Space advanced next. Line sequence at25% showed first line exactly half drawn and second line zero-width; first completed separately. Saved JSON restored custom order, effect and exclusions.
- Separate generated-page navigation was blocked by browser-use policy; no alternate navigation attempted. Implemented and tested an inline presentation dialog instead. Downloaded click-through HTML script parses; standalone HTML browser playback remains unverified.
- Animated SVG and video support element plans. Selected2 bars exported as1-second sequence; playable MP4 metadata820x480,1.039667s, readyState4, no media error. SVG contains2 rising-bar animations with second delay0.5s.
- Actual native drags verified category South moves all bars/data rows, and individual South Current33 detaches into its own category/legend with South Previous29 retained.
- Improved dragging with cursor-following ghost, valid empty-slot targeting and300ms settling transitions. Native drag back into South restored original4 categories and2 legends; extra legend removed; values unchanged. Undo independently restores merge and detach states. Models preserve point styling, legend geometry, bases, annotations and element-animation metadata.
- Compact title/legend/note/axis/grid/mark menus: text plus small swatch, position/width and numeric pairs, Apply/Remove one row. Remove red border/text, matching Apply dimensions (measured128x36px both with equal tops). Related overlay dimensions use compact fields.
- Data summary above Compare two points inside one grey panel; data-summary headers/cells centered both directions. Shared parent/background and visual layout verified.
- Removed Select folder button; Select files and drag/drop retained. Updated home copy. Standardized input/import and output/export/copy/download action styles.
- Undo moved beside Focus chart; separate full-editor Undo shown only in full-data view. Browser applied43 then Undo restored42 in full editor.
- Transparent background option for PNG/SVG/animated SVG/copy PNG only; editor unchanged, HTML/video opaque. Actual PNG1640x960 hasRGBA alpha0 at corner; SVG has no background rectangle.
- Plain Close buttons replaced by accessible header cross buttons across dialogs/chat. Export and New project cross dismissal tested. Apply/Cancel stay where they have distinct meanings.
- Current workflow browser error log empty. All5 regression suites and syntax checks pass.
- Tested element animation8.5/10, drag/editability8.5/10, popup consistency8.5/10, export8.5/10. General accessibility, narrow/mobile, all-zero composition and OS reduced-motion runtime coverage remain open; do not infer overall completion from this checkpoint.

Publish this batch to GitHub Pages, then reset the local batch counter for the next pass. Include category-layout.js, motion-build.js and their tests in addition to all previously listed files.

### Snap target refinement before closing the release batch

Replaced ambiguous full-height return lines with actual bar-slot outlines. Hovered slots fill, insertion gaps are labelled Before/After, original slots are labelled Original position, and detached-origin slots are labelled Return to the source category. A near-original drag now settles back without creating a category. Browser native gesture verified unchanged4 categories/2 legends, no leftover ghost/target/guide nodes and no runtime errors. Earlier native detach/merge roundtrip and metadata regression tests remain passing.

## Publication confirmed

Five-pass batch and snap-target refinement deployed successfully to GitHub Pages on1 December2026. Main head0315ee82cb4a0af61e41804cf7c144a332d1e355; workflow46578659548 completed successfully. Live browser loaded app.js?v=c79ab7b1bc37 with element builds, Undo immediately before Focus chart, shared summary/comparison panel, no Select folder, no horizontal overflow at1337px and no console errors. Earlier live transparency/cross controls also verified. This local bookkeeping resets the next batch counter to0; this final bookkeeping paragraph is not yet pushed.

## Home, Templates, and overlay gallery refresh

- Home now shows illustrative bar-reorder, staggered element-build, and transparent PNG/SVG demos. Offscreen and background-tab playback pauses; reduced motion respected; global pause/resume control.
- Templates has new typography, quieter reference-image import, and existing 23 editable templates. Browser search radar returns two results. No horizontal overflow at 1324px.
- Removed visible Draw on chart action. Overlays now opens a grouped, named icon gallery in a modal; selecting Rectangle closes gallery and arms direct placement. Existing editing/resize handlers retained.
- Browser inspected Home, Templates and gallery. JavaScript syntax passed. Public GitHub release remains baseline pending scheduled batch.

## Full-width Studio toolbar refinement

- Consolidated the stacked headers into one full-width toolbar: home, editable project name, insert actions, floating View controls, New chart and Export.
- Datasets/Inspector are unboxed panel captions beneath the toolbar. Contextual selection tools span workspace width.
- View is a new floating control surface for focus, Undo, background and zoom; theoretical usability 8.5/10. Browser verified Focus/Restore and full editor navigation. Full editor retains Undo and project/export controls.
- Browser measured full-width toolbar and equal panel top edges; no page overflow at 1324px. Visually reviewed cleaner header and View popover.
- Iteration ratings (tested desktop layout only): hierarchy 8.5, alignment 9, tool discoverability 8, space efficiency 9, editability 9. Overall complex workflow audit remains incomplete.

## Searchable shapes and keyboard navigation

- Added shape-name/category search to the 109-shape gallery (theoretical utility 8.5/10), visible match counts and useful empty state. Reopening resets search and focuses the search input.
- Arrow keys navigate visible shape choices spatially; Home/End jump to first/last. Hidden cards and empty categories are excluded.
- Browser path A: Templates search column finds4 templates; Studio gallery search arrow finds17 shapes; Right from Arrow focuses Double arrow. No-match search gives empty state; reopening restores109.
- Duplicate path B: category query lines connectors finds7 choices in Lines and connectors. Native Escape clears search first, second Escape closes dialog and restores focus to Overlays. No user chart data changed.
- Syntax check passed. Tested ratings: discovery8.5/10, keyboard usability8.5/10, clarity9/10, task speed9/10. Complex animation/output audit remains outstanding. Working preview updated; GitHub batch at3/5.

## Floating overlay editor and Final Cut-inspired toolbar

- Replaced bottom overlay editing with a compact floating menu: line thickness, solid/dashed/dotted, colour, length/width/height, XY and angle; text has editable content/font/size/highlight. Apply/Remove equal widths128px verified. Right-click and keyboard context routes supported.
- Arrow6px dashed gold rendered stroke-width6/stroke-dasharray18 12; text24px yellow highlight verified. Closing/applying keeps bottom tools hidden.
- Two-level Studio chrome: sticky44px Chartform brand bar above compact project toolbar. Grouped insert actions, centered project title, View and panel switches, Export. Apple workspace guide consulted for browser/viewer/inspector controls.
- Panel switch feature theoretical8.5/10; measured chart expands726→1006→1286px while hiding panels, with no page overflow. Header tops0/44 verified.
- Isolated preview4180 workflow: column template,8bar builds, excluded North Previous leaves7steps, reordered South Current earlier, click presentation advances0/7→1/7; native arrow draw, category keyboard reorder South before North retains overlay. Geometry/motion tests pass.
- JSON export download observation timed out and reset CUA; did not establish file save or SVG export in this pass. Export/reimport workflow remains incomplete.
- Ratings for tested scope: toolbar hierarchy8.5, panel flexibility9, floating formatting9, animation controls8.5; export/reuse not rated without complete evidence. Public GitHub batch remains4/5.

## Fifth pass: reuse and release validation

- Project rename now commits explicitly on Enter and blur; Escape cancels the edit. Browser verified renamed project survives reload.
- Added overlay opacity in floating editor (theoretical utility8.5/10). Arrow60% rendered group opacity0.6; applies to static/export markup as well.
- Duplicate tab preserves renamed project, categories South/North/East/West, two overlays including dashed6px arrow and highlighted24px text, and7step10.5second build with North Previous static. No console errors.
- Home has3 illustrative demos and no horizontal page overflow at tested desktop. All5 regression suites passed.
- Tested ratings: calculation/metadata integrity9, editing/reuse9, floating formatting9, desktop layout8.5, animation workflow8.5. Broader accessibility/mobile and exported-file reimport remain unverified; goal stays active.
- Five-pass batch ready for GitHub publication; confirm deployment before resetting counter.

## Five-pass publication confirmed

GitHub main2ed45087e4c918b9600a7a77876e37c616162370 deployed successfully; Actions46581432764 completed success. Public browser observed app.js?v=8ade176adbfd, refreshed Home, radar search2 templates, arrow search17 shapes, new Chartform toolbar, no horizontal overflow and no console errors. Public preview retained. Reset local counter0/5; this confirmation is local bookkeeping after publication.

## Cofounder edits

- Explicit Home navigation in Templates and Studio. Dedicated Chartform AI conversation and adjacent chart, with existing sample creation and follow-up edits browser-tested. Open-ended AI connection is explicitly pending secure key setup and protected server hosting. Key creation authorized; secure picker opened, not yet completed.
- More chart-specific blue-grey workspace treatment, quieter typography, no periods in display headings. Email screenshot5 inspected: replaced oversized Less menu hunting block with compact Arrange/animate/export introduction; reduced excess row gaps.
- Accessible hover/focus Open Studio preview, Escape dismissal, hides on navigation/scroll. Focus preview visibly tested.
- Fixed column→bar alias in story buttons. Try column opens bar chart; Build animated opens per-element click build and Motion Inspector.
- Explicit Save/Open browser-project library. Browser verified save title+name, reset on Home, then load saved snapshot. Actual rectangle drawing1 overlay→Home→reopen0 overlays, default title.
- Server AI route implemented with credential kept server-side, structured output validation, origin/body/rate limits. Mock tests pass; missing-key browser response is honest and does not change chart. No live model inference verified.
- Export preview/direct native file links from earlier unfinished pass included. File export/reimport remains unverified.
- All calculation/quality/motion/category suites and AI mock boundary tests pass. Tested UX/navigation8.5, save/reset9, example correctness9. AI completeness remains below target pending secure setup/hosting; overall goal not complete.

## Cofounder release verified

Main5bc925d0d0760a44146e7e2239ab05c54b078a20, Pages run46635261278 completed success. Public browser verified explicit Templates Home link, column example bar type, animated example build/click setup, Chartform AI supplied values plus follow-up refinement, visible pending-connection notice, no overflow or console errors. Public preview retained on Home. Open-ended model integration is pending secure picker completion and protected server deployment; do not mark all8 edits fully complete.

## Secure API setup

User selected ChartForm key for their organization/project with seven-day expiry and approved the ignored local .env.local destination. Key created/encrypted/written without plaintext output. Actual API request reached OpenAI but failed429; safe diagnostic returned code credit_balance_exhausted/type insufficient_quota. Do not describe live inference as verified. Added distinct credit-exhaustion vs transient rate messages; mock regression passed. Live AI is blocked on API organization credits and still needs protected hosting for the public Pages frontend. No key rotation or retries pending.

## Funded AI connection and cofounder recheck

- Funded real API request succeeded. Visible preview4181 serves server-side AI with ignored credentials; no client key. Real natural-language generation/refinement tested: North42/South33/East54/West39, horizontal sky-blue bars→orange vertical columns, new title, grid removed, values unchanged.
- Caught provider colour names (skyblue/white) violating six-digit hex validation; tightened structured output schema and instructions, added regression assertion.
- Private hosted workspace deployed successfully at https://chartform-studio.shandilya-pragalbh.chatgpt.site/ (deployment appgdep_6b0eb3fbf0488191ba8f8328b77e5a8d, source0d015ac46673dfbf9e2bd791b23f5b7f94a82777). Hosting secret configured, client assets separate. Signed in and repeated create/refine/Studio handoff, exact values preserved, no console errors or overflow.
- User explicitly confirmed cofounder email; viewer access granted to nihar302002@gmail.com while preserving custom/private audience. No public AI-credit access.
- Rewrote verbose display descriptions and hints; zero trailing full stops in static text nodes, preserving numeric/file punctuation and longer conversational messages. Public AI navigation now points to protected workspace.
- Preview visible at1710x960 requested desktop dimensions. Tested ratings: AI workflow9/10, navigation9/10, save/reset9/10, visual consistency8.5/10. Full export/reimport and broader accessibility audits remain open.

### Final eight-edit audit

Rechecked explicit Home from Templates, focus Studio preview, working column example, animated click-build example, fresh chart after Home, saved rectangle restoration (1→fresh0→load1), and live hosted AI create/refine. Removed remaining Compare/Track/Explore display periods and shortened static hints; HTML text audit now finds only decimal durations and Excel QUARTILE.INC. Model values remain42/33/54/39 after natural-language refinement. Cofounder confirmed by user and native access result reports viewer plus owner, external visitor count1. No public access expansion.

## Internet-backed Chartform AI

- Enabled Responses web_search with a four-call ceiling, actual retrieved-source matching, and per-category citation coverage. Missing/forged/unsafe sources produce a clarification instead of an unsupported chart.
- Added explicit categoryLabel/series headers and numeric record schema; switched research model to gpt-5.4-mini after the older model rounded population counts. Exact people units now tested.
- Actual API and visible browser test: 2020 Census CA39538223/TX29145505/FL21538187/NY20201249, compared with official Census Table2. No user-entered figures needed. Source link visible in AI and Studio; formatting to horizontal with grid off preserves all values and citations.
- Vague Plot unemployment asks geography, period and rate-vs-count; no chart plotted and no fabricated default. Older World Bank shortcut no longer invents a default12year period.
- Sources persist in project data and exported HTML; manual data changes mark citations as references to edited data. Source links use safe DOM construction and protocol checks.
- Mock tests cover retrieved-URL matching, category coverage, unsafe/fabricated citations, typed row conversion and existing boundary tests. Tested web accuracy9/10 on Census fixture, clarification9/10, editability9/10; not a guarantee for arbitrary web datasets.
- Next active request: consistent direct manipulation for all23 chart types; audit semantics and test every family before claiming completion.


## Chart mark dragging pass — 1 December 2026

- Added mark gestures for categorical charts, angular slice/radar ordering, manual treemap ordering, numeric scatter/bubble coordinates, financial session translation, histogram rebinning and box-distribution column ordering. Existing grouped-bar detach/return gestures retained.
- Pointer cancellation and Escape discard a gesture; commits use existing Undo. Pending spreadsheet edits block gestures. Ghost previews, subtle target highlights, reduced-motion-aware transitions and chart-specific guidance added.
- Browser verified line, step, area, stacked, normalized, waterfall, heatmap, funnel and radar row moves. Pie/donut angular moves and treemap moves update sheet order. Lollipop hit testing found overlapping stems; stems now carry their own row/series identity, retest passed.
- Browser verified histogram 3→7 bins, raw observations unchanged; box column order Actual/Plan→Plan/Actual with values following headers. Helper tests verify metadata, colors, citations and reversible ordering.
- Valid OHLC fixture: financial vertical movement translated all four prices equally; moving back restored [10,15,8,12]. Bubble moved X/Y while retaining size8; scatter moved X/Y while retaining the other series.
- Remaining audit: exhaustive keyboard equivalents for new marks; touch and mobile gesture ergonomics; animation/video-export interactions. Broader quality audit is still active.


## Comparison rates pass — 1 December 2026

Publication batch: **1/5** since GitHub03e384a461a8a39a253acd5f6faafebe3134e2cc; publish this pass to the restricted Site, defer the next GitHub batch until pass5.

- New feature (theoretical utility8.5): explicit numeric/percentage/fractional-rate comparison units. 20→25 percentages and .20→.25 fractional rates both display20→25%, +5pp, +25% relative change. Never guesses rate units from magnitude.
- Table and CSV share a finite-number comparison helper. Zero/negative bases leave relative change unavailable; missing observations stay unavailable; overflow of absolute change does not unnecessarily suppress a finite relative change.
- Two duplicate-tab workflows: Studio TSV paste vs Full editor TSV paste, equivalent inputs in different units. Identical visible results, including zero base. Separate downloaded CSVs inspected. Fractional export initially showed floating-point residue; fixed by calculating in display units. Final actual downloaded file contains Conversion20,25,5,25 and Control0,10,10,blank.
- Selected endpoints and unit scale persist in saved projects; saved→Home reset→Open restored Before/After and fractional-rate mode. Reordering categories remaps comparison indexes; helper regression verifies this.
- Pending draft comparisons explicitly identify unapplied data. Desktop comparison visually inspected at728 and1187 CSSpx; centered numbers, legible headers, no horizontal page overflow in tested layout. Named select controls keyboard reachable. No console errors on saved-project workflow.
- Ratings for tested workflow: calculation integrity9, export output9, reuse9, flexibility9, editing speed8.5, visual layout8.5. Overall tested output9/10. This is not a rating for every website feature. Touch, full accessibility, animation/video export, and broader import edge cases remain open.

Publication confirmed: Site deployment appgdep_6b0f087f8b688191a085b33f5c89378b succeeded, source d01626d1a296f021731e95cafe816d1c4f6df4c9. Live UI repeated20→25 percentages: +5pp/+25%, zero-base relative unavailable, no console errors. Additional browser check: changing the saved endpoint then Undo restores Before/After and the original comparison. Current batch1/5, next GitHub batch at5/5.


## Keyboard and AI animation pass — 1 December 2026

Publication batch **2/5** since GitHub03e384a461a8a39a253acd5f6faafebe3134e2cc.

- New feature (theoretical value9): keyboard data-mark navigation and editing, one roving tab stop per chart. Arrows explore, Alt+horizontal reorders categories/distributions or adjusts numeric X, Alt+vertical adjusts values, Shift increases numeric step to10. Histogram edits bin count without altering observations; financial edits translate all four prices together. Existing bar separation semantics retained with focus restoration.
- Preserves point colors, marker notes and animation settings on numeric edits. Pure tests cover missing values, numeric overflow, nonnegative composition, XY/size, financial ranges and source immutability. Pending spreadsheet draft edits block mark changes.
- All23 chart types rendered from a valid shared four-row fixture and exposed exactly one mark tab stop. Lollipop stems/points deduplicated; box outliers do not add distribution tab stops. Browser tested line24→25, row reorder, financial[10,15,8,12]→[11,16,9,13], box column reorder, histogram2→3bins, bar detach with focus point:2:0 retained. No console errors in these checks.
- Two routes: AI natural-language supplied values vs project JSON import. Both produced North20/South25/East30/West15, four build elements. AI initially silently missed advance-on-click; added supported/validated playback, sequence and duration fields to its schema and instructions. Repeated real API/UI test returned click playback and0.5 seconds per element.
- Imported project keyboard Space moved presentation0/4→1/4. Actual MP4 downloaded, browser decoded820×480, duration2.064233sec, no media error. Native video controls sought1.031304sec (two bars complete, third starting) and end (all four correct heights). No external decoder installed; visual video review used the website's own preview.
- Tested ratings: data integrity9, output/video9, AI animation request fidelity9 after fix, editability9, keyboard workflow8.5, desktop presentation8.5. These scores cover this workflow; touch, screen-reader testing with assistive software, video cancellation/other codecs and large datasets remain open.

Publication confirmed: deployment appgdep_6b0f0a97f0bc81918266dbefc74d8792 succeeded, source67d0af743f63f32d9e77948247ea0c2cf8055400. Production AI generated exact20/25/30/15, click playback,0.5sec duration. Production keyboard changed North20→21→20 with no console errors and retained the animation controls. Batch remains2/5.


## Large datasets and refresh recovery — pass3, 1 December 2026

- New guided Create chart action in each dataset menu: explicit table or all tables, grouping, sum/average/count/min/max, top groups, chart type, pooling or side-by-side comparison. No command syntax needed. Theoretical utility9.
- Table selection is enforced in the worker; unknown/empty references reject and duplicate references contribute once. Explicit row-count mode distinguishes a real column named Rows. Missing-data rules appear in the form. Added worker content hashes to the release version script.
- Two live duplicate-tab workflows: guided average with80,000-row CSV plus4,000-row control loaded, vs assistant command with only80,000-row source. Exact outputs matched an independent Python calculation: East50.994923857868024, North48.99695416010965, South49.99005076142132, West51.99979695431472. Used78,799 rows, excluded821 unusable amounts and380 blank regions. Guided query-to-chart measured293ms in this test, excluding upload and setup.
- Explicit pooling used82,799/84,000 rows and correct weighted means. Side-by-side retained original large-file means and separate10,000 control values. Row-count mode produced1000 per region for the4,000-row control. Dialog visually inspected; duplicate cross corrected, single close, aligned fields and no console errors.
- User requested refresh check: confirmed old code reset unsaved chart to sample and discarded uploads. User then explicitly required preservation. Removed fresh-start-on-refresh and draft deletion. Working snapshot now tab-scoped: full chart state, annotations, Undo, baseline, chat, unsaved spreadsheet draft, pending prompt text and workspace controls. Raw uploaded files persist in browser IndexedDB and rehydrate into the worker.
- Actual reload retained title Refresh recovery audit, unapplied B2=52, chat conversation, Motion Inspector, click playback and0.5-second timing. Discard draft correctly restored applied50.994923857868024. Annotation Refresh note audit survived another reload. Reopened restored80,000-row table (actual rows visible), reran scoped average after refresh with exact values/counts, and Undo button restored the annotated comparison chart. Both source files restored (84,000 rows).
- Also fixed a related AI reuse bug: identical returned rows now reuse existing row/header identities, preserving annotations and analysis metadata rather than treating a summary or formatting reply as new data.
- Recovery unit checks cover snapshots, draft/history/Undo/UI, corruption and storage failures; source scope regression includes80,000-row fixture. In-progress uploads or actual recovery-storage failures surface a warning rather than silently claiming backup.
- Tested ratings: aggregation correctness9, source scope9, refresh recovery9, output/reuse9, guided workflow/layout8.5. Broader limits, Excel restore across unavailable CDN, storage quota recovery and touch/assistive-software testing remain open. Goal stays active.
- Publish this data-loss fix to both live Sites and GitHub Pages ahead of the normal fifth-pass batch, as the user's refresh request applies to both links. Normal batch tracking remains pass3/5.


### Refresh release verification

- GitHub hotfix add24e3e9d13b5fbefbc783135e5f86c57acdce0 and compatibility correction b414d8883db6296cb3e29f060bb9f95cb7b386a2 published; latest Pages run46714032520 completed success.
- Initial hosted check found mixed cached HTML/new JS omitted the recovery script. Added a generated main-script fallback so older cached HTML can initialize recovery without the new script tag. Unit-tested the missing-script path.
- Final Site deployment appgdep_6b0f108f41108191a5a079ba2b2c26e9 succeeded, source c7cf3bb2d747d5f3c753161bc67fe8d2223eafc4, archive /tmp/chartform-studio-recovery-compatible.tar.gz.
- Independent production tabs on protected Site and GitHub Pages: changed title, left B2=77 unapplied, uploaded4,000-row CSV, refreshed. Each retained its title and draft and restored the uploaded file. Then opened the ordinary canonical URLs without release queries; titles/files remained and both tabs had no console errors. Temporary QA tabs closed; local recovered workspace retained.
- User's refresh-loss request is complete for the tested working-state/file flows. Overall broad quality goal remains active; current scheduled batch3/5.


## Independent workspaces and project versions — pass4

- Reproduced a cross-tab bug: A pending B2=91 leaked into B on refresh when B explicitly had no pending draft. Existing null draft/baseline fields now override legacy shared storage instead of falling back to another tab. Regression: A=92, B=24 after independent reloads.
- New feature (theoretical value9): previous project saves. Saving an existing name retains latest plus four prior changed snapshots; unchanged saves do not add duplicates. Library exposes collapsed Previous saves, titles/timestamps/type/row counts. Opening a prior save leaves latest intact. Restoring a saved chart preserves an Undo route to the preceding chart. Full20-project library now rejects a new name rather than silently dropping the oldest record.
- Apply/discard is required before saving/opening named projects when spreadsheet edits are pending; tested blocked Save after B2=33, with the draft retained. This prevents a named save from silently omitting visible unapplied data.
- Browser task: saved First approved chart, Second chart revision, then Third animated revision (columns, note, click build,0.5sec). Opened first and then latest; first had no later annotation, latest restored note and animation. Reload retained latest. Portable JSON downloaded and imported into the second workspace; same title/note/click/.5 timing restored, no console errors.
- Actual JSON file inspected: note Version three note, source values unchanged, series totals322/313. Pure tests verify four-version retention, duplicate avoidance, immutability and library capacity behavior. Recovery API bundle upgrades older cached helper objects, avoiding an undefined-method update failure.
- Visual library review: aligned version cards, collapsed history, readable timestamps and a scrollable bounded dialog.
- Tested ratings: cross-tab isolation9, version/data fidelity9, reuse9, output9, library layout8.5. Broader concurrent-save races, quota UX, mobile/touch and remaining data/animation edge cases are still open. Publish Site this pass; next scheduled GitHub batch at5/5.

Pass4 publication confirmed: Site deployment appgdep_6b0f1332ea908191bdc13756fa0c0f5e succeeded; source e447ad7db936be7788774d906f57396f1a2a903d, archive /tmp/chartform-project-history.tar.gz. Production test created two saves, opened the earlier chart, then verified separate same-origin tabs retain86 vs24 after reload with no console errors. Scheduled batch4/5; GitHub remains b414d8883db6296cb3e29f060bb9f95cb7b386a2 until pass5.


## Excel fidelity and resilient imports — pass5

- New feature (theoretical value9): warnings for Excel formulas without available saved results. Missing results remain blank and excluded from numeric aggregates; no invented zeros. The Excel reader is now bundled locally with its license rather than fetched from an external CDN at import time.
- Normalized calendar dates and date-times, including 1904 workbooks; preserved raw numeric currency, percentage and duration values. Added a real independently generated OOXML workbook regression and equivalent CSV comparison. Full check suite passes; Excel tests also passed UTC, Asia/Kolkata and America/Los_Angeles.
- Browser evidence: uploaded two-sheet workbook, saw missing-result warning, generated Jan100/Feb200/Mar300 with April excluded. Refresh retained that chart and restored both source sheets. Re-querying Forecast after refresh produced120/220/330; independent CSV tab produced100/200/300 for the same dates. No Excel tab console errors.
- Cached HTML compatibility: chart builder creates its import-notice paragraph if absent in an older document.
- Tested ratings: import/data fidelity9, source isolation9, refresh recovery9, usability8.5, output9. Remaining broad audits include quota/concurrent-save UX, mobile/touch/accessibility, and additional animation/export edge cases. Goal remains active.
- Fifth-pass release includes pass4 project history and cross-tab fixes in the scheduled GitHub update. Production verification is separate from the successful local browser checks above.

Pass5 release evidence: GitHub commit1158c4fc91d15c27d120a8159bec1f78b4546b59; Pages run46807226626 completed success. Production browser uploaded workbook, confirmed warning, chart dates100/200/300, refreshed and retained values with both uploaded sheets restored, no console errors. Scheduled five-pass public batch complete. Protected source4698ecc661ba4898e58d3cf278fa928ab1580b27 saved as version11 (appgprj_6b0bce58cf008191aae72666be039650~appgver_59962bc95e648191997dcc5e7e22325e), archive /tmp/chartform-excel-fidelity-pass5.tar.gz. Protected publication follows; no deployment status polling.

## AI chart interaction and export layout — pass6 (public batch1/5)

- Last turn made concrete progress: shared fonts/palette, home-to-AI routing, hover readouts, clearer explanations, and published source3fcdbdb5506ff260466cfe1ccc4dd8350b20750f. Public baseline9b818a18d483589a8d6c92beb69c64f66ea68769.
- Current browser task: create the same eight-point line chart by home prompt and independent Studio spreadsheet editing in separate tabs. Both produced Jan10, Feb30, Mar20, Apr40, May35, Jun50, Jul45, Aug60 exactly. No console errors in either tab.
- Added roving keyboard focus to AI chart marks: arrow keys inspect values, Home/End jump, Escape dismisses. Browser verified Feb30 and Aug60 readouts; refresh retained all eight plotted values. Screen-reader/touch validation remains open.
- Studio route configured per-element line drawing and advance-on-click, opened preview and exported transparent SVG. Parsed downloaded SVG confirmed all eight mark titles and no background rectangle. Full animation timing/codec/browser matrix is not established by this check.
- User-directed export polish: equal-height centered actions in side-by-side rows; Images/Playback three columns and Data two columns, smaller viewports wrap. Desktop geometry confirms matching row Y/heights and centered alignment; mobile retest pending.
- Evidence-based ratings for this task: numerical fidelity9/10, route flexibility9/10, keyboard value exploration9/10, refresh/reuse9/10, export layout8.5/10, animation configuration8/10. Broader all-aspects target remains unproven; next gaps include responsive export checks, screen-reader behavior, AI clarification context, video edge cases and concurrent-save UX.

## Responsive exports — pass7 (public batch2/5)

- Previous goal pass was progress: keyboard mark exploration and export alignment published in protected version73, source4b331ac5e53e8a72eccda86ac0d4ece6f676ffe0.
- At an actual386×835 viewport, Studio and export dialog had no horizontal overflow (dialog352px client/scroll widths equal). AI chart overlay opened and showed its close button, data table and download action. This is CSS viewport testing, not real-device touch/keyboard validation.
- Independent narrow and desktop AI tasks created North15/South28. Downloaded CSV files were byte-for-byte identical, including headers and values. Desktop width1267 and body1267.
- Found insert icons wrapping inside the compact Studio toolbar. Fixed the group to remain one row and hid only the View text label while retaining its accessible name. Verified at390px inside an isolated frame: New, three insert tools, View and Export now fit on one row.
- Balanced three-action export groups at381–520px by spanning the final action across the row. CSS reviewed; final rendered-dialog recheck remains pending because browser automation could observe but no longer activate controls in the fixed-width iframe. Initial pre-adjustment narrow export dialog was visually inspected and usable.
- Ratings scoped to evidence: data consistency9/10, narrow toolbar8.5/10, narrow export layout8/10, AI narrow chart viewing8/10. Real mobile input, final narrow-row rendering, and broader accessibility remain open. Goal active; public GitHub scheduled on fifth pass of batch, latest baseline9b818a18d483589a8d6c92beb69c64f66ea68769.

## AI clarification and source scope — pass8 (public batch3/5)

- Previous pass was progress: narrow toolbar/export refinements published as protected version74, sourcea9895736a5070162365e0365476afa75f343cafb.
- Replaced the eight-message server/client history window with bounded24-message context (18,000 text-character budget), retaining a user request anchor and latest answers. Rejects invalid roles and trims long messages. Regression checks include10-turn clarification chains, latest answers and bounded context.
- Two separate browser research tasks: a complete Canada annual unemployment request versus a multi-turn definition/period clarification. The latter remembered Canada, unemployment rate, percent of labour force, age15+, all sexes, and then asked only for the missing period.
- Found a critical mismatch in the complete request: the deterministic World Bank shortcut ignored the explicit Statistics Canada publisher and returned World Bank9.657/7.527/5.279/5.415. Restricted the shortcut to explicit World Bank requests with compatible annual scope. Other publishers, non-annual data, demographic/registration scope and explicit exclusions now go to source-aware research. Local supplied values retain the fast path. Regression covers these source/frequency cases and is in npm check.
- Updated model instructions to reconcile prior answers, honor corrections and requested publishers, avoid silent alternative series and use plain sentences. Actual retests in both conversation routes declined to plot unverified Statistics Canada rows; neither substituted World Bank. This proves the observed substitution path is fixed, not universal publisher fidelity.
- Ratings: clarification continuity8.5/10, observed source fidelity9/10, research completion5/10, evidence honesty9/10. Statistical retrieval from interactive official tables remains below target; both routes lacked a verified complete four-year output. No claim that all site aspects meet8. Goal active.
- Full automated suite passes, including new source-routing and context tests. Public GitHub remains on scheduled fifth-pass batching.

## Official annual-series retrieval — pass9 (public batch4/5)

- Previous pass was progress: bounded conversation context and source-preserving routing published as protected version75, sourced59915a489dbc0af64ea2c6998696976edcf9e8e.
- Used Statistics Canada's official WDS documentation and table14-10-0327-01. Added a server-side lookup for a deliberately scoped request: Canada annual unemployment rate, total gender, age15+. It selects member IDs by metadata names, verifies table frequency/dimensions/coordinate and retrieves observations from the official service. No numbers are hardcoded.
- Conservative request recognition refuses unknown scope words, other ages/genders/geographies, monthly data, negation, images and conflicting dates, leaving general research to handle those requests. Fixed official endpoint and redirect rejection avoid arbitrary URL fetching. Nonpublishable or flagged points become gaps; duplicates and no usable observations reject. Unit checks exercise these cases.
- Actual official metadata selected coordinate1.8.1.1.0.0.0.0.0.0 and vector1063541804. Independently inspected WDS output yielded2020=9.7,2021=7.5,2022=5.3,2023=5.4. Direct connector fetch took1036ms in this environment; excludes conversation/model/UI/export time.
- Two independent browser tasks: complete request from home and vague AI request followed by definition/period clarification. Both produced exactly those four values, percent units and official table/vector source. Clarified route retained values after reload with no console errors.
- Added data labels and an editable Annual average text overlay through chat. Downloaded editable JSON contains exact rows, labels=true, overlay text and original StatCan source link. General AI output and source context remain editable in Studio.
- Ratings for this task: numerical fidelity9/10, requested source9/10, retrieval completion9/10, editability/reuse9/10. General official-source coverage remains unverified and below target from prior pass; this scoped connector is not a claim of universal research reliability. Wider mobile/screen-reader/video/save-concurrency audits remain open. Goal active.
- Full automated checks pass including metadata drift, missing/flagged points, duplicates, invalid scope and range. GitHub scheduled on next (fifth) pass of batch.

## Interactive infographic workspace — pass10 (public batch5/5)

- Previous work was progress: public financial infographic research, native document blocks, seven layouts, live AI composition and word cloud editing. The audit goal was paused during the requested revamp and is now active again. No claim that every site aspect has reached the goal threshold.
- Added native text, linked metric cards, chart panels, reconciled financial Sankey flows, timelines, photos, shapes and weighted word clouds. Block dragging, resizing, multiselect/shared formatting, nine-position alignment, stacking, Undo, saved JSON and refresh recovery use the same Studio state. Chart panels open the existing chart editor and return edits as one document change; a browser refresh during panel editing retained the edit and return path.
- Manual Studio route and independent AI route tested in separate tabs. Manual word-cloud template rendered all12 supplied words. Right-click edited a label and weight, changed a word colour and angle, and dragging moved one word by25px/10px without moving the block. Reload retained styling/movement; a later weight edit to100 persisted in B2. Double-click properties now opens after a pointer-level double-tap fix.
- Live image upload accepted an exported word-cloud PNG. First tests exposed overflowing AI layouts and a bar chart mislabelled as a word cloud. Added schema bounds, safe canvas fitting, explicit block instructions and intent-based native word-cloud conversion. Retest produced a real wordcloud block with all12 words and exact90/72/64/55/48/43/38/31/27/22/18/15 weights. This establishes a supplied-values reference workflow, not extraction accuracy for arbitrary images or exact spatial reconstruction.
- Motion UI lists separate word tracks, plus nested panel line/bar tracks. Click-triggered playback visibly advanced the first word while later words stayed hidden. Empty text blocks no longer consume presentation steps. Native chart-panel return preserved separate Actual/Plan line tracks.
- Downloaded PNG, transparent SVG, editable JSON and HTML. Parsed SVG contained12 native text words and no full-page background rectangle. JSON retained the infographic. Opened the downloaded HTML as a standalone page: selecting Revenue muted11 other words, Reset cleared all muted states, no console errors. Broad video/codec tests remain open.
- Removed generic provenance labels and instructional copy from canvas/footer, hid keyboard help visually, kept actual external citations, cleared template filler prose, and corrected template counts/purpose filtering to include infographic layouts.
- Full automated suite passes, including cloud packing/weights/style/hiding, geometry fitting, flow conservation/cycles, finite arithmetic, nested builds, safe interactive exports, existing import/recovery/data-quality/source checks. Does not substitute for broad touch, screen-reader or video validation.
- Ratings scoped to observed workflows: native editability9/10, shared-data fidelity9/10, refresh/reuse9/10, word-cloud controls9/10, still/HTML exports9/10, animation setup8.5/10, AI reference layout8/10 (positions remain approximate), general AI statistical composition7/10 (earlier regional metric bindings were wrong; stronger instructions require broader retests). Overall-site8 target remains unproven. Next pass should test complex multi-panel AI arithmetic/bindings and improve source-backed composition, plus remaining accessibility/mobile/video checks.
- This fifth-pass batch includes the accumulated pass6–9 export, keyboard, clarification and official StatCan fixes in the GitHub Pages update. Protected publication and public deployment results are recorded separately when returned.

Pass10 release evidence: public commit1b79a45c1e1a71b7cc57e702ca662c89e82c3379; Pages run47033229967 completed successfully. Live browser displayed30 templates and12 word-cloud words. Right-click changed Revenue weight to105; refresh retained B2=105 with no console errors. Protected source4583f9c0c0a123acda8d65795558803ad986c55e saved as version77 (appgprj_6b0bce58cf008191aae72666be039650~appgver_ac7894a074e08191b68a1c8269a4952e), archive /tmp/chartform-infographics-pass10.tar.gz. Protected deploy follows; no status polling.

## Linked calculations and AI direction — pass11 (public batch1/5)

- Previous turn was progress: native infographics/word clouds published as protected version77, source4583f9c0c0a123acda8d65795558803ad986c55e. GitHub fifth-pass batch is live at1b79a45c1e1a71b7cc57e702ca662c89e82c3379; Pages run47033229967 succeeded and live word editing/recovery was verified. Goal remains active.
- Complex task in independent AI and manual Studio tabs: regional revenue/cost infographic with four calculated cards, grouped bars, composition donut and individual click-triggered builds. Initial AI output preserved inputs but incorrectly bound profit to Revenue (470 instead of160). Follow-up then inverted cost/revenue (154.84% instead of64.58%). Explanatory prose claimed success despite wrong rendered values; ratings used rendered data, not that prose.
- Implemented explicit metric operations: one-column aggregation, complete-pair rowwise difference/addition, ratio of totals and percentage of totals. Zero total denominator is unavailable; finite arithmetic uses compensated/scaled sums. Last/change/growth no longer substitute a different endpoint when the requested endpoint is missing. Missing-row qualifications appear in chat, not as canvas filler.
- AI schema names exact primary/secondary headers; server resolves names to indices and rejects missing/ambiguous columns. Explicit named formula captions also validate direction across arbitrary header names. When this repair changes a binding, the reply uses the same computed metric value as the canvas. General natural-language correctness is not guaranteed for ambiguous titles or arbitrary nested formulas.
- Manual route: spreadsheet paste produced four region rows. Configured Revenue sum470, Cost sum310, Revenue−Cost sum160. North revenue130 changed totals to480/310/170. Added percentage-of-totals Cost÷Revenue=64.58%. Selecting North showed130/80/50/61.54%; reset and refresh restored full totals.
- Fresh AI request after repairs produced480/310/170/64.58% on its first result. Found that model configured animateChart but returned global motion none; explicit animation intent now activates build/click settings and supported nested mark flags. Final fresh request had build/click and eight separate bar tracks. Advancing presentation displayed the first bar with rise effect while later bars stayed hidden.
- Added reusable Totals and ratios layout and moved calculation bindings above appearance fields. Reused it through the website with a different Orders/Returns table: totals2000 and120, difference1880, pooled return rate6%. Generic template carries no assumed monetary unit. New infographic projects open the relevant inspector.
- Export/recovery: downloaded editable JSON, reopened through the project-file picker, changed North cost80→85; formulas recalculated480/315/165/65.63%. Standalone exported HTML showed the same totals; selecting North gave130/85/45/65.38%, reset restored totals, no console errors.
- Visual review exposed tiny donut/legend proportions in a narrow panel. Automatic pie/donut framing now uses a square plot with readable document-size legends underneath, preserving slice colours and hidden/renamed entries; explicitly positioned/custom-annotated charts retain their configured framing. Crowded automatic legends state how many extra categories remain plotted.
- Full automated suite passes. Added independent arithmetic, missing/zero/overflow, named-column/direction, explicit motion intent, scorecard reuse and donut-framing checks. Browser evidence covers the workflows above, not every source, formula, device, or video codec.
- Ratings scoped to this task after repairs: calculated output9/10, linked editing9/10, reuse/recovery9/10, requested per-bar motion9/10, composition readability8.5/10. Overall-site8 target remains unproven. Next audits: multi-step margin/derived-data calculations, preservation of imported-unit metadata on reuse, source-backed composition, broader keyboard/screen-reader/touch and video exports. Public GitHub next scheduled on pass15; protected Site publishes this pass.

Pass11 release: protected source9d468fdf803e7eb94a142f9e5dc3103d97d1aec7 saved as version78 (appgprj_6b0bce58cf008191aae72666be039650~appgver_95806ab2a9a88191b5117ce2aa552bc4), archive /tmp/chartform-linked-calculations-pass11.tar.gz. Deploy follows; production verification belongs to the next pass. GitHub remains at the completed pass10 batch.

## Live browser audit gate — 2026-12-03

- User explicitly requires continuing through live browser tasks in duplicate tabs. Current tool inventory supplies open_in_codex but no browser observation or interaction tool. Opening a panel alone cannot verify outputs.
- The last turns made code/test/deployment progress, but their 9/10 scores cover isolated automated cases. They do not establish overall-site ratings, actual AI generation accuracy, screen-reader operation, touch behavior, or recorded video quality.
- First required live task: independently create the Revenue/Cost/Opex margin infographic through Studio and AI. Verify 24.33% with incomplete Q4 excluded, then 26.22% after completing Q4. Compare rendered data, apply per-element motion, save/export/reopen, refresh both tabs, and record elapsed time and editing steps.
- Second required live task: load Actuals, Targets and Region lookup, create the joined comparison, independently reproduce each side, upload a distractor file, reopen the original recipe, and verify original sources remain selected. Inspect responsive dialog controls.
- Visual retests: purple donut seam at several viewport widths, four Revenue mix inputs, removed preview buttons, scroll scene forward/backward, keyboard filters and selected-state announcements.
- Video retest: render a mixed bar/word-cloud infographic, play the downloaded recording, check ordering, duration, missing tracks and cancellation. Current unit and SVG frame checks do not prove encoded playback.
- Goal remains unachieved. Resume browser verification before assigning further live usability or end-to-end output ratings.

## Editor conversation accuracy — 2026-12-08

- Reviewed the actual cloud-chart editor conversation. Failures included lost retry context, qualitative weights presented as pie data, overbroad recoloring, incorrect slide claims and unsupported annotation claims.
- Added contextual retry resolution, evidence checks, explicit active-slide boundaries, per-mark palettes, exact sorting color remapping and measured legend sizing.
- Browser verified individual Subscriptions slice recoloring, four distinct pastel slices, the compact Studio composer, right-click slide actions and a real dotted outline around the largest slice. A solid-circle test exposed a legacy shape-name mismatch; repaired it and verified recovered circles plus new visible editable circles in the browser.
- Added real processing, chart selection, retrieval, building and formatting progress. Styling-only requests skip external search. Source counts reflect retrieved URLs rather than a simulated animation.

## Ordered AI requests and compact comparisons — 2026-12-08

- Added a bounded planning pass for composite requests and deterministic checks of supported requested outcomes, followed by a frontend check before committing the result. Verified requirements remain available in a collapsed checklist beneath the reply.
- Blank AI chats send neither the revenue demonstration nor its slide context to the provider. Opened projects and generated results retain their intentional editing context.
- Added adjustable bar width, axis-label size and chart height for column/horizontal comparisons. Sparse comparisons default to a compact 820 × 360 canvas, wider bars and 16 px axis labels; exports and infographic panels share the sizing model.
- Browser tests used Jupiter 69,911 km and Saturn 58,232 km: a single request widened bars, enlarged labels, reduced canvas height and displayed values while preserving the table/background. An explicit 70%/20 px/340 px request passed all five requirements.
- A fresh AI chat then created the two-planet chart and a real dotted Saturn outline together, with two verified requirements and no revenue-demo reference. Infographic conversion retained the compact comparison geometry.
- Verification describes supported property/data/target checks; subjective design quality still requires visual review.

## Image recreation and callout layout — 2026-12-10

- Live grouped-column image recreation preserved all eight printed values, category/series labels, headline and subtitle. Both series remained editable. Extracted colours were close approximations, not exact sampled matches.
- Follow-up edits changed only East 2026 to red. The final internal plot height is 414 inside the existing 756 × 344 panel; the graph extends vertically rather than centring a short plot.
- Live callout verification found exactly one 12 px text label and one arrow. The label does not intersect marks or chart text, and the arrow routes to the bar corner clear of the 63 value label. All 15 header/data cells matched the reference after formatting.
- Published repairs cover image-to-panel mark binding, sufficient image response budget, fresh overlay IDs, collision-aware text placement, label-to-mark arrow routing, and adaptive compact panel sizing.
- Separate custom-reference stress test used a synthetic freight operating review absent from the template gallery: three KPIs, grouped quarterly volume/capacity, signed regional ranking and four milestones. The live AI returned “The AI selected a missing data column. No changes were applied.” No editable custom infographic was committed. This test FAILED; complex mixed-panel image replication remains unverified and must not be described as supported based on this test.

## External Inc42 reference — 2026-12-10

- Tested an actual Inc42 nine-card infographic from https://inc42.com/features/indian-startup-funding-touches-stabilises-to-2020-levels/ using the article asset Total-Funding_G-1-copy.png, rather than an engine-generated reference.
- The live test exposed the 24-block cap, absent crop schema, forced numeric table, empty-table timeline crash and escaped text line breaks. Published repairs allow 48 blocks, explicit independent reference crops, data-free artwork pages, recovery/import and safe empty-state rendering.
- Actual provider output produced 43 native blocks including nine image crops. Browser verified all nine exact headline strings, including numeric qualifiers and two categorical headlines. Header/footer line breaks render correctly after tagged recreation import.
- Browser moved the first icon from x212 to x220 and restored it; its source crop stayed 22.8 39.6 10.8 8.9. Refresh retained all 43 blocks, zero data rows and the corrected title.
- Fidelity result: PARTIAL, not a full replication pass. Several source crops are clipped or misplaced, native rounded/fill rectangles do not match the thin square reference frames, and typography/proportions differ. Cropped artwork is movable/resizable, not editable vector paths. Do not claim arbitrary infographic replication from this result. The current live test project is named Inc42 funding — recreation test.

## Inc42 fidelity and linked-data verification — 2026-12-12

- Compared the real nine-card reference with the first editable recreation: all nine headline values survived, but card rows drifted downward, thin outlines were unavailable, divider thickness was wrong and icon crops were incomplete.
- Published source-image percentage geometry with a single aspect-preserving canvas transform, native outlined rectangles/thin lines/ellipses/quarter circles, independent combo right axes, and safe inline formula bindings with PREVIOUS. These are engine/prompt improvements and regression examples, not model-weight fine-tuning.
- A fresh live card recreation returned 42 blocks (11 reference crops), exact nine headline values, native square frames with 1px strokes and a 1px divider. Row tops measured 340.93, 539.65 and 736.43 on the portrait canvas, far closer to the source-image fit than the original 390px first row. Remaining limits: approximate typefaces, some crop edges/logos and provider-estimated bounds. Not a pixel-perfect or arbitrary-infographic guarantee.
- Actual Inc42 funding-chart extraction matched all 22 printed numeric values across 2014–2024. Native combo domains verified in browser: funding 0–50 USD billions; deal count 0–2000.
- Browser double-clicked B12 and applied 12→24: funding mark height increased 70.8→141.6; deal point remained at cy280.5325. Headline updated $12→$24 and funding growth 20%→140%.
- Browser then edited C12 993→1800: deal point moved to cy161.5; funding mark stayed at 141.6; deal growth updated 11%→101%. Restored original values after testing.
- Reopened the downloaded project on the live site: 36 header/data cells, final row 2024/12/993, both axis domains and calculated headline/banner survived. Saved CSV contains the original 11 rows with explicit units; project JSON retains the native chart and formulas.
- Full combined JavaScript checks and 26 Python tests passed before deployment. Published GitHub code commit bceb8a3; hosted saved version fa2c1ff51904819195b6ab2df637e14a.
