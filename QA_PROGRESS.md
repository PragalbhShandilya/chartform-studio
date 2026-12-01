# Quality audit checkpoint

GitHub Pages baseline: 251113b0032cc0af3dfa5d6afcc1155a4d55472f.
Working-preview passes since that baseline: **5 of 5**. Publish the accumulated source to GitHub Pages at pass 5. Include statistics.js, scripts/serve.mjs, package.json and tests/statistics.cjs, datasets-worker.js and tests/datasets.cjs as well as app.js, index.html and styles.css.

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
