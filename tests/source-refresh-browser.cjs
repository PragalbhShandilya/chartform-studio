// Optional real-browser regression. No dependencies are installed by this test.
// Set PLAYWRIGHT_MODULE and CHROME_EXECUTABLE for an existing browser runtime.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve,extname}=require('node:path');
const {execFileSync}=require('node:child_process');
const root=resolve(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain'};
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1'),path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!path.startsWith(root+'/')||req.method!=='GET'){res.writeHead(403);return res.end()}
 try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(readFileSync(path))}
 catch{res.writeHead(404);res.end()}
});
const project={type:'combo',title:'Test refresh',subtitle:'FY26 · ₹ crore and %',color:'#123456',background:'#000000',headers:['Region','Sales','Margin'],
 rows:[['North',100,10],['West',40,null],['South',0,-5]],pointColors:{'0:0':'#abcdef'},seriesColors:{1:'#654321'},comboSecondaryAxis:true,secondaryTitle:'Margin (%)',source:'Synthetic fixture',sourceLinks:[{title:'Earlier source',url:'https://example.invalid/old'}],sourceRows:[['old'],['old'],['old']],sourceRetrievedAt:'2026-12-01',sourceNote:'Earlier source'};
const regular='Margin,Region ID,Revenue\n0,East,-25\n-5,South,0\n,North,120';
const duplicate=regular+'\n12,North,99';
const renamed=regular.replace('North','north');
async function test(browser,url,viewport){
 const context=await browser.newContext({viewport,acceptDownloads:true});
 const page=await context.newPage(),external=[],api=[];
 page.on('request',req=>{if(!req.url().startsWith(url))external.push(req.url());if(req.url().includes('/api/'))api.push(req.url())});
 await context.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 await page.goto(url+'/?qa=isolated#studio');
 await page.locator('#projectFile').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.waitForFunction(()=>state.title==='Test refresh');
 await page.locator('#datasetFiles').setInputFiles([['refresh.csv',regular],['duplicates.csv',duplicate],['renamed.csv',renamed]].map(([name,body])=>({name,mimeType:'text/csv',buffer:Buffer.from(body)})));
 await page.waitForFunction(()=>datasetChartTables().filter(t=>!t.pending).length===3);
 await page.goto(url+'/?qa=isolated#data');
 await page.waitForFunction(()=>datasetChartTables().filter(t=>!t.pending).length===3);
 await page.locator('#openSourceRefresh').click();
 const dialog=page.locator('#sourceRefreshDialog');
 await dialog.waitFor({state:'visible'});
 const choose=async label=>{
  const option=await page.locator('#refreshSourceTable option').filter({hasText:label}).first().getAttribute('value');
  await page.locator('#refreshSourceTable').selectOption(option);
  await page.locator('#refreshSourceKey').selectOption('1');
  await page.getByRole('combobox',{name:'Sales source metric'}).selectOption('2');
  await page.getByRole('combobox',{name:'Margin source metric'}).selectOption('0');
  for(const [label,value] of [['Sales chart unit','₹ crore'],['Sales source unit','₹ crore'],['Sales chart period','FY26'],['Sales source period','FY26'],['Margin chart unit','%'],['Margin source unit','%'],['Margin chart period','FY26'],['Margin source period','FY26']])await page.getByRole('textbox',{name:label}).fill(value);
  await page.locator('#refreshMissing').selectOption('blank');
  await page.locator('#refreshAdded').selectOption('append');
 };
 const preview=()=>page.locator('#previewSourceRefresh').click();
 await choose('duplicates.csv');await preview();await page.waitForFunction(()=>/duplicate key/.test(document.getElementById('refreshStatus').textContent));
 await choose('renamed.csv');await preview();await page.waitForFunction(()=>/Ambiguous key across/.test(document.getElementById('refreshStatus').textContent));
 await choose('refresh.csv');
 await page.getByRole('textbox',{name:'Sales source unit'}).fill('₹ lakh');
 await preview();await page.waitForFunction(()=>/unit differs/.test(document.getElementById('refreshStatus').textContent));
 await page.getByRole('textbox',{name:'Sales source unit'}).fill('₹ crore');
 await preview();await page.locator('#refreshPreview').waitFor({state:'visible'});
 assert.match(await page.locator('#refreshPreview').innerText(),/120/);
 assert.match(await page.locator('#refreshPreview').innerText(),/Blank/);
 assert.match(await page.locator('#refreshPreview').innerText(),/-25/);
 assert.equal(await page.locator('#applySourceRefresh').isDisabled(),true);
 await page.locator('#refreshConfirm').check();
 // Changing mapping invalidates a previously consented preview.
 await page.locator('#refreshMissing').selectOption('retain');
 assert.equal(await page.locator('#applySourceRefresh').isDisabled(),true);
 await page.locator('#refreshMissing').selectOption('blank');
 await preview();await page.locator('#refreshPreview').waitFor({state:'visible'});
 await page.locator('#refreshConfirm').check();
 // External edit (e.g. another action) invalidates the pending snapshot.
 await page.evaluate(()=>update({title:'Changed externally'}));
 await page.locator('#applySourceRefresh').click();
 await page.waitForFunction(()=>/changed/i.test(document.getElementById('refreshStatus').textContent));
 await page.locator('#closeSourceRefresh').click();
 await page.evaluate(()=>undo());
 await page.locator('#openSourceRefresh').click();
 await choose('refresh.csv');await preview();await page.locator('#refreshPreview').waitFor({state:'visible'});
 await page.locator('#refreshConfirm').check();
 await page.locator('#applySourceRefresh').click();
 await dialog.waitFor({state:'hidden'});
 const expected=[['North',120,null],['West',null,null],['South',0,-5],['East',-25,0]];
 assert.deepEqual(await page.evaluate(()=>state.rows),expected);
 assert.deepEqual(await page.evaluate(()=>state.pointColors),project.pointColors);
 assert.equal(await page.evaluate(()=>state.comboSecondaryAxis),true);
 assert.equal(await page.evaluate(()=>state.webDataEdited),true);
 assert.deepEqual(await page.evaluate(()=>state.sourceRows),[]);
 await page.locator('#undoData').click();assert.deepEqual(await page.evaluate(()=>state.rows),project.rows);
 await page.locator('#redoData').click();assert.deepEqual(await page.evaluate(()=>state.rows),expected);
 await page.reload();await page.waitForFunction(()=>state.rows.length===4);
 assert.deepEqual(await page.evaluate(()=>state.rows),expected);
 assert.deepEqual(await page.evaluate(()=>state.pointColors),project.pointColors);
 if(viewport.width>500){
  await page.goto(url+'/?qa=isolated#studio');
  await page.locator('#export').click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('button[data-export="pptx"]').click()]);
  const pptx=await download.path();
  const result=JSON.parse(execFileSync('python3',['-c',`import json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 charts=[z.read(n).decode() for n in z.namelist() if n.startswith('ppt/charts/chart') and n.endswith('.xml')]
 books=[n for n in z.namelist() if n.startswith('ppt/embeddings/') and n.endswith('.xlsx')]
 print(json.dumps({'charts':charts,'books':books}))`,pptx],{encoding:'utf8'}));
  assert.ok(result.charts.length&&result.books.length,'Expected native chart and embedded Excel workbook');
  const chart=result.charts.join(' ');
  for(const item of ['North','West','South','East','120','-25'])assert.ok(chart.includes(item),item);
  await download.delete();
  console.log('Native PPTX download includes editable chart and embedded workbook.');
 }
 assert.deepEqual(api,[],'Refresh must not contact provider API');
 await context.close();
 console.log('Real browser refresh, stale consent, undo and reload passed at '+viewport.width+'px; external requests blocked: '+external.length);
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true,args:['--no-sandbox']});
 try{await test(browser,url,{width:1280,height:900});await test(browser,url,{width:390,height:844})}
 finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
