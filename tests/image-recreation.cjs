const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const initial={rows:[['Demo',1]],headers:['Category','Value'],pointColors:{},overlays:[]};
const chart={title:'Regional sales',subtitle:'Units sold',type:'bar',headers:['Region','Original','New'],
 rows:[['North',120,145],['South',75,100],['East',160,195],['West',95,110]],
 color:'#1d7ed8',seriesColors:{1:'#e65926'},background:'#ffffff',legend:true,motion:'none'};
const result={message:'Recreated.',chart,pointStyleEdits:[{blockId:'',rowIndex:2,seriesIndex:1,color:'#e65926'}],
 overlayEdits:[{blockId:'',type:'text',text:'East leads',rowIndex:2,seriesIndex:1},{blockId:'',type:'arrow',rowIndex:2,seriesIndex:1}],requestPlan:[]};
let committed,mode='chart',providerResult=result;
const context=vm.createContext({initial,state:{...initial,projectName:'Image project'},location:{hostname:'example.com'},
 aiRequestPayload:()=>({conversation:[{role:'user',message:'Use readable labels'}],conversationSummary:[]}),hasWorkingDataDraft:()=>false,preferredAIFormat:()=>mode,setAITaskProgress:()=>{},
 fetch:async()=>({ok:true,json:async()=>providerResult}),
 heatmapLabelInk:()=> '#000000',chartCanvasHeight:()=>480,
 applyPointStyleEdits:(changes,base,edits)=>{
  assert.equal(changes.rows,chart.rows);
  assert.equal(base,initial);
  const panel=changes.infographic?.blocks.find(block=>block.kind==='chart');
  assert.equal(edits[0].blockId,panel?.id??'');
  assert.equal(edits[0].seriesIndex,1);
  return {...changes,pointColors:{'2:1':edits[0].color}};
 },
 applyAIOverlayEdits:(changes,base,edits)=>{
  assert.equal(changes.pointColors['2:1'],'#e65926');
  const panel=changes.infographic?.blocks.find(block=>block.kind==='chart');
  assert.equal(edits.length,2);
  assert.ok(edits.every(edit=>edit.blockId===(panel?.id??'')&&edit.rowIndex===2&&edit.seriesIndex===1));
  return {...changes,overlays:edits};
 },
 applyAIChartChanges:(changes,newSlide,request)=>{assert.equal(request,providerResult);committed=changes;},
});
vm.runInContext(source.slice(source.indexOf('function recreateChartImagePage('),source.indexOf('function researchSourceCount(')),context);
(async()=>{
 const recreate=()=>context.recreateChartImage('Recreate',{referenceImage:'data:image/png;base64,test'},{throwIfAborted(){}});
 await recreate();
 assert.equal(committed.pointColors['2:1'],'#e65926');assert.equal(committed.rows,chart.rows);assert.equal(committed.overlays.length,2);
 assert.equal(committed.projectName,'Image project');assert.equal(committed.source,'Recreated from a chart image');
 mode='infographic';
 await recreate();
 const blocks=Array.from(committed.infographic.blocks);
 assert.deepEqual(blocks.map(block=>block.kind),['text','text','chart']);
 assert.deepEqual(blocks.slice(0,2).map(block=>block.body),['{{title}}','{{subtitle}}']);
 assert.equal(blocks[2].series,0);
 assert.equal(blocks[2].chartType,'bar');
 assert.equal(blocks[2].chartOptions.legend,true);
 assert.equal(blocks[2].chartOptions.chartHeight,undefined);
 assert.equal(blocks[2].chartOptions.compactPanel,true);
 assert.equal(context.recreateChartImagePage({...chart,chartHeight:400}).infographic.blocks[2].chartOptions.chartHeight,400);
 assert.equal(committed.seriesColors[1],'#e65926');
 assert.equal(result.pointStyleEdits[0].blockId,'');
 const native={format:'landscape',blocks:[{id:'regional-bars',kind:'chart',chartType:'bar',chartSeries:[1,2]}]};
 providerResult={...result,chart:{...chart,infographic:native},
  pointStyleEdits:result.pointStyleEdits.map(edit=>({...edit,blockId:'regional-bars'})),
  overlayEdits:result.overlayEdits.map(edit=>({...edit,blockId:'regional-bars'}))};
 await recreate();
 assert.equal(committed.infographic,native);
 console.log('Image recreation applies per-mark styles, annotations and final verification before commit.');
})().catch(e=>{console.error(e);process.exitCode=1;});
