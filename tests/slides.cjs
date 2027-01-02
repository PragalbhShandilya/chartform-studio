// Exercise slide creation, editing and reopening with a simulated Studio environment.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const InfographicStudio = require('../infographics.js');

const app = readFileSync(join(__dirname, '../app.js'), 'utf8');
const section = (first, last) => app.slice(app.indexOf(first), app.indexOf(last));
const form = {};
const elements = new Map([['addSlidesForm', form]]);
const context = vm.createContext({
  structuredClone,
  window: {innerWidth:800,innerHeight:600},
  $: id => elements.get(id) || {},
  datasetRevisionAppearance: () => ({}),
  InfographicStudio,
  crypto: {randomUUID: () => 'test-block-id',getRandomValues: value=>require('node:crypto').webcrypto.getRandomValues(value)},
  recoveredStudio: null,
  explicitSortStateVersion: 0, // Match the initial production deck epoch.
  svg: (_, project) => project.title,
  chartHeight: project => InfographicStudio.formats[project.infographic?.format] || 480,
});
vm.runInContext(`
  const initial={title:'Revenue', type:'line', headers:['Quarter','Revenue'], rows:[['Q1',24]], projectName:'Deck'};
  Object.assign(initial,{color:'#000000',background:'#ffffff'});
  const chartTypes=['bar','line','donut'];
  const colorHex=value=>/^#[0-9a-f]{6}$/i.test(value);
  function readCsv(){throw Error('No data rows in CSV');}
  let state=structuredClone(initial), editingInfoChart=null, baseline=null, selectedInfoBlocks;
  const undoStack=[], redoStack=[];
  let linkedMetricInvalidations=0;
  function invalidateLinkedMetricScope(){linkedMetricInvalidations++}
  function clearSlideEditor(){}
  function applyState(project){state=project}
  let mayChangeSlide=true;
  function prepareSlideChange(){return mayChangeSlide}
  function showSlide(index){activeSlide=index;state=slideDeck[index].project}
  function notice(){}
  function update(change){state={...state,...change}}
  function selectStudioSection(){} function refreshInfoSelection(){} function selectChartOverlay(){} const selectedChartObjects=new Set(); let activeLayer;
  ${section('function recoverableProject(', 'if(recoverableProject(recoveredProject))')}
  ${section('function projectFileData(', "$('projectFile').onchange=")}
  ${section('function nextSlideFrame(', 'function alignInfoBlocks(')}
  ${section('const maxProjectSlides=', 'const chartAliases=')}
  ${section('function openSlideActions(', 'function renderSlideStrip()')}
  ${section('function storeCurrentSlide()', 'function clearSlideEditor()')}
  ${section('function openDeckProject(', 'function slideStartFields()')}
  ${section('function annotationNewId(){','function annotationDeckWitness(){')}
  ${section('function nativeSummaryProject(p){','function nativeSummarySources(){')}
  ${section("$('addSlidesForm').onsubmit=", "function reorderedSlides(")}
`, context);
const run = code => vm.runInContext(code, context);
// The real slide-copy helper preserves ordinary slides and rekeys only valid
// comparison owners. Conflicted or mismatched identities must not be healed.
assert.equal(run("(()=>{const p={title:'Ordinary'};return comparisonNewSlide(p)===p})()"),true);
assert.equal(run("(()=>{const p={comparisonChartId:'chart:old',comparisonAnnotation:{kind:'dataBoundComparison',version:1,chartId:'chart:old',note:'keep'}};const q=comparisonNewSlide(p);return q!==p&&/^chart:[a-f0-9]{32}$/.test(q.comparisonChartId)&&q.comparisonChartId!==p.comparisonChartId&&q.comparisonAnnotation.chartId===q.comparisonChartId&&q.comparisonAnnotation.note==='keep'&&p.comparisonAnnotation.chartId==='chart:old'})()"),true);
assert.equal(run("(()=>{const p={comparisonChartId:'chart:old',comparisonAnnotation:{kind:'dataBoundComparison',version:1,chartId:'chart:other'}};return comparisonNewSlide(p)===p})()"),true);
assert.equal(run("(()=>{const p={comparisonIdentityConflict:true,comparisonChartId:'chart:old',comparisonAnnotation:{kind:'dataBoundComparison',version:1,chartId:'chart:old'}};return comparisonNewSlide(p)===p})()"),true);


const mode = {value: 'variants'};
const count = {valueAsNumber: 1};
const status = {};
elements.set('slideStart', mode);
elements.set('slideQuantity', count);
elements.set('addSlidesStatus', status);
elements.set('slideLayout', {value: 'report'});
elements.set('addSlidesDialog', {close() {}});
elements.set('slideVariants', {querySelectorAll: () => [
  {value: 'bar', dataset: {label: 'Column'}},
  {value: 'donut', dataset: {label: 'Donut'}},
]});
const submit = () => form.onsubmit({preventDefault() {}});
const slides = () => Array.from(context.window.ChartformDeck.getSlides(), slide => slide.name);

submit();
assert.deepEqual(slides(), ['Revenue', 'Revenue · Column', 'Revenue · Donut']);
assert.equal(run('activeSlide'), 1);
// The production export discriminator must hold native summaries rather
// than passing their stale numeric/text snapshot into generic exports.
run("state={...state,portableExecutiveSummary:{kind:'unverified'}}");
assert.throws(()=>context.window.ChartformDeck.getSlides(), e=>e.code==='EXECUTIVE_SUMMARY_EXPORT');
run("delete state.portableExecutiveSummary;storeCurrentSlide()");

run("state.rows[0][1]=99; state.title='Edited revenue'");
assert.equal(run('slideDeck[0].project.rows[0][1]'), 24);
assert.equal(run('slideDeck[2].project.rows[0][1]'), 24);

mode.value = 'infographic';
submit();
assert.deepEqual(slides(), ['Revenue', 'Edited revenue', 'Slide 3', 'Revenue · Donut']);
assert.equal(context.window.ChartformDeck.getSlides()[2].height, 1060);
for (const through of [
  'JSON.parse(JSON.stringify(serializeDeckProject()))',
  'JSON.parse(JSON.stringify({id:"Deck",project:serializeDeckProject()})).project',
]) {
  const invalidations=run("linkedMetricInvalidations");
  run(`openDeckProject(${through})`);
  assert.equal(run("linkedMetricInvalidations"),invalidations+1,"Installing a replacement deck invalidates linked-metric review");
  assert.deepEqual(slides(), ['Revenue', 'Edited revenue', 'Slide 3', 'Revenue · Donut']);
  assert.equal(run('activeSlide'), 2);
  assert.equal(run('slideDeck[1].project.rows[0][1]'), 99);
}
assert.throws(() => run('readSlideDeck({active:2,slides:[{},null]}, value=>value)'), /invalid slide list/);

mode.value = 'chart';
count.valueAsNumber = 27;
submit();
assert.match(status.textContent, /up to 30/);
assert.equal(context.window.ChartformDeck.getSlideCount(), 4);
count.valueAsNumber = 26;
submit();
assert.equal(context.window.ChartformDeck.getSlideCount(), 30);
count.valueAsNumber = 1;
submit();
assert.equal(context.window.ChartformDeck.getSlideCount(), 30);

run('openDeckProject({...initial,title:"Legacy chart"})');
assert.deepEqual(slides(), ['Legacy chart']);
assert.equal(run('serializeDeckProject().deck'), undefined);

const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
assert.match(html, /<select id="slideStart"><option value="blank">Blank slide<\/option>/);
assert.match(html, /<select id="newProjectLayout"><option value="blank">Blank canvas<\/option>/);
assert.deepEqual(InfographicStudio.layout('blank').blocks, []);

mode.value = 'blank';
count.valueAsNumber = 2;
submit();
assert.deepEqual(slides(), ['Legacy chart', 'Slide 2', 'Slide 3']);
assert.equal(run('state.infographic.format'), 'widescreen');
assert.equal(run('state.infographic.blocks.length'), 0);
assert.equal(run('slideDeck[2].project.infographic.blocks.length'), 0);
assert.equal(run('recoverableProject(state)'), true);
assert.doesNotMatch(InfographicStudio.render(run('state'), () => ''), /<g[^>]*class="info-block"/);

run('openDeckProject(JSON.parse(JSON.stringify(serializeDeckProject())), project => {if (!recoverableProject(project)) throw Error("Invalid saved slide"); return project;})');
assert.equal(run('state.infographic.blocks.length'), 0);
run('addInfoBlock("text")');
assert.equal(run('state.infographic.blocks[0].kind'), 'text');
assert.equal(run('slideDeck[2].project.infographic.blocks.length'), 0);

console.log('Project slide checks passed: blank and template slides, editable empty canvases, independent data, mixed slide order, project round trips and 30-slide limit');
// Check contextual actions against the slide that was actually selected.

const slideRail = html.match(/<section class="slide-rail"[\s\S]*?<\/section>/)[0];
assert.doesNotMatch(slideRail, /<h[1-6]\b|slideActionsButton/);
assert.match(slideRail, /id="addSlides"/);
// Reusing a preview must not keep its original slide as the action target.
{
  const button={dataset:{slide:'1'}}, actions=[];
  vm.runInNewContext(section('button.oncontextmenu=event=>openSlideActions(', "button.addEventListener('mousedown',e=>{if(e.shiftKey)"), {
    button, index:1,
    openSlideActions:(i,b)=>{assert.equal(b,button);actions.push(['menu',i])},
    chooseThumbnail:i=>actions.push(['click',i])
  });
  button.dataset.slide='15';
  button.onclick({});
  button.oncontextmenu({});
  button.onkeydown({key:'F10',shiftKey:true});
  button.onkeydown({key:'ContextMenu'});
  button.onkeydown({key:'F10'});
  assert.deepEqual(actions,[['click',15],['menu',15],['menu',15],['menu',15]]);
}

let focused,opened=false,shows=0;
const target={
  focus(){focused=this},
  getBoundingClientRect(){return {left:32,bottom:145}},
};
const firstAction={focus(){focused=this}};
const popover={
  matches(){return opened},
  showPopover({source}){assert.equal(source,target);opened=true;shows++},
  hidePopover(){opened=false},
  querySelector(){return firstAction},
  offsetWidth:224,offsetHeight:200,style:{},
};
elements.set('slideActions',popover);
Object.assign(context,{target,event:{
  type:'contextmenu',clientX:795,clientY:595,preventDefault(){this.prevented=true},
}});
run('openSlideActions(2,target,event)');
assert.equal(context.event.prevented,true);
assert.equal(run('activeSlide'),2);
assert.equal(run('state.title'),'Slide 3');
assert.equal(focused,firstAction);
assert.deepEqual(popover.style,{left:'564px',top:'388px'});
run('mayChangeSlide=false; openSlideActions(1,target,event)');
assert.equal(shows,1);
assert.equal(opened,false);
assert.equal(run('activeSlide'),2);
context.event.type='keydown';
run('mayChangeSlide=true; openSlideActions(1,target,event)');
assert.equal(run('activeSlide'),1);
assert.equal(run('state.title'),'Slide 2');
assert.deepEqual(popover.style,{left:'32px',top:'145px'});
console.log('Slide context menu checks passed for target selection, dirty draft guard, keyboard anchor, viewport and toolbar.');
// Preserve editable posters even when there is no underlying data table.

run(`
 const emptyPoster={...initial,title:'Static poster',rows:[],referenceImage:'data:image/png;base64,dGVzdA==',infographic:{format:'portrait',blocks:[
  {id:'figure',kind:'text',body:'$4 M+'},
  {id:'motif',kind:'image',body:'reference',crop:{x:10,y:20,width:25,height:25}},
  {id:'border',kind:'shape'},
 ]}};
 addProjectSlides([emptyPoster]);
`);
assert.equal(run('recoverableProject(state)'),true);
assert.equal(run('recoverableProject({...state,infographic:null})'),false);
assert.equal(run('recoverableProject({...state,infographic:{...state.infographic,blocks:[{kind:"metric"}]}})'),false);
run('openDeckProject(JSON.parse(JSON.stringify(serializeDeckProject())), normalizeProjectFileSlide)');
assert.equal(run('state.rows.length'),0);
assert.equal(run('state.infographic.blocks[0].body'),'$4 M+');
assert.equal(run('state.referenceImage'),'data:image/png;base64,dGVzdA==');
assert.equal(run('state.infographic.blocks[1].crop.x'),10);
run(`
 const oldReference={...emptyPoster,source:'Recreated from a chart image',infographic:{format:'portrait',blocks:[
  {id:'heading',kind:'text',x:40,y:30,width:500,height:100,fontSize:28,body:String.raw\`Heading\\nSecond Line\\r\\nThird line\`},
  {id:'literal',kind:'text',body:String.raw\`literal \\\\n\`},
 ]}};
 openDeckProject(JSON.parse(JSON.stringify(oldReference)),normalizeProjectFileSlide);
`);
assert.equal(run('state.infographic.blocks[0].body'),'Heading\nSecond Line\nThird line');
assert.equal(run('state.infographic.blocks[1].body'),String.raw`literal \\n`);
assert.match(InfographicStudio.render(run('state'),()=>'<svg/>'),/>Heading<\/text>.*>Second Line<\/text>.*>Third line<\/text>/);
assert.equal(run('normalizeProjectFileSlide({...oldReference,source:"Custom data"}).infographic.blocks[0].body'),
 String.raw`Heading\nSecond Line\r\nThird line`);
console.log('Data-free poster recovery and project export preserve exact editable content and crops.');

// A drag is a move of existing entries, including collaboration IDs and
// histories. Exhaustively exercise each insertion gap with five slides.
run(section('function reorderedSlides(', 'function reorderThumbnails('));
for(let mask=1;mask<32;mask++)for(let gap=0;gap<=5;gap++){
 const deck=Array.from({length:5},(_,i)=>({roomId:i,undo:[i]}));
 const selected=deck.filter((_,i)=>mask&(1<<i));
 const rest=deck.filter(v=>!selected.includes(v));
 const moved=context.reorderedSlides(deck,selected.map(s=>s.roomId),gap);
 const pivot=rest.filter(v=>v.roomId<gap).length;
 rest.splice(pivot,0,...selected);
 assert.equal(moved.deck.length,5);
 rest.forEach((v,i)=>assert.equal(moved.deck[i],v));
 selected.forEach((v,i)=>assert.equal(moved.deck[moved.indices[i]],v));
}
console.log('Slide reorder checks passed for all 186 selection and insertion combinations.');
