# Exact read-only quantity × unit price (opt-in prototype)

The existing worksheet review and every chart/native/report adapter retain
ADD, SUBTRACT and SUM only. The separate read-only
`ChartformCalculatedWorksheetReview.reviewMultiplication(file,raw)` method
does not issue a chart-authority receipt.

Select the original local bounded single visible Excel desktop-General workbook
using the existing worksheet inspector. Explicitly submit canonical JSON with
`profile:"quantity-unit-price-v1"`, `operation:"multiply"`, selection, four
headers, exact rowCount 1–500, and three fields with exact keys
`column,role,unit,scale,period`. Column B quantity (count, scale 1), C unit price
or unit cost (USD/EUR/GBP/INR per count), and D total (matching currency and
scale) declare one intended period. Narrow recognized labels are accepted;
unknown/contradictory labels, currencies, units or scales are held. Scale is a
declaration, not an automatic conversion.

Only native General desktop envelope, exact literal B/C, exact same-row
`Brow*Crow` syntax and saved D cache are supported. Each literal/cache is read
as bounded exact decimal millionths and canonical 15-digit-safe binary64.
The independent BigInt product must be an integer multiple of a millionth
(and exactly equal to the saved D's millionths), and independent binary64
multiplication must match the cached value by Object.is. Reject negative
zero (including a computed IEEE -0 from negative literal × zero), unrepresentable
precision, stale cache, exponent text, out-of-range numbers, missing rows,
unsupported formula syntax and changed source selection; no rounding.
The existing scanner validates all workbook parts, styles, chain, exact
worksheet structure and normalized category uniqueness.

Success is distinct `verified-read-only`, with declared metric basis, raw
source SHA/byte count, physical category/D-cell/value rows and no operands,
formula text, filenames, paths or raw bytes. The dedicated Data editor action **Quantity × unit price review** opens a
separate read-only dialog. Choose the original file, declare all four labels,
complete row count, currency, scale and intended period, and explicitly confirm
the quantity/per-count/total basis. The dialog reveals only exact D result
rows and physical D addresses. File selection/cancel, declaration or owning
scope changes retire the entire preview. No worksheet or project data is
written by this workflow.

No worker/provider, chart creation,
native revision, persistence, freshness or truth claim. New result never enters
the existing calculated chart authority or native PPTX reviser.
