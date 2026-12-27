// Optional real browser test, uses installed Chrome/Playwright only.
const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),{resolve,extname}=require('node:path'),{execFileSync}=require('node:child_process');
const root=resolve(__dirname,'..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain'};
const server=createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1'),path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!path.startsWith(root+'/')||req.method!=='GET'){res.writeHead(403);return res.end()}try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
const originalLocal=[['North',100,10],['West',40,null],['South',0,-5]];
const project={type:'bar',title:'Panel source fixture',background:'#000000',color:'#849cff',headers:['Country','Population'],rows:[['Host A',999],['Host B',888]],source:'Prior host source',sourceLinks:[{title:'Prior host',url:'https://example.invalid/host'}],sourceRows:[['old'],['old']],sourceNote:'Prior host source',
 infographic:{format:'landscape',blocks:[{id:'local-chart',kind:'chart',title:'Local sales',chartType:'combo',series:0,x:32,y:32,width:430,height:250,localTable:{headers:['Region','Sales','Margin'],rows:originalLocal},chartOptions:{color:'#123456',seriesColors:{1:'#654321'},pointColors:{'0:0':'#abcdef'},categoryColorSlots:[4,2,7],comboSecondaryAxis:true}},
 {id:'shared-metric',kind:'metric',title:'Host total',operation:'formula',formula:'SUM([Population])',x:500,y:32,width:260,height:110}]}};
const incoming='Metric B,Region ID,Metric A\n0,East,-25\n-5,South,0\n,North,120';
async function run(browser,url,viewport){
 const context=await browser.newContext({viewport,acceptDownloads:true}),page=await context.newPage(),requests=[];page.setDefaultTimeout(12000);
 await context.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());page.on('request',req=>requests.push(req.url()));
 await page.goto(url+'/?qa=isolated#studio');await page.locator('#projectFile').setInputFiles({name:'independent.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.waitForFunction(()=>state.title==='Panel source fixture');
 await page.locator('#datasetFiles').setInputFiles({name:'local.csv',mimeType:'text/csv',buffer:Buffer.from(incoming)});
 await page.waitForFunction(()=>datasetChartTables().some(t=>!t.pending));
 await page.getByRole('button',{name:'Layout',exact:true}).click();
 await page.locator('#infoBlockSelect').selectOption('shared-metric');assert.equal(await page.locator('#openPanelSourceRefresh').isVisible(),false);
 await page.locator('#infoBlockSelect').selectOption('local-chart');
 await page.locator('#openPanelSourceRefresh').click();
 const dialog=page.locator('#sourceRefreshDialog');await dialog.waitFor({state:'visible'});
 assert.equal(await page.locator('#refreshChartKey').textContent(),'Region');
 assert.match(await page.locator('#refreshPanelScope').textContent(),/only the selected independent panel/);
 await page.locator('#refreshSourceTable').selectOption('0');await page.locator('#refreshSourceKey').selectOption('1');
 await page.getByRole('combobox',{name:'Sales source metric'}).selectOption('2');await page.getByRole('combobox',{name:'Margin source metric'}).selectOption('0');
 for(const [label,value] of [['Sales chart unit','₹ crore'],['Sales source unit','₹ crore'],['Sales chart period','FY26'],['Sales source period','FY26'],['Margin chart unit','%'],['Margin source unit','%'],['Margin chart period','FY26'],['Margin source period','FY26']])await page.getByRole('textbox',{name:label}).fill(value);
 await page.locator('#previewSourceRefresh').click();await page.waitForFunction(()=>/does not contain/.test(document.getElementById('refreshStatus').textContent));
 await page.locator('#refreshMissing').selectOption('blank');await page.locator('#refreshAdded').selectOption('append');
 await page.locator('#previewSourceRefresh').click();await page.locator('#refreshPreview').waitFor({state:'visible'});
 assert.match(await page.locator('#refreshPreview').innerText(),/only this independent panel/i);
 assert.match(await page.locator('#refreshPreview').innerText(),/Blank/);
 await page.locator('#refreshConfirm').check();await page.locator('#applySourceRefresh').click();await dialog.waitFor({state:'hidden'});
 const expected=[['North',120,null],['West',null,null],['South',0,-5],['East',-25,0]];
 const get=()=>page.evaluate(()=>({rows:state.rows,sourceLinks:state.sourceLinks,block:state.infographic.blocks.find(b=>b.id==='local-chart'),other:state.infographic.blocks.find(b=>b.id==='shared-metric')}));
 const updated=await get();
 assert.deepEqual(updated.rows,project.rows);assert.deepEqual(updated.sourceLinks,project.sourceLinks);
 assert.deepEqual(updated.block.localTable.rows,expected);assert.deepEqual(updated.block.chartOptions.pointColors,{'0:0':'#abcdef'});
 assert.equal(updated.block.chartOptions.comboSecondaryAxis,true);
 assert.equal(updated.other.formula,'SUM([Population])');
 assert.equal(await page.locator('#chart [data-info-kpi="shared-metric"]').textContent(),'1,887');
 await page.locator('#undo').click();assert.deepEqual((await get()).block.localTable.rows,originalLocal);
 await page.locator('#redo').click();assert.deepEqual((await get()).block.localTable.rows,expected);
 // The full local-panel editor must show the local values and not host sources.
 await page.getByRole('button',{name:'Layout',exact:true}).click();await page.locator('#infoBlockSelect').selectOption('local-chart');
 await page.locator('#infoEditChart').click();await page.waitForFunction(()=>editingInfoChart!==null);
 assert.deepEqual(await page.evaluate(()=>state.sourceLinks),[]);assert.deepEqual(await page.evaluate(()=>state.rows),expected);
 await page.locator('#infoDiscardChart').click();await page.waitForFunction(()=>editingInfoChart===null);
 await page.reload();await page.waitForFunction(()=>state.infographic?.blocks.find(b=>b.id==='local-chart').localTable.rows.length===4);
 assert.deepEqual((await get()).block.localTable.rows,expected);
 if(viewport.width>500){
  await page.locator('#projectActionsButton').click();const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadProject').click()]);
  const saved=JSON.parse(readFileSync(await file.path(),'utf8'));await file.delete();
  await page.evaluate(()=>window.__beforePanelReopen=state);
  await page.locator('#projectFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
  await page.waitForFunction(()=>state!==window.__beforePanelReopen&&state.infographic?.blocks.find(b=>b.id==='local-chart').localTable.rows.length===4);
  assert.deepEqual((await get()).rows,project.rows);assert.deepEqual((await get()).block.localTable.rows,expected);
  await page.locator('#export').click();const [deck]=await Promise.all([page.waitForEvent('download'),page.locator('button[data-export="pptx"]').click()]);
  const result=JSON.parse(execFileSync('python3',['-c',`import sys,json,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 print(json.dumps({'charts':[z.read(n).decode() for n in z.namelist() if n.startswith('ppt/charts/chart') and n.endswith('.xml')],'books':[n for n in z.namelist() if n.startswith('ppt/embeddings/') and n.endswith('.xlsx')]}))`,await deck.path()],{encoding:'utf8'}));
  assert.ok(result.charts.length&&result.books.length);const xml=result.charts.join(' ');
  for(const key of ['North','West','South','East','120','-25'])assert.ok(xml.includes(key),key);
  assert.doesNotMatch(xml,/Host A|Host B|>999<|>888</);await deck.delete();
 }
 assert.equal(requests.filter(req=>!req.startsWith(url)||req.includes('/api/')).length,0);
 await context.close();console.log('Independent panel refresh actual upload/preview/apply, host isolation, full editor, save/reopen/export passed at '+viewport.width+' px');
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true,args:['--no-sandbox']});try{await run(browser,url,{width:1280,height:900});await run(browser,url,{width:390,height:844})}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
