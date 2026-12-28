'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),n=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!n.startsWith(root+path.sep))throw Error('Path');res.setHeader('Content-Type',n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(n))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformDeckExport==='object'&&typeof initial==='object');await p.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});
 const proof=await p.evaluate(async()=>{
  const ordinary={...structuredClone(initial),type:'bar',title:'Synthetic ordinary',projectName:'Synthetic category',headers:['Month','Revenue & cost','Plan'],rows:[['Jan',20,30],['Feb',0,4],['Mar',8,9]],background:'#ffffff',legend:true,grid:true,motion:'none',infographic:null};
  const combo={...ordinary,type:'combo',title:'Synthetic dual axis',headers:['Year','Funding (USD bn)','Transactions'],rows:[['2024',5,376],['2025',9,983]],comboSecondaryAxis:true,valueMin:'0',valueMax:'10',secondaryMin:'0',secondaryMax:'1000',yTitle:'Funding (USD bn)',secondaryTitle:'Transactions',xTitle:'Year',points:true};
  openDeckProject({...ordinary,deck:{active:0,slides:[null,combo]}});const snap=JSON.stringify(serializeDeckProject()),slides=ChartformDeck.getSlides(),blob=await ChartformDeckExport.powerPoint(slides,'Synthetic native category');
  const file=new File([blob],'synthetic.pptx'),z=await JSZip.loadAsync(await blob.arrayBuffer()),names=Object.keys(z.files),books=names.filter(n=>n.endsWith('.xlsx')).sort(),charts=names.filter(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n)).sort(),facts=[];
  const xml=async(z,n)=>new DOMParser().parseFromString(await z.file(n).async('string'),'application/xml');
  for(const [i,n] of books.entries()){
   const book=await JSZip.loadAsync(await z.file(n).async('uint8array')),sheet=await xml(book,'xl/worksheets/sheet1.xml'),types=await xml(book,'[Content_Types].xml'),chart=await xml(z,charts[i]);if([sheet,types,chart].some(x=>x.getElementsByTagName('parsererror').length))throw Error('Malformed XML');
   const values=[...sheet.getElementsByTagNameNS('*','c')].filter(x=>!x.hasAttribute('t')).map(x=>[x.getAttribute('r'),x.textContent]),header=sheet.getElementsByTagNameNS('*','c')[0].textContent,formula=[...chart.getElementsByTagNameNS('*','f')].map(x=>x.textContent);
   facts.push({header,values,formula,axes:[chart.getElementsByTagNameNS('*','valAx').length,chart.getElementsByTagNameNS('*','catAx').length],orphan:['xl/tables/table1.xml','xl/worksheets/_rels/sheet1.xml.rels'].some(x=>!!book.file(x))||[...types.getElementsByTagNameNS('*','Override')].some(x=>x.getAttribute('PartName').includes('/tables/')),attached:sheet.getElementsByTagNameNS('*','tableParts').length});
  }
  const plan=await PptxRevision.preview(file,1),s=plan.series[0],result=await PptxRevision.revise(file,{identity:plan.identity,change:{kind:'seriesValues',seriesId:s.id,seriesName:s.name,formula:s.formula,edits:[{rowIndex:1,expected:0,value:7}]}},{JSZip});
  const after=await JSZip.loadAsync(await result.file.arrayBuffer()),changed=[];for(const n of names){if(z.files[n].dir)continue;if(await z.file(n).async('base64')!==await after.file(n).async('base64'))changed.push(n)}
  const oldBook=await JSZip.loadAsync(await z.file(plan.identity.workbookPart).async('uint8array')),newBook=await JSZip.loadAsync(await after.file(plan.identity.workbookPart).async('uint8array')),inner=[];for(const n of Object.keys(oldBook.files)){if(oldBook.files[n].dir)continue;if(await oldBook.file(n).async('base64')!==await newBook.file(n).async('base64'))inner.push(n)}
  if(JSON.stringify(serializeDeckProject())!==snap)throw Error('Project mutated');
  // Four actual exporter mutations, including all prior independent blockers.
  const write=PptxGenJS.prototype.write,denied=[];
  try{for(const variant of ['attachment','caseAlias','styleDependency','unknownRelationship','missingRoot','duplicateChartSlide','duplicateChartNotes','unknownChartExtension','duplicateSlideList','duplicateChartId','conflictingChartNamespace']){
   PptxGenJS.prototype.write=async function(...args){const original=await write.apply(this,args),a=await JSZip.loadAsync(await original.arrayBuffer()),n=Object.keys(a.files).find(x=>x.endsWith('.xlsx'));
    if(variant==='caseAlias'){const rel=Object.keys(a.files).find(x=>/^ppt\/charts\/_rels\/chart\d+\.xml\.rels$/.test(x));a.file(rel.replace(/\.rels$/,'.RELS'),await a.file(rel).async('string'))}
    else if(variant==='unknownRelationship'){const rel='ppt/slides/_rels/slide1.xml.rels';a.file(rel,(await a.file(rel).async('string')).replace('</Relationships>','<Unknown Target="../notesSlides/notesSlide1.xml"/></Relationships>'))}
    else if(variant==='missingRoot')a.remove('_rels/.rels');
    else if(variant==='duplicateChartSlide'||variant==='duplicateChartNotes'){const chart=Object.keys(a.files).find(x=>/^ppt\/charts\/chart\d+\.xml$/.test(x)),rel=variant==='duplicateChartSlide'?'ppt/slides/_rels/slide1.xml.rels':'ppt/notesSlides/_rels/notesSlide1.xml.rels';a.file(rel,(await a.file(rel).async('string')).replace('</Relationships>','<Relationship Id="rId999" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="/'+chart+'"/></Relationships>'))}
    else if(variant==='unknownChartExtension'){const chart=Object.keys(a.files).find(x=>/^ppt\/charts\/chart\d+\.xml$/.test(x));a.file(chart,(await a.file(chart).async('string')).replace('</c:chartSpace>','<c:extLst><c:ext uri="test"><dependency formula="Table1[Revenue]"/></c:ext></c:extLst></c:chartSpace>'))}
    else if(variant==='duplicateSlideList'){const n='ppt/presentation.xml';a.file(n,(await a.file(n).async('string')).replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/,m=>m+m))}
    else if(variant==='duplicateChartId'||variant==='conflictingChartNamespace'){const n='ppt/slides/slide1.xml',xml=await a.file(n).async('string');a.file(n,xml.replace(/<c:chart r:id="(rId[0-9]+)"/,variant==='duplicateChartId'?'<c:chart r:id="$1" r:id="rId999"':'<c:chart r:id="$1" xmlns:r="http://example.invalid/relationships"'))}


    else {const w=await JSZip.loadAsync(await a.file(n).async('uint8array')),k=variant==='attachment'?'xl/worksheets/sheet1.xml':'xl/styles.xml',xml=await w.file(k).async('string');w.file(k,variant==='attachment'?xml.replace('</worksheet>','<tableParts count="1"><tablePart r:id="rId1"/></tableParts></worksheet>'):xml.replace('</styleSheet>','<dependency formula="Table1[Revenue]"/></styleSheet>'));a.file(n,await w.generateAsync({type:'uint8array',compression:'DEFLATE'}))}
    return new Blob([await a.generateAsync({type:'uint8array',compression:'DEFLATE'})]);
   };
   try{await ChartformDeckExport.powerPoint(slides,'Synthetic conformity negative')}catch(e){if(e.code==='NATIVE_WORKBOOK_EXPORT')denied.push(variant);else throw e}
  }}finally{PptxGenJS.prototype.write=write}
  return {facts,changed:changed.sort(),expected:[plan.identity.chartPart,plan.identity.workbookPart].sort(),inner,values:plan.series.map(x=>x.values),denied};
 });
 assert.equal(proof.facts.length,2);for(const fact of proof.facts){assert(!fact.orphan&&!fact.attached);assert(fact.formula.every(f=>/^Sheet1!\$[A-Z]+\$\d+(?::\$[A-Z]+\$\d+)?$/.test(f)))}
 assert.equal(proof.facts[0].header,'Month');assert.equal(proof.facts[1].header,'Year');assert.deepEqual(proof.facts[0].values,[['B2','20'],['C2','30'],['B3','0'],['C3','4'],['B4','8'],['C4','9']]);assert.deepEqual(proof.facts[1].values,[['B2','5'],['C2','376'],['B3','9'],['C3','983']]);assert.deepEqual(proof.facts[1].axes,[2,2]);assert.deepEqual(proof.values,[[20,0,8],[30,4,9]]);assert.deepEqual(proof.changed,proof.expected);assert.deepEqual(proof.inner,['xl/worksheets/sheet1.xml']);assert.deepEqual(proof.denied,['attachment','caseAlias','styleDependency','unknownRelationship','missingRoot','duplicateChartSlide','duplicateChartNotes','unknownChartExtension','duplicateSlideList','duplicateChartId','conflictingChartNamespace']);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS actual Studio native ordinary+dual-axis export, XML/relationships/cell values/zero, no orphan, exact native revisability, attachment refusal and unchanged project.');await c.close();
 }finally{await browser?.close();server?.closeAllConnections();if(server)await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
