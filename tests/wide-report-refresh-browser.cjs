'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process'),{createHash}=require('node:crypto'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
const Wide=require('../wide-report.js'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const projectBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const csv='\ufeffOrders,Quarter,Revenue,PrivateNotes\r\n-2,2024-Q4,0.125,"PRIVATE_SOURCE_SENTINEL\r\nMULTILINE"\r\n0,2025-Q1,0.00,PRIVATE_SOURCE_SENTINEL\r\n,2025-Q2,-0.05,PRIVATE_SOURCE_SENTINEL\r\n',sha=createHash('sha256').update(csv).digest('hex');
const newCsv='Revenue,PrivateNotes,Orders,Quarter\n0.25,PRIVATE_SOURCE_SENTINEL,-2,2024-Q4\n0,PRIVATE_SOURCE_SENTINEL,0,2025-Q1\n-0.05,PRIVATE_SOURCE_SENTINEL,,2025-Q2';
const upload=(text=csv,name='report.csv')=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
async function pair(period='FY2026'){
 const f=new File([csv],'report.csv'),c=await Wide.inspect(f),plan={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic monthly report',period,confirmed:true};
 const r=await Wide.preview(f,c,plan),d=await Wide.confirm(f,c,plan,r,{approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),wholeApproved:true,current:()=>true});return d.drafts.map(x=>projectBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic wide coverage'},()=>true));
}
function nativeProof(file){return JSON.parse(execFileSync('python3',['-B','-c',`import zipfile,sys,json,re,io,xml.etree.ElementTree as E
with zipfile.ZipFile(sys.argv[1]) as z:
 out=[]
 for n in z.namelist():
  b=z.read(n);assert b'PRIVATE_SOURCE_SENTINEL' not in b and b'PrivateNotes' not in b
  if n.endswith('.xlsx'):
   with zipfile.ZipFile(io.BytesIO(b)) as x:
    for k in x.namelist(): assert b'PRIVATE_SOURCE_SENTINEL' not in x.read(k) and b'PrivateNotes' not in x.read(k)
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
 const [a,b]=await pair(),other={...structuredClone(initial),title:'Unselected original'};a.background='#181820';a.seriesColors={0:'#2468cc'};b.background='#123456';b.seriesColors={0:'#117744'};
 const original={...a,deck:{active:0,slides:[null,other,b]}};
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((ok,fail)=>{let b='';server.stdout.on('data',s=>{b+=s;if(b.includes('\n'))ok(Number(b.trim()))});server.on('exit',fail)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const width of process.argv[2]?[Number(process.argv[2])]:[320,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===320?568:900},reducedMotion:'reduce',acceptDownloads:true}),p=await ctx.newPage(),errors=[],requests=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(req.method()+' '+req.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformWideReportRefreshUI==='object'&&studioRecoveryReady&&!datasetRestoring);
 // Ordinary native portable deck loaded through the real project file path.
 await p.locator('#projectFile').setInputFiles({name:'synthetic-coverage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});await p.waitForFunction(()=>state.title==='Revenue'&&slideDeck.length===3);
 const model=()=>p.evaluate(()=>({project:JSON.parse(JSON.stringify(state)),deck:JSON.parse(JSON.stringify(slideDeck)),portable:JSON.parse(JSON.stringify(serializeSlideDeck())),active:activeSlide,version:explicitSortStateVersion,range:slideRange,anchor:rangeAnchor,undo:JSON.parse(JSON.stringify(undoStack)),redo:JSON.parse(JSON.stringify(redoStack)),raw:workspaceStorage().getItem('chartform-project'),recovery:sessionStorage.getItem('chartform-working-session')}));
 const open=p.locator('#openWideRefresh'),undo=p.locator('#undoLongPivotBatch'),d=p.locator('#wideRefreshDialog'),q=n=>d.locator('[data-'+n+']');
 await p.waitForFunction(()=>!document.querySelector('#openWideRefresh').hidden);const before=await model();await p.evaluate(()=>window.wideRefreshBefore={state,rows:state.rows,style:state.seriesColors,deck:slideDeck,other:slideDeck[1],sibling:slideDeck[2],siblingProject:slideDeck[2].project,siblingStyle:slideDeck[2].project.seriesColors});
 const exactRefs=()=>p.evaluate(()=>state===wideRefreshBefore.state&&state.rows===wideRefreshBefore.rows&&state.seriesColors===wideRefreshBefore.style&&slideDeck===wideRefreshBefore.deck&&slideDeck[1]===wideRefreshBefore.other&&slideDeck[2]===wideRefreshBefore.sibling&&slideDeck[2].project===wideRefreshBefore.siblingProject&&!mappedBrandLocalTransaction);
 async function fields(raw=newCsv,name='next.csv',period='FY2027',indices=['3','0','2']){
  await open.click();await d.waitFor();await q('sibling').selectOption('2');await q('file').setInputFiles(upload(raw,name));await q('mapping').waitFor({state:'visible'});assert(await q('review').isDisabled());
  await q('category').selectOption(indices[0]);await q('period').fill(period);await q('fixed').check();
  for(const i of [0,1]){await d.locator('[data-metric="'+i+'"]').selectOption(indices[i+1]);await d.locator('[data-fresh="'+i+'"]').check()}
 }
 async function review(){await q('review').click();await q('preview').waitFor({state:'visible'});assert.deepEqual(await model(),before);assert.equal(await exactRefs(),true)}
 async function approve(clear=false){for(const i of [0,1])await d.locator('[data-approve-target="'+i+'"]').check();if(clear)await d.locator('[data-clear-ack="1"]').check();await q('approve').check();assert(await q('apply').isEnabled())}
 async function ordinary(){await fields();await review();assert.deepEqual(await d.locator('[data-review-target]').evaluateAll(es=>es.map(e=>e.dataset.status)),['values-changed','provenance-only']);assert.doesNotMatch(await d.innerText(),/PRIVATE_SOURCE_SENTINEL/);await approve()}
 async function close(){await q('close').click();await d.waitFor({state:'detached'})}
 await fields(csv,'report.csv','FY2026',['1','2','0']);await review();assert.match(await q('summary').innerText(),/unchanged/);assert(await q('apply').isDisabled());await close();
 await fields(newCsv.replace('0,PRIVATE_SOURCE_SENTINEL,0,2025-Q1','0,PRIVATE_SOURCE_SENTINEL,,2025-Q1'));await q('review').click();await p.waitForFunction(()=>document.querySelector('#wideRefreshDialog [data-status]').textContent.includes('clear-to-null'));assert(await q('preview').isHidden());await d.locator('[data-missing="1"]').selectOption('clear');await review();await approve(true);await close();
 await ordinary();const bounds=await d.evaluate(e=>{const r=e.getBoundingClientRect(),b=e.querySelector('.wide-report-body');return [r.left,r.right,r.top,r.bottom,b.scrollWidth,b.clientWidth]});assert(bounds[0]>=0&&bounds[1]<=width+1&&bounds[2]>=0&&bounds[3]<=(width===320?568:900)+1&&bounds[4]<=bounds[5]+1,JSON.stringify(bounds));await close();
 await ordinary();await q('period').fill('Changed');assert(await q('preview').isHidden());assert(await q('apply').isDisabled());await close();
 await ordinary();await p.evaluate(()=>{window.origWideDigest=crypto.subtle.digest;window.wideDigestPending=false;crypto.subtle.digest=async function(...args){window.wideDigestPending=true;await new Promise(r=>window.wideDigestResume=r);return origWideDigest.apply(crypto.subtle,args)}});await q('apply').click();await p.waitForFunction(()=>window.wideDigestPending);await d.locator('[data-approve-target="1"]').uncheck();await p.evaluate(()=>{crypto.subtle.digest=origWideDigest;wideDigestResume()});await p.waitForFunction(()=>document.querySelector('#wideRefreshDialog [data-status]').textContent.includes('Review both charts again'));assert.deepEqual(await model(),before);await close();

 if(width===1440)for(const fault of ['pre-render','apply','persist']){
  await ordinary();await p.evaluate(f=>{window.fault=null;window.origSvg=svg;window.origApply=applyState;window.origPersist=persistStudioRecovery;
   svg=(...args)=>{if(f==='pre-render'&&args[1]?.subtitle==='FY2027'&&args[1]?.title==='Orders'){window.fault=f;wideRefreshBefore.other.project.rows[0][1]=999;throw Error('synthetic render fault')}return origSvg(...args)};
   applyState=(...args)=>{if(f==='apply'&&args[0]?.subtitle==='FY2027'){window.fault=f;wideRefreshBefore.siblingProject.rows[0][1]=999;return false}return origApply(...args)};
   persistStudioRecovery=(...args)=>{const v=origPersist(...args);if(f==='persist'&&state.subtitle==='FY2027'){window.fault=f;throw Error('synthetic persistence fault')}return v};
  },fault);await q('apply').click();await p.waitForFunction(()=>document.querySelector('#wideRefreshDialog [data-status]').textContent.includes('Review both charts again'));assert.equal(await p.evaluate(()=>window.fault),fault);assert.deepEqual(await model(),before);assert.equal(await exactRefs(),true);await p.evaluate(()=>{svg=origSvg;applyState=origApply;persistStudioRecovery=origPersist});await close();
 }
 await ordinary();await q('apply').click();await d.waitFor({state:'detached'}).catch(async()=>{throw Error(await q('status').innerText())});const post=await model();assert.deepEqual(post.project.rows,[['2024-Q4',.25],['2025-Q1',0],['2025-Q2',-.05]]);assert.deepEqual(post.deck[2].project.rows,[['2024-Q4',-2],['2025-Q1',0],['2025-Q2',null]]);
 assert.equal(post.project.subtitle,'FY2027');assert.equal(post.deck[2].project.subtitle,'FY2027');assert.deepEqual(post.deck[1],before.deck[1]);assert.equal(post.undo.length,before.undo.length+1);assert.equal(post.deck[2].undo.length,(before.deck[2].undo||[]).length+1);
 for(const [a,b] of [[before.project,post.project],[before.deck[2].project,post.deck[2].project]])assert.deepEqual(Object.keys(a).filter(k=>!['rows','queryAudit','subtitle','sourceNote'].includes(k)).map(k=>[k,a[k]]),Object.keys(b).filter(k=>!['rows','queryAudit','subtitle','sourceNote'].includes(k)).map(k=>[k,b[k]]));
 assert.equal(await p.evaluate(()=>state.seriesColors===wideRefreshBefore.style&&slideDeck===wideRefreshBefore.deck&&slideDeck[1]===wideRefreshBefore.other&&slideDeck[2]===wideRefreshBefore.sibling&&slideDeck[2].project.seriesColors===wideRefreshBefore.siblingStyle),true);
 assert.doesNotMatch(JSON.stringify(post),/PRIVATE_SOURCE_SENTINEL|PrivateNotes/);assert.equal(await undo.innerText(),'Undo wide refresh');
 if(width===1440){
  // A failed later provenance-only renewal must restore the previous exact
  // dedicated Undo receipt, not just the already-installed report.
  await fields(newCsv,'next.csv','FY2028');await q('review').click();await q('preview').waitFor({state:'visible'});assert.deepEqual(await model(),post);assert.deepEqual(await d.locator('[data-review-target]').evaluateAll(es=>es.map(e=>e.dataset.status)),['provenance-only','provenance-only']);await approve();
  await p.evaluate(()=>{window.origSvg=svg;window.laterFault=false;svg=(...args)=>{if(args[1]?.subtitle==='FY2028'&&args[1]?.title==='Orders'){window.laterFault=true;throw Error('synthetic later render fault')}return origSvg(...args)}});await q('apply').click();await p.waitForFunction(()=>document.querySelector('#wideRefreshDialog [data-status]').textContent.includes('Review both charts again'));assert.equal(await p.evaluate(()=>laterFault),true);assert.deepEqual(await model(),post);assert(await undo.isVisible());await p.evaluate(()=>{svg=origSvg});await close();
  await p.evaluate(()=>{window.origRender=render;window.undoFault=false;render=(...args)=>{if(state.subtitle==='FY2026'&&mappedBrandLocalTransaction){window.undoFault=true;wideRefreshBefore.other.project.rows[0][1]=999;throw Error('synthetic Undo render fault')}return origRender(...args)}});await undo.click();assert.equal(await p.evaluate(()=>undoFault),true);assert.deepEqual(await model(),post);assert(await undo.isVisible());await p.evaluate(()=>{render=origRender});
 }
 await undo.click();assert.deepEqual(await model(),before);assert.equal(await exactRefs(),true);assert(!await undo.isVisible());
 // Exact explicit clear is actually committed and then reversed, rather
 // than only previewed; line still remains complete.
 await fields(newCsv.replace('0,PRIVATE_SOURCE_SENTINEL,0,2025-Q1','0,PRIVATE_SOURCE_SENTINEL,,2025-Q1'));await d.locator('[data-missing="1"]').selectOption('clear');await review();await approve(true);await q('apply').click();await d.waitFor({state:'detached'});assert.deepEqual((await model()).deck[2].project.rows,[['2024-Q4',-2],['2025-Q1',null],['2025-Q2',null]]);await undo.click();assert.deepEqual(await model(),before);

 // Verify a real approved renewal can be reopened from native project JSON.
 await ordinary();await q('apply').click();await d.waitFor({state:'detached'});const refreshed=await model();await p.locator('#projectActionsButton').click();const [dl]=await Promise.all([p.waitForEvent('download'),p.locator('#downloadProject').click()]);const bytes=fs.readFileSync(await dl.path());await dl.delete();assert.doesNotMatch(bytes.toString(),/PRIVATE_SOURCE_SENTINEL|PrivateNotes/);await p.evaluate(()=>window.prevWideState=state);await p.locator('#projectFile').setInputFiles({name:'reopened.json',mimeType:'application/json',buffer:bytes});await p.waitForFunction(()=>state!==prevWideState);assert.deepEqual((await model()).project.rows,refreshed.project.rows);assert.deepEqual((await model()).deck[2].project.rows,refreshed.deck[2].project.rows);
 if(width===1440){
  await p.locator('#export').click();await p.locator('#deckExportSelected').check();await p.locator('#deckExportSlideList input').nth(0).check();await p.locator('#deckExportSlideList input').nth(2).check();
  const [deck]=await Promise.all([p.waitForEvent('download'),p.locator('button[data-export="pptx"]').click()]);const proof=nativeProof(await deck.path());await deck.delete();assert.deepEqual(proof.sort((a,b)=>a.metric.localeCompare(b.metric)),[{metric:'Orders',categories:['2024-Q4','2025-Q1','2025-Q2'],values:[-2,0,null]},{metric:'Revenue',categories:['2024-Q4','2025-Q1','2025-Q2'],values:[.25,0,-.05]}]);await p.locator('#exports .dialog-close').click();
 }

 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await ctx.close();console.log('PASS actual mounted '+width+'px wide recurring refresh: exact no-op, clear review, two atomic selected metric patches, preserved other slides/design/history, rollback/Undo and portable reopen, no unrelated CSV fields or provider.');
 }
 }finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
