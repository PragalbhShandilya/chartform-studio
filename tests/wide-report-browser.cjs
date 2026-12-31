'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
const csv='\ufeffOrders,Quarter,Revenue,PrivateNotes\r\n-4,2024-Q4,100,"SYNTHETIC_UNUSED_PRIVATE\r\nMULTILINE"\r\n0,2025-Q1,0.00,SYNTHETIC_UNUSED_PRIVATE_2\r\n,2025-Q2,-5,SYNTHETIC_UNUSED_PRIVATE_3\r\n',fixture={name:'synthetic-wide.csv',mimeType:'text/csv',buffer:Buffer.from(csv)},sha=createHash('sha256').update(fixture.buffer).digest('hex');
const original={projectName:'Synthetic wide report',title:'Original active',type:'bar',color:'#849cff',background:'#161820',headers:['Region','Original'],rows:[['North',10],['South',0]],source:'Original local',deck:{active:0,slides:[null,{projectName:'Synthetic wide report',title:'Sibling original',type:'line',color:'#849cff',background:'#161820',headers:['Region','Sibling'],rows:[['West',70],['East',null]],source:'Synthetic sibling'}]}};
function nativeProof(file){return JSON.parse(execFileSync('python3',['-B','-c',`import zipfile,sys,json,re,io,xml.etree.ElementTree as E
with zipfile.ZipFile(sys.argv[1]) as z:
 out=[]
 for n in z.namelist():
  b=z.read(n);assert b'SYNTHETIC_UNUSED_PRIVATE' not in b and b'PrivateNotes' not in b
  if n.endswith('.xlsx'):
   with zipfile.ZipFile(io.BytesIO(b)) as x:
    for k in x.namelist(): assert b'SYNTHETIC_UNUSED_PRIVATE' not in x.read(k) and b'PrivateNotes' not in x.read(k)
 for p in sorted(n for n in z.namelist() if re.fullmatch(r'ppt/charts/chart\\d+\\.xml',n)):
  c=E.fromstring(z.read(p))
  for ser in c.findall('.//{*}ser'):
   names=[e.text for e in ser.findall('.//{*}tx//{*}v')]
   if names not in [['Orders'],['Revenue']]: continue
   cats=[e.text for e in ser.findall('.//{*}cat//{*}pt/{*}v')]
   vals={int(e.get('idx')):float(e.find('{*}v').text) for e in ser.findall('.//{*}val//{*}pt') if e.find('{*}v') is not None and e.find('{*}v').text is not None}
   i=re.search(r'chart(\\d+).xml',p).group(1);book='ppt/embeddings/Microsoft_Excel_Worksheet'+i+'.xlsx'
   with zipfile.ZipFile(io.BytesIO(z.read(book))) as x:
    w=E.fromstring(x.read('xl/worksheets/sheet1.xml'));cells={cell.get('r'):cell for cell in w.findall('.//{*}c')}
    def cellval(addr):
     cell=cells.get(addr)
     if cell is None: return None
     v=cell.find('{*}v');return None if v is None or v.text is None else float(v.text)
    raw=[cellval('B'+str(j)) for j in range(2,5)]
    assert not any(cells[k].find('{*}f') is not None for k in cells)
    assert [vals.get(j) for j in range(3)]==raw,(names,vals,raw)
   out.append({'metric':names[0],'categories':cats,'values':raw})
 assert len(out)==2
 print(json.dumps(out))`,file],{encoding:'utf8'}))}
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},acceptDownloads:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformWideReport==='object'&&typeof ChartformWideReportUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 await p.locator('#projectFile').setInputFiles({name:'original.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await p.waitForFunction(()=>state.title==='Original active'&&slideDeck.length===2);
 await p.evaluate(()=>{update({subtitle:'Original chart edit'});selectStudioSection('data')});
 const model=()=>p.evaluate(()=>({project:JSON.parse(JSON.stringify(state)),deck:JSON.parse(JSON.stringify(serializeSlideDeck())),active:activeSlide,version:explicitSortStateVersion,undo:JSON.parse(JSON.stringify(undoStack)),redo:JSON.parse(JSON.stringify(redoStack)),raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
 const old=await model();await p.evaluate(()=>window.wideOld={state,rows:state.rows,deck:slideDeck,sibling:slideDeck[1],siblingProject:slideDeck[1].project,undo:undoStack[0]});
 const dialog=p.locator('#wideReportDialog'),field=name=>dialog.locator('[data-field="'+name+'"]'),undo=p.locator('#undoLongPivot'),reviewBtn=dialog.locator('[data-review]'),create=dialog.locator('[data-create]'),reviewSection=dialog.locator('[data-review-section]');
 async function open(input=fixture){
  await p.evaluate(()=>selectStudioSection('data'));await p.locator('#openWideReport').click();await dialog.waitFor({state:'visible'});assert(await reviewBtn.isDisabled());await field('file').setInputFiles(input);await dialog.locator('[data-choices]').waitFor({state:'visible'});
  for(const [n,v] of Object.entries({category:'1',metric1:'0',metric2:'2',type1:'horizontal',type2:'line',scale1:'1',scale2:'1000000',cadence2:'quarter'}))await field(n).selectOption(v);
  for(const [n,v] of Object.entries({measure1:'Orders',measure2:'Revenue',unit1:'count',unit2:'USD',snapshot:'Synthetic reviewed report',period:'FY2026'}))await field(n).fill(v);
  for(const n of ['confirm1','confirm2','common'])await field(n).check();
  await reviewBtn.click();await reviewSection.waitFor({state:'visible'});assert(await create.isDisabled());assert.equal(await dialog.locator('[data-cards] svg').count(),2);
  const text=await reviewSection.textContent();assert.match(text,new RegExp(sha));assert.match(text,/metric column 1/);assert.match(text,/metric column 3/);assert.match(text,/2 observed \/ 1 blank \/ 1 zero/);assert.match(text,/3 observed \/ 0 blank \/ 1 zero/);assert.doesNotMatch(text,/SYNTHETIC_UNUSED_PRIVATE|MULTILINE|PrivateNotes/);
 }
 async function approve(){await field('approve1').check();assert(await create.isDisabled());await field('approve2').check();assert(await create.isDisabled());await field('approveWhole').check();assert(!await create.isDisabled())}
 async function close(){if(await dialog.isVisible())await dialog.locator('[data-close]').click();await dialog.waitFor({state:'detached'})}
 async function apply(){await approve();await create.click();await dialog.waitFor({state:'detached'});await p.waitForFunction(()=>state.queryAudit?.wideReport?.kind==='reviewed-wide-csv-metric'&&slideDeck.length===4)}
 function checkAdded(a){assert.equal(a.active,1);assert.equal(a.deck.slides.length,4);assert.deepEqual(a.deck.slides[0],old.project);assert.deepEqual(a.deck.slides[3],old.deck.slides[1]);assert.deepEqual(a.project.headers,['Quarter','Orders']);assert.deepEqual(a.project.rows,[['2024-Q4',-4],['2025-Q1',0],['2025-Q2',null]]);assert.equal(a.project.type,'horizontal');assert.equal(a.project.xTitle,'count');assert.equal(a.project.yTitle,'Quarter');const r=a.deck.slides[2];assert.deepEqual(r.headers,['Quarter','Revenue']);assert.deepEqual(r.rows,[['2024-Q4',100],['2025-Q1',0],['2025-Q2',-5]]);assert.equal(r.type,'line');assert.equal(r.yTitle,'USD × 1,000,000');for(const s of [a.project,r])assert.equal(s.queryAudit.wideReport.source.sha256,sha);assert.deepEqual(a.project.queryAudit.wideReport.coverage.recordOrdinals,[2,3,4]);assert.equal(a.project.queryAudit.wideReport.mapping.metric.columnOrdinal,1);assert.equal(r.queryAudit.wideReport.mapping.metric.columnOrdinal,3);assert.doesNotMatch(JSON.stringify([a.project,r]),/SYNTHETIC_UNUSED_PRIVATE|MULTILINE|PrivateNotes|"evidence"|"raw"/);assert(!JSON.stringify(a.project).includes('Revenue'));assert(!JSON.stringify(r).includes('Orders'));}
 await open();assert.deepEqual(await model(),old);const layout=await p.evaluate(()=>{const d=document.querySelector('#wideReportDialog'),cards=[...d.querySelectorAll('.wide-report-card')].map(x=>x.getBoundingClientRect());return {width:d.getBoundingClientRect().width,scroll:d.scrollWidth,client:d.clientWidth,x:cards.map(r=>r.x),y:cards.map(r=>r.y)}});assert(layout.width<=width&&layout.scroll<=layout.client+2);if(width===320)assert(layout.y[1]>layout.y[0]);else assert(layout.x[1]>layout.x[0]);await close();assert.deepEqual(await model(),old);
 await open();await approve();await field('period').fill('FY2027');assert(await create.isDisabled());assert.deepEqual(await model(),old);await close();
 await open();await approve();await p.evaluate(()=>slideDeck[1].project.rows[0][1]=71);await create.click();await p.waitForFunction(()=>document.querySelector('#wideReportDialog [data-create]').disabled);assert.equal(await p.evaluate(()=>slideDeck.length),2);assert.equal(await p.evaluate(()=>slideDeck[1].project.rows[0][1]),71);await p.evaluate(()=>slideDeck[1].project.rows[0][1]=70);await close();assert.deepEqual(await model(),old);
 await open();await approve();await p.evaluate(()=>{window.wideDigest=crypto.subtle.digest;window.wideDeferred=null;crypto.subtle.digest=function(...a){return new Promise((resolve,reject)=>{window.wideDeferred=()=>wideDigest.apply(crypto.subtle,a).then(resolve,reject)})}});await create.click();await p.waitForFunction(()=>window.wideDeferred!==null);await p.evaluate(()=>{crypto.subtle.digest=wideDigest;document.querySelector('#wideReportDialog [data-field=approve2]').checked=false;wideDeferred()});await p.waitForFunction(()=>document.querySelector('#wideReportDialog [data-review-section]').hidden);assert.deepEqual(await model(),old);await close();
 if(width===1440){
  // A pre-existing grouped addition's dedicated Undo survives a failed report.
  const gd=p.locator('#longPivotDialog'),group={name:'group.csv',mimeType:'text/csv',buffer:Buffer.from('Month,Scenario,Value\nJan,A,4\nJan,B,3\nFeb,A,8\nFeb,B,5')};
  await p.locator('#openLongPivot').click();await gd.waitFor({state:'visible'});await gd.locator('[data-file]').setInputFiles(group);await gd.locator('[data-choices]').waitFor({state:'visible'});for(const [k,v] of [['category','0'],['series','1'],['metric','2']])await gd.locator('[data-'+k+']').selectOption(v);for(const [k,v] of [['unit','USD'],['period','FY2026'],['grain','One row']])await gd.locator('[data-'+k+']').fill(v);await gd.locator('[data-additive]').check();await gd.locator('[data-review]').click();await gd.locator('[data-preview]').waitFor({state:'visible'});await gd.locator('[data-approve]').check();await gd.locator('[data-apply]').click();await gd.waitFor({state:'detached'});assert.equal(await undo.innerText(),'Undo grouped slide');const prior=await model();
  await open();await approve();await p.evaluate(()=>{window.widePriorSvg=svg;svg=(...a)=>{if(a[1]?.source==='Reviewed local wide CSV snapshot'&&a[1].title==='Revenue')throw Error('synthetic second pre-render refusal');return widePriorSvg(...a)}});await create.click();await p.waitForFunction(()=>document.querySelector('#wideReportDialog [data-review-section]').hidden);await p.evaluate(()=>svg=widePriorSvg);await close();assert.deepEqual(await model(),prior);assert.equal(await undo.innerText(),'Undo grouped slide');assert(await undo.isVisible());await undo.click();await p.waitForFunction(()=>state.title==='Original active'&&slideDeck.length===2);assert.deepEqual(await model(),old);
  for(const fault of ['second-render','show-before','show-after-alias','persist-after']){
   await open();await approve();await p.evaluate(f=>{window.widePriorSvg=svg;window.widePriorShow=showSlide;window.widePriorPersist=persistStudioRecovery;
    if(f==='second-render')svg=(...a)=>{if(a[1]?.source==='Reviewed local wide CSV snapshot'&&a[1].title==='Revenue')throw Error('second preview refused');return widePriorSvg(...a)};
    if(f==='show-before'||f==='show-after-alias')showSlide=(...a)=>{if(f==='show-before'){wideOld.rows[0][1]=999;return false}const v=widePriorShow(...a);wideOld.siblingProject.rows[0][1]=999;throw Error('show failure')};
    if(f==='persist-after')persistStudioRecovery=(...a)=>{const v=widePriorPersist(...a);if(state.source==='Reviewed local wide CSV snapshot'){wideOld.rows[0][1]=999;throw Error('persist failure')}return v}
   },fault);
   await create.click();await p.waitForFunction(()=>document.querySelector('#wideReportDialog [data-review-section]').hidden&&!mappedBrandLocalTransaction);await p.evaluate(()=>{svg=widePriorSvg;showSlide=widePriorShow;persistStudioRecovery=widePriorPersist});await close();assert.deepEqual(await model(),old,fault);assert(await p.evaluate(()=>state===wideOld.state&&state.rows===wideOld.rows&&slideDeck===wideOld.deck&&slideDeck[1]===wideOld.sibling&&undoStack[0]===wideOld.undo));
  }
 }
 await open();await apply();let added=await model();checkAdded(added);assert(await undo.isVisible());assert.equal(await undo.innerText(),'Undo two report slides');assert(await p.evaluate(()=>slideDeck[0].project===wideOld.state&&slideDeck[0].undo[0]===wideOld.undo&&slideDeck[3]===wideOld.sibling));
 if(width===1440){
  await p.evaluate(()=>{window.widePriorRender=render;render=()=>{if(state.title==='Original active')throw Error('synthetic Undo failure');return widePriorRender()}});await undo.click();await p.waitForFunction(()=>state.title==='Orders'&&!mappedBrandLocalTransaction);await p.evaluate(()=>render=widePriorRender);assert.deepEqual(await model(),added);assert(await undo.isVisible());
 }
 await undo.click();await p.waitForFunction(()=>state.title==='Original active'&&slideDeck.length===2);assert.deepEqual(await model(),old);assert(!(await undo.isVisible()));
 await open();await apply();added=await model();checkAdded(added);
 if(width===1440){
  await p.locator('#presentDeck').click();assert.match(await p.locator('#deckStage').textContent(),/Orders/);await p.locator('#showForward').click();assert.match(await p.locator('#deckStage').textContent(),/Revenue/);assert.doesNotMatch(await p.locator('#deckStage').textContent(),/SYNTHETIC_UNUSED_PRIVATE/);await p.locator('#showClose').click();
  await p.locator('#projectActionsButton').click();const [save]=await Promise.all([p.waitForEvent('download'),p.locator('#downloadProject').click()]);const bytes=fs.readFileSync(await save.path());await save.delete();assert.doesNotMatch(bytes.toString(),/SYNTHETIC_UNUSED_PRIVATE|PrivateNotes|MULTILINE/);
  await p.evaluate(()=>window.wideBeforeReopen=state);await p.locator('#projectFile').setInputFiles({name:'wide-roundtrip.json',mimeType:'application/json',buffer:bytes});await p.waitForFunction(()=>state!==wideBeforeReopen&&state.queryAudit?.wideReport);assert.deepEqual((await model()).project.rows,added.project.rows);assert(!(await undo.isVisible()));await p.evaluate(()=>selectStudioSection('data'));assert.match(await p.locator('#wideReportHash').textContent(),new RegExp(sha));
  await p.locator('#export').click();const [native]=await Promise.all([p.waitForEvent('download'),p.locator('button[data-export="pptx"]').click()]);const proof=nativeProof(await native.path());await native.delete();assert.deepEqual(proof,[{metric:'Orders',categories:['2024-Q4','2025-Q1','2025-Q2'],values:[-4,0,null]},{metric:'Revenue',categories:['2024-Q4','2025-Q1','2025-Q2'],values:[100,0,-5]}]);
 }else{
  await p.locator('#ribbonChart').click();await p.locator('#slideCommands button').filter({hasText:/^Data$/}).click();await p.locator('#sheet input[data-row="1"][data-column="1"]').fill('5');await p.locator('#applySheet').click();await p.waitForFunction(()=>state.rows[0][1]===5);assert.equal(await p.evaluate(()=>state.queryAudit),null);assert.match(await p.evaluate(()=>state.source),/Edited local report snapshot/);assert.equal(await p.evaluate(()=>slideDeck[2].project.queryAudit?.wideReport?.source.sha256),sha);assert(!(await undo.isVisible()));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log('PASS actual Wide report '+width+' two independent charts, exact source/rows, rollback/Undo and privacy '+(width===1440?'native cache/workbook and presenter/roundtrip':'manual evidence clearing')+'; no external calls');await ctx.close();
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const closed=new Promise(r=>server.once('exit',r));server.kill();await closed}}})().catch(e=>{console.error(e);process.exitCode=1});
