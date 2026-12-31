# Mixed coverage local review (not publicly shipped)

Read-only orchestrator over unchanged grouped/wide CSV and calculated Excel review APIs.
Pass a real deck of ordinary \`{name,hidden,project}\` slots, distinct selected visible
physical zero-based indexes (2–10), 0–5 explicitly identified source cards, an
assignment for each selected slot (\`{index,cardId}\`, null explicitly unassigned),
and a synchronous current callback. A CSV card declares period, literal unit, scale
(null only when no structured wide scale is intended), and confirmed=true. A calculated
card also declares exact B/C headings, period, currency unit and structured scale.
Genuine eligible scope per file must be 2–10 CSV slots or 2–5 calculated slots; smaller
or larger groups show held-source-scope rather than faking a second slot. No padding,
no automatic file matching, no inference from filenames, no comparison across sources.
Different cards may have identical names but different actual File objects. Reuse
one card to deliberately assign one physical source file to multiple slots.

Each child review uses a separate shallow wrapper of the complete real deck, preserving
physical indexes and all source/project references, and the original strict API is
unchanged. Whole-generation witness covers the original deck, exact source cards/File
identities, declarations, selection and assignments; all child receipts must remain
current. Read only: no original data values, B/C headings, formula/cache data, raw
bytes, project writes, persistence, provider, or export. Only frozen status and existing
safe metadata/coverage facts returned. Calculated source name is not recorded;
grouped scale is separately not recorded; wide requires explicit structured scale.
Units and periods are declared independently per card; mismatches do not imply
staleness or justify conversion. Counts physical slots, not independent metrics
or unique sources. No authenticity/real-world truth/cache freshness claim.

## Mounted local review

Review → Mixed source coverage; existing separate coverage boards are unchanged.
Select visible physical slots, add typed local file cards, explicitly select an
eligible source per slot (default Unassigned), enter intended declarations, and
confirm each used card. Card limit five; the current eligible count is visible.
Every source/assignment/declaration/scope change or nested picker cancellation
clears the result and confirmations; all cards must be used or removed. The
whole-generation witness rejects any late response, deck mutation or route change.
The dialog preserves retained CSV filename metadata only (clearly labeled);
calculated source filenames and worksheet input headings/values are never shown
in results. Review results contain no source data numbers and are not persisted.
No apply/export/refresh authority.
