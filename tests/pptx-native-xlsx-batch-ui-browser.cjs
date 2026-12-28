// Isolated actual UI flow. Synthetic real native PPTX/XLSX only.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[];
 async function page(width,height,route='?revise=xlsx-batch#studio'){
  const c=await browser.newContext({viewport:{width,height},acceptDownloads:true}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});await p.goto(base+'/'+route);return [c,p];
 }
 const [fixtureContext,fixturePage]=await page(1440,900,'#studio');await fixturePage.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});
 const fixture=await fixturePage.evaluate(async()=>{
  const g=new PptxGenJS();g.layout='LAYOUT_WIDE';const vals=[[20,8,0],[10,4,0],[6,2,0],[1,2,3]];
  for(const [i,name] of ['Revenue','Cost','Margin','Hidden'].entries()){const s=g.addSlide();if(i===3)s.hidden=true;s.addText('Source heading '+(i+1),{x:.4,y:.2,w:10,h:.5,fontSize:24});s.addChart('bar',[{name,labels:['Jan','Feb','Mar'],values:vals[i]},{name:'Control',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA','449988'],valAxisMinVal:0,valAxisMaxVal:100})}
  const artwork=g.addSlide();artwork.addText('Unrelated artwork',{x:1,y:1,w:6,h:1});
  const original=await g.write({outputType:'uint8array',compression:true});
  const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const table=data=>'<worksheet xmlns="'+S+'"><dimension ref="A1:'+String.fromCharCode(64+data[0].length)+data.length+'"/><sheetData>'+data.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const a=String.fromCharCode(65+j)+(i+1);return i===0||j===0?'<c r="'+a+'" t="inlineStr"><is><t>'+v+'</t></is></c>':'<c r="'+a+'"><v>'+v+'</v></c>'}).join('')+'</row>').join('')+'</sheetData></worksheet>';
  const z=new JSZip(),types={'/xl/workbook.xml':CT+'sheet.main+xml','/xl/worksheets/sheet1.xml':CT+'worksheet+xml','/xl/worksheets/sheet2.xml':CT+'worksheet+xml','/xl/worksheets/sheet3.xml':CT+'worksheet+xml'};
  z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(types).map(([n,t])=>'<Override PartName="'+n+'" ContentType="'+t+'"/>').join('')+'</Types>');
  z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><workbookPr date1904="0"/><sheets><sheet name="Monthly data" sheetId="1" r:id="rId1"/><sheet name="Margin data" sheetId="2" r:id="rId2"/><sheet name="Hidden control" sheetId="3" state="hidden" r:id="rId3"/></sheets></workbook>');
  z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'">'+[1,2,3].map(i=>'<Relationship Id="rId'+i+'" Type="'+R+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>').join('')+'</Relationships>');
  z.file('xl/worksheets/sheet1.xml',table([['Month','Revenue source','Cost source'],['Mar','0','0'],['Jan','21','11'],['Feb','7','6']]));
  z.file('xl/worksheets/sheet2.xml',table([['Month','Margin source'],['Feb','3'],['Mar','0'],['Jan','9']]));
  z.file('xl/worksheets/sheet3.xml','<unselected>SECRET CONTROL</unselected>');
  const workbook=await z.generateAsync({type:'uint8array',compression:'DEFLATE'});z.file('xl/worksheets/sheet3.xml','<unselected>OTHER SECRET</unselected>');
  return {original:Array.from(original),workbook:Array.from(workbook),changed:Array.from(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}))};
 });
 const original=Buffer.from(fixture.original),workbook=Buffer.from(fixture.workbook),changedWorkbook=Buffer.from(fixture.changed),pptxHash=hash(original),xlsxHash=hash(workbook);
 const fileInput=(dialog,sel,name,buffer)=>dialog.locator(sel).setInputFiles({name,mimeType:'application/octet-stream',buffer});
 async function load(pg){
  const d=pg.locator('#pptxXlsxBatch');await d.waitFor();assert.equal(await pg.evaluate(()=>document.activeElement.hasAttribute('data-pxb-pptx')),true);
  assert.equal(await d.locator('[data-pxb-preview]').isDisabled(),true);await fileInput(d,'[data-pxb-pptx]','original.pptx',original);await fileInput(d,'[data-pxb-xlsx]','values.xlsx',workbook);
  await pg.waitForFunction(()=>!document.querySelector('[data-pxb-slide]').disabled);
  assert.equal(await d.locator('[data-pxb-slide] option[value="4"]').first().evaluate(o=>o.disabled),true);assert.equal(await d.locator('[data-pxb-sheet] option[value="3"]').first().evaluate(o=>o.disabled),true);
  return d;
 }
 async function map(pg,d,index){
  const r=d.locator('fieldset').nth(index),metric=['Revenue source','Cost source','Margin source'][index];
  await r.locator('[data-pxb-slide]').selectOption(String(index+1));await r.locator('[data-pxb-series]').locator('option').nth(1).waitFor({state:'attached'});
  await r.locator('[data-pxb-series]').selectOption({index:1});
  await r.locator('[data-pxb-sheet]').selectOption(index===2?'2':'1');await r.locator('[data-pxb-key] option[value="Month"]').waitFor({state:'attached'});
  await r.locator('[data-pxb-key]').selectOption('Month');await r.locator('[data-pxb-metric]').selectOption(metric);
  for(const [field,value] of [['chart-unit','USD millions'],['source-unit','USD millions'],['chart-period','2026-12'],['source-period','2026-12']])await r.locator('[data-pxb-'+field+']').fill(value);
 }
 async function review(pg,d,n){
  await d.locator('[data-pxb-preview]').focus();await pg.keyboard.press('Enter');await pg.waitForFunction(n=>document.querySelectorAll('[data-pxb-candidates] input').length===n*2,n);
  assert.equal(await d.locator('[data-pxb-stage]').isDisabled(),true);assert.equal(await d.locator('[data-pxb-download]').isDisabled(),true);
  for(const box of await d.locator('[data-pxb-candidates] input').all())assert.equal(await box.isChecked(),false);
  assert.match(await d.locator('[data-pxb-candidates]').textContent(),/Jan: 20 → 21/);assert.match(await d.locator('[data-pxb-candidates]').textContent(),/Feb: 8 → 7/);
  assert.equal(await d.locator('[data-pxb-candidates]').textContent().then(t=>t.includes('SECRET CONTROL')),false);
 }
 async function stage(pg,d,n){
  const boxes=await d.locator('[data-pxb-candidates] input').all();for(const box of boxes.slice(0,-1))await box.check();assert.equal(await d.locator('[data-pxb-stage]').isDisabled(),true);await boxes.at(-1).check();
  await d.locator('[data-pxb-stage]').focus();await pg.keyboard.press('Enter');await d.locator('[data-pxb-ack]').waitFor();
  assert.equal(await d.locator('[data-pxb-ack]').isChecked(),false);assert.equal(await d.locator('[data-pxb-download]').isDisabled(),true);
  const summary=d.locator('[data-pxb-final-text]'),label=await summary.textContent(),sourceName=await d.locator('[data-pxb-xlsx]').evaluate(el=>el.files[0].name.split(/[\\/]/).at(-1));
  assert.match(label,new RegExp('Slides '+(n===3?'1, 2, 3':'1, 2')));assert.ok(label.includes('Workbook: '+sourceName));
  assert.ok(label.includes('Matching units and periods are user-confirmed, not independently verified.'));assert.equal(await summary.evaluate(el=>el.childElementCount),0);
  assert.equal(await pg.evaluate(()=>document.activeElement.hasAttribute('data-pxb-ack')),true);
 }
 async function verify(bytes,n){
  const result=await fixturePage.evaluate(async({old,next,n})=>{
   const a=await JSZip.loadAsync(Uint8Array.from(old)),b=await JSZip.loadAsync(Uint8Array.from(next)),names=Object.keys(a.files).sort(),changed=[],inner=[],values=[];
   const same=(x,y)=>x.length===y.length&&x.every((v,i)=>v===y[i]);
   for(const key of names){if(a.files[key].dir)continue;if(!same(await a.file(key).async('uint8array'),await b.file(key).async('uint8array')))changed.push(key)}
   for(let i=1;i<=4;i++){const plan=await PptxRevision.preview(new File([Uint8Array.from(next)],'copy.pptx'),i);values.push(plan.series.map(s=>s.values));if(i>n)continue;const x=await JSZip.loadAsync(await a.file(plan.identity.workbookPart).async('uint8array')),y=await JSZip.loadAsync(await b.file(plan.identity.workbookPart).async('uint8array')),list=[];for(const k of Object.keys(x.files)){if(x.files[k].dir)continue;if(!same(await x.file(k).async('uint8array'),await y.file(k).async('uint8array')))list.push(k)}inner.push(list)}
   return {sameNames:JSON.stringify(names)===JSON.stringify(Object.keys(b.files).sort()),changed,inner,values};
  },{old:[...original],next:[...bytes],n});
  assert.equal(result.sameNames,true);assert.equal(result.changed.length,2*n);assert.ok(result.changed.every(x=>/ppt\/(charts\/chart\d+\.xml|embeddings\/[^/]+\.xlsx)$/.test(x)));
  assert.deepEqual(result.inner,Array.from({length:n},()=>['xl/worksheets/sheet1.xml']));
  assert.deepEqual(result.values,[[[21,7,0],[30,40,50]],[[11,6,0],[30,40,50]],[n===3?[9,3,0]:[6,2,0],[30,40,50]],[[1,2,3],[30,40,50]]]);return result.changed.length;
 }
 for(const [width,height,n] of [[1440,900,2],[320,568,3],[768,600,2]]){
  const [c,pg]=await page(width,height),d=await load(pg),storage=await pg.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  if(n===3)await d.locator('[data-pxb-add]').click();
  for(let i=0;i<n;i++)await map(pg,d,i);
  // Explicit declaration mismatch on one target holds entire batch.
  const unit=d.locator('fieldset').last().locator('[data-pxb-source-unit]');await unit.fill('EUR');await d.locator('[data-pxb-preview]').click();await pg.waitForFunction(()=>document.querySelector('[data-pxb-status]').textContent.includes('Batch held'));
  assert.equal(await d.locator('[data-pxb-download]').isDisabled(),true);await unit.fill('USD millions');
  await review(pg,d,n);await stage(pg,d,n);
  // Editing any mapping/declaration cancels all prior choices and final approval.
  await unit.fill('USD');assert.equal(await d.locator('[data-pxb-final]').isVisible(),false);assert.equal(await d.locator('[data-pxb-download]').isDisabled(),true);await unit.fill('USD millions');
  await review(pg,d,n);await stage(pg,d,n);await d.locator('[data-pxb-ack]').press('Space');assert.equal(await d.locator('[data-pxb-download]').isDisabled(),false);
  const box=await pg.evaluate(()=>{const d=document.querySelector('#pptxXlsxBatch'),r=d.getBoundingClientRect(),f=d.querySelector('footer').getBoundingClientRect(),b=d.querySelector('.pxbBody');return {r:[r.left,r.top,r.right,r.bottom],f:[f.left,f.top,f.right,f.bottom],w:[b.clientWidth,b.scrollWidth]}});
  assert.ok(box.r[0]>=0&&box.r[1]>=0&&box.r[2]<=width+1&&box.r[3]<=height+1&&box.f[3]<=height+1&&box.w[1]<=box.w[0]+1,JSON.stringify(box));
  const [dl]=await Promise.all([pg.waitForEvent('download'),d.locator('[data-pxb-download]').click()]);assert.equal(dl.suggestedFilename(),'original-revised-xlsx-batch.pptx');
  const bytes=await fs.readFile(await dl.path());assert.equal(await verify(bytes,n),2*n);assert.equal(hash(original),pptxHash);assert.equal(hash(workbook),xlsxHash);
  assert.equal(await pg.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),storage);
  console.log('PASS '+width+'×'+height+' '+n+' target actual native output, keyboard, exact preservation and invalidation');
  await c.close();
 }
 // Source replacement during a pending preview/final download must globally
 // invalidate the completed-but-stale operation, not resurrect old controls.
 const [c,pg]=await page(900,700),d=await load(pg),downloads=[];pg.on('download',x=>downloads.push(x));await map(pg,d,0);await map(pg,d,1);
 await pg.evaluate(()=>{const e=window.PptxNativeXlsxBatch;window.savedBatch=e;window.PptxNativeXlsxBatch={...e,preview:async(...args)=>{await new Promise(r=>setTimeout(r,350));return e.preview(...args)}}});await d.locator('[data-pxb-preview]').click();await fileInput(d,'[data-pxb-xlsx]','replacement.xlsx',changedWorkbook);await pg.waitForTimeout(550);assert.equal(await d.locator('[data-pxb-candidates] input').count(),0);assert.equal(await d.locator('[data-pxb-download]').isDisabled(),true);
 await pg.evaluate(()=>window.PptxNativeXlsxBatch=window.savedBatch);await pg.waitForFunction(()=>!document.querySelector('[data-pxb-slide]').disabled);await map(pg,d,0);await map(pg,d,1);await review(pg,d,2);await stage(pg,d,2);await d.locator('[data-pxb-ack]').check();
 await pg.evaluate(()=>{const e=window.PptxNativeXlsxBatch;window.PptxNativeXlsxBatch={...e,reviseBatch:async()=>{window.verifyStarted=true;await new Promise(r=>setTimeout(r,450));return {file:new Blob(['late']),verifiedUnchangedParts:0}}}});await d.locator('[data-pxb-download]').click();await pg.waitForFunction(()=>window.verifyStarted===true);await fileInput(d,'[data-pxb-xlsx]','original-source.xlsx',workbook);await pg.waitForTimeout(650);assert.equal(downloads.length,0);assert.equal(await d.locator('[data-pxb-download]').isDisabled(),true);assert.equal(await d.locator('[data-pxb-final-text]').textContent(),'');assert.equal(await d.locator('[data-pxb-final]').isVisible(),false);
 await pg.keyboard.press('Escape');assert.equal(await d.count(),0);await c.close();
 // One existing Project-menu entry opens the isolated local route.
 const popPromise=fixturePage.waitForEvent('popup');await fixturePage.locator('#projectActionsButton').click();await fixturePage.locator('#refreshPptxBatch').click();const pop=await popPromise;await pop.waitForSelector('#pptxXlsxBatch[open]');assert.match(pop.url(),/revise=xlsx-batch#studio$/);await pop.close();
 await fixtureContext.close();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS stale preview and final export blocked, Project route and native output, no external/API/storage.');
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
