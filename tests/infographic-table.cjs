// Check number formatting, supplied totals and editable cells against the underlying table.
const assert=require('node:assert/strict');
const I=require('../infographics.js');

const block={id:'funding-table',kind:'table',title:'Reported financing',x:40,y:40,width:600,height:240,fontSize:17,
 color:'#1c2434',fill:'#ffffff',tableHeaderFill:'#203053',tableAltFill:'#e9f1ff',tableGridColor:'#b0bdd4',
 tableTotalFill:'#d5e5ff',tableColumnWidths:[.25,.45,.3],tableNumberFormat:'indian',tableLastRowTotal:true};
const project={
 title:'Financing',background:'#ffffff',decimals:2,headers:['Firm','Reported amount','Change'],
 rows:[['<Company>',1e7,2],['Other firm',-250000,null],['Published total',9e7,7]],
 infographic:{format:'portrait',blocks:[block]},
};
const render=project=>I.render(project,()=>'<svg/>');
const initial=structuredClone(project);
const svg=render(project);
assert.deepEqual(project,initial);
assert.match(svg,/<g role="table" data-info-table="" aria-label="Reported financing">/);
assert.match(svg,/<g role="columnheader" data-table-row="-1" data-table-column="1">/);
assert.match(svg,/<g role="row" class="markpoint info-table-row" tabindex="0" data-chart-row="0">/);
assert.match(svg,/<rect x="40" y="74" width="150" height="51.5" fill="#203053" stroke="#b0bdd4"/);
assert.match(svg,/>1 Cr<\/text>/);
assert.match(svg,/>-2.5 Lakh<\/text>/);
assert.match(svg,/>9 Cr<\/text>/);
assert.match(svg,/>—<\/text>/);
assert.match(svg,/<title>&lt;Company&gt; · Reported amount: 10000000<\/title>/);
assert.match(svg,/data-chart-row="2"[\s\S]+fill="#d5e5ff"/);
assert.doesNotMatch(svg,/<Company>|Infinity|NaN|undefined/);

const update=(changes,rows=project.rows)=>({...project,rows,infographic:{format:'portrait',blocks:[{...block,...changes}]}});
const edited=render(update({},[['Company',25000000,2],...project.rows.slice(1)]));
assert.match(edited,/>2.5 Cr<\/text>/);
assert.match(edited,/>9 Cr<\/text>/);
const percent=render(update({tableNumberFormat:'percent'},[['Company',12.5,null]]));
assert.match(percent,/>12.5%<\/text>/);
assert.doesNotMatch(percent,/>1,250%<\/text>|—%/);
assert.match(render(update({tableNumberFormat:'number'})),/>10,000,000<\/text>/);
const logos=render(update({tableHideFirstColumnText:true}));
assert.doesNotMatch(logos,/>&lt;Company&gt;<\/text>|>Other firm<\/text>/);
assert.match(logos,/>Published total<\/text>/);
assert.match(logos,/>Firm<\/text>/);
const bounded=render(update({},Array.from({length:50},(_,i)=>['Firm '+i,i,i])));
assert.equal((bounded.match(/class="markpoint info-table-row"/g)||[]).length,48);
assert.doesNotMatch(bounded,/Firm 49|fill="#d5e5ff"/);
const tenColumns={...project,headers:Array.from({length:10},(_,i)=>'Field '+i)};
assert.equal((render(tenColumns).match(/role="columnheader"/g)||[]).length,9);
const malformed=I.normalize(update({tableColumnWidths:[NaN,1],tableHeaderFill:'url(bad)',tableNumberFormat:'binary'}).infographic).blocks[0];
assert.equal(malformed.tableHeaderFill,'#2e3950');
assert.equal(malformed.tableNumberFormat,'number');
assert.deepEqual(malformed.tableColumnWidths,[]);
const runtime=I.exportRuntime(update({},[['</script>',5,null]]));
assert.match(runtime,/\.markpoint\[data-chart-row\]/);
assert.match(runtime,/\\u003c\/script>/);
assert.equal((runtime.match(/<\/script>/g)||[]).length,1);
console.log('Native infographic table checks passed: bound values, formatting, styled supplied totals, editable rows, export, and bounds.');
