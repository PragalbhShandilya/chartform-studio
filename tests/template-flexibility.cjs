// Run the same editing and rendering expectations across the gallery so new templates inherit the shared controls.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const InfographicStudio = require('../infographics.js');

const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const app = read('app.js');
const section = (start, end) => {
 const from = app.indexOf(start);
 const to = app.indexOf(end, from + start.length);
 assert.ok(from >= 0 && to > from, 'Could not locate renderer section ' + start);
 return app.slice(from, to);
};
const metrics = { measureText: text => ({ width: text.length * 7 }) };
const context = vm.createContext({
 InfographicStudio,URL,
 document: { createElement: () => ({ getContext: () => metrics }) },
 DOMPoint: class {
  constructor(x, y) {
   this.x = x;
   this.y = y;
  }

  matrixTransform(transform) {
   return transform(this.x, this.y);
  }
 },
});
vm.runInContext([
 read('statistics.js'), read('category-layout.js'), read('motion-build.js'),
 section('const chartNumberFormats=', 'function stored('),
 section('const axislessTypes=', 'function notice('),
 section('function motionKey(', 'function drawMotionCurve('),
 section('const shapeGroups=', 'function openNoteContext('),
 section('function chartHeight(', 'const selectedChartObjects='),
 section('const categoryReorderTypes=', 'const indicators='),
 section('function unverifiedAIDataNotice(', 'function aiChartSourceChanges('),
 section('function safeChartSources(', 'function fillSourceLinks('),
 section('const overlayLimit=', 'function selectChartOverlay('),
 section('function waterfallBalances(', 'function chartValuesWithRunningBalance('),
 section('function applyPointStyleEdits(', 'function applyAIOverlayEdits('),
 section('const templateGroups=', 'function openTemplateProject('),
].join('\n'), context);

const { initial, chartProjects } = vm.runInContext('({initial, chartProjects:templateEntries.map(projectFromTemplate)})', context);
const infographicProjects = InfographicStudio.galleryPresets.map(([id]) => InfographicStudio.example(id, initial));

// Dense vertical image rankings stay editable, and the nested horizontal chart
// uses its actual panel aspect instead of hiding rows/labels in a letterbox.
// Synthetic labels and values only; reference benchmark images stay outside git.
{
 const rows=Array.from({length:39},(_,i)=>['Company '+String(i+1).padStart(2,'0'),39-i+.25]);
 const ranking={...initial,source:'Recreated from a chart image',referenceImage:'data:image/png;base64,dGVzdA==',
  projectKind:'infographic',title:'Dense reference',headers:['Company','Market cap'],rows,
  type:'horizontal',background:'#ffffff',color:'#031735',motion:'none',legend:false,markers:[],overlays:[],
  infographic:{format:'portrait',blocks:[{id:'dense-reference-chart',kind:'chart',title:'',chartType:'horizontal',
   x:224,y:105,width:372,height:900,series:1,color:'#031735',fill:'#ffffff',transparentBackground:true,
   chartOptions:{dataLabels:true,dataLabelSize:'20',dataLabelPosition:'outsideEnd',axisLabelSize:22,valueMin:0,valueMax:50,xTitle:'USD billions',legend:false}}]}};
 const sourceBefore=JSON.stringify(ranking);
 function measure(project){
  const markup=context.svg(-1,project,false,null,true);
  const box=markup.match(/<svg[^>]+viewBox="20 84 790 (\d+)"/);
  assert.ok(box,'nested chart viewBox');
  return {height:Number(box[1]),categories:(markup.match(/data-chart-edit="yAxis"[^>]*>\s*<title>Company /g)||[]).length,
   values:(markup.match(/class="data-label"/g)||[]).length,
   marks:(markup.match(/data-chart-row="\d+"/g)||[]).length,markup};
 }
 const dense=measure(ranking);
 assert.ok(dense.height>1700&&dense.height<=2400,dense.height);
 assert.equal(dense.categories,rows.length);
 assert.equal(dense.values,rows.length);
 assert.equal(dense.marks,rows.length);
 const changed=measure({...ranking,rows:rows.map((r,i)=>i?r:[r[0],44.25])});
 assert.notEqual(changed.markup,dense.markup);
 assert.equal(JSON.stringify(ranking),sourceBefore,'rendering does not edit the source project');
 const ordinary=measure({...ranking,source:'User draft',referenceImage:''});
 assert.ok(ordinary.height<760,'ordinary infographic panel retains previous geometry');
 const slide=context.svg(-1,{...ranking,infographic:null,projectKind:'slide',referenceImage:''},false,null,true);
 assert.doesNotMatch(slide,/viewBox="0 0 820 \d{4}"/,'ordinary slide never uses the tall reference height');
 console.log('Dense image ranking fills the portrait panel with 39 editable categories, marks and values; ordinary layouts unchanged.');
}

const editColor = '#d139b7';
const overlayColor = '#185fc9';
const geometryAttributes = /\b(?:d|points|x|y|cx|cy|r|rx|ry|width|height|transform|viewBox|data-plot)="([^"]*)"/g;
function assertValidGeometry(markup, label) {
 assert.match(markup, /^<svg\b/, label);
 for (const [, value] of markup.matchAll(geometryAttributes)) {
  assert.doesNotMatch(value, /NaN|Infinity|undefined/, label);
 }
}
function tooltipTargets(markup) {
 return [...markup.matchAll(/<[^>]+\b(?:data-chart-row|data-histogram-bin|data-chart-description)="[^"]+"[^>]*>\s*<title>[^<]+<\/title>/g)];
}

assert.equal(chartProjects.length, 49);
assert.equal(infographicProjects.length, 22);
const dimensional = chartProjects.find(project => project.columnDepth);
assert.ok(dimensional);
const depthMarkup = context.svg(-1, {...dimensional, rows:[['A',-2],['B',0],['C',3]]}, false, null, true);
assertValidGeometry(depthMarkup, 'Mixed 3D columns');
assert.equal((depthMarkup.match(/fill="url\(#column-light-/g)||[]).length,2);
assert.equal((depthMarkup.match(/data-draggable-bar=/g)||[]).length,3);
assert.doesNotMatch(context.svg(-1, {...dimensional, columnDepth:false}), /column-light-/);
for (const project of chartProjects) {
 const { title, type } = project;
 const before = JSON.stringify(project);
 const markup = context.svg(-1, project, false, null, true);
 assertValidGeometry(markup, title);
 assert.match(markup, /data-chart-element="title"[^>]+tabindex="0"/, title);
 const targets = tooltipTargets(markup);
 assert.ok(targets.length, title + ' has no chart mark with a tooltip and data identifier');

 const row = type === 'box' ? -1 : 0;
 const edit = { type: 'ellipse', lineStyle: 'dashed', color: overlayColor, text: '', rowIndex: row, seriesIndex: 0 };
 const height = context.chartHeight(project);
 const bounds = { left: 2, top: 9, right: 95, bottom: height - 2 };
 const overlay = context.overlayAtAnchor(edit, bounds, project);
 assert.equal(overlay.anchorSeries, project.headers[1], title);
 if (row >= 0) assert.equal(overlay.anchorCategory, project.rows[row][0], title);
 assert.ok(overlay.x - overlay.width / 2 >= 0 && overlay.x + overlay.width / 2 <= 100, title);
 assert.ok(overlay.y - overlay.height / 2 >= 0 && overlay.y + overlay.height / 2 <= 100, title);

 const changes = context.applyPointStyleEdits({ overlays: [overlay] }, project, [{
  blockId: '', rowIndex: row, seriesIndex: 0, color: editColor,
 }]);
 const edited = { ...project, ...changes };
 const editedMarkup = context.svg(-1, edited, false, null, true);
 const exportMarkup = context.svg(-1, edited);
 assertValidGeometry(editedMarkup, title + ' edited');
 assert.match(editedMarkup, /data-overlay="0"[^>]+tabindex="0"/, title);
 assert.match(editedMarkup, /data-overlay-outline=""[^>]+stroke="#185fc9"[^>]+stroke-dasharray=/, title);
 assert.match(exportMarkup, /data-overlay-outline=""[^>]+stroke="#185fc9"/, title);
 assert.doesNotMatch(exportMarkup, /data-overlay="0"/, title);
 assert.match(editedMarkup, /(?:fill|stroke)="#d139b7"/, title + ' mark color did not render');
 assert.match(exportMarkup, /(?:fill|stroke)="#d139b7"/, title + ' mark color did not survive export rendering');
 assert.equal(JSON.stringify(project), before, title + ' fixture was mutated');
}

for (const project of infographicProjects) {
 const { title } = project;
 const before = JSON.stringify(project);
 const blocks = InfographicStudio.normalize(project.infographic).blocks;
 const overlay = context.overlayAtAnchor(
  { type: 'arrow', lineStyle: 'solid', color: overlayColor, text: '', blockId: blocks[0].id, rowIndex: null, seriesIndex: null },
  { left: 730, top: 90, right: 815, bottom: 115 },
  project
 );
 const edited = { ...project, overlays: [overlay] };
 const markup = context.svg(-1, edited, false, null, true);
 const exportMarkup = context.svg(-1, edited);
 assertValidGeometry(markup, title);
 assert.match(markup, /data-infographic="true"/, title);
 assert.match(markup, /data-overlay="0"[^>]+tabindex="0"/, title);
 assert.match(exportMarkup, /stroke="#185fc9"/, title);
 assert.doesNotMatch(exportMarkup, /data-overlay="0"/, title);
 for (const block of blocks) {
  assert.ok(markup.includes('data-info-id="' + block.id + '"'), title + ' ' + block.id);
  assert.ok(markup.includes('data-info-drag="' + block.id + '"'), title + ' ' + block.id);
  assert.ok(markup.includes('data-info-resize="' + block.id + '"'), title + ' ' + block.id);
  if (block.kind === 'chart') assert.ok(markup.includes('data-info-edit-chart="' + block.id + '"'), title + ' ' + block.id);
 }
 assert.ok(tooltipTargets(markup).length, title + ' has no chart mark with a tooltip and data identifier');
 let recolorableBlocks = 0;
 for (const block of blocks) {
  if (!['chart', 'timeline', 'flow', 'wordcloud'].includes(block.kind)) continue;
  const columns = block.kind === 'chart' ? InfographicStudio.panelColumns(project, block) : [];
  const seriesIndex = (columns[0] || block.series || 1) - 1;
  const rowIndex = block.chartType === 'box' ? -1 : project.rows.findIndex(row => Number.isFinite(row[seriesIndex + 1]));
  assert.ok(rowIndex >= 0 || block.chartType === 'box', title + ' ' + block.id + ' has no bound data value');
  const changes = context.applyPointStyleEdits({}, project, [{ blockId: block.id, rowIndex, seriesIndex, color: editColor }]);
  const recolored = { ...project, ...changes };
  const recoloredMarkup = context.svg(-1, recolored, false, null, true);
  assert.match(recoloredMarkup, /(?:fill|stroke)="#d139b7"/, title + ' ' + block.id + ' mark color did not render');
  recolorableBlocks++;
 }
 assert.ok(recolorableBlocks > 0, title + ' has no recolorable data block');
 assert.equal(JSON.stringify(project), before, title + ' fixture was mutated');
}
// An unpainted line hit target still has data coordinates and a usable bounding box.
const hiddenLine = { ...chartProjects.find(project => project.type === 'line'), points: false };
assert.match(context.svg(-1, hiddenLine), /<circle data-chart-row="0" data-chart-series="0"[^>]+fill="transparent"/);
const hiddenMark = {
 dataset: { chartRow: '0', chartSeries: '0' },
 getBoundingClientRect: () => ({ left: 60, top: 72, right: 80, bottom: 92, width: 20, height: 20 }),
};
const lineRoot = {
 querySelectorAll: selector => selector === '[data-chart-row]' ? [hiddenMark] : [],
 getScreenCTM: () => ({ inverse: () => (x, y) => ({ x: (x - 20) / 2, y: (y - 12) / 2 }) }),
};
const anchor = context.overlayAnchorBounds(lineRoot, hiddenLine, { blockId: '', rowIndex: 0, seriesIndex: 0 });
assert.deepEqual({ ...anchor }, { left: 20, top: 30, right: 30, bottom: 40 });
assert.equal(context.overlayAnchorBounds(lineRoot, hiddenLine, { blockId: '', rowIndex: 0, seriesIndex: 1 }), null);

console.log('Template flexibility passed for all 49 charts and 22 infographics.');

// Render and export an editable box plot after reordering its actual
// series. Summary styles must move with the data rather than the slot.
{
 const source={...chartProjects.find(project=>project.type==='box'),
  headers:['Region','Actual','Plan'],
  rows:[['A',1,0],['B',1,null],['C',2,-2],['D',9,3],['E',21,0]],
  pointColors:{'-1:0':'#aa0000'},colourRules:[{column:2,op:'gte',a:0,color:'#00aa00'}],keepInk:true};
 const move=require('../category-layout.js').chartSeriesMove;
 const reordered={...source,...move(source,0,1)};
 for(const project of [source,reordered]){
  for(const editable of [false,true]){
   const markup=context.svg(-1,project,false,null,editable);
   assertValidGeometry(markup,'Reordered distribution chart');
   const seriesMarkup=name=>markup.match(new RegExp('<g class="markpoint"[^>]*data-hover-label="'+name+'"[^>]*>[\\s\\S]*?</g>'))?.[0];
   assert.match(seriesMarkup('Actual'),/fill="#aa0000"/);
   assert.match(seriesMarkup('Actual'),/Whiskers 1 to 21 · 0 flagged/);
   assert.match(seriesMarkup('Plan'),/fill="#00aa00"/);
   assert.doesNotMatch(markup,/21 · outside 1.5/);
  }
 }
 console.log('Distribution renderer and SVG export preserve data-bound colors and inclusive whiskers after series move.');
}

// KPI labels are chart content, including when the exported slide is an infographic.
for (const project of [...chartProjects,...infographicProjects]) {
 const readout={enabled:true,mode:'manual',value:'42',label:'Margin',note:'+5 pts',suffix:'%',color:'#de7201'};
 for(const editable of [true,false]){
  const output=context.svg(-1,{...project,readout},false,null,editable);
  assert.equal((output.match(/data-value-readout/g)||[]).length,1,project.title);
  assert.equal((output.match(/aria-label="Edit comparison /g)||[]).length,editable?3:0);
  const edited=context.svg(-1,{...project,readout:{...readout,boxes:{change:{x:15,y:45,text:'Custom & live',color:'#aabbcc'}}}},false,null,editable);
  assert.match(edited,/data-readout-box="change"[^]*?fill="#aabbcc"[^>]*>Custom &amp; live/);
  assert.match(output,/42%<\/text>/);
  assert.match(output,/\+5 pts<\/text>/);
 }
}
const latest=structuredClone(dimensional);
assert.equal(context.valueReadout(latest).join('|'),'$38M|Q4 ’25|↑ 73% YoY');
latest.rows.reverse();
assert.equal(context.valueReadout(latest)[2],'↑ 73% YoY');
latest.rows.find(r=>r[0]==='Q4 ’24')[1]=0;
assert.equal(context.valueReadout(latest)[2],'');
assert.equal(context.valueReadout({...latest,rows:[]}),null);
console.log('Value comparisons passed on all 71 templates, including export, reorder and zero baseline.');

// The selection frame must exclude independent headings. An automatic
// comparison uses measured text width until an editor sets a manual width.
{
 const chart={...dimensional,chartFrame:{x:30,y:22,scale:.75}};
 const output=context.svg(-1,chart,false,null,true);
 const sectionStart=output.indexOf('data-plot-frame="" transform="translate(30 22) scale(0.75)"');
 assert.ok(sectionStart>0);
 assert.ok(output.indexOf('data-chart-element="title"')>sectionStart);
 const change=output.match(/data-readout-box="change"[^]*?data-room="([\d.]+)"/);
 assert.ok(change&&Number(change[1])<150);
 const mixed=context.svg(-1,{...chart,readout:{...chart.readout,boxes:{change:{width:190,rotation:90,borderWidth:2,borderStyle:'dashed'}}}},false,null,true);
 assert.match(mixed,/data-readout-box="change" transform="rotate\(90 [^]*?stroke-dasharray="6 4"[^]*?data-room="190"/);
}

// Insert two independent charts, then reserve the bottom row for a KPI.
{
 const frame = vm.runInNewContext(section('function nextSlideFrame(', 'function addInfoBlock(')+';nextSlideFrame');
 const a = frame('chart',480,[]), b = frame('chart',480,[a]);
 assert.equal(a.y,b.y);
 assert.ok(b.x >= a.x+a.width+8);
 const k = frame('metric',480,[a,b]);
 assert.ok(k.y>=a.y+a.height+8 && k.y+k.height<=480);
 const weight = vm.runInNewContext(section('function outlineWeight(', 'function sync(')+';outlineWeight');
 assert.equal(weight({type:'rectangle'}),3);
 assert.equal(weight({type:'rectangle',borderWidth:0}),0);
 assert.equal(weight({type:'text'}),0);
}

// The same pivot must work across panel pixels, overlay percentages and
// live comparison boxes. A quarter-turn carries the member centre with it.
{
 const transform = vm.runInNewContext(section('function groupTransform(', 'function paintSlideGroup(')+';groupTransform');
 const member={item:{width:10,height:10},x:300,y:200,w:82,h:48,angle:0,font:20};
 const turn={cx:200,cy:200,dx:0,dy:0,angle:90,scale:1};
 const panel=transform({...member,info:true},turn,4.8);
 assert.equal(panel.x+panel.width/2,200);
 assert.equal(panel.y+panel.height/2,300);
 assert.equal(panel.rotation,90);
 const shape=transform(member,turn,4.8);
 assert.ok(Math.abs(shape.x*8.2-200)<1e-6);
 assert.equal(shape.y*4.8,300);
 assert.equal(shape.angle,90);
 const label=transform({...member,live:true},{...turn,scale:.75},4.8);
 assert.equal(label.size,15);
 assert.equal(label.y*4.8,275);
 const id='group-12345678-1234-1234-1234-123456789abc';
 const doc=InfographicStudio.normalize({format:'landscape',blocks:[{kind:'chart',groupId:id},{kind:'text',groupId:null}]});
 assert.equal(doc.blocks[0].groupId,id);
 assert.equal(doc.blocks[1].groupId,undefined);
}

// Two existing groups form a parent. Removing the parent must restore
// exactly the previous branches, even with ordinary legacy groupIds.
{
 const helpers=vm.runInNewContext(section('function groupPath(', 'function selectMember(')+';({groupPath,membership,exactGroup,groupBranch})');
 const {groupPath,membership,exactGroup,groupBranch}=helpers;
 const id=n=>'group-12345678-1234-1234-1234-123456789ab'+n;
 const rows=Array.from({length:6},(_,key)=>({key,item:{groupId:id(key<3?1:2)}}));
 const left=rows.slice(0,3),right=rows.slice(3);
 assert.equal(exactGroup(rows,rows),null);
 for(const r of rows)r.item=membership([id(0),...groupPath(r)]);
 assert.equal(exactGroup(rows,rows),id(0));
 assert.equal(exactGroup(rows,left),id(1));
 assert.equal(exactGroup(rows,right),id(2));
 assert.equal(exactGroup(rows,[left[0],right[0]]),null);
 const panel=InfographicStudio.normalize({format:'landscape',blocks:[{kind:'chart',...left[0].item}]}).blocks[0];
 assert.deepEqual([...groupPath({item:panel})],[id(0),id(1)]);
 for(const r of rows)r.item=membership(groupPath(r).slice(1));
 assert.equal(exactGroup(rows,rows),null);
 assert.equal(groupBranch(rows,id(2)).length,3);
 assert.equal(exactGroup(rows,left),id(1));
}

// A copied hierarchy gets fresh identities at every level, including
// siblings which share the parent but have different child memberships.
{
 const {cloneBranch,groupPath}=vm.runInNewContext(section('function groupPath(', 'function selectMember(')+section('function cloneBranch(', 'function pasteSlideObjects(')+';({cloneBranch,groupPath})');
 let id=0;
 const rows=Array.from({length:7},(_,i)=>({info:i<2,item:{id:'source'+i,groupId:'parent',subgroups:i===6?[]:['pair',i%2?'right':'left']}}));
 const next=()=>String(++id);
 const a=cloneBranch(rows,next),b=cloneBranch(rows,next);
 assert.equal(new Set([...a,...b].map(r=>r.item.id)).size,14);
 assert.equal(groupPath(a[0])[0],groupPath(a[6])[0]);
 assert.equal(groupPath(a[0])[2],groupPath(a[2])[2]);
 assert.notEqual(groupPath(a[0])[2],groupPath(a[1])[2]);
 assert.notEqual(groupPath(a[0])[0],groupPath(b[0])[0]);
 assert.equal(rows[0].item.groupId,'parent');
}
// Use a lightweight SVG stand-in to exercise the actual snap solver.
{
 const svg=()=>({setAttribute(){},append(){},querySelector(){return null},getScreenCTM:()=>({a:1,b:0,c:0,d:1})});
 const snap=vm.runInNewContext(section('function snapAlignment(', 'function resizeFrame(')+';snapAlignment',{document:{createElementNS:svg}});
 const box={x:20,y:30,width:100,height:10},target={x:200,y:60,width:100,height:10};
 const shift=snap(svg(),box,[target],178,27);
 assert.equal(shift.x,180);assert.equal(shift.y,30);
 assert.equal(snap(svg(),box,[target],178,27,{},true).x,178);
 assert.equal(snap(svg(),box,[target],79,0,{},false,{x:1}).x,80);
 assert.equal(snap(svg(),box,[{x:0,y:0,width:820,height:480}],337,205).x,340);
}

// A 90-degree east handle now points down. The edge should reach y=220
// and the opposite (west) edge must stay anchored at y=100.
{
 const svg=()=>({setAttribute(){},append(){},querySelector(){return null},getScreenCTM:()=>({a:1,b:0,c:0,d:1})});
 const snap=vm.runInNewContext(section('function snapAlignment(', 'function resizeFrame(')+';snapRotatedGrip',{document:{createElementNS:svg}});
 const box={x:100,y:125,width:100,height:50,rotation:90};
 const edge=snap(svg(),box,'e',[{x:250,y:220,width:100,height:35}],3,17,false);
 const result=InfographicStudio.resizeFrame(box,'e',edge.x,edge.y,1,1,800,480);
 assert.equal(result.width,120);
 assert.equal(result.y+result.height/2-result.width/2,100);
 assert.equal(result.y+result.height/2+result.width/2,220);
}

// Re-copy two independently edited charts from a different project. Their
// active measures should populate one editable sheet on a blank destination.
{
 const table=vm.runInNewContext(section('const tableKinds=new Set(', 'function copySlideObjects(')+';clipboardTable',{InfographicStudio});
 const make=(series,label,revenue,margin)=>({info:true,item:{kind:'chart',series,localTable:{headers:['Quarter','Revenue','Margin'],rows:[[label,revenue,margin]]}}});
 const regional={headers:['Region','Sales'],rows:[['North',65]]};
 const members=[make(1,'Q1',42,24),make(2,'Q1',18,27),make(1,'Q1',11,24),make(2,'Q2',18,31)];
 const out=table(members,regional);
 assert.deepEqual(Array.from(out.rows[0]),['Q1',42,27]);
 assert.ok(!members[0].item.localTable&&!members[1].item.localTable);
 assert.equal(members[2].item.localTable.rows[0][1],11);
 assert.equal(members[3].item.localTable.rows[0][0],'Q2');
 assert.equal(table([{info:false,item:{type:'text'}}],regional).rows.length,0);
 assert.equal(regional.rows[0][1],65);
}

// Exercise the same asynchronous action as keyboard and thumbnail-menu paste.
// A slide owns its track IDs. Project identity and sibling slides stay behind.
(async()=>{
 const source={projectName:'Quarterly',roomId:'source',deck:{slides:[null,{}]},
  rows:[['Q1',18,24]],motion:'build',motionElementOrder:['block:b','block:a'],
  motionElements:{'block:b':{duration:2,path:[[1,2],[3,4]]}},
  infographic:{blocks:[{id:'a',groupId:'g',subgroups:['inner','child'],localTable:{rows:[['Q1',18]]}},{id:'b'}]}};
 let clip,ready=true;
 const slides=[],context={state:source,structuredClone,activeSlide:0,chosenSlides:()=>[0],slideDeck:slides,maxProjectSlides:2,
  $:()=>({matches:()=>false}),notice:()=>{},prepareSlideChange:()=>ready,
  addProjectSlides:items=>slides.push(...items),objectClipboard:{save:value=>{clip=value;return true},load:()=>clip}};
 const run=vm.runInNewContext(section('function slideSnapshot(project)', '// Browser Edit menus,')+';slideClipboardAction',context);
 await run('copySlide');
 source.rows[0][1]=99;
 context.state={projectName:'Regional'};
 ready=false;await run('paste');assert.equal(slides.length,0);
 ready=true;await run('pasteSlide');
 const copy=slides[0];
 assert.equal(copy.projectName,'Regional');
 assert.ok(!('deck' in copy)&&!('roomId' in copy));
 assert.equal(copy.rows[0][1],18);
 assert.deepEqual(copy.motionElementOrder,source.motionElementOrder);
 assert.deepEqual(copy.infographic,source.infographic);
 copy.motionElements['block:b'].path[0][0]=9;
 copy.infographic.blocks[0].localTable.rows[0][1]=77;
 await run('paste');await run('paste');
 assert.equal(slides.length,2);
 assert.deepEqual(slides[1].motionElements,source.motionElements);
 assert.equal(slides[1].infographic.blocks[0].localTable.rows[0][1],18);
 console.log('Whole-slide clipboard passed for nested groups, tracks, independent data, drafts and deck limits.');
})().catch(error=>{console.error(error);process.exitCode=1});

// Check multi-slide copy, stale reads and all-or-nothing capacity limits.
(async()=>{
 const make=n=>({title:'Slide '+n,rows:[['Q1',n]],motionElementOrder:['block:'+n],
  infographic:{blocks:[{id:n,subgroups:['branch','leaf']}]},projectName:'Source'});
 let pick=[0,2,3],clip,inserted=null;
 const c={structuredClone,state:make(3),slideDeck:[0,1,2,3].map(n=>({project:make(n)})),activeSlide:3,maxProjectSlides:4,
  chosenSlides:()=>pick,prepareSlideChange:()=>true,notice:()=>{},$:()=>({matches:()=>false}),
  addProjectSlides:(slides,next)=>{inserted={slides,next}},objectClipboard:{save:v=>{clip=v},load:()=>clip}};
 const run=vm.runInNewContext(section('function slideSnapshot(project)','// Browser Edit menus,')+';slideClipboardAction',c);
 await run('copySlide');
 c.state=make(9);c.state.projectName='Destination';c.activeSlide=0;c.slideDeck=[{project:c.state},{}];pick=[0];
 await run('paste');assert.equal(inserted,null);
 c.slideDeck.pop();
 const pending=run('paste');pick=[1];await pending;assert.equal(inserted,null);
 pick=[0];await run('pasteSlide');assert.equal(inserted.next,1);
 assert.deepEqual(Array.from(inserted.slides,s=>s.rows[0][1]),[0,2,3]);
 for(const s of inserted.slides){
  assert.equal(s.projectName,'Destination');
  assert.deepEqual(s.infographic.blocks[0].subgroups,['branch','leaf']);
  assert.equal(s.motionElementOrder[0],'block:'+s.rows[0][1]);
 }
 console.log('Multi-slide order, capacity, data, animation IDs and navigation guard passed.');
})().catch(error=>{console.error(error);process.exitCode=1});
