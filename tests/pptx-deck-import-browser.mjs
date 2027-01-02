import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import http from 'node:http';import os from 'node:os';import {fileURLToPath} from 'node:url';import {spawn} from 'node:child_process';
const out=await fs.mkdtemp(path.join(os.tmpdir(),'chartform-full-pptx-browser-')),root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));const chromeBin=process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const api=[];const server=http.createServer(async(req,res)=>{try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.startsWith('/api/'))api.push(p);const file=p.startsWith('/fixtures/')?path.join(out,p.slice(10)):path.join(root,p==='/'?'index.html':p);if(!file.startsWith(root)&&!file.startsWith(out))throw Error('Invalid');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file))}catch{res.statusCode=404;res.end('Not found')}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const profile=path.join(out,'profile');await fs.rm(profile,{recursive:true,force:true});await fs.mkdir(profile);const chrome=spawn(chromeBin,['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-extensions','--window-size=1440,960','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));async function poll(fn,label){for(let n=0;n<150;n++){try{const val=await fn();if(val)return val}catch{}await sleep(100)}throw Error('Timed out: '+label)}
const port=(await poll(()=>fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8'),'CDP')).split('\n')[0];const list=()=>fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());let errors=[];
class CDP{constructor(t){this.ws=new WebSocket(t.webSocketDebuggerUrl);this.n=0;this.pending=new Map();this.ready=new Promise((r,j)=>{this.ws.onopen=r;this.ws.onerror=j});this.ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)}}async call(method,params={}){await this.ready;const id=++this.n;return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.ws.send(JSON.stringify({id,method,params}))})}async eval(expression){const r=await this.call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}async snap(file){await sleep(250);const r=await this.call('Page.captureScreenshot',{format:'png'});await fs.writeFile(path.join(out,file),Buffer.from(r.data,'base64'))}close(){this.ws.close()}}
const open=async t=>{const c=new CDP(t);await c.call('Runtime.enable');await c.call('Page.enable');return c};const newPage=async(url)=>{const c=await open(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'}).then(r=>r.json()));await c.call('Page.navigate',{url});return c};let source,original,imp,mobile,revision;
const model='ChartformDeck.getSlides().map(s=>({title:s.project.title,subtitle:s.project.subtitle,rows:s.project.rows,headers:s.project.headers,type:s.project.type,xTitle:s.project.xTitle,yTitle:s.project.yTitle,legend:s.project.legendPosition,grid:s.project.grid,labels:s.project.dataLabels,sourceNote:s.project.sourceNote,colors:[s.project.color,s.project.seriesColors]}))';
async function setInput(c,filename,selector='#pptxImport input[type=file]'){const d=await c.call('DOM.getDocument'),node=await c.call('DOM.querySelector',{nodeId:d.root.nodeId,selector});await c.call('DOM.setFileInputFiles',{nodeId:node.nodeId,files:[path.join(out,filename)]})}

try{
 source=await newPage(base+'/#studio');await poll(()=>source.eval('!!window.PptxDeckImport'),'full importer');await source.eval("new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='./vendor/pptxgen.bundle.js';s.onload=resolve;s.onerror=reject;document.head.append(s)})");
 const bytes=await source.eval(`(async()=>{
  const gen=new PptxGenJS();gen.layout='LAYOUT_WIDE';
  const a=gen.addSlide();a.addText('Independent title',{x:1,y:.5,w:11,h:.7,fontFace:'Arial',fontSize:28,bold:true,color:'112233'});
  a.addShape(gen.ShapeType.rect,{x:1,y:1.5,w:2,h:1,fill:{color:'336699'},line:{color:'224466'}});
  a.addImage({data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/X7kAAAAASUVORK5CYII=',x:4,y:2,w:1.5,h:1.5});
  const b=gen.addSlide();b.addText('Verified sales',{x:1,y:.5,w:11,h:.7,fontFace:'Arial',fontSize:24,color:'112233'});
  b.addChart(gen.ChartType.bar,[{name:'Revenue',labels:['North','South','West'],values:[3,0,4]}],{x:1,y:1.5,w:11,h:5,barDir:'col',grouping:'clustered',showLegend:true,showTitle:true,title:'Revenue',valAxisLabelFormatCode:'0',showValue:true});
  const c=gen.addSlide();c.addText('Table',{x:1,y:.5,w:11,h:.7,fontSize:24,color:'112233'});c.addTable([['Region','Sales'],['North','120'],['South','0']],{x:1,y:2,w:8,h:3,colW:[4,4],rowH:.8,fontSize:16,fill:'FFFFFF',color:'111111'});
  gen.addSlide();
  return gen.write({outputType:'base64'});
 })()`);
 await fs.writeFile(path.join(out,'mixed.pptx'),Buffer.from(bytes,'base64'));
 const result=await source.eval(`(async()=>{const f=await fetch('${base}/fixtures/mixed.pptx').then(r=>r.blob());return PptxDeckImport.inspect(new File([f],'mixed.pptx'))})()`);
 assert.equal(result.slides.length,4);assert.match(result.slides[0].title,/Independent title/);
 console.log(JSON.stringify(result.slides.map(s=>({title:s.title,blocks:s.project.infographic.blocks.map(b=>b.kind),warnings:s.warnings}))));
 assert.ok(result.slides[0].project.infographic.blocks.some(b=>b.kind==='text'&&b.body==='Independent title'));
 assert.ok(result.slides[0].project.infographic.blocks.some(b=>b.kind==='shape'&&b.fill==='#336699'));
 assert.ok(result.slides[0].project.infographic.blocks.some(b=>b.kind==='image'&&b.asset.startsWith('data:image/png;base64,')));
 const chart=result.slides[1].project.infographic.blocks.find(b=>b.kind==='chart');assert.ok(chart,JSON.stringify(result.slides[1].warnings));assert.deepEqual(chart.localTable.rows,[['North',3],['South',0],['West',4]]);
 const table=result.slides[2].project.infographic.blocks.find(b=>b.kind==='table');assert.ok(table,JSON.stringify(result.slides[2].warnings));assert.equal(table.localTable,undefined);assert.deepEqual(result.slides[2].project.rows,[['North',120],['South',0]]);
 assert.ok(result.slides[3].warnings.some(w=>w.includes('empty slide')));
 // Independently mutate a copy only: hidden shape must not appear, external image is never fetched or copied.
 const unsafe=await source.eval(`(async()=>{const f=await fetch('${base}/fixtures/mixed.pptx').then(r=>r.arrayBuffer()),z=await JSZip.loadAsync(f);
 const p='ppt/slides/slide1.xml',rel='ppt/slides/_rels/slide1.xml.rels';
 const parser=new DOMParser(),serializer=new XMLSerializer(),doc=parser.parseFromString(await z.file(p).async('string'),'application/xml'),tree=doc.getElementsByTagNameNS('*','sp')[0];tree.getElementsByTagNameNS('*','cNvPr')[0].setAttribute('hidden','1');z.file(p,serializer.serializeToString(doc));
 const relations=parser.parseFromString(await z.file(rel).async('string'),'application/xml'),image=[...relations.getElementsByTagNameNS('*','Relationship')].find(r=>r.getAttribute('Type').endsWith('/image'));image.setAttribute('Target','https://example.invalid/remote.png');image.setAttribute('TargetMode','External');z.file(rel,serializer.serializeToString(relations));
 return PptxDeckImport.inspect(new File([await z.generateAsync({type:'uint8array'})],'unsafe.pptx'))})()`);
 assert.ok(unsafe.slides[0].warnings.some(w=>w.includes('Hidden or ambiguous')));assert.ok(!unsafe.slides[0].project.infographic.blocks.some(b=>b.kind==='image'));
 const corrupt=await source.eval(`(async()=>{const f=await fetch('${base}/fixtures/mixed.pptx').then(r=>r.arrayBuffer()),z=await JSZip.loadAsync(f),parser=new DOMParser(),serializer=new XMLSerializer(),part='ppt/charts/chart1.xml',doc=parser.parseFromString(await z.file(part).async('string'),'application/xml'),cache=doc.getElementsByTagNameNS('*','numCache')[0];cache.getElementsByTagNameNS('*','pt')[0].getElementsByTagNameNS('*','v')[0].textContent='999';z.file(part,serializer.serializeToString(doc));const p='ppt/slides/slide2.xml',slide=parser.parseFromString(await z.file(p).async('string'),'application/xml');slide.documentElement.setAttribute('show','0');z.file(p,serializer.serializeToString(slide));return PptxDeckImport.inspect(new File([await z.generateAsync({type:'uint8array'})],'corrupt.pptx'))})()`);
 assert.equal(corrupt.slides.length,4);assert.equal(corrupt.slides[1].project.skipPresentation,true);assert.ok(!corrupt.slides[1].project.infographic.blocks.some(b=>b.kind==='chart'));assert.ok(corrupt.slides[1].warnings.some(w=>/differs/.test(w)),JSON.stringify(corrupt.slides[1].warnings));

 imp=await newPage(base+'/?import=pptx#studio');await poll(()=>imp.eval('!!document.querySelector("#pptxImport[open]")&&!!window.PptxDeckImport'),'import dialog');
 await imp.eval('document.querySelector("#pptxImport [data-deck]").click()');await poll(()=>imp.eval('!!document.querySelector("#pptxDeckImport[open]")'),'deck import dialog');
 await setInput(imp,'mixed.pptx','#pptxDeckImport input[type=file]');await poll(()=>imp.eval('document.querySelectorAll("#pptxDeckImport [data-preview] details").length===4'),'preview');
 assert.equal(await imp.eval('document.querySelector("#pptxDeckImport [data-import]").disabled'),true);
 await imp.eval('document.querySelector("#pptxDeckImport [data-ack]").click();document.querySelector("#pptxDeckImport [data-import]").click()');
 await poll(()=>imp.eval('ChartformDeck.getSlideCount()===4&&!document.querySelector("#pptxDeckImport[open]")'),'editable deck');
 const live=await imp.eval('ChartformDeck.getSlides().map(s=>({rows:s.project.rows,blocks:s.project.infographic.blocks.map(b=>b.kind),h:s.height}))');
 assert.equal(live.length,4);assert.deepEqual(live[1].rows,[['North',3],['South',0],['West',4]]);
 await imp.eval('update({infographic:{...state.infographic,blocks:state.infographic.blocks.map(b=>b.kind==="text"?{...b,body:"Edited heading"}:b)}})');
 assert.ok(await imp.eval('ChartformDeck.getSlides()[0].svg.includes("Edited heading")'));
 await imp.eval('document.querySelector("#slideList").children[2].click();document.querySelector("#ribbonChart").click();[...document.querySelectorAll("#slideCommands button")].find(b=>b.textContent.trim()==="Data").click()');
 await poll(()=>imp.eval(`!!document.querySelector('#sheet input[data-row="1"][data-column="1"]')`),'table data editor');
 await imp.eval(`(()=>{const cell=document.querySelector('#sheet input[data-row="1"][data-column="1"]');cell.value="125";cell.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector("#applySheet").click()})()`);
 await poll(()=>imp.eval('ChartformDeck.getSlides()[2].project.rows[0][1]===125'),'native table data applied');
 assert.ok(await imp.eval('ChartformDeck.getSlides()[2].svg.includes("125")'));
 await imp.call('Page.reload');await poll(()=>imp.eval("performance.getEntriesByType('navigation')[0]?.type==='reload'&&typeof ChartformDeck!=='undefined'&&ChartformDeck.getSlideCount()===4"),'reload');
 assert.ok(await imp.eval('ChartformDeck.getSlides()[0].svg.includes("Edited heading")'));
 assert.equal(await imp.eval('ChartformDeck.getSlides()[2].project.rows[0][1]'),125);
 assert.deepEqual(api,[]);assert.deepEqual(errors,[]);console.log('PASS: complete four-slide import, editable text and shape, raster, verified native chart and directly edited native numeric table, empty slide retained, explicit review, hidden/external rejected, edit and reload persistence.');
}finally{source?.close();imp?.close();chrome.kill();server.close();await sleep(800);await fs.rm(out,{recursive:true,force:true,maxRetries:5,retryDelay:250}).catch(()=>{})}
