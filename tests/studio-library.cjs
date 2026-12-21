// Exercise the local library with isolated browser storage and Studio insertion adapters.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const code=fs.readFileSync(require('node:path').join(__dirname,'../studio-library.js'),'utf8');
const db=new Map([['another-key','other data'],['chartform-library-v1:broken','{']]);
const storage={get length(){return db.size},key:i=>[...db.keys()][i],getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
const inserted=[],slideDeck=[],state={projectName:'Sources',title:'Forecast',motion:'build',rows:[['Q1',4]],background:'#222'};
const clip={members:[{info:true,item:{kind:'chart',groupId:'outer',subgroups:['inner']}}],headers:['Quarter','Value'],rows:state.rows};
const context={window:{},crypto:require('node:crypto'),structuredClone,workspaceStorage:()=>storage,
 state,initial:{},slideDeck,maxProjectSlides:30,prepareSlideChange:()=>true,
 slideSnapshot:project=>({kind:'slide',slide:structuredClone(project)}),copySlideObjects:()=>structuredClone(clip),
 addProjectSlides:slides=>inserted.push(...slides),pasteSlideObjects:selection=>inserted.push(selection)};
vm.runInNewContext(code.replace('return {open};','return {entries,persist,capture,insert,preview};'),context);
const lib=context.window.studioLibrary;
for(const kind of ['slide','group'])lib.persist({clip:lib.capture(kind)},kind);
state.rows[0][1]=88;state.projectName='Other project';
const saved=lib.entries();
assert.equal(saved.length,2);
const slide=saved.find(x=>x.name==='slide'),group=saved.find(x=>x.name==='group');
assert.equal(lib.preview(group.clip).infographic.blocks[0].subgroups[0],'inner');
lib.persist(group,'Renamed');
assert.equal(lib.entries().length,2);
assert.ok(lib.entries().some(x=>x.name==='Renamed'));
assert.throws(()=>lib.persist(group,' '));
lib.insert(slide.clip);lib.insert(group.clip);
assert.equal(inserted[0].projectName,'Other project');
assert.equal(inserted[0].motion,'build');
assert.equal(inserted[0].rows[0][1],4);
assert.equal(inserted[1].rows[0][1],4);
inserted[0].rows[0][1]=100;
assert.equal(slide.clip.slide.rows[0][1],4);
slideDeck.length=30;
assert.throws(()=>lib.insert(slide.clip),/limit/);
assert.equal(db.get('another-key'),'other data');
console.log('Personal library checks passed for slides, nested groups, rename, previews, independent data and slide limits.');
