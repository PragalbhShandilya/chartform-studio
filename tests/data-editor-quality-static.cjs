'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),s=fs.readFileSync('index.html','utf8'),app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('styles.css','utf8');
const data=s.slice(s.indexOf('<div id="data" class="pane panel">'),s.indexOf('<div id="trace" class="pane panel"'));
const grid=data.indexOf('<table class="sheet" id="sheet"'),tools=data.indexOf('<section id="dataTools"'),apply=data.indexOf('id="applySheet"');
A(grid>0&&apply>0&&apply<grid&&grid<tools);
const ids=['openSourceRefresh','openKnownWorldBank','openLinkedMetric','openCalculatedXlsx','openQuantityPriceReview','openQuantityPriceChart','openSameUnitRatioReview','openSameUnitRatioChart','openCalculatedRefresh','openLongPivot','openWideReport','openWideRefresh','openLongPivotRefresh','openLongPivotBatch','openExcelMiniReport','openExcelMiniReportRefresh'];
for(const id of ids){const m=[...data.matchAll(new RegExp('<button id="'+id+'"[^>]*>','g'))];A.equal(m.length,1,id);A(m[0].index>tools,id+' is a secondary action');const hidden=['openCalculatedRefresh','openWideRefresh','openLongPivotRefresh','openLongPivotBatch'].includes(id);A.equal(/\bhidden\b/.test(m[0][0]),hidden,id+' exact prior eligibility')}
A(!data.includes('openTwoSourceStudio'));A(data.includes('aria-describedby="cellSelectionHelp"'));A(data.indexOf('id="cellSelectionHelp"')>grid);
A.match(app,/\$\('jumpDataTools'\)\.onclick=.*dataToolsHeading/);A.match(app,/\$\('backToDataGrid'\)\.onclick=.*dataHeading/);
A.match(app,/datasetFiles\.get\(path\)!==entry\|\|entry\.pending/);A.match(app,/if\(!entry\.importFailed\).*datasetCreatePrimary='true'/);A.match(app,/primary\.onclick=event=>\{if\(event\.isTrusted&&!entry\.importFailed\)openCurrentChart\(\)\}/);A.match(app,/openCurrentChart=.*openDatasetChart\(path\)/);
A.match(app,/recoveryEventWithin\(event,'#projectActionsButton,#jumpDataTools,#backToDataGrid,\[data-dataset-create-primary\]'\)/);
A.match(css,/\.data-tool-buttons button\[hidden\]\{display:none!important\}/);
console.log('PASS grid-first layout, original tool IDs and eligibility, exact current-file CTA routing and read-only navigation');
