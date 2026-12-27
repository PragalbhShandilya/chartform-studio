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
vm.runInNewContext(code.replace('return {open};','return {entries,persist,capture,insert,preview,brands,saveBrand,applyBrandRecords};'),context);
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

// Brand profiles deliberately contain only a palette, font and background,
// and preserve the source dataset, live bindings, object identities and styles.
const {chartSeriesColor}=require('../category-layout.js');
const B=context.window.StudioBrand;
const plain={projectName:'Private client data',type:'bar',title:'Do not copy',chartFont:'georgia',background:'#FFFFFF',color:'#123456',seriesColors:{1:'#345678',2:'#56789a'},headers:['Month','Actual','Budget','Prior'],rows:[['Jan',0,null,-12],['Feb',18,24,30]],source:'Original audited source',sourceRows:[{link:'https://example.org'}],xTitle:'Month',yTitle:'USD million',markers:[{index:0,note:'Do not copy'}],overlays:[{id:'label',text:'{{value}}'}],textStyles:{title:{font:'times',color:'#111111'}},motionElements:{'bar:0:0':'click'},pointColors:{},colourRules:[]};
const profile=B.capture(plain,chartSeriesColor);
assert.equal(profile.chartFont,'georgia');
assert.equal(profile.background,'#ffffff');
assert.equal(profile.palette[0],'#123456');
assert.equal(profile.palette[1],'#345678');
assert.equal(profile.palette[2],'#56789a');
assert.equal(profile.palette.length,8);
assert.deepEqual(Object.keys(profile).sort(),['background','chartFont','name','palette']);
assert.throws(()=>B.clean({...profile,palette:['url(bad)']}),/valid/);
assert.throws(()=>B.clean({...profile,chartFont:'https://bad'}),/valid/);
assert.throws(()=>B.clean({...profile,name:'  '}),/name/);
const branded={...profile,name:'Research brand',palette:['#224466',...profile.palette.slice(1)],chartFont:'arial',background:'#eeeeee'};
lib.saveBrand({...branded,rows:plain.rows});
assert.equal(lib.brands().length,1);
assert.ok(!Object.keys(lib.brands()[0]).includes('rows'));
assert.throws(()=>lib.saveBrand({...branded,name:'research BRAND'}),/already exists/);
const key=lib.brands()[0].key;lib.saveBrand({...branded,name:'New brand'},key);
assert.equal(lib.brands().length,1);assert.equal(lib.brands()[0].name,'New brand');
db.set('chartform-brand-v1:broken','{"palette":"bad"}');assert.equal(lib.brands().length,1);
const other={...plain,title:'Other',headers:['Month','Actual','Budget'],rows:[['Jan',0,null],['Feb',18,22]],color:'#555555',seriesColors:{1:'#333333'}};
const slides=[plain,other,{...plain,type:'donut'},{...plain,pointColors:{'0:1':'#cc0000'}},{...plain,colourRules:[{operator:'gt'}]},{...plain,signMarks:true},{...plain,infographic:{blocks:[]}},{...plain,overlays:[{locked:true}]},{...plain,transparentBackground:true}];
const records=B.plan(slides,branded,chartSeriesColor);
assert.equal(records.filter(r=>r.after).length,2);
assert.equal(records[0].after.rows,plain.rows);assert.equal(records[0].after.sourceRows,plain.sourceRows);assert.equal(records[0].after.overlays,plain.overlays);
assert.equal(records[0].after.textStyles,plain.textStyles);assert.equal(records[0].after.motionElements,plain.motionElements);
for(const field of Object.keys(plain).filter(k=>!['color','seriesColors','background','chartFont'].includes(k)))assert.equal(records[0].after[field],plain[field],field);
assert.equal(records[0].after.color,'#224466');assert.equal(records[0].after.chartFont,'arial');
assert.equal(records[1].after.seriesColors[1],'#345678');
assert.ok(!Object.hasOwn(records[1].after.seriesColors,2),'only existing target series get a new palette slot');
assert.ok(records.slice(2).every(r=>r.reason&&!r.after));
assert.equal(B.plan([records[0].after],branded,chartSeriesColor)[0].reason,'Already uses this brand.');
assert.equal(B.plan(slides,branded,chartSeriesColor,[1,1,99]).length,1);
assert.throws(()=>B.assertFresh([records[0]],[{...plain,title:'edited'}]),/Deck changed/);
assert.throws(()=>B.assertFresh([records[0],records[0]],slides),/Deck changed/);
assert.match(B.plan([plain],{...branded,background:'#ffffff',palette:Array(8).fill('#ffffff')},chartSeriesColor)[0].warning,/low contrast/);
// Exercise real batch commit adapter, all-or-nothing validation, and undo.
context.state=plain;context.activeSlide=0;context.undoStack=[];context.applyState=next=>{context.state=next};context.svg=()=>'<svg/>';
slideDeck.splice(0,slideDeck.length,{project:plain},{project:other,undo:[],redo:[other]});
assert.throws(()=>lib.applyBrandRecords([records[0],{...records[1],before:{...other,title:'stale'}}]),/Deck changed/);
assert.equal(context.state,plain);assert.equal(slideDeck[1].project,other);assert.equal(context.undoStack.length,0);
context.svg=(_,p)=>{if(p.title==='Other')throw Error('render failed');return '<svg/>'};
assert.throws(()=>lib.applyBrandRecords(records.slice(0,2)),/render failed/);assert.equal(slideDeck[1].project,other);assert.equal(context.state,plain);
context.svg=()=>'<svg/>';
assert.equal(lib.applyBrandRecords(records.slice(0,2)),2);assert.equal(context.state.color,'#224466');assert.equal(slideDeck[1].project.color,'#224466');assert.equal(context.undoStack[0],plain);assert.equal(slideDeck[1].undo[0],other);assert.equal(slideDeck[1].redo.length,0);
const reverse=records.slice(0,2).map(r=>({index:r.index,before:r.after,after:r.before}));
assert.equal(lib.applyBrandRecords(reverse),2);assert.equal(context.state,plain);assert.equal(slideDeck[1].project,other);
console.log('Chart brands: no-data profiles, local storage, duplicate names, palette validation, protected charts, contrast warnings, immutable preview, all-or-nothing approval and batch undo passed.');
