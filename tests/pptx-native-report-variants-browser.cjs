// Actual native synthetic PPTX and values-only XLSX through production browser
// engines (prototype has no UI). All bytes stay local; no persistent files.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let server,browser;try{
 server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});await p.goto(base+'/#studio');await p.waitForFunction(()=>typeof PptxNativeWorkbook==='object'&&typeof PptxNativeBatch==='object');await p.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});await p.addScriptTag({url:base+'/pptx-native-xlsx-batch.js'});await p.addScriptTag({url:base+'/pptx-native-report-variants.js'});
 const verdict=await p.evaluate(async()=>{
  const api=ChartformNativeReportVariants,ok=(x,msg)=>{if(!x)throw Error(msg)},equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const pptx=(bytes)=>new File([bytes],'fixture.pptx'),xlsx=(bytes)=>new File([bytes],'values.xlsx');
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
  const g=new PptxGenJS();g.layout='LAYOUT_WIDE';
  const values=[[20,8,0],[10,4,0],[6,2,0],[1,2,3]];for(const [i,name] of ['Revenue','Cost','Margin','Hidden'].entries()){const s=g.addSlide();if(i===3)s.hidden=true;s.addText('Heading '+i,{x:.4,y:.2,w:10,h:.5,fontSize:24});s.addChart('bar',[{name,labels:['Jan','Feb','Mar'],values:values[i]},{name:'Control',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA','449988'],valAxisMinVal:-100,valAxisMaxVal:100});}
  const artwork=g.addSlide();artwork.addText('Untouched artwork',{x:1,y:1,w:5,h:1});artwork.addImage({data:'data:image/png;base64,'+png,x:2,y:2,w:1,h:1});
  const original=pptx(await g.write({outputType:'uint8array',compression:true})),originalHash=await hash(original);
  const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const str=(addr,v)=>'<c r="'+addr+'" t="inlineStr"><is><t>'+v+'</t></is></c>',num=(addr,v)=>'<c r="'+addr+'"><v>'+v+'</v></c>';
  const table=(data)=>'<worksheet xmlns="'+S+'"><dimension ref="A1:'+String.fromCharCode(64+data[0].length)+data.length+'"/><sheetData>'+data.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>(i===0||j===0?str:num)(String.fromCharCode(65+j)+(i+1),v)).join('')+'</row>').join('')+'</sheetData></worksheet>';
  const first=[['Month','Revenue source','Cost source'],['Mar','0','0'],['Jan','21','11'],['Feb','7.0e0','6']],second=[['Month','Margin source'],['Feb','3'],['Mar','0'],['Jan','9']];
  async function makeWorkbook({data1=first,data2=second,formula=false,hiddenChange=false}={}){
   const z=new JSZip(),types={'/xl/workbook.xml':CT+'sheet.main+xml','/xl/worksheets/sheet1.xml':CT+'worksheet+xml','/xl/worksheets/sheet2.xml':CT+'worksheet+xml','/xl/worksheets/sheet3.xml':CT+'worksheet+xml'};
   z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(types).map(([n,t])=>'<Override PartName="'+n+'" ContentType="'+t+'"/>').join('')+'</Types>');
   z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
   z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><workbookPr date1904="0"/><sheets><sheet name="Monthly values" sheetId="1" r:id="rId1"/><sheet name="Margin values" sheetId="2" r:id="rId2"/><sheet name="Hidden source" sheetId="3" state="hidden" r:id="rId3"/></sheets></workbook>');
   z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'">'+[1,2,3].map(i=>'<Relationship Id="rId'+i+'" Type="'+R+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>').join('')+'</Relationships>');
   z.file('xl/worksheets/sheet1.xml',table(data1));
   z.file('xl/worksheets/sheet2.xml',formula?table(data2).replace('<v>3</v>','<f>1+2</f><v>3</v>'):table(data2));
   z.file('xl/worksheets/sheet3.xml',hiddenChange?'<unselected>OTHER SECRET</unselected>':'<unselected>SECRET NEVER READ</unselected>');
   return xlsx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}));
  }
  const source=await makeWorkbook(),sourceHash=await hash(source),expected=[[21,7,0],[11,6,0],[9,3,0]];
  const plans=await Promise.all([1,2,3,4].map(n=>PptxRevision.preview(original,n)));
  const inspected=await PptxNativeWorkbook.inspect(source);
  function target(plan,selection,metric){const series=plan.series[0];return {identity:structuredClone(plan.identity),selection:structuredClone(selection),mapping:{seriesId:series.id,seriesName:series.name,formula:series.formula,sourceKey:'Month',sourceMetric:metric,chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2026-12',sourcePeriod:'2026-12'}}}
  const targets=[target(plans[0],inspected.sheets[0],'Revenue source'),target(plans[1],inspected.sheets[0],'Cost source'),target(plans[2],inspected.sheets[1],'Margin source')];
  const parts=async(z,w,changed)=>{const names=Object.keys(z.files).sort();ok(equal(names,Object.keys(w.files).sort()),'part list changed');const seen=[];for(const name of names){if(z.files[name].dir)continue;const [a,b]=await Promise.all([z.file(name).async('uint8array'),w.file(name).async('uint8array')]);const same=a.length===b.length&&a.every((v,i)=>v===b[i]);if(!same)seen.push(name)}ok(equal(seen.sort(),changed.slice().sort()),'unexpected change parts '+seen);return seen.length};
  const old=await JSZip.loadAsync(await original.arrayBuffer()),results=[];

  const alternate=[[...first[0],'Unselected sentinel'],['Mar','-3','0','987654321'],['Jan','19','11','987654321'],['Feb','8','5','987654321']];
  const secondSource=await makeWorkbook({data1:alternate}),secondInspect=await PptxNativeWorkbook.inspect(secondSource);
  const makeTargets=(sheet,period='2026-12')=>targets.slice(0,2).map(t=>({...t,selection:sheet,mapping:{...t.mapping,chartPeriod:period,sourcePeriod:period},declarationsConfirmed:true}));
  const originals=[...plans.slice(0,2)],baseOwner={session:'variants',revision:1,original,variants:[{label:'North',source,targets:makeTargets(inspected.sheets[0])},{label:'West',source:secondSource,targets:makeTargets(secondInspect.sheets[0],'2027-01')}]};
  let owner=baseOwner;const newSession=()=>api.createSession(()=>owner),approvals=r=>({approveAll:true,approveUnchanged:true,approveOtherText:true,approveBoth:true,selectedIds:r.candidates.map(c=>c.id)});
  const checkCopy=async(copy,expected)=>{const out=pptx(copy.file),zip=await JSZip.loadAsync(await out.arrayBuffer()),changed=originals.flatMap(x=>[x.identity.chartPart,x.identity.workbookPart]);ok(equal(copy.changedParts,changed)&&await parts(old,zip,changed)===4,'unexpected output scope');
   for(let i=0;i<2;i++){const fresh=await PptxRevision.preview(out,i+1);ok(equal(fresh.series[0].values,expected[i])&&equal(fresh.series[1].values,[30,40,50]),'wrong values or sibling changed');const part=originals[i].identity.workbookPart,a=await JSZip.loadAsync(await old.file(part).async('uint8array')),b=await JSZip.loadAsync(await zip.file(part).async('uint8array'));ok(await parts(a,b,['xl/worksheets/sheet1.xml'])===1,'unexpected inner changes');for(const f of Object.values(b.files)){if(!f.dir&&f.name.endsWith('.xml')){const xml=await f.async('string');ok(!xml.includes('987654321')&&!xml.includes('Unselected sentinel'),'unselected source content copied')}}}
   ok(copy.sha256===await hash(out),'output hash wrong');};
  const held=async(label,fn)=>{const v=await fn();ok(v.status==='held'&&!v.canExport&&!Object.hasOwn(v,'copies')&&!Object.hasOwn(v,'file'),label+' returned output');results.push(label)};
  const session=newSession(),review=await session.preview();ok(review.status==='review-required'&&!review.sameSelectedValues&&review.variants.length===2&&review.candidates.every(c=>!c.checked),'initial review failed '+JSON.stringify(review));ok(!JSON.stringify(review).includes('SECRET')&&!JSON.stringify(review).includes('values.xlsx')&&!JSON.stringify(review).includes('987654321')&&!JSON.stringify(review).includes('Unselected sentinel'),'private source leaked');
  const complete=await session.revise(review,approvals(review));ok(complete.status==='revised'&&complete.copies.length===2,'joint copy failed '+JSON.stringify(complete));await checkCopy(complete.copies[0],expected.slice(0,2));await checkCopy(complete.copies[1],[[19,8,-3],[11,5,0]]);
  await held('replay',()=>session.revise(review,approvals(review)));
  const patch=(i,patch)=>({...baseOwner,variants:baseOwner.variants.map((v,j)=>i===j?{...v,...patch}:v)});
  const change=(i,k,p)=>patch(i,{targets:baseOwner.variants[i].targets.map((v,j)=>j===k?{...v,...p}:v)});
  async function reject(label,o){owner=o;await held(label,()=>newSession().preview());owner=baseOwner}
  await reject('duplicate label',patch(1,{label:'north'}));await reject('same source object',patch(1,{source}));const same=new File([await source.arrayBuffer()],'other.xlsx');await reject('same raw hash',patch(1,{source:same,targets:makeTargets(inspected.sheets[0])}));
  await reject('wrong metric identity',change(1,0,{mapping:{...baseOwner.variants[1].targets[0].mapping,seriesName:'Control'}}));
  await reject('unconfirmed declarations',change(1,0,{declarationsConfirmed:false}));await reject('other native target',change(1,0,{identity:plans[2].identity}));await reject('wrong source SHA',patch(1,{targets:makeTargets(inspected.sheets[0])}));
  await reject('hidden sheet',patch(1,{targets:makeTargets(secondInspect.sheets[2])}));await reject('different sheet targets',change(1,1,{selection:secondInspect.sheets[1]}));await reject('unit mismatch',change(1,0,{mapping:{...baseOwner.variants[1].targets[0].mapping,sourceUnit:'EUR'}}));
  const noOp=await makeWorkbook({data1:[first[0],['Mar','0','0'],['Jan','20','11'],['Feb','8','6']]}),nop=(await PptxNativeWorkbook.inspect(noOp)).sheets[0];await reject('one no-op target',patch(1,{source:noOp,targets:makeTargets(nop)}));
  const missing=await makeWorkbook({data1:first.slice(0,3)});await reject('missing category',patch(1,{source:missing,targets:makeTargets((await PptxNativeWorkbook.inspect(missing)).sheets[0])}));
  const duplicate=await makeWorkbook({data1:[first[0],first[1],first[2],first[2]]});await reject('duplicate category',patch(1,{source:duplicate,targets:makeTargets((await PptxNativeWorkbook.inspect(duplicate)).sheets[0])}));
  const mutateSource=async(fn)=>{const z=await JSZip.loadAsync(await secondSource.arrayBuffer()),part='xl/worksheets/sheet1.xml',before=await z.file(part).async('string'),after=fn(before);ok(before!==after,'source fixture mutation missing');z.file(part,after);return xlsx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}))};
  for(const [label,fn] of [['formula',xml=>xml.replace('<v>-3</v>','<f>0-3</f><v>-3</v>')],['invalid non-General style',xml=>xml.replace('<c r="B2">','<c r="B2" s="99">')],['hidden row',xml=>xml.replace('<row r="2">','<row r="2" hidden="1">')]]){const f=await mutateSource(fn),i=await PptxNativeWorkbook.inspect(f);await reject(label,patch(1,{source:f,targets:makeTargets(i.sheets[0])}))}
  const sameValues=await makeWorkbook({hiddenChange:true}),sv=(await PptxNativeWorkbook.inspect(sameValues)).sheets[0];
  owner=patch(1,{source:sameValues,targets:makeTargets(sv)});const es=newSession(),er=await es.preview();ok(er.status==='review-required'&&er.sameSelectedValues===true,'same selected values not disclosed');const ec=await es.revise(er,approvals(er));ok(ec.status==='revised'&&ec.sameSelectedValues===true&&ec.copies.length===2,'equivalent copies rejected');for(const c of ec.copies)await checkCopy(c,expected.slice(0,2));owner=baseOwner;
  for(const [label,edit] of [['partial IDs',a=>({...a,selectedIds:a.selectedIds.slice(1)})],['duplicate IDs',a=>({...a,selectedIds:[...a.selectedIds,a.selectedIds[0]]})],['foreign ID',a=>({...a,selectedIds:['foreign',...a.selectedIds]})],['no both',a=>({...a,approveBoth:false})],['no unchanged',a=>({...a,approveUnchanged:false})],['no other text',a=>({...a,approveOtherText:false})],['no all',a=>({...a,approveAll:false})]]){const s=newSession(),r=await s.preview();ok(r.status==='review-required','fresh approval setup');await held(label,()=>s.revise(r,edit(approvals(r))))}
  for(const [label,mut] of [['label change',()=>patch(1,{label:'South'})],['same bytes new File',()=>patch(1,{source:new File([secondSource],'values.xlsx')})],['revision change',()=>({...baseOwner,revision:2})],['source order swap',()=>({...baseOwner,variants:[...baseOwner.variants].reverse()})]]){const s=newSession(),r=await s.preview();owner=mut();await held(label,()=>s.revise(r,approvals(r)));owner=baseOwner}
  const stale=newSession(),sr=await stale.preview();stale.cancel();await held('cancel',()=>stale.revise(sr,approvals(sr)));
  const altered=newSession(),ar=await altered.preview();await held('foreign cloned proof',()=>altered.revise(structuredClone(ar),approvals(ar)));
  // Intercept the actual final re-proof digest of the second source only and
  // withdraw approval while it is pending. No first Blob may escape.
  const late=newSession(),lr=await late.preview(),approval=approvals(lr),nativeDigest=crypto.subtle.digest,generate=JSZip.prototype.generateAsync,secondHash=await hash(secondSource);let completedWrites=0,withdrawn=false;
  JSZip.prototype.generateAsync=async function(...args){const r=await generate.apply(this,args);completedWrites++;return r};
  crypto.subtle.digest=async function(...args){const result=await nativeDigest.apply(this,args),h=[...new Uint8Array(result)].map(n=>n.toString(16).padStart(2,'0')).join('');if(h===secondHash&&completedWrites===16){approval.approveBoth=false;withdrawn=true}return result};
  try{await held('late second source approval withdrawal',()=>late.revise(lr,approval));ok(withdrawn&&completedWrites===16,'real final second source witness not reached')}finally{crypto.subtle.digest=nativeDigest;JSZip.prototype.generateAsync=generate}
  // Actual late child failure: intercept the private JSZip writer's second
  // variant native package generation; no partial returned pair.
  const fault=newSession(),fr=await fault.preview(),nativeGenerate=JSZip.prototype.generateAsync;let writes=0;
  JSZip.prototype.generateAsync=function(...args){if(++writes===9)throw Error('synthetic second variant archive fault');return nativeGenerate.apply(this,args)};
  try{await held('actual second native copy generation fault',()=>fault.revise(fr,approvals(fr)));ok(writes===9,'second variant native write not reached')}finally{JSZip.prototype.generateAsync=nativeGenerate}
  ok(await hash(original)===originalHash&&await hash(source)===sourceHash&&await hash(secondSource)===secondHash,'input bytes mutated');
  return {positive:2,holds:results,changed:complete.copies.map(c=>c.changedParts.length)};
 });assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(verdict.positive,2);console.log(JSON.stringify(verdict));console.log('PASS pure local report variants, actual native two-copy exact proof.');await ctx.close();
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
