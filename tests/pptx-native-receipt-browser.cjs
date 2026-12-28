const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});try{
 const p=await browser.newPage(),attempts=[];await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/fixture')return r.fulfill({body:'<!doctype html>',contentType:'text/html'});attempts.push(u.pathname);return r.abort()});await p.goto('http://127.0.0.1:49515/fixture');
 for(const f of ['vendor/pptxgen.bundle.js','pptx-import.js','pptx-revise.js','pptx-native-batch.js','pptx-native-receipt.js'])await p.addScriptTag({content:fs.readFileSync(path.resolve(__dirname,'..',f),'utf8')});
 const metrics=await p.evaluate(async()=>{
  const check=(v,m)=>{if(!v)throw Error(m)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');
  const reject=async(fn,needle)=>{try{await fn()}catch(e){if(needle&&!String(e.message).includes(needle))throw e;return}throw Error('Expected refusal: '+needle)};
  const g=new PptxGenJS();g.layout='LAYOUT_WIDE';for(let i=1;i<=3;i++){const s=g.addSlide();s.addText('Heading '+i,{x:.4,y:.2,w:10,h:.5,fontSize:24});s.addChart('bar',[{name:'Volume',labels:['Jan','Feb','Other private category'],values:[10,8+i,20]},{name:'Other private series',labels:['Jan','Feb','Other private category'],values:[1,2,3]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',valAxisMinVal:0,valAxisMaxVal:100})}
  const original=new File([await g.write({outputType:'arraybuffer',compression:true})],'secret-source-filename.pptx'),beforeBytes=await original.arrayBuffer(),beforeHash=await hash(beforeBytes);
  const p1=await PptxRevision.preview(original,1),p2=await PptxRevision.preview(original,2);
  const one=PptxRevision.stageNotes(p1,'Slide 1: Series "Volume", Category "Feb", Value: 7'),two=PptxRevision.stageNotes(p2,'Slide 2: Title: "Approved heading"');
  const single=await PptxRevision.revise(original,one),evidence={declarations:[{slideNumber:1,unit:'USD millions',period:'2027'}],records:[{slideNumber:1,rowIndex:1,sourceKind:'xlsx',record:3,worksheet:'Approved input',sourceHeader:'Volume'}],heldCount:1};
  const opts={requested:true,original,result:single,proposals:[one],JSZip};
  await reject(()=>PptxNativeReceipt.create({...opts,requested:false}),'Explicitly request');
  await reject(()=>PptxNativeReceipt.create({...opts,result:null}),'successful local revision');
  await reject(()=>PptxNativeReceipt.create({...opts,result:{...single,sha256:'0'.repeat(64)}}),'does not match');
  await reject(()=>PptxNativeReceipt.create({...opts,proposals:[{...one,change:{...one.change,edits:[{rowIndex:1,expected:99,value:7}]}}]}),'Approved value changed');
  await reject(()=>PptxNativeReceipt.create({...opts,includeEvidence:true,evidence:{sourceRows:[['private']]}}),'optional receipt evidence');
  await reject(()=>PptxNativeReceipt.create({...opts,includeEvidence:true,evidence:{records:[{slideNumber:1,rowIndex:2,sourceKind:'csv',record:4}]}}),'approved change');
  await reject(()=>PptxNativeReceipt.create({...opts,includeEvidence:true,evidence:{declarations:[{slideNumber:1,unit:'/private/secret',period:'2027'}]}}),'path/credential-like');
  await reject(()=>PptxNativeReceipt.create({...opts,proposals:[{...one,change:{...one.change,edits:Array(501).fill({rowIndex:1,expected:9,value:7})}}]}),'bounds');
  await new Promise(r=>setTimeout(r,2200)); // ZIP timestamps may differ from replay.
  let start=performance.now();const without=await PptxNativeReceipt.create({...opts,evidence}),singleMs=Math.round(performance.now()-start);
  check(without.status.startsWith('Successful local revision')&&!without.sourceEvidence&&!without.declarations&&without.unresolved.status==='Not reported','optional evidence leaked');
  const receipt=await PptxNativeReceipt.create({...opts,evidence,includeEvidence:true});
  check(eq(receipt.targets[0].changes,[{rowIndex:1,category:'Feb',before:9,after:7}])&&receipt.targets[0].series==='Volume','incorrect receipt');
  check(receipt.verification.changedPresentationParts===2&&receipt.verification.unchangedPresentationParts===single.verifiedUnchangedParts&&receipt.verification.changedWorkbookParts===1,'counts');
  check(receipt.sourceEvidence[0].record===3&&receipt.declarations[0].status.includes('not independently verified')&&receipt.unresolved.heldCount===1,'evidence');
  const serialized=JSON.stringify(receipt);for(const privateValue of ['secret-source-filename','Other private category','Other private series','ppt/charts','xl/worksheets','SHA256','Sheet1!','sourceRows','sourceSHA256'])check(!serialized.includes(privateValue),'unapproved/private field leaked: '+privateValue);
  check(Object.isFrozen(receipt.targets[0].changes[0]),'not immutable');
  const forged=await JSZip.loadAsync(await single.file.arrayBuffer());let slide3='ppt/slides/slide3.xml',xml=await forged.file(slide3).async('string');forged.file(slide3,xml.replace('Heading 3','Changed elsewhere'));const forgedBlob=await forged.generateAsync({type:'blob',compression:'DEFLATE'}),forgedSha=await hash(await forgedBlob.arrayBuffer());
  await reject(()=>PptxNativeReceipt.create({...opts,result:{...single,file:forgedBlob,sha256:forgedSha}}),'does not match verified receipt scope');
  await reject(()=>PptxNativeReceipt.create({...opts,result:{...single,verifiedUnchangedParts:0}}),'counts do not match');
  const badWorkbook=await JSZip.loadAsync(await single.file.arrayBuffer()),inner=await JSZip.loadAsync(await badWorkbook.file(p1.identity.workbookPart).async('uint8array')),ws='xl/worksheets/sheet1.xml';let sheetXML=await inner.file(ws).async('string');const changed=sheetXML.replace(/<c r="C2"[^>]*><v>1<\/v><\/c>/,m=>m.replace('<v>1</v>','<v>99</v>'));check(changed!==sheetXML,'fixture mismatch');inner.file(ws,changed);badWorkbook.file(p1.identity.workbookPart,await inner.generateAsync({type:'uint8array'}));const nestedForgery=await badWorkbook.generateAsync({type:'blob'});
  const nestedSha=await hash(await nestedForgery.arrayBuffer());await reject(()=>PptxNativeReceipt.create({...opts,result:{...single,file:nestedForgery,sha256:nestedSha}}),'does not match verified receipt scope');
  const selector=(await PptxRevision.listChartFrames(original,1)).frames[0].identity,explicit=await PptxRevision.previewFrame(original,selector),s=explicit.series[0],frameDraft={identity:explicit.identity,change:{kind:'seriesValues',seriesId:s.id,seriesName:s.name,formula:s.formula,edits:[{rowIndex:0,expected:10,value:11}]}},frameResult=await PptxRevision.revise(original,frameDraft),frameReceipt=await PptxNativeReceipt.create({requested:true,original,result:frameResult,proposals:[frameDraft],JSZip});
  check(frameReceipt.targets[0].frameId===selector.frameId&&frameReceipt.targets[0].changes[0].category==='Jan','frame binding');
  const batch=await PptxNativeBatch.reviseBatch(original,[one,two]);start=performance.now();const batchReceipt=await PptxNativeReceipt.create({requested:true,original,result:batch,proposals:[one,two],includeEvidence:true,evidence:{heldCount:0,records:[{slideNumber:2,sourceKind:'meeting',record:2}]},JSZip}),batchMs=Math.round(performance.now()-start);
  check(batchReceipt.targets.length===2&&batchReceipt.targets[1].changes[0].before==='Heading 2'&&batchReceipt.targets[1].changes[0].after==='Approved heading','batch receipt mismatch');
  check(batchReceipt.verification.changedPresentationParts===3&&batchReceipt.verification.unchangedPresentationParts===batch.verifiedUnchangedParts&&batchReceipt.unresolved.heldCount===0,'batch counts');
  await reject(()=>PptxNativeReceipt.create({requested:true,original,result:batch,proposals:[one],JSZip}),'Invalid receipt metadata');
  check(await hash(await original.arrayBuffer())===beforeHash,'source changed');
  check(Object.keys(localStorage).length===0&&Object.keys(sessionStorage).length===0,'storage used');
  return {bytes:original.size,singleMs,batchMs};
 });assert.deepEqual(attempts,[]);console.log('PASS exact local receipt single+batch, forged result/metadata refusal, approved-only evidence and no network/storage:',JSON.stringify(metrics));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
