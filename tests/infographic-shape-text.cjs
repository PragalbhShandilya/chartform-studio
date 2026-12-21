// Render geometry in isolation. The chart callback fails if a vector block unexpectedly requests a chart.
const assert=require('node:assert/strict');
const studio=require('../infographics.js');
const box={x:50,y:75,width:120,height:40};
const shape={...box,id:'guide',kind:'shape',shapeType:'line',color:'#231045',strokeWidth:2};
const label={...box,id:'label',kind:'text',body:'Speed to answers',highlight:'#f0eebb',fontSize:12};
function render(block,options){
 const project={title:'Research methods',headers:['Method','Value'],rows:[],background:'#ffffff',
  infographic:{format:'portrait',blocks:[block]}};
 return studio.render(project,()=>assert.fail('Expected an infographic shape or text block'),options);
}
function endpoints(svg){
 const values=svg.match(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)"/);
 return values.slice(1).map(Number);
}

assert.deepEqual(endpoints(render(shape)),[50,95,170,95]);
assert.deepEqual(endpoints(render({...shape,width:10})),[55,75,55,115]);
assert.deepEqual(endpoints(render({...shape,lineDirection:'down'})),[50,75,170,115]);
assert.deepEqual(endpoints(render({...shape,lineDirection:'up'})),[50,115,170,75]);
assert.deepEqual(endpoints(render({...shape,lineDirection:'horizontal',width:10})),[50,95,60,95]);
assert.deepEqual(endpoints(render({...shape,lineDirection:'vertical'})),[110,75,110,115]);
assert.match(render({...shape,lineDash:'dashed'}),/<line [^>]*stroke-dasharray="6 4"/);
assert.match(render({...shape,shapeType:'ellipse',lineDash:'dotted'}),/<ellipse [^>]*stroke-dasharray="0 5" stroke-linecap="round"/);
assert.doesNotMatch(render({...shape,lineDash:'dashed',strokeWidth:0}),/stroke-dasharray/);
assert.doesNotMatch(render({...shape,lineDash:'solid'}),/stroke-dasharray/);
assert.doesNotMatch(render({...shape,lineDash:'" onload="oops',lineDirection:'bogus'}),/onload|stroke-dasharray/);
const rotated=render({...label,rotation:-90},{editable:true});
// Rotate the entire selection (including its hit area and grips) around the label.
assert.match(rotated,/<g class="info-block" transform="rotate\(-90 110 95\)"[^>]*>/);
assert.match(rotated,/<rect [^>]+fill="#f0eebb"/);
assert.equal((rotated.match(/data-info-resize=/g)||[]).length,8);
assert.match(rotated,/Speed to answers/);
assert.match(rotated,/<rect class="info-frame" [^>]*x="50" y="75" width="120" height="40"/);
assert.match(render({...label,rotation:220}),/rotate\(180 110 95\)/);
assert.doesNotMatch(render({...label,rotation:'45" onload="oops'}),/rotate\(|onload/);
assert.match(render({...shape,rotation:45}),/rotate\(/);
console.log('Infographic geometry preserves legacy guide directions and renders editable diagonal, dashed, dotted, and rotated elements.');
const routed={...shape,shapeType:'path',body:'M 0 0 Q 50 100 100 0 L 100 100 Z'};
assert.match(render(routed),/M 50 75 Q 110 115 170 75 L 170 115 Z/);
assert.match(render({...routed,width:200}),/Q 150 115 250 75/);
assert.doesNotMatch(render({...routed,body:'M 0 0 L NaN 5 " onload="bad'}),/NaN|onload=/);

{
 const frame={borderColor:'#3c5bec',borderWidth:6,borderStyle:'double',frameFill:'#fcf5d3'};
 assert.deepEqual(studio.frameOptions(frame),frame);
 assert.deepEqual(studio.frameOptions({borderColor:'url(#bad)',borderWidth:Infinity,borderStyle:'malformed',frameFill:'none'}),{});
 for(const item of [label,{...shape,shapeType:'ellipse'}]){
  const output=render({...item,...frame,transparentBackground:true});
  assert.equal((output.match(/stroke="#3c5bec" stroke-width="2"/g)||[]).length,2);
  assert.match(output,/fill="#fcf5d3"/);
  assert.match(render({...item,...frame,borderStyle:'dashed'}),/stroke-dasharray="18 12"/);
  assert.doesNotMatch(render({...item,...frame,borderWidth:0,frameFill:'transparent'}),/stroke="#3c5bec"|fill="#fcf5d3"/);
 }
 const code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
 const renderOverlay=require('node:vm').runInNewContext(code.slice(code.indexOf('const shapeGroups='),code.indexOf('const chartLabelMetrics='))+'\nchartOverlayMarkup',{
  InfographicStudio:studio,chartFonts:{system:'Arial'},document:{createElement:()=>({getContext:()=>({measureText:()=>({width:42})})})},
  colorHex:value=>/^#[0-9a-f]{6}$/i.test(value),overlayUnitY:()=>4.8,overlayLimit:Number,escape:String
 });
 for(const type of ['rectangle','oval','star5','text','arrow']){
  const item={...frame,type,color:'#112233',text:'Sample',x:30,y:40,width:15,height:10};
  const output=renderOverlay(item,false,{});
  assert.equal((output.match(/stroke="#3c5bec" stroke-width="2"/g)||[]).length,2);
  if(type!=='arrow')assert.match(output,/fill="#fcf5d3"/);
  assert.doesNotMatch(output,/NaN|undefined/);
 }
}
