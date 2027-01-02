// Start with synthetic phone screenshots, then follow a simulated image response into editable Studio content.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const InfographicStudio=require('../infographics.js');
const screenshotBounds=vm.runInNewContext(source.slice(source.indexOf('function screenshotArtworkBounds('),source.indexOf('function trimScreenshotArtwork('))+'\nscreenshotArtworkBounds');
{
 const width=64,height=160;
 const screenshot=new Uint8ClampedArray(width*height*4);
 function fillRows(pixels,top,bottom,color,xStart=0,xEnd=width){
  for(let y=top;y<bottom;y++)for(let x=xStart;x<xEnd;x++)pixels.set(color,(y*width+x)*4);
 }
 const black=[0,0,0,255],paper=[241,229,214,255];
 fillRows(screenshot,0,height,black);
 fillRows(screenshot,32,126,paper);
 fillRows(screenshot,121,126,[190,12,27,255],0,56);
 fillRows(screenshot,5,8,[248,248,248,255],4,18);
 fillRows(screenshot,146,155,[248,248,248,255],6,30);
 assert.deepEqual({...screenshotBounds(screenshot,width,height)},{top:32,height:94});
 const chart=new Uint8ClampedArray(screenshot.length);
 fillRows(chart,0,height,paper);
 fillRows(chart,38,102,[38,86,94,255],6,52);
 assert.equal(screenshotBounds(chart,width,height),null);
 const darkChart=new Uint8ClampedArray(screenshot.length);
 fillRows(darkChart,0,height,black);
 fillRows(darkChart,55,116,[248,248,248,255],10,46);
 assert.equal(screenshotBounds(darkChart,width,height),null);
 const transparent=new Uint8ClampedArray(screenshot.length);
 fillRows(transparent,32,126,paper);
 assert.equal(screenshotBounds(transparent,width,height),null);
}
const regionDetector=vm.runInNewContext(source.slice(source.indexOf('function detectReferenceRegions('),source.indexOf('function referenceRegionCandidates('))+'\ndetectReferenceRegions');
{
 const width=160,height=120,pixels=new Uint8ClampedArray(width*height*4).fill(255);
 function mark(x,y){
  const i=(y*width+x)*4;
  pixels.set([202,25,56,255],i);
 }
 for(let x=12;x<=148;x++){mark(x,12);mark(x,106);}
 for(let y=12;y<=106;y++){mark(12,y);mark(148,y);}
 for(let x=12;x<=44;x++)for(let y=12;y<=44;y++)if((x-12)**2+(y-12)**2<=32**2)mark(x,y);
 for(let y=70;y<=82;y++)for(let x=124;x<=132;x++)mark(x,y);
 const [motif,edge,...others]=regionDetector(pixels,width,height);
 assert.equal(others.length,0);
 assert.equal(motif.edge,undefined);
 assert.ok(motif.x<8&&motif.x+motif.width>=44/width*100);
 assert.ok(motif.y<11&&motif.y+motif.height<45);
 assert.equal(edge.edge,true);
}
const initial={rows:[['Demo',1]],headers:['Category','Value'],pointColors:{},overlays:[]};
// Use a known table to isolate style and annotation routing from image recognition.
const chart={title:'Regional sales',subtitle:'Units sold',type:'bar',headers:['Region','Original','New'],
 rows:[['North',120,145],['South',75,100],['East',160,195],['West',95,110]],
 color:'#1d7ed8',seriesColors:{1:'#e65926'},background:'#ffffff',legend:true,motion:'none'};
const referenceRegions=[{id:1,x:61,y:45,width:10,height:8}];
const result={message:'Recreated.',chart,pointStyleEdits:[{blockId:'',rowIndex:2,seriesIndex:1,color:'#e65926'}],
 overlayEdits:[{blockId:'',type:'text',text:'East leads',rowIndex:2,seriesIndex:1},{blockId:'',type:'arrow',rowIndex:2,seriesIndex:1}],requestPlan:[]};
let committed,mode='chart',providerResult=result;
const gate=require('../ai-context-preview.js');let reviewedImage=0;
const context=vm.createContext({initial,InfographicStudio,aiProjectConsentScope:Object.freeze({}),refreshAIProjectConsentControls:()=>{},ChartformContextPreview:{dispatch:(body,options)=>gate.dispatch(body,{...options,review:async manifest=>{reviewedImage++;assert.match(manifest.included.join(' '),/Reference image/);return 'send'}})},state:{...initial,projectName:'Image project'},location:{hostname:'example.com'},
 aiRequestPayload:()=>({conversation:[{role:'user',message:'Use readable labels'}],conversationSummary:[]}),hasWorkingDataDraft:()=>false,preferredAIFormat:()=>mode,setAITaskProgress:()=>{},
 fetch:async(_url,{body})=>{
  assert.deepEqual(JSON.parse(body).referenceImageSize,{width:1000,height:1400});
  assert.deepEqual(JSON.parse(body).referenceRegions,referenceRegions);
  return {ok:true,json:async()=>providerResult};
 },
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
// This pre-existing isolated image flow has no mounted composer receipt.
// Execute the production empty-private-scope fallback rather than mocking the
// new functions or evaluating unrelated immediate DOM listener installation.
vm.runInContext(source.slice(source.indexOf('const aiContextRequestScopes='),source.indexOf('const aiContextOwner='))+
 source.slice(source.indexOf('function requireCurrentAIResponse('),source.indexOf('// This is the browser side of the AI contract.'))+
 source.slice(source.indexOf('function recreateChartImagePage('),source.indexOf('function researchSourceCount(')),context);
(async()=>{
 const recreate=()=>context.recreateChartImage('Recreate',{referenceImage:'data:image/png;base64,test',referenceImageSize:{width:1000,height:1400},referenceRegions},{throwIfAborted(){}});
 await recreate();
 assert.equal(committed.pointColors['2:1'],'#e65926');assert.equal(committed.rows,chart.rows);assert.equal(committed.overlays.length,2);
 assert.equal(committed.projectName,'Image project');assert.equal(committed.source,'Recreated from a chart image');
 assert.equal(committed.referenceImageSize,undefined);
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
 const native={format:'landscape',blocks:[{id:'regional-bars',kind:'chart',chartType:'bar',chartSeries:[1,2]},
  {kind:'text',body:String.raw`Top lines\nSecond line`}]};
 providerResult={...result,chart:{...chart,infographic:native},
  pointStyleEdits:result.pointStyleEdits.map(edit=>({...edit,blockId:'regional-bars'})),
  overlayEdits:result.overlayEdits.map(edit=>({...edit,blockId:'regional-bars'}))};
 await recreate();
 assert.equal(committed.infographic.blocks[1].body,'Top lines\nSecond line');
 assert.equal(native.blocks[1].body,String.raw`Top lines\nSecond line`);
 assert.equal(reviewedImage,3,'Each distinct image recreation was reviewed');
 console.log('Image recreation applies per-mark styles, annotations and final verification before commit.');
})().catch(e=>{console.error(e);process.exitCode=1;});

const poster={...chart,headers:['Category','Value'],rows:[],markers:[],infographic:{format:'portrait',blocks:[
 {id:'figure',kind:'text',body:'$12 M+',x:48,y:120,width:250,height:80,fontSize:42},
]}};
const nodes=new Map();
const element=()=>({
 children:[],attributes:{},style:{},classList:{toggle(){}},
 append(...children){this.children.push(...children)},
 replaceChildren(...children){this.children=children},
 setAttribute(name,value){this.attributes[name]=value},
});
const node=id=>{
 if(!nodes.has(id))nodes.set(id,element());
 return nodes.get(id);
};
node('pointCompare').open=true;
node('chart').querySelector=selector=>{assert.equal(selector,'[data-comparison-footer]');assert.doesNotMatch(node('chart').innerHTML||'',/data-comparison-footer/);return null};
// Exercise data-free posters through controls that normally expect rows.
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));
const timeline=vm.createContext({
 state:poster,activeSlide:0,$:node,document:{createElement:element},chartExplorer:node('chart'),
 location:{hash:'#studio'},editingInfoChart:null,assistantRequest:null,hasWorkingDataDraft:()=>false,hasFormulaDrafts:()=>false,
 chosenSlides:()=>[0],selectedChartObjects:new Set(),annotationUI:require('../comparison-annotation-ui.js'),
 lineTypes:[],overlayIndex:-1,previewProject:()=>timeline.state,
 showChartDataIssue(){},clearChartReadout(){},prepareChartKeyboardMarks(){},
 bindInfographicView(){},refreshInfoSelection(){},fitNewSurface(){},selectChartOverlay(){},
 refreshMultipleSelection(){},renderMarkers(){},
 svg:(_focus,project)=>project.infographic?InfographicStudio.render(project,()=>'<svg/>'):'<svg/>',
});
vm.runInContext(section('function nativeSummaryProject(p){','function svg('),timeline);
vm.runInContext([section('function knownWBTargetAllowed(){','function knownWBCapture('),section('function annotationLive(){','function annotationNewId('),section('function annotationMessage(result){',"$('openComparisonAnnotation').onclick=")].join('\n'),timeline);
vm.runInContext(section('let comparedProjectRows,','function displayedIssueRow('),timeline);
vm.runInContext(section('function drawPlayhead(){','function seek(index){'),timeline);
timeline.renderTimeline();
timeline.renderTimeline();
assert.match(node('chart').innerHTML,/\$12 M\+/);
assert.equal(node('position').value,'0 / 0');
assert.equal(node('scrub').max,0);
assert.equal(node('scrub').attributes['aria-valuetext'],'No data points');
assert.equal(node('playhead').hidden,true);
for(const id of ['scrub','back','forward','play','addMarker'])assert.equal(node(id).disabled,true);
assert.equal(node('pointCompareHint').textContent,'Add data points to compare them.');
assert.equal(node('compareFrom').disabled,true);
// The actual new native-summary discriminator must not classify ordinary recreated
// posters as summaries. A marked snapshot without native modules fails closed.
assert.equal(vm.runInContext('nativeSummaryProject(state)',timeline),false);
assert.equal(node('openComparisonAnnotation').disabled,true,'recreated infographic is not annotation eligible');
assert.equal(node('removeComparisonAnnotation').hidden,true,'no comparison binding exists');
timeline.state={...poster,portableExecutiveSummary:{kind:'unverified'}};
assert.equal(vm.runInContext('nativeSummaryProject(state)',timeline),true);
timeline.renderTimeline();
assert.match(node('chart').innerHTML,/NEEDS REVIEW/);
assert.doesNotMatch(node('chart').innerHTML,/\$12 M\+/);
node('pointCompare').open=false;
timeline.state={...chart,markers:[]};
timeline.renderTimeline();
assert.equal(node('position').value,'1 / 4');
assert.equal(node('scrub').attributes['aria-valuetext'],'North');
assert.equal(node('playhead').hidden,false);
for(const id of ['scrub','back','forward','play','addMarker'])assert.equal(node(id).disabled,false);

for(const [name] of [...InfographicStudio.presets,...InfographicStudio.galleryPresets]){
 const infographic=InfographicStudio.resultLayout(name,poster);
 assert.ok(infographic.blocks.length,name);
 assert.match(InfographicStudio.render({...poster,infographic},()=>'<svg/>'),/data-infographic/,name);
}
assert.deepEqual(poster.rows,[]);
console.log('Empty-table image recreations render through timeline and comparison sync without inventing rows.');
