# Native quantity-price worksheet → one original chart

A separate local, pure, copy-only revision lane. It does not expand the
existing native calculated ADD/SUB/SUM adapter or register a product UI.
It accepts one explicitly selected ordinary visible native one-series
column chart in an original PowerPoint and one bounded General Excel
worksheet whose literal D formula is verified by the existing
quantity-price calculation lane. The external workbook must explicitly
declare quantity count (scale 1), currency per count, same-currency
total, intended period and scale. No conversion or source freshness is
inferred.

The exact original native physical identity and full series ID/name/range
are required. All original chart values, including those not changed,
must pass the native exclusive-package/General all-row proof. The exact
ordered native categories and selected source D categories/metric must
match. Original and source File signatures are bound to the receipt.
Quantity-price reprojection reads the actual XLSX bytes, verifies
SHA-256, recomputes the exact D values using the existing explicit
multiplication verifier, and rereads source bytes. It has no chart
creation authority. The native stage uses an internal canonical
A,D-only decoded text projection; its SHA-256 is distinct from the
original XLSX byte digest. The source workbook and source formulas
are not copied, nor are operands, filenames or role labels exposed.

`ChartformNativeQuantityPriceSource.review(original, source, raw,
binding, ownerCurrent)` returns a held result, or one deeply frozen
review-required receipt for all changed cells and approved D coordinates.
`binding` has exactly identity, seriesId, seriesName, formula (original
native workbook range), chartUnit, chartScale, chartPeriod and
confirmBasis. Original identity is obtained from the existing native
preview. The caller's synchronous owner predicate must explicitly
protect current selection/controls. No partial approval.

`revise(receipt, {approved, approveUnchangedText, selectedIds, current},
{JSZip})` consumes the one-use receipt, re-proves exact original/source
and old/new values, verifies options before and after asynchronous
work and stages all changed cells together. No-op held. Existing native
revision creates only a copied package; exact changed parts must be
the selected chart XML and embedded numeric workbook, exactly one
worksheet within it, with original other parts byte-identical. The
complete output series and embedded cache/workbook are verified again
after the copy. Original title, callouts and other text remain unchanged.
No provider, persistence, downloads, or source mutation. UI and public
availability require separate acceptance.

Unsupported hidden/horizontal/line/multi-series/multi-chart, shared or
aliased native parts, missing or mismatched previous cache, invalid
formula/cache/basis, duplicate/partial/late/stale approval or replay
are held with no copy returned. A local user-supplied source may contain
incorrect real-world facts: this proves only bounded arithmetic,
declared metadata and exact bytes, not factual accuracy.
