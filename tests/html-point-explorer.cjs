// Actual standalone export renderer parity + DOM-runtime checks without launching a browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),{join}=require('node:path'),vm=require('node:vm');
const InfographicStudio=require('../infographics.js');
const read=name=>fs.readFileSync(join(__dirname,'..',name),'utf8'),current=read('app.js');
function harness(app){
 const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)};
 const metrics={measureText:t=>({width:t.length*7})};
 const context=vm.createContext({InfographicStudio,URL,document:{createElement:()=>({getContext:()=>metrics})},DOMPoint:class{constructor(x,y){this.x=x;this.y=y}matrixTransform(transform){return transform(this.x,this.y)}}});
 vm.runInContext([
  read('statistics.js'),read('category-layout.js'),read('motion-build.js'),
  section('const chartNumberFormats=','function stored('),
  section('const axislessTypes=','function notice('),section('function motionKey(','function drawMotionCurve('),section('const shapeGroups=','function openNoteContext('),
  section('function chartHeight(','const selectedChartObjects='),section('const categoryReorderTypes=','const indicators='),section('const overlayLimit=','function selectChartOverlay('),
  section('function applyPointStyleEdits(','function applyAIOverlayEdits('),
  section('const templateGroups=','function openTemplateProject('),
  section('function spreadsheetCsv(','function analysisCoverage('), section('function analysisCoverage(','function renderAnalysisDetails('),
  section('function unverifiedAIDataNotice(','function aiChartSourceChanges('),section('function safeChartSources(','function fillSourceLinks('),section('function chartDataTable(','function chartTableView('),
  section('function renderBuildCue(','let presentationBuildRequest='),
  section('function exportAnalysisDetails(','function chartPng(')
 ].join('\n'),context);
 const {initial,templates}=vm.runInContext('({initial,templates:templateEntries.map(projectFromTemplate)})',context);
 return {context,initial,templates,export:(p,v={})=>{context.svg.lightSequence=0;return context.exportHtml(p,v)},svg:p=>{context.svg.lightSequence=0;return context.svg(-1,p,true,null,false)}};
}
const fast=harness(current);
const fixture={...fast.initial,title:'Fixture </script>',headers:['Category','Actual','Plan'],rows:[['Q1',0,null],['Q1',-12.3456789,2],['<tag>',null,3]],source:'Example source',sourceLinks:[{url:'https://example.test/chart',title:'Synthetic provenance'}],motion:'none',type:'bar'};
const verifyMarkup=type=>{
 const p={...fixture,type,points:false},html=fast.export(p,{column:1,direction:'descending'});
 assert.ok(html.includes(fast.svg(p)),type+' exact SVG included');
 assert.match(html,/data-chart-explorer data-horizontal="(true|false)"/);
 assert.match(html,/data-chart-row="0" data-chart-series="0"/);
 assert.match(html,/data-chart-row="1" data-chart-series="0"/);
 assert.match(html,/data-chart-row="1" data-chart-series="1"/);
 assert.match(html,/data-chart-row="2" data-chart-series="1"/);
 assert.doesNotMatch(html,/data-chart-row="0" data-chart-series="1"/);
 assert.doesNotMatch(html,/data-chart-row="2" data-chart-series="0"/);
 assert.match(html,/<td>0<\/td><td data-missing>/);
 assert.match(html,/<td>-12\.3456789<\/td>/);
 assert.match(html,/Fixture &lt;\/script&gt;/);
 assert.match(html,/&lt;tag&gt;/);
 assert.match(html,/data-initial-sort="1"/);
 assert.ok(html.indexOf('(function bindOrdinaryHtmlExplorer')<html.indexOf('(function bindChartDataSearch'));
 assert.match(html,/https:\/\/example\.test\/chart/);
 return html;
};
for(const type of ['bar','horizontal','line'])verifyMarkup(type);
const excluded=[{...fixture,type:'pie'},{...fixture,motion:'fade'},{...fixture,motion:'build',motionTrigger:'click'},{...fixture,motion:'build',motionTrigger:'automatic'},{...fixture,columnDepth:true},{...fixture,comboSecondaryAxis:true},{...fixture,headers:['Category','Actual'],rows:[['Q1',null]]}];
for(const p of excluded.slice(0,-1))assert.doesNotMatch(fast.export(p),/data-chart-explorer/);
if(process.env.STAGE88_BASELINE_APP){
 const base=harness(fs.readFileSync(process.env.STAGE88_BASELINE_APP,'utf8'));
 const fixtures=[...fast.templates,...InfographicStudio.galleryPresets.map(([id])=>InfographicStudio.example(id,fast.initial)),...excluded];
 let count=0;
 for(const p of fixtures)for(const motion of ['none','fade','stagger','reveal','build']){
  const variant={...p,motion},view={column:1,direction:'descending'};
  if(!fast.context.ordinaryHtmlExplorerEligible(variant)){
   assert.ok(fast.export(variant,view)===base.export(variant,view),p.title+' '+motion);count++;
  }
 }
 for(const type of ['bar','horizontal','line'])assert.equal(fast.svg({...fixture,type}),base.svg({...fixture,type}));
 console.log('Actual prior HTML byte parity for '+count+' excluded variants and all three eligible SVGs.');
}
function fakeRuntime(type,malformed=''){
 const target=(value,missing=false)=>({textContent:value,hasAttribute:key=>key==='data-missing'&&missing});
 const row=(label,...values)=>({cells:[target(label),...values.map(v=>target(v===null?'—':String(v),v===null))]});
 const originals=[row('Q1',0,null),row('Q1',-12.3456789,2),row('<tag>',null,3)];
 const heading=[target('Category'),target('Actual'),target('Plan')];
 const table={querySelectorAll:selector=>selector==='tbody tr'?originals:heading};
 const tableRoot={querySelector:()=>table};
 const marks=[],surfaceEvents={},rootEvents={},readout={textContent:''},live={textContent:''};
 const mark=(i,j)=>{const classes=new Set();const m={getAttribute:name=>name==='data-chart-row'?String(i):String(j),classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)},closest:()=>m,classes};marks.push(m);return m};
 const zero=mark(0,0),negative=mark(1,0),plan=mark(1,1),last=mark(2,1);
 if(malformed==='duplicate')mark(1,1);
 if(malformed==='missing')mark(0,1);
 if(malformed==='absent')marks.pop();
 const surface={querySelectorAll:()=>marks,contains:node=>marks.includes(node),addEventListener:(name,fn)=>surfaceEvents[name]=fn};
 const graphic={querySelector:()=>surface};
 const root={hidden:true,querySelector:selector=>selector.includes('readout')?readout:live,getAttribute:()=>String(type==='horizontal'),addEventListener:(name,fn)=>rootEvents[name]=fn};
 fast.context.bindOrdinaryHtmlExplorer(root,graphic,tableRoot);
 return {root,readout,live,zero,negative,plan,last,originals,surfaceEvents,rootEvents,press(key){let prevented=false;rootEvents.keydown({key,preventDefault:()=>prevented=true});assert.equal(prevented,true)}};
}
for(const type of ['bar','horizontal','line']){
 const r=fakeRuntime(type);assert.equal(r.root.hidden,false);
 // Sorting or filtering the existing table cannot remap the captured row identity.
 r.originals.reverse();r.originals[0].hidden=true;
 r.rootEvents.focus();assert.match(r.readout.textContent,/category 1 of 3.*Actual.* · 0$/);
 assert.equal(r.zero.classes.has('html-chart-point-active'),true);
 r.press(type==='horizontal'?'ArrowRight':'ArrowDown');assert.match(r.readout.textContent,/category 1 of 3.*Plan.*Missing value/);assert.equal(r.zero.classes.size,0);
 r.press(type==='horizontal'?'ArrowDown':'ArrowRight');assert.match(r.readout.textContent,/category 2 of 3.*Plan.* · 2$/);
 r.press(type==='horizontal'?'ArrowLeft':'ArrowUp');assert.match(r.readout.textContent,/category 2 of 3.*Actual.*-12\.3456789$/);
 const previousLive=r.live.textContent;r.surfaceEvents.pointerover({target:r.last,pointerType:'mouse'});assert.equal(r.live.textContent,previousLive);assert.match(r.readout.textContent,/<tag>.* · 3$/);
 r.rootEvents.focus();assert.equal(r.live.textContent,r.readout.textContent);
 r.surfaceEvents.click({target:r.negative});assert.match(r.live.textContent,/-12\.3456789$/);
 r.press('Escape');assert.equal(r.negative.classes.size,0);assert.equal(r.live.textContent,'Selection cleared.');
}
for(const problem of ['duplicate','missing','absent'])assert.equal(fakeRuntime('bar',problem).root.hidden,true);
console.log('Actual SVG/HTML markup plus scoped runtime verified: three chart types, duplicate labels, exact numeric text, zero vs missing, sorted-table snapshot, arrow/pointer/tap and malformed marks.');
