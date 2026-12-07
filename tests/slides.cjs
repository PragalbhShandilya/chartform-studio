const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const app = readFileSync(join(__dirname, '../app.js'), 'utf8');
const section = (first, last) => app.slice(app.indexOf(first), app.indexOf(last));
const form = {};
const elements = new Map([['addSlidesForm', form]]);
const context = vm.createContext({
  structuredClone,
  window: {},
  $: id => elements.get(id) || {},
  datasetRevisionAppearance: () => ({}),
  InfographicStudio: {layout: format => ({format})},
  recoveredStudio: null,
  svg: (_, project) => project.title,
  chartHeight: project => project.infographic ? 1060 : 480,
});
vm.runInContext(`
  const initial={title:'Revenue', type:'line', headers:['Quarter','Revenue'], rows:[['Q1',24]], projectName:'Deck'};
  let state=structuredClone(initial), editingInfoChart=null, baseline=null;
  const undoStack=[], redoStack=[];
  function clearSlideEditor(){}
  function applyState(project){state=project}
  function prepareSlideChange(){return true}
  function showSlide(index){activeSlide=index;state=slideDeck[index].project}
  function notice(){}
  ${section('const maxProjectSlides=', 'const chartAliases=')}
  ${section('function storeCurrentSlide()', 'function clearSlideEditor()')}
  ${section('function openDeckProject(', 'function slideStartFields()')}
  ${section("$('addSlidesForm').onsubmit=", "$('renameSlide').onclick=")}
`, context);
const run = code => vm.runInContext(code, context);

const mode = {value: 'variants'};
const count = {valueAsNumber: 1};
const status = {};
elements.set('slideStart', mode);
elements.set('slideQuantity', count);
elements.set('addSlidesStatus', status);
elements.set('slideLayout', {value: 'portrait'});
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
run("state.rows[0][1]=99; state.title='Edited revenue'");
assert.equal(run('slideDeck[0].project.rows[0][1]'), 24);
assert.equal(run('slideDeck[2].project.rows[0][1]'), 24);

mode.value = 'infographic';
submit();
assert.deepEqual(slides(), ['Revenue', 'Edited revenue', 'Infographic 3', 'Revenue · Donut']);
assert.equal(context.window.ChartformDeck.getSlides()[2].height, 1060);
for (const through of [
  'JSON.parse(JSON.stringify(serializeDeckProject()))',
  'JSON.parse(JSON.stringify({id:"Deck",project:serializeDeckProject()})).project',
]) {
  run(`openDeckProject(${through})`);
  assert.deepEqual(slides(), ['Revenue', 'Edited revenue', 'Infographic 3', 'Revenue · Donut']);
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

console.log('Project slide checks passed: batch types, independent data, mixed slide order, project round trips and 30-slide limit');
