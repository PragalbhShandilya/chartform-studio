// Actual local Studio export regression; all values and note sentinels are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex'), python=process.env.PYTHON||'python3';
// jsPDF creates one image XObject per opaque slide. Decode its exact image
// stream rather than only counting PDF pages, and compare with the full export.
function pdfImages(bytes){
 const raw=bytes.toString('latin1'),images=[];
 for(const match of raw.matchAll(/(?:^|\n)\d+ 0 obj\s*<<([^]*?)>>\s*stream\r?\n/g)){
  const dict=match[1];if(!/\/Subtype \/Image\b/.test(dict)||/\/ColorSpace \/DeviceGray\b/.test(dict))continue;
  const length=Number(dict.match(/\/Length (\d+)\b/)?.[1]);assert(Number.isFinite(length));
  const start=match.index+match[0].length;images.push(hash(bytes.subarray(start,start+length)));
 }
 return images;
}
function pptxInfo(file){
 return JSON.parse(execFileSync(python,['-c',`import sys,zipfile,xml.etree.ElementTree as E,io,json,re
z=zipfile.ZipFile(sys.argv[1]); assert not z.testzip()
ns={'p':'http://schemas.openxmlformats.org/presentationml/2006/main','a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
files=z.namelist(); slides=sorted([x for x in files if re.fullmatch(r'ppt/slides/slide[0-9]+.xml',x)],key=lambda x:int(re.search(r'([0-9]+)\\.xml',x).group(1)))
def xml(p): return E.fromstring(z.read(p))
texts=[' '.join(n.text or '' for n in xml(p).findall('.//a:t',ns)) for p in slides]
def strings(z): return ' '.join(z.read(x).decode('utf8','ignore') for x in z.namelist() if x.endswith('.xml') or x.endswith('.rels'))
books=[strings(zipfile.ZipFile(io.BytesIO(z.read(x)))) for x in files if x.endswith('.xlsx')]
print(json.dumps({'slides':texts,'hidden':[xml(p).get('show')=='0' for p in slides],'timing':[xml(p).find('p:timing',ns) is not None for p in slides],'refs':len(xml('ppt/presentation.xml').find('p:sldIdLst',ns)),'xml':strings(z),'books':books}))`,file],{maxBuffer:30*1024*1024,encoding:'utf8'}));
}
(async()=>{let browser,server;
 try{
  server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
  const actual=process.env.CHARTFORM_YC_SYNTHETIC_PROJECT,actualBefore=actual&&hash(await fs.readFile(actual));
  for(const width of (process.env.QA_WIDTH?[Number(process.env.QA_WIDTH)]:[390,768,1440])){
   const ctx=await browser.newContext({viewport:{width,height:920},acceptDownloads:true});
   const page=await ctx.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
   await page.goto(base+'/?qa=subset#studio');await page.waitForFunction(()=>typeof openDeckProject==='function'&&typeof state==='object');
   if(actual&&width===1440){await page.locator('#projectFile').setInputFiles(actual);await page.waitForFunction(()=>ChartformDeck.getSlideCount()===12)}
   else await page.evaluate(()=>{
    const make=i=>({...structuredClone(initial),projectName:'Synthetic core appendix',title:'Fixture slide '+(i+1),type:'bar',headers:['Category','Fixture metric '+(i+1)],rows:[['Category sentinel '+(i+1),10000+i]],source:'Synthetic source '+(i+1),link:'',skipPresentation:i===8,motion:i===10?'build':'none',noteKey:'note-sentinel-'+(i+1)});
    const deck=Array.from({length:12},(_,i)=>i?make(i):null);
    openDeckProject({...make(0),deck:{active:0,slides:deck}});
    for(let i=0;i<12;i++)workspaceStorage().setItem('chartform-note-note-sentinel-'+(i+1),JSON.stringify('Private note sentinel '+(i+1)));
   });
   const snapshot=()=>page.evaluate(()=>JSON.stringify(serializeDeckProject())),before=await snapshot();
   const names=await page.evaluate(()=>slideDeck.map((s,i)=>{const p=i===activeSlide?currentSlideProject():s.project;return p.infographic?.blocks.find(b=>b.title==='Headline'||b.title==='Cover Title')?.body||p.title}));
   const open=()=>page.locator('#export').click();
   const close=()=>page.locator('#exports .dialog-close').click();
   const select=async indices=>{
    await page.locator('#deckExportSelected').check();assert.equal(await page.locator('#deckExportSlideList input:checked').count(),0);
    assert(await page.locator('button[data-export="pptx"]').isDisabled());assert(await page.locator('button[data-export="pdf"]').isDisabled());
    for(const i of indices)await page.locator('#deckExportSlideList input').nth(i).check();
    assert.equal(await page.locator('#deckExportSlideList input:checked').count(),indices.length);
    assert.equal(await page.locator('#metricAuditOptions').isHidden(),true);
    assert.match(await page.locator('#deckExportSelectionCount').textContent(),new RegExp('Export '+indices.length+' selected'));
    const layout=await page.evaluate(()=>{const e=document.querySelector('#exports'),list=document.querySelector('#deckExportSlideList');return[e.scrollWidth,e.clientWidth,list.scrollWidth,list.clientWidth]});
    assert(layout[0]<=layout[1]+2&&layout[2]<=layout[3]+2,JSON.stringify(layout));
   };
   const download=async format=>{const [item]=await Promise.all([page.waitForEvent('download',{timeout:90000}),page.locator('button[data-export="'+format+'"]').click({timeout:90000})]).catch(async error=>{console.error('Download state',format,await page.locator('#exportStatus').textContent(),await page.locator('#exportSlides').textContent());throw error});await page.waitForFunction(()=>document.querySelector('#exportStatus').textContent.includes('download started'));return {file:await item.path(),name:item.suggestedFilename()}};
   await open();assert(await page.locator('#deckExportAll').isChecked());await select([0,1,2,3,4,5,6,7]);
   const core=await download('pptx');assert.match(core.name,/-selected-slides\.pptx$/);const ci=pptxInfo(core.file);assert.equal(ci.refs,8);assert.equal(ci.slides.length,8);for(let i=0;i<8;i++)assert(ci.slides[i].includes(names[i]),ci.slides[i]);
   for(let i=8;i<12;i++)assert(!ci.xml.includes(names[i]),'Excluded slide title '+names[i]);
   if(!(actual&&width===1440)){
    assert.equal(ci.books.length,8);for(let i=8;i<12;i++)assert(!ci.books.join('').includes('Category sentinel '+(i+1)));
    assert(!ci.xml.includes('Private note sentinel'));assert(!ci.xml.includes('note-sentinel-'));
   }else {assert.equal(ci.books.length,1);assert(!ci.xml.includes('Review point'));assert(!ci.books.join('').includes('North'))}
   const pdf=await download('pdf');assert.match(pdf.name,/-selected-slides\.pdf$/);const corePDF=await fs.readFile(pdf.file);assert.match(corePDF.toString('latin1'),/\/Count 8\b/);
   assert.equal(await snapshot(),before);await close();
   await open();assert(await page.locator('#deckExportAll').isChecked());await select([10,1,8]);const subset=await download('pptx'),si=pptxInfo(subset.file);assert.equal(si.refs,3);
   for(const [i,j] of [1,8,10].entries())assert(si.slides[i].includes(names[j]),si.slides[i]);
   if(!(actual&&width===1440)){assert.deepEqual(si.hidden,[false,true,false]);assert(si.timing[2]);assert.equal(si.books.length,3)}
   else {assert.equal(si.books.length,3)}
   const noncontiguousPDF=await fs.readFile((await download('pdf')).file);assert.match(noncontiguousPDF.toString('latin1'),/\/Count 3\b/);
   assert.equal(await snapshot(),before);await close();
   await open();assert(await page.locator('#deckExportAll').isChecked());assert.equal(await page.locator('#deckExportSlideList input:checked').count(),0);const all=await download('pptx');assert(!all.name.includes('selected-slides'));assert.equal(pptxInfo(all.file).refs,12);
   const allPDF=await fs.readFile((await download('pdf')).file),fullImages=pdfImages(allPDF);assert.match(allPDF.toString('latin1'),/\/Count 12\b/);
   assert.equal(fullImages.length,12);assert.deepEqual(pdfImages(corePDF),fullImages.slice(0,8));assert.deepEqual(pdfImages(noncontiguousPDF),[1,8,10].map(i=>fullImages[i]));
   assert.equal(await snapshot(),before);await close();
   if(width===390){
    await open();await select([1]);
    await page.evaluate(()=>{const original=ChartformDeckExport.powerPoint;window.restoreExporter=()=>{ChartformDeckExport.powerPoint=original};ChartformDeckExport.powerPoint=()=>new Promise(resolve=>{window.finishSubsetExport=()=>resolve(new Blob(['late cancelled test'],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}))})});
    let lateDownloads=0;page.on('download',()=>lateDownloads++);
    await page.locator('button[data-export="pptx"]').click();await page.waitForFunction(()=>document.querySelector('#deckExportScope').disabled&&typeof window.finishSubsetExport==='function');assert(await page.locator('#deckExportAll').isDisabled());
    await close();await open();assert(await page.locator('#deckExportAll').isChecked());
    await page.evaluate(()=>{window.finishSubsetExport();window.restoreExporter()});await page.waitForTimeout(150);assert.equal(lateDownloads,0);assert.equal(await snapshot(),before);await close();
    // An editor update while the modal is open must not export a different slide
    // from the one named in the selection list.
    await open();await select([0]);await page.evaluate(()=>update({title:'Changed while export open'}));await page.locator('button[data-export="pptx"]').click();assert(await page.locator('button[data-export="pptx"]').isDisabled());assert.match(await page.locator('#deckExportSelectionCount').textContent(),/Deck changed/);assert.equal(lateDownloads,0);await close();
    await open();await select([0]);await page.evaluate(()=>{const original=ChartformDeckExport.powerPoint;window.restoreExporter=()=>{ChartformDeckExport.powerPoint=original};ChartformDeckExport.powerPoint=()=>new Promise(resolve=>{window.finishSubsetExport=()=>resolve(new Blob(['stale late test']))})});
    await page.locator('button[data-export="pptx"]').click();await page.waitForFunction(()=>document.querySelector('#deckExportScope').disabled);
    await page.evaluate(()=>{update({title:'Changed during export'});window.finishSubsetExport();window.restoreExporter()});await page.waitForFunction(()=>document.querySelector('#exportStatus').textContent.includes('No file was downloaded'));assert.equal(lateDownloads,0);assert(await page.locator('button[data-export="pptx"]').isDisabled());await close();

    // Same-reference mutation cannot hide a changed title or nested source cell.
    await open();await select([0]);await page.evaluate(()=>{state.title='Same-ref title mutation'});await page.locator('button[data-export="pptx"]').click();assert.match(await page.locator('#deckExportSelectionCount').textContent(),/Deck changed/);assert.equal(lateDownloads,0);await close();
    await open();await select([1]);await page.evaluate(()=>{slideDeck[1].project.rows[0][1]=777777});await page.locator('button[data-export="pdf"]').click();assert.match(await page.locator('#deckExportSelectionCount').textContent(),/Deck changed/);assert.equal(lateDownloads,0);await close();
    await open();await select([1]);await page.evaluate(()=>{const original=ChartformDeckExport.powerPoint;window.restoreExporter=()=>{ChartformDeckExport.powerPoint=original};ChartformDeckExport.powerPoint=slides=>new Promise(resolve=>{window.capturedSlides=slides;window.finishSubsetExport=()=>resolve(new Blob(['late source mutation test']))})});
    await page.locator('button[data-export="pptx"]').click();await page.waitForFunction(()=>document.querySelector('#deckExportScope').disabled);
    await page.evaluate(()=>{slideDeck[1].project.rows[0][1]=888888;if(window.capturedSlides[0].project.rows[0][1]!==777777)throw Error('Export model was not immutable');window.finishSubsetExport();window.restoreExporter()});await page.waitForFunction(()=>document.querySelector('#exportStatus').textContent.includes('No file was downloaded'));assert.equal(lateDownloads,0);await close();
    // Even a transient mutate-and-revert during the export cannot change its
    // captured model. A returned-to-reviewed source may finish the exact copy.
    await open();await select([1]);await page.evaluate(()=>{const original=ChartformDeckExport.powerPoint;window.restoreExporter=()=>{ChartformDeckExport.powerPoint=original};ChartformDeckExport.powerPoint=slides=>new Promise(resolve=>{window.finishExactExport=()=>resolve(original(slides,'Synthetic immutable export'));window.capturedSlides=slides})});
    const exact=page.waitForEvent('download');await page.locator('button[data-export="pptx"]').click();await page.waitForFunction(()=>typeof window.finishExactExport==='function');
    await page.evaluate(()=>{const row=slideDeck[1].project.rows[0],old=row[1];row[1]=999999;if(window.capturedSlides[0].project.rows[0][1]!==old)throw Error('Transient mutation leaked');row[1]=old;window.finishExactExport();window.restoreExporter()});
    const exactFile=await exact;assert(!pptxInfo(await exactFile.path()).books.join('').includes('999999'));lateDownloads=0;await close();
    // Exercise normal, moderate large, and unsupported model signatures
    // without loading many simultaneous rendering contexts.
    const bench=await page.evaluate(()=>{const budget=deckExportBudget(),moderate={...structuredClone(initial),headers:['Category',...Array.from({length:8},(_,i)=>'Value '+i)],rows:Array.from({length:500},(_,i)=>['Row '+i,...Array.from({length:8},(_,j)=>i+j)])};
      let t=performance.now();for(let i=0;i<30;i++){const sig=deckExportContent(moderate,budget);if(!sig.includes('Row 499'))throw Error('Missing rows')};const elapsed=performance.now()-t;
      let rejects=0,hooks=0;for(const bad of [{a:()=>1},{a:new Map()},{a:[1,2],b:Infinity},{a:new Date()},{toJSON(){hooks++;return {}}},{get a(){hooks++;return 1}}])try{deckExportContent(bad,deckExportBudget())}catch{rejects++}
      const old=deckExportContent({a:undefined,b:-0,c:[,undefined]},deckExportBudget()),changed=deckExportContent({a:null,b:0,c:[undefined,undefined]},deckExportBudget());
      return {elapsed,remaining:budget.units,rejects,hooks,exact:old!==changed};
    });assert.equal(bench.rejects,6);assert.equal(bench.hooks,0);assert(bench.exact&&bench.remaining>0);console.log('Exact 30-slide/500×8 local signature benchmark: '+JSON.stringify(bench));
   }
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+width+'px '+(actual&&width===1440?'actual YC v5':'synthetic')+': eight-slide PPTX/PDF, unordered selection in deck order, full 12 default, no excluded title/workbook/note leakage, unchanged project, no network.');
   await ctx.close();
  }
  if(actual)assert.equal(hash(await fs.readFile(actual)),actualBefore);
 }finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
