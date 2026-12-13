# Screenshot recreation benchmark

Use the same request for each source: “Recreate this infographic as closely as possible as editable elements and data. Preserve its visible text, values, layout, colours and artwork. Exclude phone and social-media controls. Do not invent unreadable values.” Do not supply extracted numbers or corrective layout hints in the initial request.

| Order | Reference | Required native representation | Critical checks | Live status |
| --- | --- | --- | --- | --- |
| 1 | Travelstack ownership | Donut, outside leader labels, central photograph, cropped logos | Every printed share; stable colours and labels after data changes; full logo/photo boundaries | 14/14 stakes matched. Some names and leader lines differed. |
| 2 | Paytm comparison | Two-series columns, mixed vertical/above labels, growth callouts | All 14 printed values; callouts follow their category; no invented Net Profit callout | 14/14 values matched. Detached callouts needed repair. |
| 3 | Startups to watch | Positioned bubble board, source-logo crops, editable amounts/statuses | Bootstrapped/undisclosed remain missing numeric values; circle positions and sizes; all visible companies | 30 rows. Order differed. Several small logos and names need review. |
| 4 | Broker clients | Data-bound table, source-logo/portrait crops | Both periods, original lakh/crore display; supplied overall totals stay independent of top-ten sum | 22/22 values matched after lakh conversion. Some logos missing and labels duplicated. |
| 5 | Amazon talent flow | Independent incoming/outgoing hub flows, source logos | Separate population totals; no fabricated balancing flows; shared ribbon scale; preserve source ordering | 20 links. Two tiny values differed from the manual transcription. |
| 6 | Research methods map | Qualitative diagram shapes, text, markers | All twelve methods; no fabricated numeric scores; grid colours, diagonal dash, halo and rotated axis text | Qualitative map with no invented scores. Label collisions remain. |
| 7 | Weekly tech stock movers | Diverging horizontal bars and separate company logo crops | 20 signed changes and 20 independent market caps. Flag unequal side scales. | 40/40 values matched. First run used static shapes, requiring a native chart repair. |

An output passes only after comparing rendered artwork and saved data with its source and changing at least one data value or diagram element through the website. Automated renderer checks are necessary but do not establish visual fidelity. Record omissions, transcription errors and unavailable source detail explicitly. Improvement of prompts, tool descriptions and rendering is not model fine-tuning.

## Reading the results

These are observations from the first live upload of each screenshot, compared with the manual transcriptions. A data match alone does not certify visual fidelity. The source images are private test inputs and are not checked into the repository.

The model receives reference-specific instructions and a structured response schema. The server checks the resulting layers and can request one correction before committing. This updates generation behaviour without fine-tuning model weights.

- Use `{{cell:0:1:2}}%` to print the first row, first measure to two decimal places. Row references are positional. Recheck captions if rows are reordered.
- In a two-series bar panel, use `changeBadges` entries with `rowIndex` and `percent`. The renderer retains printed rounding until a source value changes, then calculates the change from the new values. Omit categories without a printed badge.
- For equal-height hub columns, `flowSpread` adjusts the gaps on each side while keeping a common thickness scale.
- Use `tableCentered` and `tableAltFirst` to align and stripe table cells. Use absolute counts for the Indian number formatter.
- With a signed ranking, pass two distinct columns in order. Only the first controls length. Use separate scales only when the reference does so and disclose that choice.

Run `node tests/infographic-ai.mjs` to check schema, repair and binding behaviour. Run `node --run check` for the full suite. Repeat the live uploads separately because mocked responses cannot measure visual recognition.

## Follow-up checks

The second stock upload produced 20 native marks instead of static rectangles. Its Nykaa market cap read 11.5 instead of 11.59. The improved broker upload contained all 22 absolute counts in a native table. The second Paytm upload failed axis validation. Tests now distinguish disabled settings from a request for an active secondary axis. A local Paytm edit from 2,648 to 2,885.4 moved the badge and changed it from 28.5% to 40%.

For image reconstructions containing at least ten numeric cells, up to 60 rows and up to four measures, Chartform now makes one additional model call for a blind transcription. This consumes additional credits. The second call receives the original image, category names and measure headings. Disagreements are reported in chat. A failed check leaves the editable chart intact. Identical readings can still both be wrong.
