// These fixtures intentionally separate the largest column from the fastest growth.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const slice=name=>{
 const start=src.indexOf('function '+name+'(');
 assert.notEqual(start,-1);
 return src.slice(start,src.indexOf('\n}',start)+2);
};
const project={headers:['Month','Orders'],type:'bar',rows:'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov'.split(' ').map((m,i)=>[m+' 2026',[200,190,210,200,220,200,235.9,222,235,260,245][i]])};
const original=structuredClone(project);
let result,removed=0;
const context=vm.createContext({
 state:project,crypto,structuredClone,slideDeck:[{}],activeSlide:0,location:{hash:'#studio'},editingInfoChart:false,chartCanvasHeight:()=>500,requireAppliedChartDrafts(){},svg:()=>'',overlayUnitY:()=>5,chartHeight:()=>500,
 canonicalOverlayType:t=>t,centeredShape:t=>t==='rectangle',overlayTextWidth:()=>48,
 document:{createElement:()=>({style:{},setAttribute(){},querySelector:()=>({}),remove(){removed++}}),body:{append(){}}},
 overlayAnchorBounds(_root,p,{rowIndex:i}){return {left:60+i*60,right:100+i*60,top:400-p.rows[i][1],bottom:400,tip:{x:80+i*60,y:400-p.rows[i][1]},obstacles:[]}},
 update(patch){result=patch.overlays}
});
vm.runInContext(['identifyOverlays','monthlyAnnotationLabel','monthlyAnnotationIntent','monthlyAnnotationDecimal','monthlyAnnotationRate','monthlyAnnotationPercent','monthlyAnnotationPlan','applyMonthlyAnnotation','overlayPlacementBox','anchoredTextPosition','overlayAtAnchor','overlayEditReply'].map(slice).join('\n'),context);
const plan=(prompt,p=project)=>context.monthlyAnnotationPlan(context.monthlyAnnotationIntent(prompt),p);
const high='add a dotted box around the largest positive month-over-month percentage increase';
assert.equal(plan(high).end,6);
assert.equal(plan(high).number,'17.95');
assert.equal(plan(high,{...project,rows:[...project.rows].reverse()}).end,4);
assert.equal(plan('find the highest % change online'),null);
assert.equal(plan('add a dotted box around the highest sales'),null);
assert.throws(()=>plan(high,{...project,headers:[...project.headers,'Prices']}));
for(const rows of [
 [['Jan',0],['Feb',20]],[['Jan',10],['Feb',null]],[['Jan',10],['Mar',11]],
 [['Jan',10],['Jan',11]],[['Jan',10],['Feb',11],['Mar',12.1]],[['Jan',10],['Feb',8]],
 [['Jan 2025',10],['Feb',20]]
])assert.throws(()=>plan(high,{...project,rows}));
context.applyMonthlyAnnotation(plan(high),project);
assert.equal(result.length,2);
const [text,box]=result;
assert.equal(text.text,'+17.95%');assert.equal(box.lineStyle,'dotted');
const label=context.overlayPlacementBox(text,project),frame=context.overlayPlacementBox(box,project);
assert(frame.top<label.top&&frame.left<label.left&&frame.right>label.right&&frame.bottom>=400);
const withBox={...project,overlays:result};
assert.equal(plan('include 17.95 in the dotted box',withBox).previous.id,box.id);
assert.throws(()=>plan('include 18 in the dotted box',withBox));
const arrow='add an arrow showing the drop from october to november';
assert.throws(()=>plan(arrow.replace('drop','rise')));
assert.throws(()=>plan(arrow.replace('october','december')));
context.applyMonthlyAnnotation(plan(arrow),project);
const [a]=result,near=(x,y)=>assert(Math.abs(x-y)<1e-8);
near(a.x*8.2,620);near(a.y*5,140);
near((a.x+a.width)*8.2,680);near((a.y+a.height)*5,155);
assert.equal(removed,2);assert.deepEqual(project,original);
assert.equal(context.overlayEditReply(Array(10).fill({type:'text',operation:'update'}),project),'I updated 10 labels.');
console.log('PASS monthly growth, reversed rows, invalid comparisons, annotation bounds, arrow endpoints and batch feedback');
