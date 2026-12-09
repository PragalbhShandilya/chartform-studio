const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const initial={rows:[['Demo',1]],headers:['Category','Value'],pointColors:{},overlays:[]};
const chart={title:'Regional sales',type:'bar',headers:['Region','Units sold'],rows:[['North',120],['South',75],['East',160],['West',95]],color:'#1d7ed8'};
const result={message:'Recreated.',chart,pointStyleEdits:[{blockId:'',rowIndex:2,seriesIndex:0,color:'#e65926'}],overlayEdits:[{type:'ellipse',rowIndex:2,seriesIndex:0}],requestPlan:[]};
let committed;
const context=vm.createContext({initial,state:{...initial,projectName:'Image project'},location:{hostname:'example.com'},
 aiRequestPayload:()=>({conversation:[{role:'user',message:'Use readable labels'}],conversationSummary:[]}),hasWorkingDataDraft:()=>false,preferredAIFormat:()=>'chart',setAITaskProgress:()=>{},
 fetch:async()=>({ok:true,json:async()=>result}),
 applyPointStyleEdits:(changes,base,edits)=>{assert.equal(changes.rows,chart.rows);assert.equal(base,initial);assert.equal(edits,result.pointStyleEdits);return {...changes,pointColors:{'2:0':edits[0].color}};},
 applyAIOverlayEdits:(changes,base,edits)=>{assert.equal(changes.pointColors['2:0'],'#e65926');assert.equal(edits,result.overlayEdits);return {...changes,overlays:edits};},
 applyAIChartChanges:(changes,newSlide,request)=>{assert.equal(request,result);committed=changes;},
});
vm.runInContext(source.slice(source.indexOf('async function recreateChartImage('),source.indexOf('function researchSourceCount(')),context);
(async()=>{
 await context.recreateChartImage('Recreate',{referenceImage:'data:image/png;base64,test'},{throwIfAborted(){}});
 assert.equal(committed.pointColors['2:0'],'#e65926');assert.equal(committed.rows,chart.rows);assert.equal(committed.overlays.length,1);
 assert.equal(committed.projectName,'Image project');assert.equal(committed.source,'Recreated from a chart image');
 console.log('Image recreation applies per-mark styles, annotations and final verification before commit.');
})().catch(e=>{console.error(e);process.exitCode=1;});
