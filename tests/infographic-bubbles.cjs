// Follow linked data, labels and cropped artwork as individual bubbles move or change size.
const assert=require('node:assert/strict');
const I=require('../infographics.js');

const bubble=(rowIndex,x,y,radius=.08,extra={})=>({rowIndex,x,y,radius,color:'#f0c476',...extra});
const crop={x:10,y:20,width:8,height:3};
const block={id:'funding',kind:'bubbles',width:600,height:700,x:30,y:30,series:2,bubbleNumberFormat:'usdCompact',
 bubbleItems:[bubble(0,.22,0,.15,{crop,body:'Ignored status'}),bubble(1,0,.35,.07,{body:'Bootstrapped'}),
  bubble(2,.62,.6,.045,{crop}),bubble(3,.76,.8,.06,{body:'Undisclosed'}),
  bubble(4,.2,.85,.06),bubble(2,.99,.99),bubble(5,1.2,.98),bubble(6,.5,.5,-1)]};
const asset='data:image/png;base64,AAAA';
const project={title:'Startup board',background:'#ffffff',decimals:1,headers:['Company','Round','USD'],
 rows:[['Featured & Co',1,3500000],['New company',null,null],['Smaller firm',2,64740],['<Not known>',null,null],['Zero value',2,0]],
 referenceImage:asset,infographic:{format:'portrait',blocks:[block]}};
const render=value=>I.render(value,()=>'<svg/>');
const initial=structuredClone(project);
const svg=render(project);
assert.deepEqual(project,initial);
assert.equal((svg.match(/class="markpoint info-bubble"/g)||[]).length,5);
assert.equal((svg.match(/data:image\/png;base64,AAAA/g)||[]).length,1);
assert.equal((svg.match(/<use href="#bubble-reference-funding-/g)||[]).length,2);
assert.match(svg,/viewBox="0 0 600 700" overflow="hidden" data-info-bubbles/);
assert.match(svg,/data-info-bubble="0" data-chart-row="0" data-chart-series="1" transform="translate\(132 0\)"/);
assert.match(svg,/data-info-bubble="1"[^>]*transform="translate\(0 244\.99999999999997\)"/);
assert.match(svg,/Featured &amp; Co · \$3\.5 Mn · 3500000/);
assert.match(svg,/>\$64\.74K<\/text>/);
assert.match(svg,/>\$0<\/text>/);
assert.match(svg,/>Bootstrapped<\/text>/);
assert.match(svg,/&lt;Not known&gt; · Undisclosed/);
assert.doesNotMatch(svg,/Ignored status|<Not known>|NaN|undefined|Infinity/);
const normalized=I.normalize(project.infographic).blocks[0];
assert.deepEqual(normalized.bubbleItems[0].crop,crop);
assert.notEqual(normalized.bubbleItems[0].crop,crop);
assert.equal(normalized.bubbleItems.length,5);
const bounded=I.normalize({blocks:[{...block,bubbleItems:Array.from({length:45},(_,i)=>bubble(i,.3,.4))}]}).blocks[0];
assert.equal(bounded.bubbleItems.length,40);
const edited={...project,rows:[['Featured & Co',1,2700000],...project.rows.slice(1)]};
assert.match(render(edited),/>\$2\.7 Mn<\/text>/);
const noImage=render({...project,referenceImage:'https://example.invalid/logo'});
assert.match(noImage,/>Featured &amp; Co<\/text>/);
assert.doesNotMatch(noImage,/<image|example\.invalid/);
const colored={...project,infographic:{format:'portrait',blocks:[{...block,chartOptions:{pointColors:{'0:1':'#112233'}}}]}};
assert.match(render(colored),/<circle r="90" fill="#112233"/);

const listeners={};
const attributes=new Map([['transform','translate(132 0)']]);
const marker={dataset:{infoBubble:'0'},getAttribute:key=>attributes.get(key),setAttribute:(key,value)=>attributes.set(key,value)};
const group={dataset:{infoId:block.id},removeAttribute(){}};
const root={getScreenCTM:()=>({inverse(){}}),querySelector:()=>null};
const container={
 addEventListener(name,handler){(listeners[name]??=[]).push(handler);},
 querySelector(selector){return selector===':scope > svg'?root:group;},
 hasPointerCapture:()=>false,setPointerCapture(){},releasePointerCapture(){},
};
const DOMPointBefore=global.DOMPoint;
global.DOMPoint=class{constructor(x,y){this.x=x;this.y=y;}matrixTransform(){return this;}};
try{
 const commits=[];
 I.bindEditor(container,{project:()=>project,selection:()=>new Set([block.id]),change:(id,changes)=>commits.push({id,...changes})});
 const event=(name,x,y,altKey=false)=>{
  const target={closest(selector){if(selector==='[data-info-bubble]')return marker;if(selector==='[data-info-id]')return group;return null;}};
  for(const handler of listeners[name])handler({target,clientX:x,clientY:y,pointerId:1,button:0,altKey,preventDefault(){},stopImmediatePropagation(){}});
 };
 event('pointerdown',162,30);
 event('pointermove',222,100);
 assert.equal(attributes.get('transform'),'translate(192 70)');
 event('pointerup',222,100);
 assert.equal(attributes.get('transform'),'translate(132 0)');
 assert.deepEqual(commits[0].bubbleItems[0],{...normalized.bubbleItems[0],x:.32,y:.1});
 event('pointerdown',222,30,true);
 event('pointermove',252,30,true);
 event('pointerup',252,30,true);
 assert.equal(commits[1].bubbleItems[0].radius,.2);
 event('pointerdown',162,30);
 event('pointermove',222,100);
 event('pointercancel',222,100);
 assert.equal(attributes.get('transform'),'translate(132 0)');
 assert.equal(commits.length,2);
}finally{global.DOMPoint=DOMPointBefore;}
console.log('Native infographic bubble checks passed: bound values, statuses, reusable logo crops, clipped geometry, direct move and radius edits.');
