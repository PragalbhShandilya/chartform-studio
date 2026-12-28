// Pure engine smoke on the real browser DOM and genuine synthetic Excel file.
// No UI, network outside loopback or fixture copying into the repository.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const fixture=process.env.CHARTFORM_ACTUAL_FORMATTED_EXCEL_FIXTURE;
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const files=['vendor/pptxgen.bundle.js','pptx-import.js','pptx-revise.js','pptx-native-source.js','pptx-native-workbook.js'];
async function main(){
 if(!fixture)throw Error('Set CHARTFORM_ACTUAL_FORMATTED_EXCEL_FIXTURE to the genuine synthetic Excel file');
 const source=fs.readFileSync(fixture),digest=hash(source),expected='3772d539cf401f732f8465f3db2adfc5a4defcc735a0bf1ee671019a8c679cf1';
 assert.equal(digest,expected);
 const server=http.createServer((req,res)=>{const name=req.url.slice(1);if(name===''){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset=utf-8>');return}if(!files.includes(name)){res.writeHead(404);res.end();return}res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync(path.resolve(__dirname,'..',name)))});
 let browser;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  const origin='http://127.0.0.1:'+server.address().port,external=[];
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{if(new URL(route.request().url()).origin===origin)return route.continue();external.push(route.request().url());return route.abort()});
  await page.goto(origin);for(const name of files)await page.addScriptTag({url:origin+'/'+name});
  const result=await page.evaluate(async a=>{
   const before=new Uint8Array(a),sourceFile=new File([before],'source.xlsx'),sheet=(await PptxNativeWorkbook.inspect(sourceFile)).sheets[0];
   const g=new PptxGenJS();g.layout='LAYOUT_WIDE';const s=g.addSlide();
   s.addText('Revenue heading',{x:.4,y:.2,w:10,h:.5,fontSize:24});s.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values:[20,8,30]},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered'});
   const sibling=g.addSlide();sibling.addText('Untouched sibling',{x:1,y:1,w:5,h:1});
   const deckBytes=await g.write({outputType:'uint8array',compression:true}),deck=new File([deckBytes],'deck.pptx'),plan=await PptxRevision.preview(deck,1),ser=plan.series[0];
   const mapping={seriesId:ser.id,seriesName:ser.name,formula:ser.formula,sourceKey:'Month',sourceMetric:'Value',chartUnit:'units',sourceUnit:'units',chartPeriod:'2026',sourcePeriod:'2026'};
   const mode={precisionMode:'formatted-fraction-binary64'},ack={...mode,acknowledgeBinary64Equivalent:true};
   let strict=false,noAck=false,stale=false;
   try{await PptxNativeWorkbook.preview(plan,sourceFile,sheet,mapping)}catch{strict=true}
   const proposal=await PptxNativeWorkbook.preview(plan,sourceFile,sheet,mapping,mode);
   try{await PptxNativeWorkbook.stageSelection(plan,sourceFile,sheet,mapping,proposal,['row-1'],mode)}catch{noAck=true}
   const altered=structuredClone(proposal);altered.binary64Evidence[0].canonical='7.23';
   try{await PptxNativeWorkbook.stageSelection(plan,sourceFile,sheet,mapping,altered,['row-1'],ack)}catch{stale=true}
   const refusals=[];
   for(const [part,edit] of [
    ['xl/worksheets/sheet1.xml',s=>s.replace('<v>7.2344999999999997</v>','<f>1+1</f><v>7.2344999999999997</v>')],
    ['xl/worksheets/sheet1.xml',s=>s.replace('7.2344999999999997','7.2345000000000006')],
    ['xl/worksheets/sheet1.xml',s=>s.replace('r="B3" s="1"','r="B3"')],
    ['xl/styles.xml',s=>s.replace('applyNumberFormat="1"','applyNumberFormat="0"')],
    ['xl/workbook.xml',s=>s.replace('<calcPr ','<calcPr fullPrecision="0" ')]
   ]){
    const z=await JSZip.loadAsync(before),raw=await z.file(part).async('string'),modified=edit(raw);
    if(raw===modified)throw Error('Mutation did not apply');
    z.file(part,modified);const bad=new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],'changed.xlsx');
    let refused=false;try{const ss=(await PptxNativeWorkbook.inspect(bad)).sheets[0];await PptxNativeWorkbook.preview(plan,bad,ss,mapping,mode)}catch{refused=true}
    refusals.push(refused);
   }
   const staged=await PptxNativeWorkbook.stageSelection(plan,sourceFile,sheet,mapping,proposal,['row-1'],ack),exported=await PptxRevision.revise(deck,staged),out=new Uint8Array(await exported.file.arrayBuffer()),final=await PptxRevision.preview(new File([out],'copy.pptx'),1);
   const z1=await JSZip.loadAsync(deckBytes),z2=await JSZip.loadAsync(out),changed=[];
   const eq=(x,y)=>x.length===y.length&&x.every((v,i)=>v===y[i]),sameNames=JSON.stringify(Object.keys(z1.files).sort())===JSON.stringify(Object.keys(z2.files).sort());
   for(const n of Object.keys(z1.files)){if(z1.files[n].dir)continue;if(!eq(await z1.file(n).async('uint8array'),await z2.file(n).async('uint8array')))changed.push(n)}
   const w1=await JSZip.loadAsync(await z1.file(plan.identity.workbookPart).async('uint8array')),w2=await JSZip.loadAsync(await z2.file(plan.identity.workbookPart).async('uint8array')),inner=[];
   for(const n of Object.keys(w1.files)){if(w1.files[n].dir)continue;if(!eq(await w1.file(n).async('uint8array'),await w2.file(n).async('uint8array')))inner.push(n)}
   return {strict,noAck,stale,refusals,evidence:proposal.binary64Evidence,sourceSHA:proposal.sourceSHA256,values:final.series.map(x=>x.values),sameNames,changed,inner,sourceUnchanged:eq(before,new Uint8Array(await sourceFile.arrayBuffer())),deckUnchanged:eq(deckBytes,new Uint8Array(await deck.arrayBuffer()))}
  },[...source]);
  assert.deepEqual(result.refusals,[true,true,true,true,true]);assert.equal(result.strict,true);assert.equal(result.noAck,true);assert.equal(result.stale,true);assert.equal(result.sourceSHA,expected);
  assert.deepEqual(result.evidence,[{sourceRecord:3,sourceColumn:'Value',cellCoordinate:'B3',rawLexical:'7.2344999999999997',canonical:'7.2345',numberFormatId:2}]);
  assert.deepEqual(result.values,[[20,7.2345,30],[30,40,50]]);assert.equal(result.sameNames,true);assert.equal(result.changed.length,2);assert.deepEqual(result.inner,['xl/worksheets/sheet1.xml']);assert.equal(result.sourceUnchanged,true);assert.equal(result.deckUnchanged,true);assert.equal(hash(fs.readFileSync(fixture)),expected);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS actual browser genuine Excel binary64 opt-in exact native values and package parts, strict/no-ack/stale refusals, source/deck immutable, zero external.');
 }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
