// Simulate saved, corrupt and older sessions to check that refresh preserves work and can recover safely.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const storage=new Map(),context=vm.createContext({sessionStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},crypto:{randomUUID:()=> 'test-tab'},indexedDB:undefined});
vm.runInContext(fs.readFileSync('studio-recovery.js','utf8')+'\nthis.recovery=StudioRecovery;',context);
const state={project:{rows:[['North',20]],overlays:[{text:'Keep'}]},sheetDraft:{cells:[['North','21']]},chatHistory:[{role:'user',message:'Build chart'}],undo:[{title:'Before'}],ui:{section:'animationPanel'}};
assert.equal(context.recovery.readSession(),null);assert.equal(context.recovery.writeSession(state),true);
const restored=JSON.parse(JSON.stringify(context.recovery.readSession()));assert.equal(restored.version,1);delete restored.version;assert.deepEqual(restored,state);
state.project.rows[0][1]=99;assert.equal(context.recovery.readSession().project.rows[0][1],20);
storage.set('chartform-working-session','broken');assert.equal(context.recovery.readSession(),null);
context.sessionStorage.setItem=()=>{throw Error('Quota')};assert.equal(context.recovery.writeSession(state),false);
console.log('Studio recovery checks passed: working state, drafts, history, Undo, UI, corrupted storage and quota errors');
const app=fs.readFileSync('app.js','utf8'),fallback=app.slice(app.indexOf('// BEGIN RECOVERY FALLBACK'),app.indexOf('// END RECOVERY FALLBACK'));
const freshStorage=new Map(),fallbackContext=vm.createContext({sessionStorage:{getItem:key=>freshStorage.get(key)||null,setItem:(key,value)=>freshStorage.set(key,value)},crypto:{randomUUID:()=> 'legacy-tab'}});
vm.runInContext(fallback,fallbackContext);assert.equal(fallbackContext.StudioRecovery.writeSession({project:{title:'Legacy page'}}),true);assert.equal(fallbackContext.StudioRecovery.readSession().project.title,'Legacy page');
console.log('Cached-page recovery fallback passed without a separate recovery script');
assert.equal(context.recovery.field({sheetDraft:null},'sheetDraft',{cells:['other tab']}),null);
assert.equal(context.recovery.field({baseline:null},'baseline',{title:'Other tab'}),null);
assert.equal(context.recovery.field(null,'sheetDraft','legacy'),'legacy');
const history=context.recovery.projectVersions;
const first={id:'Quarterly',savedAt:'2026-12-01T10:00:00Z',project:{title:'First',rows:[['North',20]]}};
let projects=JSON.parse(JSON.stringify(history([],first)));
projects=JSON.parse(JSON.stringify(history(projects,{...first,savedAt:'2026-12-01T10:01:00Z',project:{title:'Second',rows:[['North',25]]}})));
assert.equal(projects[0].versions[0].project.title,'First');assert.equal(projects[0].versions[0].project.rows[0][1],20);
assert.equal(history(projects,{...projects[0],savedAt:'2026-12-01T10:02:00Z'} )[0].versions.length,1);
for(let i=0;i<7;i++)projects=JSON.parse(JSON.stringify(history(projects,{...first,savedAt:String(i),project:{title:'Version '+i,rows:[['North',i]]}})));
assert.equal(projects[0].versions.length,4);assert.equal(projects[0].versions[0].project.title,'Version 5');
assert.equal(first.project.title,'First');
assert.throws(()=>history(Array.from({length:20},(_,i)=>({...first,id:String(i)})),first),/20 projects/);
console.log('Independent empty drafts and previous project saves passed');
const olderContext=vm.createContext({sessionStorage:{getItem:()=>null,setItem:()=>{}},crypto:{randomUUID:()=> 'old-api'}});
vm.runInContext('const StudioRecovery={readSession:()=>null};'+fallback+';this.updatedRecovery=StudioRecovery;',olderContext);
assert.equal(typeof olderContext.updatedRecovery.projectVersions,'function');assert.equal(typeof olderContext.updatedRecovery.field,'function');
console.log('Cached recovery API upgrades passed');

// A ninth conversation must not delete the first. QA runs must not touch either.
{
 const source=fs.readFileSync('app.js','utf8');
 const fn=name=>source.slice(source.indexOf('function '+name+'(')).split('\n}')[0]+'\n}';
 const mock=()=>{const values=new Map();return {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}};
 const user=mock(),qa=mock();
 const env=vm.createContext({URLSearchParams,location:{search:''},localStorage:user,sessionStorage:qa,
  aiChatArchiveKey:'archive',aiChatId:'',serializeDeckProject:()=>({}),recentAIChats:()=>[],
  chatHistory:[{role:'user',message:'Example'}],olderAIConversation:[],compactAIConversation:()=>[],
  hasAIChart:()=>false,summarizeAIChat:()=>'Example',$:()=>({})});
 vm.runInContext(fn('workspaceStorage')+'\n'+fn('archiveAIChat'),env);
 for(let i=0;i<12;i++){env.aiChatId=String(i);assert.equal(env.archiveAIChat(),true)}
 assert.equal(env.archiveAIChat(),true);
 const before=user.getItem('archive');
 assert.equal(JSON.parse(before).length,12);
 assert.equal(JSON.parse(before).at(-1).id,'0');
 env.location.search='?qa=isolated';env.aiChatId='qa';
 assert.equal(env.archiveAIChat(),true);
 assert.equal(user.getItem('archive'),before);
 assert.equal(JSON.parse(qa.getItem('archive')).length,1);
}

// Copy a two-column range, tile it and cut to an overlapping destination.
{
 const source=fs.readFileSync('app.js','utf8');
 const env=vm.createContext({sheetDraft:[['Building','Height'],['A','828'],['B','632']]});
 vm.runInContext(source.slice(source.indexOf('function sheetTsv('),source.indexOf('function pasteSheetCells('))+
 source.slice(source.indexOf('function clearSheetCells('),source.indexOf('function rememberSheetClipboard(')),env);
 const pair=env.sheetTsv([1,0,1,1]);
 assert.equal(pair,'A\t828');
 env.pasteRange(pair,3,0,null,[3,0,4,1]);
 assert.equal(env.sheetTsv([3,0,4,1]),pair+'\n'+pair);
 env.pasteRange(pair,1,1,[1,0,1,1]);
 assert.equal(env.sheetTsv([1,1,1,2]),pair);
 assert.equal(env.sheetDraft[1][0],'');
 assert.throws(()=>env.pasteRange(pair,1,0,null,[1,0,1,2]),/matching/);
}
