'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const piece=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const context=vm.createContext({});vm.runInContext(`let slideDeck=[],activeSlide=0,explicitSortStateVersion=1,exportScopeEpoch=1,deckExportSnapshot=[],deckExportInvalid='',deckExportBusy=false,assistantRequest=null,editingInfoChart=null,draft=false,formula=false,selection=null,parent={open:true},location={hash:'#studio'};const currentSlideProject=()=>slideDeck[activeSlide].project,hasWorkingDataDraft=()=>draft,hasFormulaDrafts=()=>formula,exportSlideIndices=()=>selection;
${piece('function deckExportProjects()','function captureDeckExportSnapshot()')}
${piece('function repeatedFactContext(','function openDeckFactReview(')}
const make=v=>({title:'Revenue',type:'bar',headers:['Quarter','Revenue'],rows:[['Q1',v]],sourceLinks:[{title:'Source',url:'https://example.test/facts'}],sourceRows:[['https://example.test/facts']],sourceRetrievedAt:'2026-12-29',webDataEdited:false,hiddenLegends:[]});
function setup(mode='review'){slideDeck=[{project:make(12)},{project:make(13)},{project:make(8)}];activeSlide=0;explicitSortStateVersion=1;exportScopeEpoch=1;deckExportInvalid='';deckExportBusy=false;assistantRequest=null;editingInfoChart=null;draft=false;formula=false;selection=null;parent.open=true;location.hash='#studio';const budget=deckExportBudget();deckExportSnapshot=deckExportProjects().map(project=>({project,signature:deckExportContent(project,budget)}));if(mode==='export')selection=[0,1];return repeatedFactContext(parent,mode);}
globalThis.api={setup,mutate:f=>f(),state:()=>slideDeck};`,context);
let n=0;
for(const mode of ['review','export']){const g=context.api.setup(mode);assert(g.valid());n++}
for(const script of ['slideDeck[0].project.rows[0][1]=13','slideDeck[1].project.sourceRows[0]=["https://example.test/new"]','slideDeck[1].project.sourceRetrievedAt="2026-12-28"','slideDeck[2].project.title="changed sibling"','slideDeck[0].project.skipPresentation=true','slideDeck[0].project.headers[1]="Other"','slideDeck[0].project.rows[0][1]=-0','slideDeck.reverse()','slideDeck[0]={project:structuredClone?structuredClone(slideDeck[0].project):JSON.parse(JSON.stringify(slideDeck[0].project))}','activeSlide=1','explicitSortStateVersion++','assistantRequest={}','editingInfoChart={}','draft=true','formula=true','parent.open=false','location.hash="#ai"','Object.defineProperty(slideDeck[1].project,"unsafe",{enumerable:true,get(){throw Error("do not invoke")}})']){
 const g=context.api.setup();const fixed=script.replace('structuredClone?structuredClone(slideDeck[0].project):','');vm.runInContext(fixed,context);assert.equal(g.valid(),false,script);n++
}
for(const script of ['selection=[0,2]','selection=null','exportScopeEpoch++','deckExportBusy=true','slideDeck[2].project.sourceRetrievedAt="2026-12-28"']){const g=context.api.setup('export');vm.runInContext(script,context);assert.equal(g.valid(),false,script);n++}
for(const script of ['selection=[]','selection=[0,1,1]','selection=[0,2];slideDeck[2].project.skipPresentation=true','deckExportInvalid="stale"','deckExportSnapshot=[]','draft=true']){context.api.setup('export');vm.runInContext(script,context);assert.throws(()=>vm.runInContext('repeatedFactContext(parent,"export")',context));n++}
console.log('PASS '+n+' exact actual app repeated-fact snapshot, stale source/deck/export scope and draft guards');
