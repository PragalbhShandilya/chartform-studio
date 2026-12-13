// Verify drawing and dragging take priority over hover handling when pointer targets overlap.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const start=source.indexOf('chartExplorer.onpointermove=');
const handler=source.slice(start,source.indexOf('\n};',start)+3);
let placed=0,moved=0,hover=0;
const context=vm.createContext({chartExplorer:{},state:{infographic:{}},chartMarkDrag:null,chartCategoryDrag:null,multipleObjectDrag:null,chartElementDrag:null,placement:{},overlayDrag:null,
 moveOverlayPlacement:()=>placed++,moveChartOverlay:()=>moved++,refreshMultipleSelection:()=>{},clearChartReadout:()=>hover++});
vm.runInContext(handler,context);
const event={target:{closest:()=>null}};
context.chartExplorer.onpointermove(event);assert.equal(placed,1);assert.equal(hover,0);
context.placement=null;context.overlayDrag={};context.chartExplorer.onpointermove(event);assert.equal(moved,1);assert.equal(hover,0);
context.overlayDrag=null;context.chartExplorer.onpointermove(event);assert.equal(hover,1);
console.log('Infographic overlay pointer routing prioritizes drawing and moving over hover.');
