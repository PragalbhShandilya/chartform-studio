# Native two calculated workbook report (pure local contract)

This bounded local workflow refreshes exactly two ordinary native column charts,
one visible single-series chart per distinct slide in a single original PPTX.
Each chart receives a separate explicitly selected original compatible
calculated General-format XLSX; both workbook files must have different raw
SHA-256 values. One shared workbook and renamed copies of the same raw bytes are
not supported. The exact source mapping, metric, currency, scale and intended
period are confirmed separately for each selected chart. Titles and optional
simple source footnotes remain unchanged; their accuracy is acknowledged
separately, not automatically rewritten.

The existing worksheet verifier independently checks supported ADD, SUBTRACT
or SUM calculation, exact ordered category cohort, decimal and binary64 cached
D results. The private D-only decoded CSV projection is staged using the
existing native source verifier; its SHA is distinct from raw workbook SHA.
No B/C operand values, source formula text, source filenames or source package
bytes enter the returned review or result. At least one changed value is
required on each selected chart. All changed D cells are listed unchecked,
identified by physical slide and D address.

One explicit approval covers every change and the unchanged-text acknowledgement.
Recompute both original workbook sources and proposals before final staging;
the existing native batch verifier preflights each exact draft separately,
guards disjoint slide/chart/workbook parts, applies both in one private copied
package and reimports actual resulting chart caches and native embedded
workbooks. The wrapper additionally verifies exact outer package inventory,
exact four changed parts (two chart XML and two workbook ZIPs), one changed
inner worksheet per target, all other byte content unchanged, and exact expected
numeric results in both reimported targets. It exposes no partial output when
either source, target, approval, package or current scope fails. The original
presentation and workbooks remain unchanged. Review receipts are one-shot and
memory-local; a later review invalidates the earlier one.

API: `review(original, [sourceA,sourceB], [rawA,rawB],
[bindingA,bindingB], ownerCurrent)`; bindings use the existing chart-only
calculated source target contract. `revise(receipt,{approved:true,
approveUnchangedText:true,selectedIds:allCurrentIds,current:ownerCurrent},
{JSZip})`. No provider, live Excel link, persistent receipt, generic formula
evaluation, automatic source truth/freshness, non-column/hidden/multi-series
charts, arbitrary body rewrite, same-slide multi-chart or shared workbook
support.

The dedicated Project action “Refresh two PPTX charts from calculated Excel”
opens a separate isolated Studio tab. Select the original presentation and two
distinct physical chart slides, one independently chosen source per card, and
confirm each exact basis. Review both; check every proposed D change and both
final acknowledgements. Any file, mapping, target, basis or route change
invalidates the entire proof. The one downloaded copy does not alter the
current Studio project or history. The file picker is local; no provider is
used.
