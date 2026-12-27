// Synthetic, schema-shaped fixtures; no data retrieval or paid AI.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {inspect}=require('../deck-preflight.js');
const url='https://example.test/source';
const chart={title:'Revenue',type:'bar',subtitle:'',headers:['Area','Revenue'],rows:[['A',12],['B',0],['C',null]],
 source:'Uploaded datasets',sourceNote:'',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',overlays:[]};
const slides=[
 {name:'Revenue',width:820,height:480,project:chart},
 {name:'Market overview',width:820,height:480,hidden:true,project:{
   title:'Market overview',type:'bar',headers:['Year','Revenue (USD)'],rows:[['2024',20],['2025',30]],
   source:'Web-sourced data',sourceLinks:[{title:'Source',url},{title:'Unsafe',url:'javascript:alert(1)'}],sourceRows:[[url],[]],sourceRetrievedAt:'2025-01-01',
   infographic:{format:'landscape',blocks:[
    {id:'web-panel',kind:'chart',chartType:'bar',title:'Revenue (USD)',x:30,y:20,width:360,height:140,chartSeries:[1]},
    {id:'independent',kind:'chart',chartType:'waterfall',title:'Change',x:760,y:150,width:100,height:80,rotation:10,
     localTable:{headers:['Step','Revenue (USD)'],rows:[['A',4],['B',-2],['C',0]]}},
    {id:'empty-image',kind:'image',x:20,y:300,width:120,height:100,asset:''},
    {id:'rotation',kind:'text',x:400,y:460,width:100,height:18,rotation:45}
   ]},overlays:[
    {id:'measured',type:'text',x:95,y:80,text:'DO NOT COPY'},
    {id:'unmeasured',type:'text',x:40,y:50,text:'No measurement'},
    {id:'hidden',type:'text',opacity:0,text:'Hidden'}
   ]
 }},
 {name:'Synthetic combo',width:820,height:480,project:{
   title:'Synthetic combo',type:'combo',source:'Synthetic example',sourceLinks:[],subtitle:'USD millions',comboSecondaryAxis:true,
   headers:['Quarter','Revenue','Margin (%)'],rows:[['Q1',0,20],['Q2',4,null]],overlays:[]
 }},
 {name:'Artwork fallback',width:820,height:480,svg:'<svg/>'}
];
const reviewPlan={records:[{index:0,pending:[{line:'PRIVATE NOTE'}],changes:[{id:'edit'}]},
 {index:2,pending:[],changes:[]}],unmapped:[{line:'PRIVATE UNMAPPED NOTE'}]};
const options={target:'pptx',asOf:'2025-02-15',maxSourceAgeDays:30,reviewPlan,hasDataDraft:true,
 overlayBounds:o=>o.id==='measured'?{left:790,right:840,top:370,bottom:400}:null};
const before=structuredClone({slides,reviewPlan});
function deepFreeze(x){if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.freeze(x);for(const v of Object.values(x))deepFreeze(v)}return x}
deepFreeze(slides);deepFreeze(reviewPlan);
const report=inspect(slides,options),find=(code,slideIndex,objectId)=>report.issues.find(x=>x.code===code&&x.slideIndex===slideIndex&&(objectId===undefined||x.objectId===objectId));
assert.deepEqual({slides,reviewPlan},before);
assert.deepEqual(report,inspect(slides,options));
assert.equal(new Set(report.issues.map(x=>x.id)).size,report.issues.length);
assert.equal(report.summary.warning+report.summary.info,report.issues.length);
assert.equal(report.checked.slides,4);
assert.equal(report.checked.projects,3);
assert.equal(report.checked.charts,4);
assert.equal(report.checked.dataSources,4);
assert.equal(report.checked.overlays,1);
assert.equal(report.checked.unmeasuredOverlays,1);
assert.equal(report.reviewStatus,'supplied');
assert.equal(report.dataDraftStatus,'unapplied');
assert.ok(find('source-unrecorded',0));
assert.ok(find('unit-context-unconfirmed',0,'chart'));
assert.ok(!find('chart-no-numeric-values',0));
assert.ok(!find('pptx-native-chart-unavailable',0));
assert.ok(find('invalid-source-link',1));
assert.ok(find('source-credit-unconfirmed',1));
assert.equal(find('row-source-coverage-incomplete',1).details.uncoveredRows,1);
assert.equal(find('row-source-coverage-incomplete',1).details.numericRows,2);
assert.ok(find('source-retrieval-age',1));
assert.ok(find('local-table-source-unrecorded',1,'block:independent'));
assert.ok(find('pptx-native-chart-unavailable',1,'block:independent'));
assert.ok(find('pptx-image-unavailable',1,'block:empty-image'));
assert.ok(find('object-outside-canvas',1,'block:independent'));
assert.ok(find('object-outside-canvas',1,'block:rotation'));
assert.ok(find('object-outside-canvas',1,'overlay:measured').hidden);
assert.deepEqual(find('object-outside-canvas',1,'block:independent').path,['infographic','blocks',1]);
assert.ok(!find('object-outside-canvas',1,'overlay:unmeasured'));
assert.ok(!find('object-outside-canvas',1,'overlay:hidden'));
assert.ok(find('illustrative-data',2,'slide'));
assert.ok(find('secondary-axis-title-unrecorded',2,'chart'));
assert.ok(find('pptx-project-unavailable',3,'slide'));
assert.ok(find('review-unmapped',null,'review'));
assert.ok(find('review-notes-pending',0,'review'));
assert.ok(find('review-edits-staged',0,'review'));
assert.ok(find('unapplied-data-draft',null,'draft'));
const json=JSON.stringify(report);
for(const sensitive of ['PRIVATE NOTE','PRIVATE UNMAPPED NOTE','DO NOT COPY',url,'javascript:alert','2024','2025-01-01'])
 assert.ok(!json.includes(sensitive),'Report should not contain '+sensitive);
assert.equal(inspect(slides).reviewStatus,'unknown');
assert.ok(inspect(slides).limitations.some(x=>x.includes('Pending notes cannot be determined')));
assert.equal(inspect(slides,{reviewPlan:null}).reviewStatus,'none-supplied');
assert.equal(inspect(slides,{hasDataDraft:false}).dataDraftStatus,'none-supplied');
assert.ok(!inspect(slides,{target:'pdf'}).issues.some(x=>x.code.startsWith('pptx-')));
assert.ok(!inspect(slides,{nativeChartTypes:[...require('../deck-preflight.js').defaultNativeTypes,'waterfall']}).issues.some(x=>x.code==='pptx-native-chart-unavailable'&&x.objectId==='block:independent'));
assert.ok(!inspect(slides).issues.some(x=>x.code==='source-retrieval-age'));
// Known data-source recipe, missing vs zero and a legitimate web source.
const numericOnly={name:'Source',width:820,height:480,project:{...chart,title:'Revenue (USD)',rows:[['A',0],['B',null]],source:'Web-sourced data',sourceLinks:[{title:'Source',url}],sourceNote:'Published source',sourceRows:[[url],[]],sourceRetrievedAt:'2026-01-02'}};
assert.equal(inspect([numericOnly]).issues.length,0);
const edited={...numericOnly,project:{...numericOnly.project,webDataEdited:true,sourceRows:[]}};
const editedIssues=inspect([edited]).issues;
assert.ok(editedIssues.some(x=>x.code==='source-data-edited'));
assert.ok(!editedIssues.some(x=>x.code==='row-source-coverage-incomplete'));
const badDate={...numericOnly,project:{...numericOnly.project,sourceRetrievedAt:'2025-02-30'}};
assert.ok(inspect([badDate]).issues.some(x=>x.code==='retrieval-date-unrecorded'));
const recipe={...numericOnly,project:{...chart,title:'Counts',source:'Uploaded datasets',queryAudit:{recipe:{tableSources:[{name:'private-workbook.xlsx'}]}}}};
assert.equal(inspect([recipe]).issues.length,0);
// A research note about sample size is not an illustrative dataset.
const respondentSample={...recipe,project:{...recipe.project,sourceNote:'Survey sample size: approved dataset'}};
assert.ok(!inspect([respondentSample]).issues.some(x=>x.code==='illustrative-data'));
// The real exported meeting-demo fixture and actual staged-plan schema.
const {sampleMeeting,proposeMeeting}=require('../deck-review.js');
const sample=sampleMeeting(chart);
const staged=proposeMeeting(sample.notes,sample.projects);
const demoSlides=sample.projects.map(project=>({project,width:820,height:480}));
const demoReport=inspect(demoSlides,{reviewPlan:staged});
assert.equal(demoReport.issues.filter(x=>x.code==='review-edits-staged').reduce((n,x)=>n+x.details.count,0),5);
assert.equal(demoReport.issues.filter(x=>x.code==='illustrative-data').length,2);
assert.equal(demoReport.summary.warning,0);
const blank={...numericOnly,project:{...chart,rows:[['A',null]],source:'Custom data'}};
assert.ok(inspect([blank]).issues.some(x=>x.code==='chart-no-numeric-values'));
assert.ok(!inspect([blank]).issues.some(x=>x.code==='source-unrecorded'));
const scatter={...numericOnly,project:{...numericOnly.project,type:'scatter',rows:[['Region A',1]],sourceRows:[[url]]}};
assert.ok(inspect([scatter]).issues.some(x=>x.code==='pptx-scatter-x-indexed'));
const bubble={...scatter,project:{...scatter.project,type:'bubble',headers:['Category','Revenue','Size'],rows:[['Region A',1,2]]}};
assert.ok(inspect([bubble]).issues.some(x=>x.code==='pptx-native-chart-unavailable'));
assert.throws(()=>inspect({project:chart}),TypeError);
// Browser globals use the same read-only implementation; no DOM required.
const browserContext=vm.createContext({URL});
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../deck-preflight.js'),'utf8'),browserContext);
assert.equal(typeof browserContext.ChartformDeckPreflight.inspect,'function');
assert.equal(JSON.stringify(browserContext.ChartformDeckPreflight.inspect(slides,{target:'pdf'})),JSON.stringify(inspect(slides,{target:'pdf'})));
// Public-style entry and Review command must keep the two independent script assets registered.
const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
assert.ok(html.indexOf('./deck-preflight.js?v=')>=0);
assert.ok(html.indexOf('./deck-preflight-ui.js?v=')>html.indexOf('./deck-preflight.js?v='));
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../deck-preflight-ui.js'),'utf8'),browserContext);
assert.equal(typeof browserContext.ChartformDeckPreflightUI.open,'function');
console.log('Deck preflight: deterministic issue IDs, source metadata, units, native export constraints, geometry, review visibility, PDF scope, browser parity and no mutation passed.');
