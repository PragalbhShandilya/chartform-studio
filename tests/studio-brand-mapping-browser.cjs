'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),profile={name:'Comparison brand',background:'#ffffff',chartFont:'arial',palette:['#224466','#ee8844','#006633','#7766aa','#dd4499','#445566','#ab4545','#889900']};
const portable=JSON.stringify({format:'chartform-chart-brand',version:1,profile},null,2);
const expected=[[['Actual','#224466'],['Plan','#ee8844']],[['Plan','#ee8844'],['Actual','#224466']],[['Plan','#ee8844']]];
function nativeColors(file){
 const out=spawnSync('python3',['-B','-c',`import zipfile,sys,xml.etree.ElementTree as E,json,re
ns={'c':'http://schemas.openxmlformats.org/drawingml/2006/chart','a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
rows=[]
with zipfile.ZipFile(sys.argv[1]) as z:
 for part in sorted((p for p in z.namelist() if re.fullmatch(r'ppt/charts/chart[0-9]+.xml',p)),key=lambda s:int(re.search(r'[0-9]+',s).group())):
  r=E.fromstring(z.read(part));series=[]
  for s in r.findall('.//c:ser',ns):
   label=s.find('c:tx//c:v',ns)
   paths=['c:spPr/a:solidFill/a:srgbClr','c:spPr/a:ln/a:solidFill/a:srgbClr']
   colors=[e.attrib['val'].lower() for p in paths if (e:=s.find(p,ns)) is not None and 'val' in e.attrib]
   series.append([label.text if label is not None else None,colors])
  rows.append(series)
print(json.dumps(rows))`,file],{encoding:'utf8'});
 assert.equal(out.status,0,out.stderr);return JSON.parse(out.stdout);
}
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(s.server_port,flush=True); s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let d='';server.stdout.on('data',b=>{d+=b;if(d.includes('\n'))ok(Number(d.split('\n')[0]))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],results=[];
 for(const [width,height] of [[320,720],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true}),p=await ctx.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
  await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformStudioBrandMapping==='object'&&typeof studioLibrary.open==='function');
  await p.evaluate(()=>{
   const charts=[['Chart A','line',['Month','Actual','Plan'],true],['Chart B','bar',['Month','Plan','Actual'],false],['Chart C','horizontal',['Month','Plan'],true]].map(([title,type,headers,legend])=>({...structuredClone(initial),title,projectName:'Synthetic deck',type,headers,legend,motion:'none',chartFont:'georgia',color:'#999999',background:'#000000',seriesColors:{1:'#888888'},rows:[['Jan',...headers.slice(1).map((_,i)=>i?null:0)],['Feb',...headers.slice(1).map((_,i)=>i?12:-10)]],source:'Synthetic recorded source',sourceLinks:[{url:'https://example.invalid/source',title:'Synthetic origin'}],sourceRows:[],axisUnit:'USD',yTitle:'USD',dataLabels:false}));
   installSlideDeck({active:0,slides:charts.map(project=>({project,undo:[],redo:[]}))});showSlide(0);slideRange=[0,1,2];renderSlideStrip();
  });
  const projectSnap=()=>p.evaluate(()=>slideDeck.map((s,i)=>JSON.parse(JSON.stringify(i===activeSlide?state:s.project))));
  const history=()=>p.evaluate(()=>slideDeck.map((s,i)=>i===activeSlide?undoStack.length:s.undo.length));
  const before=await projectSnap(),beforeHistory=await history();
  const verifyUnchanged=async()=>{assert.deepEqual(await projectSnap(),before);assert.deepEqual(await history(),beforeHistory)};
  const rawSnap=()=>p.evaluate(()=>[workspaceStorage().getItem('chartform-project'),sessionStorage.getItem('chartform-working-session')]);
  const colors=()=>p.evaluate(()=>slideDeck.map((s,i)=>{const q=i===activeSlide?state:s.project;return q.headers.slice(1).map((name,j)=>[name,chartSeriesColor(q,j)])}));
  const brand=p.locator('#studioBrands');
  async function openBrands(){
   // Home ribbon has the real Library command, including in compact layouts.
   const button=p.getByRole('button',{name:'Library',exact:true});await button.click();
   const library=p.locator('#studioLibrary');await library.getByRole('button',{name:'Chart brands',exact:true}).click();await brand.waitFor({state:'visible'});
  }
  await openBrands();
  await brand.locator('input[type=file]').setInputFiles({name:'brand.json',mimeType:'application/json',buffer:Buffer.from(portable)});
  await brand.locator('#brandEdit form').waitFor({state:'visible'});await brand.locator('#brandEdit').getByRole('button',{name:'Save',exact:true}).click();
  const exportProfile=async()=>{const d=p.waitForEvent('download');await brand.getByRole('button',{name:'Export',exact:true}).click();const item=await d;return fs.readFile(await item.path(),'utf8')};
  assert.equal(await exportProfile(),portable);
  const stored=await p.evaluate(()=>{const storage=workspaceStorage(),key=Array.from({length:storage.length},(_,i)=>storage.key(i)).find(k=>k?.startsWith('chartform-brand-v1:'));return {key,raw:storage.getItem(key)}});
  const map=()=>brand.getByRole('button',{name:'Map series colours',exact:true}).click();
  const preview=brand.locator('[data-mapped-preview]'),apply=brand.locator('[data-mapped-apply]'),whole=brand.locator('[data-mapped-whole]');
  const slot=(slide,col)=>brand.locator('[data-mapped-slot][data-mapped-slide="'+slide+'"][data-mapped-column="'+col+'"]');
  const choose=async()=>{for(const [s,c,v] of [[0,1,1],[0,2,2],[1,1,2],[1,2,1],[2,1,2]])await slot(s,c).selectOption(String(v));};
  const review=async()=>{assert(await preview.isEnabled());await preview.click();await brand.locator('[data-mapped-results] h3').waitFor();assert(await apply.isDisabled());};
  const approve=async()=>{for(const c of await brand.locator('[data-mapped-approval]').all())await c.check();await whole.check();assert(await apply.isEnabled())};
  const start=async()=>{await map();await choose();await review();await approve()};
  async function injectFailure(kind,click,expectPersist=0){
   await p.evaluate(kind=>{
    const storage=workspaceStorage(),entryRefs=slideDeck.slice(),projectRefs=entryRefs.map((e,i)=>i===activeSlide?state:e.project);
    const histories=entryRefs.map((e,i)=>{const undo=i===activeSlide?undoStack:e.undo,redo=i===activeSlide?redoStack:e.redo;return {undo,redo,undoItems:[...(undo||[])],redoItems:[...(redo||[])],undoBytes:JSON.stringify(undo),redoBytes:JSON.stringify(redo)}});
    const audit={kind,storage,state,deck:slideDeck,entryRefs,projectRefs,projectBytes:projectRefs.map(x=>JSON.stringify(x)),entryProjects:entryRefs.map(e=>e.project),histories,active:activeSlide,selection:slideRange,selectionItems:slideRange?.slice(),anchor:rangeAnchor,version:explicitSortStateVersion,baseline,recoveryFailed:recoveryStorageFailed,rawProject:storage.getItem('chartform-project'),rawRecovery:sessionStorage.getItem('chartform-working-session'),oldApply:applyState,oldRender:render,oldPersist:persistStudioRecovery,oldPublish:globalThis.chartformPublishEdit,oldSetItem:Storage.prototype.setItem,oldRemoveItem:Storage.prototype.removeItem,writeEvents:[],publishCalls:0,persistCalls:0,gatedPersistCalls:0,persistStacks:[],installCalls:0};
    globalThis.__mappedTxAudit=audit;
    globalThis.chartformPublishEdit=()=>{audit.publishCalls++};
    Storage.prototype.setItem=function(key,value){if(['chartform-project','chartform-working-session'].includes(key))audit.writeEvents.push({key,gate:mappedBrandLocalTransaction,operation:'set'});return audit.oldSetItem.call(this,key,value)};
    Storage.prototype.removeItem=function(key){if(['chartform-project','chartform-working-session'].includes(key))audit.writeEvents.push({key,gate:mappedBrandLocalTransaction,operation:'remove'});return audit.oldRemoveItem.call(this,key)};
    persistStudioRecovery=(...args)=>{if(mappedBrandLocalTransaction){audit.gatedPersistCalls++;return audit.oldPersist(...args)}audit.persistCalls++;audit.persistStacks.push(new Error().stack);const result=audit.oldPersist(...args);if(kind==='persist-after')throw Error('Injected persistence failure after write');return result;};
    applyState=(...args)=>{
     audit.installCalls++;
     if(kind==='false-before')return false;
     if(kind==='throw-before')throw Error('Injected before state installation');
     const result=audit.oldApply(...args);
     if(kind==='false-after')return false;
     if(kind==='throw-after')throw Error('Injected after state installation');
     if(kind==='rollback-render'){render=()=>{throw Error('Injected rollback render failure')};throw Error('Injected after state installation');}
     return result;
    };
   },kind);
   await click();
   const proof=await p.evaluate(()=>{
    const a=globalThis.__mappedTxAudit;
    const stateRefs=state===a.state&&slideDeck===a.deck&&slideDeck.length===a.entryRefs.length&&slideDeck.every((e,i)=>e===a.entryRefs[i]&&e.project===a.entryProjects[i])&&slideDeck.every((e,i)=>(i===activeSlide?state:e.project)===a.projectRefs[i]&&JSON.stringify(i===activeSlide?state:e.project)===a.projectBytes[i]);
    const historyRefs=slideDeck.every((e,i)=>{const h=a.histories[i],u=i===activeSlide?undoStack:e.undo,r=i===activeSlide?redoStack:e.redo;return u===h.undo&&r===h.redo&&(u||[]).length===h.undoItems.length&&(r||[]).length===h.redoItems.length&&(u||[]).every((v,j)=>v===h.undoItems[j])&&(r||[]).every((v,j)=>v===h.redoItems[j])&&JSON.stringify(u)===h.undoBytes&&JSON.stringify(r)===h.redoBytes});
    const result={stateRefs,historyRefs,selection:activeSlide===a.active&&slideRange===a.selection&&JSON.stringify(slideRange)===JSON.stringify(a.selectionItems)&&rangeAnchor===a.anchor&&explicitSortStateVersion===a.version&&baseline===a.baseline,
     recovery:recoveryStorageFailed===a.recoveryFailed&&a.storage.getItem('chartform-project')===a.rawProject&&sessionStorage.getItem('chartform-working-session')===a.rawRecovery,
     gate:mappedBrandLocalTransaction===false,publishCalls:a.publishCalls,persistCalls:a.persistCalls,installCalls:a.installCalls,gatedPersistCalls:a.gatedPersistCalls,persistStacks:a.persistStacks,writeEvents:a.writeEvents};
    applyState=a.oldApply;render=a.oldRender;persistStudioRecovery=a.oldPersist;globalThis.chartformPublishEdit=a.oldPublish;Storage.prototype.setItem=a.oldSetItem;Storage.prototype.removeItem=a.oldRemoveItem;delete globalThis.__mappedTxAudit;return result;
   });
   const {gatedPersistCalls,persistStacks,writeEvents,...verified}=proof;assert.ok(gatedPersistCalls>=0);assert.deepEqual(verified,{stateRefs:true,historyRefs:true,selection:true,recovery:true,gate:true,publishCalls:0,persistCalls:expectPersist,installCalls:1},kind+' '+JSON.stringify(proof));
   if(expectPersist===0)assert.deepEqual(writeEvents,[],kind+' wrote storage');else {assert.deepEqual(writeEvents.filter(w=>!w.gate).map(w=>w.key).sort(),['chartform-project','chartform-working-session']);assert.deepEqual(writeEvents.filter(w=>w.gate).map(w=>w.key).sort(),['chartform-project','chartform-working-session']);}
   assert.match(await brand.locator('[role=status]').innerText(),/not applied; previous chart and history restored/i);
  }

  await p.evaluate(()=>document.getElementById('projectName').value='Silent pending before mapping');await map();assert.equal(await preview.count(),0);await verifyUnchanged();await p.evaluate(()=>document.getElementById('projectName').value=state.projectName);
  await map();assert(await preview.isDisabled());await slot(0,1).evaluate(el=>el.value='1');assert(await preview.isDisabled());await verifyUnchanged();await slot(0,1).selectOption('1');await slot(0,2).selectOption('1');assert(await preview.isDisabled());
  await choose();await review();assert.equal(await brand.locator('[data-mapped-approval]').count(),3);
  assert.match(await brand.locator('[data-mapped-results]').innerText(),/Series 1 · Plan → slot 2 · #ee8844/); // Explicit names even on legend:false.
  await brand.locator('[data-mapped-approval="0"]').check();assert(await whole.isDisabled());assert(await apply.isDisabled());await verifyUnchanged();
  await approve();await slot(1,1).selectOption('3');assert.equal(await brand.locator('[data-mapped-apply]').count(),0);await verifyUnchanged();
  // Silent mapping or approval changes after a complete review cannot be used.
  await choose();await review();await approve();await slot(1,1).evaluate(el=>el.value='3');const staleRaw=await rawSnap();await apply.click();assert.deepEqual(await rawSnap(),staleRaw);assert.match(await brand.locator('[role=status]').innerText(),/changed|review again/i);await verifyUnchanged();
  await choose();await review();await approve();await whole.evaluate(el=>el.checked=false);await apply.click();await verifyUnchanged();
  await start();await p.evaluate(()=>document.getElementById('projectName').value='Silent pending project name');await apply.click();await verifyUnchanged();await p.evaluate(()=>document.getElementById('projectName').value=state.projectName);
  await start();await p.evaluate(({key,raw})=>{const data=JSON.parse(raw);data.palette[0]='#111111';workspaceStorage().setItem(key,JSON.stringify(data))},stored);await apply.click();await verifyUnchanged();await p.evaluate(({key,raw})=>workspaceStorage().setItem(key,raw),stored);
  await start();await p.evaluate(()=>slideRange=[0,2]);await apply.click();await verifyUnchanged();await p.evaluate(()=>slideRange=[0,1,2]);
  await start();await slot(1,1).evaluate(el=>el.remove());await apply.click();await verifyUnchanged();
  await start();await brand.locator('[data-mapped-approval="1"]').evaluate(el=>el.remove());await apply.click();await verifyUnchanged();
  await start();await p.evaluate(()=>slideDeck[1].project.rows[0][1]=123);await apply.click();assert.notDeepEqual(await projectSnap(),before);assert.deepEqual(await history(),beforeHistory);assert.equal(await p.evaluate(()=>slideDeck[1].project.color),before[1].color);await p.evaluate(value=>slideDeck[1].project.rows[0][1]=value,before[1].rows[0][1]);await verifyUnchanged();
  if(width===1440){
   for(const kind of ['false-before','throw-before','false-after','throw-after','rollback-render','persist-after']){
    await start();await injectFailure(kind,()=>apply.click(),kind==='persist-after'?1:0);
    await verifyUnchanged();assert(await brand.locator('[data-brand-undo]').isDisabled());
   }
  }
  await start();await p.evaluate(()=>{const a={oldSet:Storage.prototype.setItem,oldPublish:globalThis.chartformPublishEdit,writes:[],publish:0};globalThis.__mappedSuccessAudit=a;Storage.prototype.setItem=function(key,value){if(['chartform-project','chartform-working-session'].includes(key))a.writes.push({key,gate:mappedBrandLocalTransaction});return a.oldSet.call(this,key,value)};globalThis.chartformPublishEdit=()=>a.publish++;});
  await apply.click();const success=await p.evaluate(()=>{const a=globalThis.__mappedSuccessAudit;Storage.prototype.setItem=a.oldSet;globalThis.chartformPublishEdit=a.oldPublish;delete globalThis.__mappedSuccessAudit;return {writes:a.writes,publish:a.publish,gate:mappedBrandLocalTransaction}});assert.deepEqual(success,{writes:[{key:'chartform-project',gate:false},{key:'chartform-working-session',gate:false}],publish:0,gate:false});assert.match(await brand.locator('[role=status]').innerText(),/Mapped brand applied to 3 slides/);assert.deepEqual(await colors(),expected);
  const after=await projectSnap();after.forEach((project,i)=>{for(const key of Object.keys(before[i]).filter(k=>!['color','seriesColors','background','chartFont'].includes(k)))assert.deepEqual(project[key],before[i][key],key);assert.equal(project.chartFont,profile.chartFont);assert.equal(project.background,profile.background);assert.ok(!Object.hasOwn(project,'mapping'))});
  assert.equal(await exportProfile(),portable);assert.equal(await p.evaluate(({key})=>workspaceStorage().getItem(key),stored),stored.raw);
  // Already-correct slot mappings present no changed targets and no approval.
  await map();await choose();await review();assert.equal(await brand.locator('[data-mapped-approval]').count(),0);assert(await whole.isDisabled());assert(await apply.isDisabled());const noOpRaw=await rawSnap();await apply.evaluate(el=>el.click());assert.deepEqual(await rawSnap(),noOpRaw);assert.deepEqual(await projectSnap(),after);
  if(width===1440){
   await brand.getByRole('button',{name:'Close brand profiles'}).click();
   const d=p.waitForEvent('download');await p.locator('#export').click();await p.locator('#exports button[data-export="pptx"]').click();const item=await d;const zipColors=nativeColors(await item.path());
   assert.equal(zipColors.length,3,JSON.stringify(zipColors));
   zipColors.forEach((series,i)=>{assert.equal(series.length,expected[i].length);series.forEach(([name,values],j)=>{assert.equal(name,expected[i][j][0]);assert.ok(values.includes(expected[i][j][1].slice(1)),JSON.stringify(zipColors))})});
   await p.locator('#exports').evaluate(el=>{if(el.open)el.close()});await openBrands();
  }
  const mappedUndo=brand.getByRole('button',{name:'Undo last brand application'});
  // Stale title/selection and a detached undo trigger cannot mutate the current mapped charts.
  const mappedHistory=await history();
  await p.evaluate(()=>document.getElementById('projectName').value='Silent pending mapped undo title');await mappedUndo.click();assert.match(await brand.locator('[role=status]').innerText(),/undo held/i);assert.deepEqual(await projectSnap(),after);assert.deepEqual(await history(),mappedHistory);await p.evaluate(()=>document.getElementById('projectName').value=state.projectName);
  await mappedUndo.evaluate(el=>{const parent=el.parentNode,next=el.nextSibling;el.remove();el.click();parent.insertBefore(el,next)});
  assert.deepEqual(await projectSnap(),after);assert.deepEqual(await history(),mappedHistory);
  if(width===1440){await injectFailure('throw-after',()=>mappedUndo.click());await injectFailure('persist-after',()=>mappedUndo.click(),1);assert.deepEqual(await projectSnap(),after);assert.deepEqual(await history(),mappedHistory);assert(await mappedUndo.isEnabled());}
  await mappedUndo.click();assert.deepEqual(await projectSnap(),before);
  // Existing positional workflow remains the default Preview and retains its semantics.
  await brand.getByRole('button',{name:'Preview',exact:true}).click();await brand.locator('#brandReview').getByRole('button',{name:'Apply to 3 slides'}).click();
  const positional=await colors();assert.deepEqual(positional[1],[['Plan','#224466'],['Actual','#ee8844']]);assert.deepEqual(positional[2],[['Plan','#224466']]);
  await brand.getByRole('button',{name:'Undo last brand application'}).click();assert.deepEqual(await projectSnap(),before);assert.equal(await exportProfile(),portable);
  const geometry=await brand.evaluate(el=>({width:el.getBoundingClientRect().width,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth}));
  assert.ok(geometry.width<=width&&geometry.scrollWidth<=width+1,JSON.stringify(geometry));
  results.push({width,colors:expected,legendOff:true,profileByteExact:true,noNonvisualMutation:true,completeApproval:true,stale:true,noOp:true,undo:true,positionalUnchanged:true,nativeZip:width===1440,geometry});await ctx.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS actual mapped chart brand 320/1440 including native ZIP series colours',JSON.stringify(results));
}finally{await browser?.close();if(server&&server.exitCode===null){const closed=new Promise(r=>server.once('exit',r));server.kill();await closed}}})().catch(e=>{console.error(e);process.exitCode=1});
