// Optional installed-Chrome test for the visible shared-panel detach workflow.
const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),{resolve,extname}=require('node:path'),{execFileSync}=require('node:child_process');
const root=resolve(__dirname,'..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain'};
const server=createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1'),path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!path.startsWith(root+'/')||req.method!=='GET'){res.writeHead(403);return res.end()}try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
const source={title:'Reference',url:'https://example.invalid/reference'};
const host={type:'bar',title:'Detach fixture',color:'#849cff',background:'#000000',headers:['Region','Sales','Margin','Other'],rows:[['North',100,10,999],['West',40,null,888],['South',0,-5,777]],source:'Published fixture',sourceLinks:[source],sourceRows:Array.from({length:3},()=>[source.url]),sourceNote:'Original citation',sourceRetrievedAt:'2026-12-01',
 infographic:{format:'landscape',blocks:[{id:'chart-panel',kind:'chart',chartType:'combo',title:'Selected measures',chartSeries:[1,2],series:0,x:32,y:32,width:430,height:250,chartOptions:{color:'#123456',seriesColors:{1:'#654321'},pointColors:{'0:0':'#abcdef'},categoryColorSlots:[4,2,7],comboSecondaryAxis:true}},
 {id:'host-metric',kind:'metric',title:'Host other',operation:'formula',formula:'SUM([Other])',x:500,y:32,width:260,height:110}]}};
const csv='M,Region ID,S\n0,East,-25\n-5,South,0\n,North,120';
async function run(browser,url,viewport){
 const context=await browser.newContext({viewport,acceptDownloads:true}),page=await context.newPage(),requests=[];page.setDefaultTimeout(12000);
 await context.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());page.on('request',req=>requests.push(req.url()));
 await page.goto(url+'/?qa=isolated#studio');await page.locator('#projectFile').setInputFiles({name:'detach.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(host))});await page.waitForFunction(()=>state.title==='Detach fixture');
 await page.getByRole('button',{name:'Layout',exact:true}).click();await page.locator('#infoBlockSelect').selectOption('chart-panel');
 const get=()=>page.evaluate(()=>({rows:state.rows,sourceLinks:state.sourceLinks,chart:state.infographic.blocks.find(b=>b.id==='chart-panel'),other:state.infographic.blocks.find(b=>b.id==='host-metric')}));
 const before=await get(),svgBefore=await page.evaluate(()=>svg(-1,state,false,null,true));
 await page.locator('#detachSharedPanel').click();await page.locator('#detachPanelDialog').waitFor({state:'visible'});
 assert.match(await page.locator('#detachPanelStatus').innerText(),/renders identically/);
 assert.match(await page.locator('#detachPanelDetails').innerText(),/Sales, Margin/);
 assert.match(await page.locator('#detachPanelDetails').innerText(),/citations are retained as references/);
 assert.equal(await page.locator('#applyDetachPanel').isDisabled(),true);
 await page.locator('#cancelDetachPanel').click();assert.deepEqual(await get(),before);
 await page.locator('#detachSharedPanel').click();await page.locator('#confirmDetachPanel').check();await page.locator('#applyDetachPanel').click();await page.locator('#detachPanelDialog').waitFor({state:'hidden'});
 const current=await get(),expected=host.rows.map(row=>row.slice(0,3));
 assert.deepEqual(current.rows,host.rows);assert.deepEqual(current.sourceLinks,host.sourceLinks);assert.deepEqual(current.other,before.other);
 assert.deepEqual(current.chart.localTable.rows,expected);assert.deepEqual(current.chart.localTable.headers,['Region','Sales','Margin']);
 assert.deepEqual(current.chart.localTable.sourceLinks,[source]);assert.deepEqual(current.chart.localTable.sourceRows,[]);
 assert.equal(current.chart.localTable.webDataEdited,true);assert.deepEqual(current.chart.chartOptions.pointColors,{'0:0':'#abcdef'});
 assert.equal(await page.evaluate(()=>svg(-1,state,false,null,true).replaceAll(' data-info-local-table="true"','')),svgBefore);
 await page.locator('#undo').click();assert.equal((await get()).chart.localTable,undefined);
 await page.locator('#redo').click();assert.deepEqual((await get()).chart.localTable.rows,expected);
 // Source credit is the copied local citation in the full chart editor.
 await page.getByRole('button',{name:'Layout',exact:true}).click();await page.locator('#infoBlockSelect').selectOption('chart-panel');
 await page.locator('#infoEditChart').click();await page.waitForFunction(()=>editingInfoChart!==null);
 assert.deepEqual(await page.evaluate(()=>state.sourceLinks),[source]);assert.deepEqual(await page.evaluate(()=>state.sourceRows),[]);
 await page.locator('#infoDiscardChart').click();await page.waitForFunction(()=>editingInfoChart===null);
 // Existing independent refresh workflow is now available.
 await page.locator('#datasetFiles').setInputFiles({name:'local.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});await page.waitForFunction(()=>datasetChartTables().some(t=>!t.pending));
 await page.getByRole('button',{name:'Layout',exact:true}).click();await page.locator('#infoBlockSelect').selectOption('chart-panel');
 await page.locator('#openPanelSourceRefresh').click();await page.locator('#sourceRefreshDialog').waitFor({state:'visible'});
 await page.locator('#refreshSourceTable').selectOption('0');await page.locator('#refreshSourceKey').selectOption('1');
 await page.getByRole('combobox',{name:'Sales source metric'}).selectOption('2');await page.getByRole('combobox',{name:'Margin source metric'}).selectOption('0');
 for(const [label,value] of [['Sales chart unit','₹ crore'],['Sales source unit','₹ crore'],['Sales chart period','FY26'],['Sales source period','FY26'],['Margin chart unit','%'],['Margin source unit','%'],['Margin chart period','FY26'],['Margin source period','FY26']])await page.getByRole('textbox',{name:label}).fill(value);
 await page.locator('#refreshMissing').selectOption('blank');await page.locator('#refreshAdded').selectOption('append');await page.locator('#previewSourceRefresh').click();await page.locator('#refreshPreview').waitFor({state:'visible'});
 await page.locator('#refreshConfirm').check();await page.locator('#applySourceRefresh').click();await page.locator('#sourceRefreshDialog').waitFor({state:'hidden'});
 const refreshed=[['North',120,null],['West',null,null],['South',0,-5],['East',-25,0]];
 assert.deepEqual((await get()).chart.localTable.rows,refreshed);assert.deepEqual((await get()).rows,host.rows);
 assert.deepEqual((await get()).chart.localTable.sourceLinks,[source]);assert.equal((await get()).chart.localTable.webDataEdited,true);
 await page.reload();await page.waitForFunction(()=>state.infographic?.blocks.find(b=>b.id==='chart-panel').localTable?.rows.length===4);
 assert.deepEqual((await get()).chart.localTable.rows,refreshed);
 if(viewport.width>500){
  await page.locator('#projectActionsButton').click();const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadProject').click()]);
  const saved=JSON.parse(readFileSync(await file.path(),'utf8'));await file.delete();await page.evaluate(()=>window.__beforeDetachReopen=state);
  await page.locator('#projectFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
  await page.waitForFunction(()=>state!==window.__beforeDetachReopen&&state.infographic.blocks.find(b=>b.id==='chart-panel').localTable?.rows.length===4);
  assert.deepEqual((await get()).chart.localTable.sourceLinks,[source]);
  await page.locator('#export').click();const [deck]=await Promise.all([page.waitForEvent('download'),page.locator('button[data-export="pptx"]').click()]);
  const native=JSON.parse(execFileSync('python3',['-c',`import sys,json,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 print(json.dumps({'charts':[z.read(n).decode() for n in z.namelist() if n.startswith('ppt/charts/chart') and n.endswith('.xml')],'books':[n for n in z.namelist() if n.startswith('ppt/embeddings/') and n.endswith('.xlsx')]}))`,await deck.path()],{encoding:'utf8'}));
  assert.ok(native.charts.length&&native.books.length);const xml=native.charts.join(' ');for(const term of ['North','East','120','-25'])assert.ok(xml.includes(term),term);assert.doesNotMatch(xml,/>999<|>888<|>777<|Other/);await deck.delete();
 }
 assert.equal(requests.filter(req=>!req.startsWith(url)||req.includes('/api/')).length,0);
 await context.close();console.log('Shared panel detach: visual equality, explicit consent, refresh, isolated data/source, undo/reopen/PPTX passed at '+viewport.width+'px');
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true,args:['--no-sandbox']});try{await run(browser,url,{width:1280,height:900});await run(browser,url,{width:390,height:844})}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
