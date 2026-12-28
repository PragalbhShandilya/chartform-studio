// Actual native synthetic PPTX and values-only XLSX through production browser
// engines (prototype has no UI). All bytes stay local; no persistent files.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let server,browser;try{
 server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});await p.goto(base+'/#studio');await p.waitForFunction(()=>typeof PptxNativeWorkbook==='object'&&typeof PptxNativeBatch==='object');await p.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});await p.addScriptTag({url:base+'/pptx-native-xlsx-batch.js'});
 const verdict=await p.evaluate(async()=>{
  const api=PptxNativeXlsxBatch,ok=(x,msg)=>{if(!x)throw Error(msg)},equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const pptx=(bytes)=>new File([bytes],'fixture.pptx'),xlsx=(bytes)=>new File([bytes],'values.xlsx');
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
  const g=new PptxGenJS();g.layout='LAYOUT_WIDE';
  const values=[[20,8,0],[10,4,0],[6,2,0],[1,2,3]];for(const [i,name] of ['Revenue','Cost','Margin','Hidden'].entries()){const s=g.addSlide();if(i===3)s.hidden=true;s.addText('Heading '+i,{x:.4,y:.2,w:10,h:.5,fontSize:24});s.addChart('bar',[{name,labels:['Jan','Feb','Mar'],values:values[i]},{name:'Control',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA','449988'],valAxisMinVal:0,valAxisMaxVal:100});}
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
  for(const n of [2,3]){
   const selected=targets.slice(0,n),review=await api.preview(original,source,selected),ids=review.candidates.map(c=>c.id);
   ok(review.originalSHA256===originalHash&&review.sourceSHA256===sourceHash,'full original/source hashes mismatch');
   ok(review.targets.length===n&&ids.length===n*2&&new Set(ids).size===ids.length&&review.candidates.every(c=>!c.checked),'unchecked slide-qualified candidates');
   ok(review.targets.every(t=>t.matched===3&&t.changed===2&&t.unchanged===1),'matched counts');
   ok(!JSON.stringify(review).includes('SECRET')&&!JSON.stringify(review).includes('Hidden source')&&!JSON.stringify(review).includes('fixture.pptx')&&!JSON.stringify(review).includes('values.xlsx'),'unselected source content or filename leaked');
   ok(equal(review.candidates.slice(0,2).map(c=>[c.category,c.sourceRecord,c.sourceColumn,c.raw]),[['Jan',3,2,'21'],['Feb',4,2,'7.0e0']]),'row/column evidence wrong');
   const staged=await api.stageSelection(original,source,selected,review,ids),result=await api.reviseBatch(original,source,selected,review,staged,{approveBatch:true,JSZip});
   const next=pptx(result.file),archive=await JSZip.loadAsync(await next.arrayBuffer()),changed=plans.slice(0,n).flatMap(t=>[t.identity.chartPart,t.identity.workbookPart]);
   ok(equal(result.changedParts,changed),'batch changed scope');ok(await parts(old,archive,changed)===2*n,'wrong change count');
   for(const [i,plan] of plans.entries()){
    const fresh=await PptxRevision.preview(next,i+1);ok(equal(fresh.series[0].values,i<n?expected[i]:values[i]),'wrong revised chart cache and values');
    ok(equal(fresh.series[1].values,[30,40,50])&&fresh.series.every(s=>s.sourceErrors.every(v=>v===null)),'unrelated series changed or source mismatch');
    if(i<n){const before=await JSZip.loadAsync(await old.file(plan.identity.workbookPart).async('uint8array')),after=await JSZip.loadAsync(await archive.file(plan.identity.workbookPart).async('uint8array'));ok(await parts(before,after,['xl/worksheets/sheet1.xml'])===1,'unexpected workbook part')}
   }
   ok(await hash(original)===originalHash&&await hash(source)===sourceHash,'input mutated');
   results.push({n,changed:result.changedParts.length,untouched:result.verifiedUnchangedParts,candidates:ids.length});
  }
  const review=await api.preview(original,source,targets),ids=review.candidates.map(c=>c.id),staged=await api.stageSelection(original,source,targets,review,ids);
  const bad=async(label,fn,pattern)=>{let answer;try{answer=await fn()}catch(e){ok(pattern.test(e.message),label+' wrong failure: '+e.message);ok(answer===undefined,label+' emitted output');return label}throw Error(label+' unexpectedly accepted')};
  const replaceTarget=(array,index,patch)=>array.map((t,i)=>i===index?{...t,...patch}:t),changeMap=(index,patch)=>replaceTarget(targets,index,{mapping:{...targets[index].mapping,...patch}});
  const refused=[];
  const strictZip=await JSZip.loadAsync(await source.arrayBuffer()),strictPart='xl/worksheets/sheet1.xml',strictOriginal=await strictZip.file(strictPart).async('string'),strictXML=strictOriginal.replace('<c r="B2"','<c xmlns:q="urn:qa" q:s="99" r="B2"');ok(strictXML!==strictOriginal,'qualified style fixture');strictZip.file(strictPart,strictXML);const strictFile=xlsx(await strictZip.generateAsync({type:'uint8array',compression:'DEFLATE'})),strictSelection=await PptxNativeWorkbook.inspect(strictFile);refused.push(await bad('qualified source cell style99',()=>api.preview(original,strictFile,targets.map(t=>({...t,selection:strictSelection.sheets.find(v=>v.name===t.selection.name)}))),/cell identity|ambiguous workbook attribute/i));
  ok(staged.reviewedProposalSHA256===await PptxNativeWorkbook.reviewFingerprint(review)&&review.targets.every(t=>t.frameEvidence.identity&&t.sourceMapping.category.columnIndex===1&&t.sourceMapping.metric.type==='numeric'),'full ordinary review binding missing');
  const legacy={...staged};delete legacy.reviewedProposalSHA256;refused.push(await bad('legacy incomplete stage',()=>api.reviseBatch(original,source,targets,review,legacy,{approveBatch:true,JSZip}),/Final batch review changed/));
  async function equivalent(f,prior,next,label){const p=await api.preview(original,f,prior),q=await api.preview(original,f,next),chosen=p.candidates.map(c=>c.id);ok(!equal(p,q)&&equal(q.candidates.map(c=>c.id),chosen)&&equal(p.candidates.map(c=>[c.before,c.after]),q.candidates.map(c=>[c.before,c.after])),'numeric equivalent fixture invalid');const a=await api.stageSelection(original,f,prior,p,chosen);refused.push(await bad(label,()=>api.reviseBatch(original,f,next,q,a,{approveBatch:true,JSZip}),/Final batch review changed/));const fresh=await api.stageSelection(original,f,next,q,chosen);ok(fresh.reviewedProposalSHA256!==a.reviewedProposalSHA256,'fresh review digest unchanged');const out=await api.reviseBatch(original,f,next,q,fresh,{approveBatch:true,JSZip});await parts(old,await JSZip.loadAsync(await out.file.arrayBuffer()),next.flatMap(t=>[t.identity.chartPart,t.identity.workbookPart]));}
  await equivalent(source,targets,changeMap(2,{chartPeriod:'2030-12',sourcePeriod:'2030-12'}),'same numeric values stale period fresh proposal');
  const aliasWorkbook=await makeWorkbook({data1:first.map((r,i)=>[...r,i?r[1]:'Revenue alias'])}),aliasSheet=(await PptxNativeWorkbook.inspect(aliasWorkbook)).sheets[0],aliasPrior=targets.slice(0,2).map(t=>({...t,selection:aliasSheet}));await equivalent(aliasWorkbook,aliasPrior,[{...aliasPrior[0],mapping:{...aliasPrior[0].mapping,sourceMetric:'Revenue alias'}},aliasPrior[1]],'same numeric values stale alternate metric fresh proposal');

  refused.push(await bad('missing target selection',()=>api.preview(original,source,[targets[0]]),/two or three/));
  refused.push(await bad('duplicate slide',()=>api.preview(original,source,[targets[0],targets[0]]),/distinct/));
  refused.push(await bad('shared parts',()=>api.preview(original,source,[targets[0],{...targets[1],identity:{...targets[1].identity,workbookPart:targets[0].identity.workbookPart}}]),/Shared or overlapping/));
  refused.push(await bad('wrong original identity',()=>api.preview(original,source,replaceTarget(targets,1,{identity:{...targets[1].identity,frameId:'999'}})),/identity changed/));
  refused.push(await bad('hidden target',()=>api.preview(original,source,[targets[0],target(plans[3],inspected.sheets[1],'Margin source')]),/hidden or ambiguous/i));
  refused.push(await bad('hidden sheet',()=>api.preview(original,source,replaceTarget(targets,1,{selection:inspected.sheets[2]})),/visible worksheet/));
  refused.push(await bad('unit mismatch',()=>api.preview(original,source,changeMap(2,{sourceUnit:'EUR millions'})),/unit and period/));
  refused.push(await bad('period mismatch',()=>api.preview(original,source,changeMap(2,{sourcePeriod:'2026-11'})),/unit and period/));
  refused.push(await bad('missing metric',()=>api.preview(original,source,changeMap(2,{sourceMetric:'Other name'})),/explicit text category/));
  const sparseIds=ids.slice();delete sparseIds[1];ok(sparseIds.length===ids.length&&!(1 in sparseIds),'actual sparse approval fixture required');
  refused.push(await bad('sparse approval stage',()=>api.stageSelection(original,source,targets,review,sparseIds),/approve every/));
  refused.push(await bad('sparse final approval',()=>api.reviseBatch(original,source,targets,review,{...staged,selectedIds:sparseIds},{approveBatch:true,JSZip}),/approve every/));
  refused.push(await bad('explicit undefined approval',()=>api.stageSelection(original,source,targets,review,ids.map((id,i)=>i===1?undefined:id)),/approve every/));
  refused.push(await bad('unknown extra approval',()=>api.stageSelection(original,source,targets,review,[...ids,'unreviewed-id']),/approve every/));
  refused.push(await bad('partial approval',()=>api.stageSelection(original,source,targets,review,ids.slice(0,-1)),/approve every/));
  refused.push(await bad('duplicate approval',()=>api.stageSelection(original,source,targets,review,[...ids.slice(0,-1),ids[0]]),/approve every/));
  refused.push(await bad('final approval missing',()=>api.reviseBatch(original,source,targets,review,staged,{JSZip}),/approve the complete/));
  refused.push(await bad('tampered final review',()=>api.reviseBatch(original,source,targets,review,{...staged,drafts:staged.drafts.slice(0,-1)},{approveBatch:true,JSZip}),/Final batch review changed/));
  refused.push(await bad('changed source bytes outside selection',async()=>api.reviseBatch(original,await makeWorkbook({hiddenChange:true}),targets,review,staged,{approveBatch:true,JSZip}),/Source XLSX bytes changed/));
  for(const [label,opts,rx] of [['duplicate category',{data2:[second[0],second[1],['Feb','0'],second[3]]},/duplicate/],['missing category',{data2:second.slice(0,3)},/exactly the full/],['formula on third target',{formula:true},/Formula cells/],['no-op third',{data2:[second[0],['Feb','2'],['Mar','0'],['Jan','6']]},/no changed values/]]){
   const badSource=await makeWorkbook(opts),fresh=await PptxNativeWorkbook.inspect(badSource),badTargets=targets.map((x,i)=>({...x,selection:fresh.sheets[i===2?1:0]}));
   refused.push(await bad(label,()=>api.preview(original,badSource,badTargets),rx));
  }
  // Stale original must be detected even when only an unrelated artwork
  // slide changed, and actual shared relationships must never be revised.
  const mutate=async(file,fn)=>{const z=await JSZip.loadAsync(await file.arrayBuffer());await fn(z);return pptx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}))};
  const editedOriginal=await mutate(original,async z=>{const part='ppt/slides/slide5.xml',xml=await z.file(part).async('string');ok(xml.includes('Untouched artwork'),'artwork fixture missing');z.file(part,xml.replace('Untouched artwork','Unrelated edited artwork'))});
  refused.push(await bad('stale unrelated original artwork',()=>api.reviseBatch(editedOriginal,source,targets,review,staged,{approveBatch:true,JSZip}),/identity changed/));
  const shared=await mutate(original,async z=>{const chunks=plans[3].identity.chartPart.split('/'),leaf=chunks.pop(),rel=[...chunks,'_rels',leaf+'.rels'].join('/'),xml=await z.file(rel).async('string'),updated=xml.replace(/(?:\.\.\/embeddings\/|\/ppt\/embeddings\/)[^" ]+\.xlsx/,'../embeddings/'+plans[1].identity.workbookPart.split('/').pop());ok(xml!==updated,'shared fixture mutation failed');z.file(rel,updated)});
  refused.push(await bad('actual shared workbook relation',async()=>{const pp=await Promise.all([1,2].map(n=>PptxRevision.preview(shared,n)));return api.preview(shared,source,[target(pp[0],inspected.sheets[0],'Revenue source'),target(pp[1],inspected.sheets[0],'Cost source')])},/shared|independently verified|source|workbook|ambiguous/i));
  refused.push(await bad('changed declarations after staging',()=>api.reviseBatch(original,source,changeMap(2,{chartPeriod:'2027-01',sourcePeriod:'2027-01'}),review,staged,{approveBatch:true,JSZip}),/proposal changed/));
  // A read-only source cell may deliberately feed two independent charts.
  // Each slide still needs its own current mapping, candidate ID and approval.
  const repeatedSource=[targets[0],target(plans[1],inspected.sheets[0],'Revenue source')],repeatedReview=await api.preview(original,source,repeatedSource),
   repeatedIds=repeatedReview.candidates.map(c=>c.id),both=await api.stageSelection(original,source,repeatedSource,repeatedReview,repeatedIds);
  refused.push(await bad('same source cell not an implicit approval',()=>api.stageSelection(original,source,repeatedSource,repeatedReview,repeatedIds.filter(id=>!id.startsWith('slide-2:'))),/approve every/));
  const repeatedResult=await api.reviseBatch(original,source,repeatedSource,repeatedReview,both,{approveBatch:true,JSZip}),repeatedFile=pptx(repeatedResult.file);
  for(const n of [1,2])ok(equal((await PptxRevision.preview(repeatedFile,n)).series[0].values,[21,7,0]),'explicitly reused source values disagree');
  ok(await parts(old,await JSZip.loadAsync(await repeatedFile.arrayBuffer()),plans.slice(0,2).flatMap(t=>[t.identity.chartPart,t.identity.workbookPart]))===4,'repeated source changed unintended parts');
  // Explicit fresh month: old review or declarations cannot authorize a new
  // current source. With newly chosen mappings, a new unchecked preview works.
  const nextSource=await makeWorkbook({data1:[first[0],['Mar','0','0'],['Jan','22','12'],['Feb','9','8']]}),nextInspection=await PptxNativeWorkbook.inspect(nextSource),fresh=targets.map((t,i)=>({...t,selection:nextInspection.sheets[i===2?1:0],mapping:{...t.mapping,sourcePeriod:'2027-01',chartPeriod:'2027-01'}}));
  refused.push(await bad('old review on new month',()=>api.stageSelection(original,nextSource,fresh,review,ids),/proposal changed/));
  const freshReview=await api.preview(original,nextSource,fresh);ok(freshReview.sourceSHA256!==sourceHash&&freshReview.candidates.every(c=>!c.checked),'new month inherited approval');
  ok(await hash(original)===originalHash&&await hash(source)===sourceHash,'input changed after refusal tests');
  return {results,refused,freshCandidates:freshReview.candidates.length};
 });
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(verdict.results.length,2);console.log(JSON.stringify(verdict));console.log('PASS pure XLSX batch prototype: actual native PPTX; 2 and 3 explicit targets, SHA, source evidence, all-or-none approval/revision, exact unchanged original and workbook parts, fresh month, no external/API.');
 await ctx.close();
}finally{await browser?.close();server?.closeAllConnections();await new Promise(r=>server?.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});
