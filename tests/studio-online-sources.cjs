// Run with --project to print a synthetic Chartform project for UI checks.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const sources=Array.from({length:11},(_,i)=>({
 title:'Example association — Monthly industry report '+(i+1),
 url:'https://example.invalid/reports?month='+(i+1)
}));
const state={
 title:'Monthly output',projectName:'Source list test',type:'bar',color:'#849cff',background:'#161820',
 headers:['Month','Units'],rows:sources.map((_,i)=>[String(i+1),i+13]),
 source:'Web-sourced data',sourceLinks:sources,sourceRows:sources.map(s=>[s.url]),sourceRetrievedAt:'2026-06-01T12:00:00Z'
};
if(process.argv.includes('--project')){
 console.log(JSON.stringify(state));
 process.exit(0);
}
const html=read('index.html'),app=read('app.js');
const dock=html.slice(html.indexOf('<section id="datasetsDock"'),html.indexOf('<section class="card bottom-editor"'));
assert.equal(html.match(/id="webSourcesPanel"/g)?.length,1);
assert.match(dock,/<details id="webSourcesPanel" hidden>\s*<summary>Online sources /);
assert.match(dock,/id="webSourceLinks"[\s\S]*id="datasetList"/);

// Exercise the production renderer, without a provider or a browser.
const element=tag=>({tag,children:[],append(...items){this.children.push(...items)},replaceChildren(){this.children=[]}});
const nodes=Object.fromEntries(['webSourcesPanel','webSourceLinks','webSourceCount','webSourceStatus','aiSourceLinks'].map(id=>[id,element(id)]));
const start=app.indexOf('function safeChartSources('),end=app.indexOf('function aiChartValuesTable(',start);
assert(start>0&&end>start);
const warning=app.slice(app.indexOf('function unverifiedAIDataNotice('),app.indexOf('function aiChartSourceChanges('));
const render=vm.runInNewContext(warning+app.slice(start,end)+';renderWebSources',{state,$:id=>nodes[id],URL,document:{createElement:element}});
const {webSourcesPanel:panel,webSourceLinks:list,webSourceCount:count,webSourceStatus:status,aiSourceLinks:ai}=nodes;
render();
assert.equal(panel.hidden,false);
assert.equal(panel.open,false);
assert.equal(count.textContent,'11');
assert.match(status.textContent,/^Retrieved /);
assert.deepEqual(list.children.map(a=>a.textContent),sources.map(s=>s.title));
assert.deepEqual(ai.children.filter(el=>el.tag==='a').map(a=>a.href),sources.map(s=>s.url));
assert(list.children.every(a=>a.tag==='a'&&a.target==='_blank'&&a.rel==='noopener noreferrer'));
panel.open=true;
const first=list.children[0];
state.webDataEdited=true;
render();
assert.equal(list.children[0],first);
assert.equal(panel.open,true);
assert.match(status.textContent,/Edited after retrieval/);
state.sourceLinks=[
 {title:'',url:'https://EXAMPLE.invalid:443/reports?month=1'},...sources,
];
render();
assert.equal(count.textContent,'11');
assert.equal(list.children[0].textContent,sources[0].title);
state.sourceLinks=[null,{url:'file:///tmp/local',title:'Local'},{url:'https://user@example.invalid/a',title:'Private'},
 {url:'https://example.invalid/',title:'   '},{url:'https://example.invalid/b',title:'<em>Report</em>'}];
render();
assert.equal(panel.open,false);
assert.equal(count.textContent,'2');
assert.deepEqual(list.children.map(a=>a.textContent),['example.invalid','<em>Report</em>']);
state.sourceLinks=[];
render();
assert(panel.hidden&&ai.hidden);
assert.equal(list.children.length,0);
assert.equal(status.textContent,'');
assert.equal(count.textContent,'');
console.log('PASS Studio dataset citations, 11 source links, edited status, URL filtering, deduplication and slide changes');
