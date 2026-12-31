'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),hash=s=>createHash('sha256').update(s).digest('hex');
const oldCsv='Month,Scenario,Revenue,Orders,Unused\nJan,Actual,100,2,PRIVATE_UNUSED\nJan,Actual,20,3,PRIVATE_UNUSED\nJan,Plan,110,6,PRIVATE_UNUSED\nFeb,Actual,0,0,PRIVATE_UNUSED\nFeb,Plan,,,PRIVATE_UNUSED\nMar,Actual,5,1,PRIVATE_UNUSED';
const newCsv='Orders,Scenario,Month,Revenue,Unused\n,Plan,Feb,0,PRIVATE_UNUSED\n1,Actual,Mar,15,PRIVATE_UNUSED\n6,Plan,Jan,110,PRIVATE_UNUSED\n0,Actual,Feb,0,PRIVATE_UNUSED\n3,Actual,Jan,40,PRIVATE_UNUSED\n2,Actual,Jan,90,PRIVATE_UNUSED';
const oldRows=[[['Jan',120,110],['Feb',0,null],['Mar',5,null]],[['Jan',5,6],['Feb',0,null],['Mar',1,null]]],newRows=[[['Jan',130,110],['Feb',0,0],['Mar',15,null]],oldRows[1]];
const fixture=(text,name)=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
const project={projectName:'Recurring reporting fixture',title:'Unselected original',type:'bar',color:'#849cff',background:'#161820',headers:['Region','Original'],rows:[['North',10],['South',0]],source:'Original local'};
(async()=>{let browser,server;try{
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((ok,fail)=>{let d='';server.stdout.on('data',b=>{d+=b;if(d.includes('\n'))ok(Number(d.split('\n')[0]))});server.on('exit',fail)}),url='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 for(const [width,height] of [[320,568],[1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',acceptDownloads:true}),p=await ctx.newPage(),errors=[],external=[];
  try{
   p.setDefaultTimeout(13000);p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===url&&u.pathname.startsWith('/api/')){if(u.pathname==='/api/status'&&r.request().method()==='GET')return r.fulfill({json:{ready:false}});external.push(u.pathname);return r.abort()}if(u.origin!==url){external.push(u.origin);return r.abort()}return r.continue()});
   await p.goto(url+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformLongDataPivotBatchUI!=='undefined'&&studioRecoveryReady&&!datasetRestoring);
   await p.locator('#projectFile').setInputFiles({name:'report.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});await p.waitForFunction(()=>state.title==='Unselected original'&&slideDeck.length===1);
   const open=p.locator('#openLongPivotBatch'),undo=p.locator('#undoLongPivotBatch');assert.ok(!await open.isVisible());
   // Actual reviewed local grouped chart creation twice from the same CSV.
   async function add(metric,unit){
    await p.locator('#openLongPivot').click();const c=p.locator('#longPivotDialog');await c.locator('[data-file]').setInputFiles(fixture(oldCsv,'old.csv'));await c.locator('[data-choices]').waitFor({state:'visible'});
    for(const [k,v] of [['category','0'],['series','1'],['metric',metric]])await c.locator('[data-'+k+']').selectOption(v);
    for(const [k,v] of [['unit',unit],['period','2026 Q1'],['grain','One additive transaction']])await c.locator('[data-'+k+']').fill(v);
    await c.locator('[data-additive]').check();await c.locator('[data-review]').click();await c.locator('[data-preview]').waitFor({state:'visible'});await c.locator('[data-approve]').check();await c.locator('[data-apply]').click();await c.waitFor({state:'detached'});
   }
   await add('2','USD millions');await p.waitForFunction(()=>slideDeck.length===2&&activeSlide===1);await p.evaluate(()=>update({color:'#2468cc',background:'#181820',seriesColors:{0:'#2468cc',1:'#cb7124'},pointColors:{'1:0':'#fa1493'},chartFont:'serif',grid:false,legendPosition:'bottom'}));
   await add('3','Orders');await p.waitForFunction(()=>slideDeck.length===3&&activeSlide===2);await p.evaluate(()=>update({color:'#117744',background:'#191c30',seriesColors:{0:'#117744',1:'#aa5522'},chartFont:'serif',grid:false,legendPosition:'top'}));
   await p.locator('#slideList > button').nth(1).click();await p.waitForFunction(()=>activeSlide===1&&state.queryAudit.longPivot.mapping.metricHeader==='Revenue');assert.ok(await open.isVisible());
   const model=()=>p.evaluate(()=>({project:JSON.parse(JSON.stringify(state)),deck:JSON.parse(JSON.stringify(slideDeck)),portable:JSON.parse(JSON.stringify(serializeSlideDeck())),active:activeSlide,version:explicitSortStateVersion,range:slideRange,anchor:rangeAnchor,baseline,removedSlide,undo:JSON.parse(JSON.stringify(undoStack)),redo:JSON.parse(JSON.stringify(redoStack)),projectBytes:workspaceStorage().getItem('chartform-project'),recoveryBytes:sessionStorage.getItem('chartform-working-session')}));
   const original=await model();assert.deepEqual(original.project.rows,oldRows[0]);assert.deepEqual(original.deck[2].project.rows,oldRows[1]);assert.equal(original.deck[0].project.rows[0][1],10);assert.ok(!await undo.isVisible());
   await p.evaluate(()=>window.batchBefore={state,rows:state.rows,audit:state.queryAudit,styles:state.seriesColors,deck:slideDeck,activeEntry:slideDeck[1],other:slideDeck[0],sibling:slideDeck[2],siblingProject:slideDeck[2].project,siblingStyles:slideDeck[2].project.seriesColors,siblingUndo:slideDeck[2].undo,undo:undoStack[0]});
   const referencesRestored=()=>p.evaluate(()=>state===window.batchBefore.state&&state.rows===window.batchBefore.rows&&state.queryAudit===window.batchBefore.audit&&state.seriesColors===window.batchBefore.styles&&slideDeck===window.batchBefore.deck&&slideDeck[0]===window.batchBefore.other&&slideDeck[1]===window.batchBefore.activeEntry&&slideDeck[2]===window.batchBefore.sibling&&slideDeck[2].project===window.batchBefore.siblingProject&&slideDeck[2].undo===window.batchBefore.siblingUndo&&undoStack[0]===window.batchBefore.undo&&!mappedBrandLocalTransaction);
   const d=p.locator('#longPivotBatchDialog'),c=s=>d.locator('[data-'+s+']'),target=i=>d.locator('[data-target="'+i+'"]'),reviewTarget=i=>d.locator('[data-review-target="'+i+'"]');
   async function fields(csv=newCsv,name='new.csv',period='2026 Q2',indices=['2','1','3','0']){
    await open.click();await d.waitFor({state:'visible'});await c('sibling').selectOption('2');await c('file').setInputFiles(fixture(csv,name));await c('choices').waitFor({state:'visible'});assert.ok(await c('review').isDisabled());
    for(const [k,v] of [['category',indices[0]],['series',indices[1]]])await c(k).selectOption(v);
    for(const k of ['period','chart-period'])await c(k).fill(period);await c('fixed').check();
    for(const i of [0,1]){const t=target(i);await t.locator('[data-metric]').selectOption(indices[i+2]);await t.locator('[data-unit]').fill(i===0?'USD millions':'Orders');await t.locator('[data-grain]').fill('One additive transaction');await t.locator('[data-fresh]').check();await t.locator('[data-title]').check()}
   }
   async function preview(){await c('review').click();await c('preview').waitFor({state:'visible'}).catch(async e=>{throw Error('Review status: '+await d.locator('[role=status]').textContent())})}
   async function approve(){await reviewTarget(0).locator('[data-approve-target]').check();assert.ok(await c('apply').isDisabled());await reviewTarget(1).locator('[data-approve-target]').check();assert.ok(await c('apply').isDisabled());await c('approve').check()}
   async function close(){await c('cancel').click();await d.waitFor({state:'detached'})}
   async function ordinary(){
    await fields();await preview();assert.match(await reviewTarget(0).innerText(),/values changed/);assert.match(await reviewTarget(1).innerText(),/Values unchanged/);
    assert.match(await c('source').textContent(),new RegExp(hash(oldCsv)));assert.match(await c('source').textContent(),new RegExp(hash(newCsv)));assert.doesNotMatch(await d.innerText(),/PRIVATE_UNUSED/);
    const pairs=await reviewTarget(0).locator('table').first().locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(x=>x.textContent)));
    assert.deepEqual(pairs,[['Jan','Actual','120','130','Observed','Observed'],['Jan','Plan','110','110','Observed','Observed'],['Feb','Actual','0','0','Observed','Observed'],['Feb','Plan','(blank)','0','Blank only','Observed'],['Mar','Actual','5','15','Observed','Observed'],['Mar','Plan','(blank)','(blank)','Absent pair','Absent pair']]);
    assert.deepEqual(await model(),original);await approve();assert.ok(!await c('apply').isDisabled());
   }
   await fields(oldCsv,'old.csv','2026 Q1',['0','1','2','3']);await preview();assert.match(await c('summary').textContent(),/Both charts unchanged/);assert.ok(await c('apply').isDisabled());assert.deepEqual(await model(),original);await close();
   await fields(newCsv.replace('0,Actual,Feb,0,','0,Actual,Feb,,'));await c('review').click();await p.waitForFunction(()=>/previously observed/i.test(document.querySelector('#longPivotBatchDialog [role=status]').textContent));assert.ok(await c('preview').isHidden());assert.deepEqual(await model(),original);
   await target(0).locator('[data-missing]').selectOption('clear');await preview();await approve();assert.ok(await c('apply').isDisabled());await reviewTarget(0).locator('[data-clear-ack]').check();assert.ok(!await c('apply').isDisabled());assert.deepEqual(await model(),original);await close();
   await ordinary();const dims=await d.evaluate(e=>{const r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom,e.scrollWidth,e.clientWidth]});assert(dims[0]>=0&&dims[1]<=width+1&&dims[2]>=0&&dims[3]<=height+1&&dims[4]<=dims[5]+1,JSON.stringify(dims));await close();
   await ordinary();await p.evaluate(()=>{slideDeck[2].project.title='Changed sibling'});await c('apply').click();assert.ok(await c('apply').isDisabled());assert.equal(await p.evaluate(()=>slideDeck[2].project.title),'Changed sibling');await p.evaluate(title=>{slideDeck[2].project.title=title},original.deck[2].project.title);assert.deepEqual(await model(),original);await close();
   await ordinary();await p.evaluate(()=>workspaceStorage().setItem('chartform-project','other-tab-project'));await c('apply').click();assert.ok(await c('apply').isDisabled());assert.equal(await p.evaluate(()=>workspaceStorage().getItem('chartform-project')),'other-tab-project');await p.evaluate(bytes=>workspaceStorage().setItem('chartform-project',bytes),original.projectBytes);assert.deepEqual(await model(),original);await close();
   await ordinary();await reviewTarget(1).locator('[data-approve-target]').evaluate(e=>e.remove());await c('apply').click();assert.ok(await c('apply').isDisabled());assert.deepEqual(await model(),original);await close();
   // Withdraw approval specifically while the second source confirmation is awaiting.
   await ordinary();await p.evaluate(()=>{const orig=crypto.subtle.digest;window.batchOrigDigest=orig;window.batchDigestCount=0;window.batchSecondPending=false;crypto.subtle.digest=async function(...args){if(++window.batchDigestCount===2){window.batchSecondPending=true;await new Promise(r=>window.batchDigestContinue=r)}return orig.apply(crypto.subtle,args)}});
   await c('apply').click();await p.waitForFunction(()=>window.batchSecondPending);await reviewTarget(1).locator('[data-approve-target]').uncheck();await p.evaluate(()=>window.batchDigestContinue());await p.waitForFunction(()=>/Review both charts again/.test(document.querySelector('#longPivotBatchDialog [role=status]').textContent));assert.deepEqual(await model(),original);await p.evaluate(()=>{crypto.subtle.digest=window.batchOrigDigest});await close();
   if(width===1440)for(const fault of ['second-pre-render','sibling-before-active','after-alias','persist-after']){
    await ordinary();await p.evaluate(fault=>{
     window.batchObservedFault=null;window.batchOrigSvg=svg;window.batchOrigApply=applyState;window.batchOrigPersist=persistStudioRecovery;
     svg=(...args)=>{if(fault==='second-pre-render'&&args[1]?.subtitle==='2026 Q2'&&args[1]?.yTitle==='Orders'){window.batchObservedFault=fault;window.batchBefore.other.project.rows[0][1]=999;throw Error('synthetic second chart render fault')}return window.batchOrigSvg(...args)};
     applyState=(...args)=>{if(fault==='sibling-before-active'){window.batchObservedFault=fault;window.batchBefore.siblingProject.rows[0][1]=999;return false}const result=window.batchOrigApply(...args);if(fault==='after-alias'){window.batchObservedFault=fault;window.batchBefore.other.project.rows[0][1]=999;throw Error('synthetic alias fault')}return result};
     persistStudioRecovery=(...args)=>{const v=window.batchOrigPersist(...args);if(fault==='persist-after'&&state.subtitle==='2026 Q2'){window.batchObservedFault=fault;throw Error('synthetic post-write fault')}return v}
    },fault);
    await c('apply').click();await p.waitForFunction(()=>/Review both charts again/.test(document.querySelector('#longPivotBatchDialog [role=status]').textContent));assert.equal(await p.evaluate(()=>window.batchObservedFault),fault);assert.deepEqual(await model(),original);assert.equal(await referencesRestored(),true);assert.ok(!await undo.isVisible());await p.evaluate(()=>{svg=window.batchOrigSvg;applyState=window.batchOrigApply;persistStudioRecovery=window.batchOrigPersist});await close()
   }
   await ordinary();await c('apply').click();await d.waitFor({state:'detached'}).catch(async e=>{throw Error('Apply status: '+await d.locator('[role=status]').textContent())});await p.waitForFunction(()=>state.subtitle==='2026 Q2'&&slideDeck[2].project.subtitle==='2026 Q2');
   const installed=await model();assert.deepEqual(installed.project.rows,newRows[0]);assert.deepEqual(installed.deck[2].project.rows,newRows[1]);
   assert.equal(installed.project.queryAudit.longPivot.source.sha256,hash(newCsv));assert.equal(installed.deck[2].project.queryAudit.longPivot.source.sha256,hash(newCsv));
   assert.deepEqual(installed.deck[0],original.deck[0]);assert.equal(installed.active,original.active);assert.equal(installed.undo.length,original.undo.length+1);assert.equal(installed.deck[2].undo.length,(original.deck[2].undo||[]).length+1);
   for(const [a,b] of [[original.project,installed.project],[original.deck[2].project,installed.deck[2].project]])assert.deepEqual(Object.keys(a).filter(k=>!['rows','queryAudit','subtitle','sourceNote'].includes(k)).map(k=>[k,a[k]]),Object.keys(b).filter(k=>!['rows','queryAudit','subtitle','sourceNote'].includes(k)).map(k=>[k,b[k]]));
   assert.equal(await p.evaluate(()=>state.seriesColors===window.batchBefore.styles&&slideDeck[2].project.seriesColors===window.batchBefore.siblingStyles&&slideDeck===window.batchBefore.deck&&slideDeck[0]===window.batchBefore.other&&slideDeck[1]===window.batchBefore.activeEntry&&slideDeck[2]===window.batchBefore.sibling&&slideDeck[2].undo[0]===window.batchBefore.siblingUndo[0]),true);
   assert.doesNotMatch(JSON.stringify(installed),/PRIVATE_UNUSED/);assert.ok(await undo.isVisible());await undo.click();assert.deepEqual(await model(),original);assert.equal(await referencesRestored(),true);assert.ok(!await undo.isVisible());assert.ok(await open.isVisible());
   await ordinary();await c('apply').click();await d.waitFor({state:'detached'});const post=await model();assert.ok(await undo.isVisible());
   if(width===1440){
    await p.evaluate(()=>{window.batchOrigRender=render;window.batchUndoFault=false;render=(...args)=>{if(state.subtitle==='2026 Q1'&&mappedBrandLocalTransaction){window.batchUndoFault=true;window.batchBefore.other.project.rows[0][1]=999;throw Error('synthetic Undo render fault')}return window.batchOrigRender(...args)}});
    await undo.click();assert.equal(await p.evaluate(()=>window.batchUndoFault),true);assert.deepEqual(await model(),post);assert.ok(!await undo.isVisible());await p.evaluate(()=>{render=window.batchOrigRender});
    await p.locator('#projectActionsButton').click();const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#downloadProject').click()]);const bytes=fs.readFileSync(await download.path());await download.delete();assert.doesNotMatch(bytes.toString(),/PRIVATE_UNUSED/);
    await p.evaluate(()=>window.beforeReopen=state);await p.locator('#projectFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:bytes});await p.waitForFunction(()=>state!==window.beforeReopen);assert.deepEqual((await model()).project.rows,newRows[0]);assert.deepEqual((await model()).deck[2].project.rows,newRows[1]);
    await p.locator('#export').click();const [deck]=await Promise.all([p.waitForEvent('download'),p.locator('button[data-export="pptx"]').click()]);const proof=JSON.parse(execFileSync('python3',['-B','-c',`import zipfile,sys,json,re,io,posixpath,xml.etree.ElementTree as E
with zipfile.ZipFile(sys.argv[1]) as z:
 out=[]
 for p in sorted(n for n in z.namelist() if re.fullmatch(r'ppt/charts/chart\\d+\\.xml',n)):
  c=E.fromstring(z.read(p)); rel=posixpath.join(posixpath.dirname(p),'_rels',posixpath.basename(p)+'.rels')
  external=c.find('.//{*}externalData'); rid=next(v for k,v in external.attrib.items() if k.endswith('}id'))
  found=next(e.attrib['Target'] for e in E.fromstring(z.read(rel)) if e.attrib['Id']==rid)
  wb=zipfile.ZipFile(io.BytesIO(z.read(posixpath.normpath(posixpath.join(posixpath.dirname(p),found)))))
  sheet=E.fromstring(wb.read('xl/worksheets/sheet1.xml')); cells={q.attrib['r']:q for q in sheet.findall('.//{*}c')}
  def cell(addr):
   q=cells.get(addr);v=q.findtext('{*}v') if q is not None else None
   return float(v) if v else None
  ss=[]
  for i,s in enumerate(c.findall('.//{*}ser')):
   cat=[q.text for q in s.findall('.//{*}cat//{*}pt/{*}v')]
   val=[q.text for q in s.findall('.//{*}val//{*}pt/{*}v')]
   cache=[float(v) if v else None for v in val]; book=[cell(chr(ord('B')+i)+str(k+2)) for k in range(len(cat))]
   ss.append([cat,cache,book])
  out.append(ss)
 print(json.dumps(out))`,await deck.path()],{encoding:'utf8'}));await deck.delete();
    assert.equal(proof.length,3);assert.deepEqual(proof[1],[[['Jan','Feb','Mar'],[130,0,15],[130,0,15]],[['Jan','Feb','Mar'],[110,0,null],[110,0,null]]]);assert.deepEqual(proof[2],[[['Jan','Feb','Mar'],[5,0,1],[5,0,1]],[['Jan','Feb','Mar'],[6,null,null],[6,null,null]]]);
   }else{
    await p.evaluate(()=>update({title:'Later edit'}));assert.ok(!await undo.isVisible());assert.deepEqual((await model()).project.rows,newRows[0]);assert.deepEqual((await model()).deck[2].project.rows,newRows[1])
   }
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('PASS two grouped charts '+width+'x'+height+' actual same-source review, approval/clear/no-op, atomic two-target update, exact three-slide history/Undo and stale holds'+(width===1440?', rollback faults, saved reopen, native charts and workbooks':', later edit invalidates batch Undo'));
  }finally{await ctx.close()}
 }
}finally{await browser?.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
