// Actual Studio PPTX download, synthetic data only; compare native cells and title to SVG.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});try{
  const page=await ctx.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
  await page.goto(base+'/#studio');await page.waitForFunction(()=>typeof openDeckProject==='function'&&typeof state==='object');
  const cases=[{title:'Values-only source',color:'#142237',fill:'#FFFFFF',tableHeaderFill:'#142237',tableAltFill:'#EEF5F7',tableTotalFill:'#142237',transparentBackground:false},{title:'A light header',color:'#142237',fill:'#FFFFFF',tableHeaderFill:'#EEF5F7',tableAltFill:'#142237',tableTotalFill:'#EEF5F7',transparentBackground:false},{title:'A deliberately longer heading that must keep the existing single line from Studio and not spill into the data rows',color:'#142237',fill:'#FFFFFF',tableHeaderFill:'#142237',tableAltFill:'#EEF5F7',tableTotalFill:'#142237',transparentBackground:false},{title:'',color:'#F5F5F5',fill:'#142237',tableHeaderFill:'#142237',tableAltFill:'#EEF5F7',tableTotalFill:'#142237',transparentBackground:true}];
  for(const [index,appearance] of cases.entries()){
   const proof=await page.evaluate(appearance=>{
    const b={id:'source',kind:'table',x:36,y:132,width:330,height:235,fontSize:14,tableGridColor:'#D5DEE5',tableLastRowTotal:true,...appearance};
    openDeckProject({...structuredClone(initial),projectName:'Synthetic table fidelity',title:'Fixture',background:appearance.transparentBackground?'#142237':'#FFFFFF',headers:['Month','Previous','New source'],rows:[['Jan',20,20],['Feb',8,7],['Mar',0,30]],infographic:{format:'landscape',blocks:[b]}});
    const slide=window.ChartformDeck.getSlides()[0],doc=new DOMParser().parseFromString(slide.svg,'image/svg+xml'),block=doc.querySelector('[data-info-id="source"]');
    const cells=[...block.querySelectorAll('[data-table-row]')].map(c=>({color:c.querySelector('text').getAttribute('fill').slice(1).toUpperCase(),fill:c.querySelector('rect').getAttribute('fill'),text:c.querySelector('text').textContent}));
    const heading=[...block.children].filter(el=>el.localName==='text').map(el=>el.textContent).join('\n');
    const rect=block.querySelector('[data-table-row] rect'),b0=slide.project.infographic.blocks[0],scale=Math.min((40/3)/slide.width,7.5/slide.height),fitX=((40/3)-slide.width*scale)/2,fitY=(7.5-slide.height*scale)/2;
    return {cells,heading,tableY:Math.round((fitY+Number(rect.getAttribute('y'))*scale)*914400),bottom:Math.round((fitY+(b0.y+b0.height)*scale)*914400),titleY:Math.round((fitY+b0.y*scale)*914400),titleX:Math.round((fitX+b0.x*scale)*914400),expectedWidth:Math.round(b0.width*scale*914400)};
   },appearance);
   await page.locator('#export').click();assert.equal(await page.locator('#exports').isVisible(),true);
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#exports button[data-export="pptx"]').click()]);
   const bytes=await fs.readFile(await download.path());
   if(index===0&&process.env.NATIVE_TABLE_QA_OUTPUT)await fs.writeFile(process.env.NATIVE_TABLE_QA_OUTPUT,bytes);
   const native=await page.evaluate(async bytes=>{
    const zip=await JSZip.loadAsync(Uint8Array.from(bytes)),xml=await zip.file('ppt/slides/slide1.xml').async('string'),d=new DOMParser().parseFromString(xml,'application/xml'),A='http://schemas.openxmlformats.org/drawingml/2006/main',P='http://schemas.openxmlformats.org/presentationml/2006/main',all=(n,ns,k)=>[...n.getElementsByTagNameNS(ns,k)],first=(n,ns,k)=>all(n,ns,k)[0];
    const table=first(d,A,'tbl'),shape=first(d,P,'sp'),frame=first(d,P,'graphicFrame');
    const coords=n=>{if(!n)return null;const t=first(n,A,'xfrm')||first(n,P,'xfrm'),off=first(t,A,'off'),ext=first(t,A,'ext');return [Number(off.getAttribute('x')),Number(off.getAttribute('y')),Number(ext.getAttribute('cx')),Number(ext.getAttribute('cy'))]};
    return {tables:all(d,A,'tbl').length,shapes:all(d,P,'sp').length,images:all(d,P,'pic').length,cells:all(table,A,'tc').map(c=>({color:first(first(c,A,'rPr'),A,'srgbClr')?.getAttribute('val'),fill:first([...first(c,A,'tcPr').children].find(el=>el.localName==='solidFill'),A,'srgbClr')?.getAttribute('val'),text:all(c,A,'t').map(t=>t.textContent).join('')})),title:shape?all(shape,A,'t').map(t=>t.textContent).join('\n'):'',tableFrame:coords(frame),titleFrame:coords(shape),titleWrap:shape?first(shape,A,'bodyPr').getAttribute('wrap'):null,rowHeights:all(table,A,'tr').map(t=>Number(t.getAttribute('h'))),nativeGroup:all(d,P,'grpSp').length};
   },[...bytes]);
   assert.equal(native.tables,1);assert.equal(native.images,0);assert.equal(native.title,proof.heading);
   assert.deepEqual(native.cells.map(c=>c.color?.toUpperCase()),proof.cells.map(c=>c.color));
   assert.deepEqual(native.cells.map(c=>c.text),['Month','Previous','New source','Jan','20','20','Feb','8','7','Mar','0','30']);
   for(const [i,c] of proof.cells.entries())if(c.fill!=='transparent')assert.equal(native.cells[i].fill?.toUpperCase(),c.fill.slice(1).toUpperCase());
   assert.ok(Math.abs(native.tableFrame[1]-proof.tableY)<=1,JSON.stringify({native,proof}));
   assert.ok(Math.abs(native.tableFrame[1]+native.tableFrame[3]-proof.bottom)<=4);
   assert.ok(Math.abs(native.tableFrame[2]-proof.expectedWidth)<=1);
   if(appearance.title){
    assert.equal(native.shapes,1);assert.equal(native.nativeGroup,1);assert.equal(native.titleWrap,'none');
    assert.ok(Math.abs(native.titleFrame[0]-proof.titleX)<=1&&Math.abs(native.titleFrame[1]-proof.titleY)<=1);
    assert.ok(Math.abs(native.titleFrame[1]+native.titleFrame[3]-native.tableFrame[1])<=1);
   }else assert.equal(native.shapes,0);
   console.log('PASS '+(appearance.title||'titleless')+' native title '+JSON.stringify(native.title)+', colors '+native.cells.map(c=>c.color).join(',')+', frame '+native.tableFrame+', rows '+native.rowHeights);
   await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 }finally{await ctx.close()}
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
