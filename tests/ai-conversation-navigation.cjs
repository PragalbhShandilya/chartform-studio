// Exercise real route changes in memory. No network, user storage or DOM required.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function read(name){
 const at=source.indexOf('function '+name+'(');
 assert(at>=0,name);
 return source.slice(at,source.indexOf('\n}',at)+2);
}
const elements=new Map(),storage=new Map();
const $=id=>{
 if(!elements.has(id))elements.set(id,{
  id,value:'',dataset:{},style:{},hidden:true,options:[],classList:{toggle(){}},
  focus(){},replaceChildren(){},close(){},requestSubmit(){assert.fail('Unexpected send')}
 });
 return elements.get(id);
};
const initial={title:'Sample'},project={title:'Monthly report',sourceLinks:[{url:'https://example.org'}],rows:[['Jan',42]]};
let ids=0,draws=0,archives=0,reset=0,scopeClears=0,consentRenewals=0;
const env=vm.createContext({
 $,URLSearchParams,location:{hostname:'local.github.io',hash:''},window:{scrollTo(){}},document:{},
 traceSession:null,wasWorkspace:false,editingInfoChart:null,baseline:null,slideDeck:[{}],removedSlide:null,assistantRequest:null,
 state:project,chatHistory:[{role:'user',message:'Show sales'},{role:'assistant',message:'January was 42'}],
 olderAIConversation:['December was 40'],aiHasResult:true,aiChatId:'first',aiChartDismissed:false,
 aiImage:null,aiImageLoading:false,undoStack:[initial],redoStack:[],formulaDrafts:new Map(),
 selectedInfoBlocks:new Set(),selectedChartObjects:new Set(),historyKey:'history',
 setOverlayPlacement(){},setStudioChatProgress(){},workspaceStorage:()=>({removeItem:k=>storage.delete(k)}),
 readSlideDeck:()=>({slides:[{}]}),installSlideDeck:deck=>{env.slideDeck=deck.slides},
 freshStudioProject:()=>initial,sameTableEntries:(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b),applyState:p=>{env.state=p;reset++},update:p=>{env.state={...env.state,...p}},
 setAIImage:image=>{env.aiImage=image},hasWorkingDataDraft:()=>false,hasFormulaDrafts:()=>false,
 notice(){},initHomeShowcase(){},renderSlideStrip(){},selectStudioSection(){},invalidateLinkedMetricScope(){},filterTemplateLibrary(){},renderTemplateLibrary(){},
 noteAIContextRoute(){scopeClears++},renewAIProjectConsent(){consentRenewals++},clearVagueFollowup(){},setChatOpen(){},stopPlayback(){},pauseMotion(){},fitAIPrompt(){},updateAIDatasetStatus(){},
 renderAIConversation(){draws++},renderAIChart(){},persistStudioRecovery(){},
 archiveAIChat(){archives++;return true},newAIChatId:()=>String(++ids),
 openDeckProject:p=>{env.state=p},chatMessage:(role,message)=>env.chatHistory.push({role,message}),
 compactAIConversation:s=>s,confirm:()=>true
});
for(const name of ['showRoute','resetWorkingProject','switchAIChat','openTemplateProject','hasActiveAIThread','isUntouchedStudioExample']){
 if(source.includes('function '+name+'('))vm.runInContext(read(name),env);
}
const visit=(...routes)=>routes.forEach(hash=>{env.location.hash=hash;env.showRoute(true)});
$('aiPrompt').value='compare with February';
storage.set('history','existing');
const entry=env.slideDeck[0],turn=env.chatHistory[1];
visit('#ai','#intro','#ai','#templates','#intro','#ai','#studio','#intro','#ai');
assert.equal(env.state,project,'Single-slide project must survive ordinary navigation');
assert.equal(env.slideDeck[0],entry,'Follow-up calculation scope must survive');
assert.equal(env.chatHistory[1],turn);
assert.equal(env.olderAIConversation[0],'December was 40');
assert.equal(env.aiChatId,'first');
assert.equal(env.aiHasResult,true);
assert.equal(env.undoStack[0],initial);
assert.equal($('aiPrompt').value,'compare with February');
assert.equal(storage.get('history'),'existing');
assert.equal(reset+archives,0);assert.equal(consentRenewals,0,'Ordinary route changes keep the project identity');
assert(draws>=4);assert.equal(scopeClears,9,'Route changes check context ownership');
let aborted=false;
env.assistantRequest={abort(){aborted=true}};
visit('#intro','#ai');
assert(aborted);
assert.equal(env.state,project);
env.assistantRequest=null;
$('prompt').value='studio unsent';$('floatingPrompt').value='floating unsent';env.confirm=()=>false;env.switchAIChat(null);assert.equal(env.state,project);assert.equal($('aiPrompt').value,'compare with February');assert.equal($('prompt').value,'studio unsent');assert.equal($('floatingPrompt').value,'floating unsent');env.confirm=()=>true;env.switchAIChat(null);
assert.equal(archives,1);
assert.equal(env.state,initial);
assert.equal(env.aiHasResult,false);
assert.equal(env.chatHistory.length,0);
assert.equal(env.olderAIConversation.length,0);
assert.notEqual(env.aiChatId,'first');
assert.equal($('aiPrompt').value,'');assert.equal($('prompt').value,'');assert.equal($('floatingPrompt').value,'');
assert.equal(env.undoStack.length,0);
env.chatHistory.push({role:'user',message:'Hi'});
visit('#intro','#ai');
assert.equal(env.chatHistory[0]?.message,'Hi','A chat with no chart also survives');
env.switchAIChat({id:'first',messages:[turn],project,hasResult:true,conversationSummary:['older']});
assert.equal(env.aiChatId,'first');
assert.equal(env.state,project);
assert.equal(env.chatHistory[0]?.message,'January was 42');
visit('#intro');
$('aiPrompt').value='unsent';
env.confirm=()=>false;
env.openTemplateProject({title:'Cancelled'});
assert.equal(env.state,project);
assert.equal($('aiPrompt').value,'unsent');
env.confirm=()=>true;
env.openTemplateProject({title:'Template'});
assert.equal(env.chatHistory.length,0,'A new template must not inherit an unrelated chat');
assert.notEqual(env.aiChatId,'first');
assert.equal($('aiPrompt').value,'');
assert.equal(env.state.sourceLinks,undefined);
assert.equal(env.state.title,'Template');assert.equal(consentRenewals,1,'A standalone template starts a fresh consent scope');
visit('#studio','#intro','#studio');
assert.equal(env.state.title,'Template','Ordinary navigation retains even an untouched chosen template');
const noReset=reset;
for(const key of ['baseline','editingInfoChart','removedSlide']){
 env.state=initial;env[key]={synthetic:true};visit('#intro','#studio');assert.equal(reset,noReset,key);env[key]=null;
}
for(const key of ['undoStack','redoStack']){
 env.state=initial;env[key].push(project);visit('#intro','#studio');assert.equal(reset,noReset,key);env[key].length=0;
}
for(const id of ['prompt','floatingPrompt','aiPrompt']){
 env.state=initial;$(id).value='Unsent synthetic draft';visit('#intro','#studio');assert.equal(reset,noReset,id);assert.equal($(id).value,'Unsent synthetic draft');$(id).value='';
}
for(const key of ['hasFormulaDrafts','hasWorkingDataDraft']){
 env.state=initial;env[key]=()=>true;visit('#intro','#studio');assert.equal(reset,noReset,key);env[key]=()=>false;
}
env.state=initial;env.olderAIConversation=['Older synthetic context'];visit('#intro','#studio');assert.equal(reset,noReset,'Prior compact context retains');env.olderAIConversation=[];
env.state={...initial,projectName:'Saved example'};visit('#intro','#studio');assert.equal(reset,noReset,'Named sample retains');
env.state={...initial,rows:[['A',0]],queryAudit:{recipe:{synthetic:true}}};visit('#intro','#studio');assert.equal(reset,noReset,'Imported receipt retains');
env.state=initial;assert.equal(env.isUntouchedStudioExample(),true);visit('#intro','#studio');assert.equal(reset,noReset+1,'Proven untouched welcome sample may reset');
env.slideDeck=[{},{}];env.state=project;
visit('#intro','#studio');
assert.equal(env.state,project,'An existing deck stays intact');
const init=source.match(/^let aiChatId=.*$/m)[0];
for(const [history,expected] of [[[],'fresh'],[[turn],'restored']]){
 const id=vm.runInNewContext(init+';aiChatId',{chatHistory:history,newAIChatId:()=> 'fresh',recoveredStudio:{ui:{aiChatId:'restored'}}});
 assert.equal(id,expected,'A blank recovery cannot overwrite an earlier archived chat');
}
// A pre-send cancellation restores the exact in-memory prior history/summary,
// including the oldest turn compacted by the tentative send at the 150-turn cap.
vm.runInContext(read('withdrawChatDraft'),env);
const before=Array.from({length:150},(_,i)=>({role:'user',message:'Synthetic turn '+i}));
const earlier=['Synthetic earlier summary'],pending={role:'user',message:'Synthetic unsent question'};
env.chatHistory=before.slice(1).concat(pending);env.olderAIConversation=['Tentative compaction'];
const draft=$('aiPrompt');draft.value='';
env.workspaceStorage=()=>({setItem(){}});env.chatMessage=()=>{};
env.withdrawChatDraft(pending,draft,{history:before,older:earlier});
assert.equal(env.chatHistory[0],before[0]);assert.equal(env.chatHistory.length,150);assert.equal(env.olderAIConversation,earlier);assert.equal(draft.value,pending.message);
const later={role:'assistant',message:'Already completed'};env.chatHistory.push(later);
env.withdrawChatDraft(pending,draft,{history:before,older:earlier});assert.equal(env.chatHistory.at(-1),later);
// The real route epoch and delayed-response guard independently reject
// an old owner even after its hash is restored before a delayed result.
const currentCode=source.slice(source.indexOf('let aiContextRouteEpoch='),source.indexOf('function captureAIRequestContext('));
const routeVM=vm.createContext({location:{hash:'#ai'},state:{},activeSlide:0,aiChatId:'thread',URL,aiContextRequestScopes:new WeakMap(),assistantRequest:null});
vm.runInContext(currentCode,routeVM);vm.runInContext(read('currentAIRequestContext')+'\n'+read('requireCurrentAIResponse'),routeVM);
const signal={aborted:false,throwIfAborted(){if(this.aborted)throw Error('aborted')}};routeVM.assistantRequest={signal,abort(){signal.aborted=true}};
const owner=vm.runInContext('aiContextOwner()',routeVM);routeVM.aiContextRequestScopes.set(signal,{owner,host:{isConnected:true,closest:()=>null}});routeVM.signal=signal;
assert.equal(vm.runInContext('currentAIRequestContext(signal,aiContextRequestScopes.get(signal))',routeVM),true);
routeVM.noteAIContextHashChange({oldURL:'http://127.0.0.1/#ai',newURL:'http://127.0.0.1/#studio'});assert.equal(signal.aborted,true);assert.throws(()=>vm.runInContext('requireCurrentAIResponse(signal)',routeVM),/aborted/);
// Epoch invalidates old owner even if a test signal does not react to abort.
signal.aborted=false;assert.equal(vm.runInContext('currentAIRequestContext(signal,aiContextRequestScopes.get(signal))',routeVM),false);assert.throws(()=>vm.runInContext('requireCurrentAIResponse(signal)',routeVM),/context changed/);
console.log('PASS AI navigation, chart and text threads, drafts, scope, archives, fresh template, Studio retention and untouched-only reset');
