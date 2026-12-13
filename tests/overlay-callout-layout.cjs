// Check available space around chart marks before placing annotation text and its pointer.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const mark=(left,top,right,bottom,dataset={})=>({
 dataset,
 getBoundingClientRect:()=>({left:100+left/2,top:50+top/2,right:100+right/2,bottom:50+bottom/2,width:(right-left)/2,height:(bottom-top)/2}),
});
const target=mark(324,220,374,370,{chartRow:'0',chartSeries:'1',overlayTip:'top'});
const otherBar=mark(370,145,430,370,{chartRow:'0',chartSeries:'0',overlayTip:'top'});
const valueLabel=mark(337,189,361,213);
const heading=mark(245,90,445,112);
const scope={dataset:{infoId:'sales'},querySelectorAll:()=>[target,otherBar]};
const boxes=[target,otherBar,valueLabel,heading];
const root={
 querySelectorAll:selector=>selector==='[data-info-id]'?[scope]:selector==='[data-chart-row]'?[target,otherBar]:selector==='text.data-label'?[valueLabel]:boxes,
 getScreenCTM:()=>({inverse:()=>({})}),
};
const api=vm.runInNewContext(
 source.slice(source.indexOf('function overlayAnchorBounds('),source.indexOf('async function readHostedChartResponse('))+
 '\n({overlayAnchorBounds,applyAIOverlayEdits,overlayAtAnchor,overlayPlacementBox})',
 {
  chartHeight:project=>project.infographic?820:480,
  overlayUnitY:project=>project.infographic?8.2:4.8,
  InfographicStudio:{normalize:doc=>doc,panelColumns:(_project,block)=>block.chartSeries},
  canonicalOverlayType:type=>type,
  centeredShape:type=>['rectangle','oval'].includes(type),
  chartFonts:{system:'sans-serif'},
  overlayTextMetrics:{measureText:()=>({width:104})},
  identifyOverlays:overlays=>overlays.slice(),
  svg:()=>'<svg/>',
  document:{createElement:()=>({style:{},setAttribute(){},querySelector:()=>root,remove(){}}),body:{append(){}}},
  DOMPoint:class{
   constructor(x,y){Object.assign(this,{x,y});}
   matrixTransform(){return {x:(this.x-100)*2,y:(this.y-50)*2};}
  },
 },
);
const chart={headers:['Region','2025','2026'],rows:[['East',350,290]],overlays:[]};
const infographic={...chart,infographic:{format:'square',blocks:[
 {id:'sales',kind:'chart',chartType:'bar',chartSeries:[1,2],x:200,y:80,width:340,height:350},
]}};
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
for(const [project,blockId] of [[chart,''],[infographic,'sales']]){
 const labelEdit={type:'text',text:'East leads',color:'#222222',lineStyle:'solid',blockId,rowIndex:0,seriesIndex:1,position:'above',fontSize:12};
 const {overlays:[label,arrow]}=api.applyAIOverlayEdits({},project,[{...labelEdit,type:'arrow',text:''},labelEdit]);
 const bounds=api.overlayAnchorBounds(root,project,labelEdit,true);
 const labelBox=api.overlayPlacementBox(label,project);
 assert.equal(label.fontSize,12);
 assert.ok(labelBox.bottom<=bounds.top-20);
 assert.ok(bounds.obstacles.every(box=>!overlaps(labelBox,box)),JSON.stringify(labelBox));
 assert.ok(!overlaps(labelBox,api.overlayPlacementBox(arrow,project)));
 const arrowBox=api.overlayPlacementBox(arrow,project);
 const labelObstacle={left:337,right:361,top:189,bottom:213};
 assert.ok(!overlaps(arrowBox,labelObstacle));
 assert.ok(Math.abs((arrow.x+arrow.width)*8.2-326)<1e-8);
 assert.ok(Math.abs((arrow.y+arrow.height)*(blockId?8.2:4.8)-220)<1e-8);
 const arrowEdit={...labelEdit,type:'arrow',text:''};
 const clear=api.overlayAtAnchor(arrowEdit,{...api.overlayAnchorBounds(root,project,arrowEdit),label:labelBox,valueLabels:[]},project);
 assert.ok(Math.abs((clear.x+clear.width)*8.2-349)<1e-8);
 const existing={...label,id:'overlay-existing'};
 const next=api.applyAIOverlayEdits({},{...project,overlays:[existing]},[{...labelEdit,position:undefined}]).overlays[1];
 assert.ok(!overlaps(api.overlayPlacementBox(existing,project),api.overlayPlacementBox(next,project)));
 const moved=api.applyAIOverlayEdits({},{...project,overlays:[existing]},[
  {...labelEdit,operation:'update',overlayId:existing.id,position:'left'},
 ]).overlays[0];
 assert.equal(moved.id,existing.id);
 assert.ok(api.overlayPlacementBox(moved,project).right<bounds.left);
}

const implicit={type:'text',text:'East leads',lineStyle:'solid',color:'#222222'};
const crowded={left:324,right:374,top:220,bottom:370,obstacles:[{left:200,right:490,top:140,bottom:220}]};
const auto=api.overlayAtAnchor(implicit,crowded,chart);
assert.equal(auto.fontSize,14);
assert.ok(!overlaps(api.overlayPlacementBox(auto,chart),crowded.obstacles[0]));
assert.throws(()=>api.overlayAtAnchor({...implicit,position:'above'},crowded,chart),/not enough clear space/);
console.log('Callout placement avoids chart marks, value labels and existing overlays, and connects paired arrows to their marks.');
