// Optional isolated browser regression; requires installed Playwright/Chrome.
const assert=require('node:assert/strict'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {createServer}=require('node:http'),{readFileSync}=require('node:fs'),{resolve,extname}=require('node:path'),{execFileSync}=require('node:child_process');
const root=resolve(__dirname,'..'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain'};
const server=createServer((req,res)=>{const url=new URL(req.url,'http://127.0.0.1'),path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!path.startsWith(root+'/')||req.method!=='GET'){res.writeHead(403);return res.end()}try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
const project={type:'bar',title:'Formula fixture',color:'#849cff',background:'#000000',headers:['Quarter','Revenue','Cost','Opex'],rows:[['Q1',100,60,10],['Q2',200,130,20],['Q3',0,5,2],['Q4',150,null,15]],
 infographic:{format:'landscape',blocks:[{kind:'metric',id:'host-margin',title:'Host margin',operation:'formula',formula:'SUM([Revenue])',x:32,y:32,width:340,height:110},
 {kind:'metric',id:'local-margin',title:'Local margin',operation:'formula',formula:'SUM([Sales])',x:420,y:32,width:340,height:110,localTable:{headers:['Location','Sales','Expenses'],rows:[['East',50,20],['West',0,0]]}},
 {kind:'metric',id:'zero-margin',title:'Zero margin',operation:'formula',formula:'SUM([Sales])/SUM([Sales])',x:32,y:180,width:340,height:110,localTable:{headers:['Location','Sales'],rows:[['Zero',0]]}}]}};
async function run(browser,url,viewport){
 const context=await browser.newContext({viewport,acceptDownloads:true}),page=await context.newPage(),requests=[];page.setDefaultTimeout(12000);
 await context.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
 page.on('request',req=>requests.push(req.url()));
 await page.goto(url+'/?qa=isolated#studio');
 await page.locator('#projectFile').setInputFiles({name:'formula.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.waitForFunction(()=>state.title==='Formula fixture');
 // The inspector's existing Section selector and Selected block control.
 await page.getByRole('button',{name:'Layout',exact:true}).click();
 await page.locator('#infoBlockSelect').selectOption('host-margin');
 await page.locator('#infoFormula').fill('100*SUM([Revenue]-[Cost]-[Opex])/SUM([Revenue])');
 await page.locator('#infoMetricFormat').selectOption('percent');
 await page.locator('#infoEditFormulaUnits').click();
 let dialog=page.locator('#formulaUnitsDialog');
 await dialog.waitFor({state:'visible'});
 for(const column of ['Revenue','Cost','Opex']){
  await page.getByRole('textbox',{name:column+' unit'}).fill('₹ crore');await page.getByRole('textbox',{name:column+' period'}).fill('FY26');
 }
 await page.getByRole('textbox',{name:'Cost unit'}).fill('₹ lakh');
 await page.locator('#confirmFormulaUnits').check();
 assert.match(await page.locator('#formulaUnitsStatus').innerText(),/incompatible/);
 assert.equal(await page.locator('#saveFormulaUnits').isDisabled(),true);
 await page.getByRole('textbox',{name:'Cost unit'}).fill('₹ crore');
 await page.getByRole('textbox',{name:'Cost period'}).fill('FY25');
 await page.locator('#confirmFormulaUnits').check();
 assert.match(await page.locator('#formulaUnitsStatus').innerText(),/different reporting periods/);
 await page.getByRole('textbox',{name:'Cost period'}).fill('FY26');
 await page.locator('#confirmFormulaUnits').check();
 assert.match(await page.locator('#formulaUnitsStatus').innerText(),/24.33%/);
 await page.locator('#saveFormulaUnits').click();await dialog.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>state.infographic.blocks.find(b=>b.id==='host-margin').formulaUnits.length),3);
 assert.match(await page.locator('#chart [data-info-kpi="host-margin"]').textContent(),/24.33%/);
 // Independent panel references list must be sourced from its own table.
 await page.locator('#infoBlockSelect').selectOption('local-margin');
 assert.deepEqual(await page.locator('#infoFormulaColumn option').allTextContents(),['Choose…','Sales','Expenses']);
 await page.locator('#infoFormula').fill('SUM([Sales]-[Expenses])');
 await page.locator('#infoEditFormulaUnits').click();
 for(const column of ['Sales','Expenses']){await page.getByRole('textbox',{name:column+' unit'}).fill('₹ crore');await page.getByRole('textbox',{name:column+' period'}).fill('FY26');}
 await page.locator('#confirmFormulaUnits').check();assert.match(await page.locator('#formulaUnitsStatus').innerText(),/30/);
 await page.locator('#saveFormulaUnits').click();await dialog.waitFor({state:'hidden'});
 assert.deepEqual(await page.evaluate(()=>state.infographic.blocks.find(b=>b.id==='local-margin').localTable),project.infographic.blocks[1].localTable);
 assert.equal(await page.locator('#chart [data-info-kpi="local-margin"]').textContent(),'30');
 // Zero denominator is not zero and can be retained for future nonzero data.
 await page.locator('#infoBlockSelect').selectOption('zero-margin');
 await page.locator('#infoEditFormulaUnits').click();await page.getByRole('textbox',{name:'Sales unit'}).fill('₹ crore');await page.getByRole('textbox',{name:'Sales period'}).fill('FY26');
 await page.locator('#confirmFormulaUnits').check();assert.match(await page.locator('#formulaUnitsStatus').innerText(),/zero denominator/);
 await page.locator('#saveFormulaUnits').click();await dialog.waitFor({state:'hidden'});assert.equal(await page.locator('#chart [data-info-kpi="zero-margin"]').textContent(),'—');
 // Deliberately return one card to untyped mode; undo restores declarations.
 await page.locator('#infoBlockSelect').selectOption('host-margin');await page.locator('#infoEditFormulaUnits').click();await page.locator('#confirmFormulaUnits').check();await page.locator('#removeFormulaUnits').click();
 assert.equal(await page.evaluate(()=>Object.hasOwn(state.infographic.blocks.find(b=>b.id==='host-margin'),'formulaUnits')),false);
 await page.locator('#undo').click();assert.equal(await page.evaluate(()=>state.infographic.blocks.find(b=>b.id==='host-margin').formulaUnits.length),3);
 await page.reload();await page.waitForFunction(()=>state.infographic.blocks.find(b=>b.id==='host-margin').formulaUnits?.length===3);
 assert.equal(await page.locator('#chart [data-info-kpi="host-margin"]').textContent(),'24.33%');
 assert.equal(await page.locator('#chart [data-info-kpi="local-margin"]').textContent(),'30');
 if(viewport.width>500){
  await page.locator('#projectActionsButton').click();
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadProject').click()]);
  const saved=JSON.parse(readFileSync(await file.path(),'utf8'));await file.delete();
  // Reopen the actual portable project file, then export PowerPoint.
  await page.evaluate(()=>{window.__preReopenFormulaState=state});
  await page.locator('#projectFile').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
  await page.waitForFunction(()=>state!==window.__preReopenFormulaState&&state.infographic.blocks.find(b=>b.id==='host-margin').formulaUnits?.length===3);
  await page.locator('#export').click();const [deck]=await Promise.all([page.waitForEvent('download'),page.locator('button[data-export="pptx"]').click()]);
  const xml=execFileSync('python3',['-c','import sys,zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z:\n print(" ".join(z.read(n).decode() for n in z.namelist() if n.startswith("ppt/slides/slide") and n.endswith(".xml")))',await deck.path()],{encoding:'utf8'});
  assert.match(xml,/24.33%/);assert.match(xml,/>30</);await deck.delete();
 }
 assert.equal(requests.filter(url=>url.includes('/api/')).length,0);
 assert.equal(requests.filter(req=>!req.startsWith(url)).length,0);
 await context.close();console.log('Formula units Studio: UI, source isolation, zero denominator, undo/reload and export passed at '+viewport.width+'px.');
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE,headless:true,args:['--no-sandbox']});try{await run(browser,url,{width:1280,height:900});await run(browser,url,{width:390,height:844})}finally{await browser.close();server.close()}})().catch(error=>{console.error(error);server.close();process.exitCode=1});
