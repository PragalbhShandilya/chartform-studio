// Actual original-PPTX modal, local preview, synthetic exact fixtures only.
// Usage: node tests/pptx-combined-recipe-production-browser.cjs FIXTURE_DIR CYCLE_DIR DONOR_PPTX
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),{createHash}=require('node:crypto'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process'),os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const fixtureDir=process.argv[2],cycleDir=process.argv[3],donorPath=process.argv[4];assert.ok(fixtureDir&&cycleDir&&donorPath,'Supply exact Office extension fixtures, cycle sources and donor');
(async()=>{let browser,server,temp;try{
 const donor=await fs.readFile(donorPath);assert.equal(hash(donor),'00f7506a2308083b3a91b6c6ceca0f67b136c95623bb3693c56b99925acc6e45');
 const cases=JSON.parse(await fs.readFile(path.join(cycleDir,'cycles.json'),'utf8'));assert.deepEqual(cases.map(c=>c.count),[4,5]);
 temp=await fs.mkdtemp(path.join(os.tmpdir(),'chartform-office-browser-proof-'));
 server=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; server=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{}); print(server.server_port,flush=True); server.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((resolve,reject)=>{let data='';server.stdout.on('data',v=>{data+=v;if(data.includes('\n'))resolve(Number(data.split('\n')[0]))});server.on('exit',reject)}),base='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],failed=[],readiness=[];
 async function page(width,height){const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true}),p=await ctx.newPage(),downloads=[];p.on('pageerror',e=>errors.push(e.message));p.on('download',d=>downloads.push(d));p.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))failed.push(r.url()+': '+r.status())});await p.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&req.method()==='GET'&&req.postData()===null){readiness.push(u.pathname);return r.fulfill({json:{ready:false}})}if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});await p.goto(base+'/?revise=pptx#studio');await p.waitForFunction(()=>typeof PptxNativeSourceChartBody==='object'&&typeof PptxNativeSourceChartBodyUI==='object');return {ctx,p,downloads,d:p.locator('#pptxRevision')}}
 for(const fixture of cases){const count=fixture.count,baseline=await fs.readFile(path.join(fixtureDir,path.basename(fixture.original))),a=await fs.readFile(path.join(cycleDir,fixture.cycleA.source)),b=await fs.readFile(path.join(cycleDir,fixture.cycleB.source));assert.equal(hash(baseline),fixture.originalSHA256);assert.equal(hash(a),fixture.cycleA.sha256);assert.equal(hash(b),fixture.cycleB.sha256);
 for(const [width,height] of [count===4?[320,568]:[1440,900]]){
  const x=await page(width,height),p=x.p,d=x.d,q=n=>d.locator('[data-narr-'+n+']'),download=d.locator('[data-download]'),panel=d.locator('[data-source-narrative-panel]'),method=d.locator('[data-batch-method]'),batch=d.locator('[data-batch-mode]'),input=d.locator('[data-original-file]');
  await d.waitFor({state:'visible'});
  async function select(original,source,oldPeriod,newPeriod,oldValue,recipe=null,expectedHeld=false){
   await input.setInputFiles({name:'office-reviewed.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:original});
   // This real same-slide target may enable the narrative lane directly; do
   // not bypass the catalog or manually select hidden controls.
   await p.waitForFunction(()=>!document.querySelector('[data-source-narrative-panel]').hidden||!document.querySelector('[data-batch-mode]').disabled);
   if(!await panel.isVisible()){await batch.check();await method.selectOption('source-narrative')}
   await panel.waitFor({state:'visible'});
   if(recipe){if(!await q('recipe').evaluate(e=>e.open))await q('recipe').locator('summary').click();await q('recipe-file').setInputFiles({name:'recurring.json',mimeType:'application/json',buffer:recipe});await p.waitForFunction(()=>/Hints:|Recipe held:/.test(document.querySelector('[data-narr-recipe-status]').textContent));assert.equal(await q('chart').inputValue(),'');assert.equal(await q('body-slide').inputValue(),'');assert.equal(await q('file').inputValue(),'');for(const n of ['chart-unit','source-unit','old-period','new-period','source-period'])assert.equal(await q(n).inputValue(),'');assert(!await q('confirm').isChecked());assert(await q('preview').isDisabled());assert(await q('review').isHidden());}
   await q('chart').selectOption('1');await p.waitForFunction(()=>document.querySelector('[data-narr-series]').options.length===3);await q('series').selectOption({label:'Actual'});await q('two').check();await q('second-series').selectOption({label:'Plan'});await q('body-slide').selectOption('1');await q('body-target').selectOption({index:1});await p.waitForFunction(()=>!document.querySelector('[data-narr-before]').hidden);assert.equal(await q('before').innerText(),'Current paragraph: Actual — Mar: '+oldValue+' % ('+oldPeriod+')');
   await q('file').setInputFiles({name:'office-review-source.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:source});await p.waitForFunction(()=>document.querySelector('[data-narr-sheet]').options.length>1);await q('sheet').selectOption('1');await p.waitForFunction(()=>document.querySelector('[data-narr-key]').options.length>1);await q('key').selectOption('0');await q('metric').selectOption('1');await q('second-metric').selectOption('2');await q('category').selectOption('Mar');for(const [n,v] of [['chart-unit','%'],['source-unit','%'],['old-period',oldPeriod],['new-period',newPeriod],['source-period',newPeriod]])await q(n).fill(v);assert(!await q('unchanged-second').isChecked());await q('unchanged-second').check();await q('confirm').check();if(expectedHeld){assert(await q('preview').isDisabled());assert(await download.isDisabled());return}assert(await q('preview').isEnabled());await q('preview').click();
  }
  async function claim(oldStatus,nextStatus){
   await q('review').waitFor({state:'visible'});const approvals=q('choices').locator('input');assert.equal(await approvals.count(),3);assert(await q('stage').isDisabled());assert(await download.isDisabled());for(const box of await approvals.all())assert(!await box.isChecked());
   const coverage=q('choices').locator('input[data-narr-id^="unchanged-series-"]');assert.equal(await coverage.count(),1);await q('unchanged-rows').locator('summary').click();assert.equal(await q('unchanged-rows').locator('li').count(),count);assert.match(await q('unchanged-rows').innerText(),/Mar: 5.*raw 5/s);if(count===5)assert.match(await q('unchanged-rows').innerText(),/May: -2.*raw -2/s);
   await q('audit').locator('summary').first().click();await q('audit-kind').selectOption('change');await q('audit-from').selectOption('Feb');await q('audit-to').selectOption('Mar');await q('audit-mode').selectOption('percentagePoints');await q('audit-unit').selectOption('percent');await q('audit-expected').fill('1');await q('audit-tolerance').fill('0');await q('audit-check').click();await q('audit-result').waitFor({state:'visible'});assert.match(await q('audit-result').locator('[data-narr-audit-outcome="original"]').innerText(),new RegExp(oldStatus));assert.match(await q('audit-result').locator('[data-narr-audit-outcome="proposed"]').innerText(),new RegExp(nextStatus));await q('audit-evidence').locator('summary').click();assert.equal(await q('audit-evidence').locator('li').count(),count);assert.match(await q('audit-evidence').innerText(),/Mar.*embedded Sheet1!B4.*source Data!/s);for(const box of await approvals.all())assert(!await box.isChecked());assert(await q('stage').isDisabled());
   const fit=await d.evaluate(el=>{const v=el.querySelector('[data-narr-audit]'),r=el.getBoundingClientRect();return [r.width,r.height,v.scrollWidth,v.clientWidth]});assert(fit[0]<=width+.1&&fit[1]<=height+.1&&fit[2]<=fit[3]+2,JSON.stringify(fit));
   for(const box of await q('choices').locator('input:not([data-narr-id^="unchanged-series-"])').all())await box.check();assert(await q('stage').isDisabled());await coverage.check();await q('stage').click();await q('final').waitFor({state:'visible'});assert(!await q('whole').isChecked());assert(await download.isDisabled());await q('whole').check();assert(await download.isEnabled());
  }
  async function getOutput(){const [event]=await Promise.all([p.waitForEvent('download'),download.click()]);const file=await fs.readFile(await event.path());await event.delete();return file}
  function mutateSource(raw){const mutation=spawnSync('python3',['-B','-c',`import sys,zipfile,io,re
raw=sys.stdin.buffer.read()
with zipfile.ZipFile(io.BytesIO(raw)) as z:
 sheet=z.read('xl/worksheets/sheet1.xml')
 for m in re.finditer(rb'<c r="C([0-9]+)"><v>5</v></c>',sheet):
  for v in b'467890123':
   candidate=sheet[:m.start()]+m.group().replace(b'>5<',b'>'+bytes([v])+b'<')+sheet[m.end():]
   out=io.BytesIO()
   with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as w:
    for info in z.infolist():w.writestr(info,candidate if info.filename=='xl/worksheets/sheet1.xml' else z.read(info.filename))
   b=out.getvalue()
   if len(b)<=len(raw) and b!=raw:
    with zipfile.ZipFile(out,'a') as w:w.comment=b'x'*(len(raw)-len(b))
    b=out.getvalue();assert len(b)==len(raw)
    with zipfile.ZipFile(io.BytesIO(b)) as w:assert w.testzip() is None
    sys.stdout.buffer.write(b);sys.exit(0)
 raise ValueError('No same length mutation')`],{input:raw});assert.equal(mutation.status,0,mutation.stderr.toString());assert.equal(mutation.stdout.length,raw.length);assert.notEqual(hash(mutation.stdout),hash(raw));return mutation.stdout}

  await select(baseline,a,'Baseline','Cycle A',6);await q('review').waitFor({state:'visible'});
  await q('recipe').locator('summary').click();assert(await q('recipe-save').isEnabled());
  const [saved]=await Promise.all([p.waitForEvent('download'),q('recipe-save').click()]);const recipe=await fs.readFile(await saved.path());await saved.delete();
  const metadata=JSON.parse(recipe.toString());assert.deepEqual(metadata,{kind:'chartform-native-unchanged-second-callout-recipe',version:1,format:'xlsx-general',scope:'same-slide-chart-body',mode:'unchanged-second-series',template:'metric-category-value-unit-period-v1',worksheetName:'Data',sourceKey:'Category',primarySeriesName:'Actual',primarySourceMetric:'Actual',coverageSeriesName:'Plan',coverageSourceMetric:'Plan',category:'Mar'});assert.equal(x.downloads.length,1);
  await claim('supported','contradicted');const A=await getOutput();assert.equal(x.downloads.length,2);
  await select(A,b,'Cycle A','Cycle B',4,Buffer.from(JSON.stringify({...metadata,primarySourceMetric:'Missing'})),true);assert(/Hints:.*Missing/.test(await q('recipe-status').innerText()));
  await select(A,b,'Cycle A','Cycle B',4,Buffer.from(JSON.stringify({...metadata,category:'Feb'})),true);assert(/Hints:.*Feb/.test(await q('recipe-status').innerText()));
  await select(A,b,'Cycle A','Cycle B',4,Buffer.from(recipe.toString().replace('"version": 1,','"version": 1, "version": 1,')),true);assert(/Recipe held:/.test(await q('recipe-status').innerText()));
  await select(A,b,'Cycle A','Cycle B',4,recipe);await claim('contradicted','contradicted');
  // Silent file identity replacement (without change event) cannot resurrect old approval.
  await p.evaluate(bytes=>{const file=document.querySelector('[data-narr-file]'),dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(bytes)],'replacement.xlsx'));file.files=dt.files},[...mutateSource(b)]);await download.click();assert.equal(x.downloads.length,2);assert(await download.isDisabled());assert(await q('review').isHidden());
  await select(A,b,'Cycle A','Cycle B',4,recipe);await claim('contradicted','contradicted');const B=await getOutput();assert.equal(x.downloads.length,3);
  const paths=[baseline,A,B].map((v,i)=>path.join(temp,'p'+count+'-'+width+'-'+i+'.pptx'));for(let i=0;i<3;i++)await fs.writeFile(paths[i],[baseline,A,B][i]);
  const verify=spawnSync('python3',['-B',path.join(root,'tests/pptx-office-row-witness-zip-proof.py'),String(count),...paths],{encoding:'utf8'});assert.equal(verify.status,0,verify.stderr);console.log(verify.stdout.trim());
  // Current valid source altered only in an unchanged coverage cell, same size.
  await select(baseline,mutateSource(a),'Baseline','Cycle A',6,recipe);await p.waitForFunction(()=>/Not staged.*Second series is not wholly unchanged/i.test(document.querySelector('[data-narr-status]').textContent));assert(await q('review').isHidden());assert(await download.isDisabled());assert.equal(x.downloads.length,3);
  // Fresh out-of-profile XML, same chart/body values; exact proof should hold
  // at preview rather than approving an unknown differential style.
  const modified=await p.evaluate(async bytes=>{const zip=await JSZip.loadAsync(Uint8Array.from(bytes)),name='ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx',w=await JSZip.loadAsync(await zip.file(name).async('uint8array')),s=await w.file('xl/styles.xml').async('string');w.file('xl/styles.xml',s.replace('indexed="12"','indexed="13"'),{createFolders:false});zip.file(name,await w.generateAsync({type:'uint8array',compression:'DEFLATE'}),{createFolders:false});return [...await zip.generateAsync({type:'uint8array',compression:'DEFLATE'})]},[...baseline]);assert.notEqual(hash(Buffer.from(modified)),hash(baseline));
  await select(Buffer.from(modified),a,'Baseline','Cycle A',6);await p.waitForFunction(()=>/Not staged.*style|Not staged.*Office border/i.test(document.querySelector('[data-narr-status]').textContent));assert(await q('review').isHidden());assert(await download.isDisabled());assert.equal(x.downloads.length,3);
  await d.locator('[data-close]').click();await x.ctx.close();console.log('PASS mounted '+count+' rows '+width+'x'+height+' two-cycle real downloaded Office-derived output with metadata-only recipe save/load, wrong labels/category and duplicate JSON held, same-length changed Plan/stale source held, unchanged Plan and +1 pp claim, unsupported style held');
 }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(failed,[]);assert.equal(hash(await fs.readFile(donorPath)),hash(donor));console.log('PASS only readiness GETs '+readiness.length+'; no data/API/provider calls; donor unchanged');
 }finally{await browser?.close();if(server&&server.exitCode===null){const e=new Promise(r=>server.once('exit',r));server.kill();await e}if(temp)await fs.rm(temp,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
