'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser(),root=path.resolve(__dirname,'..');
(async()=>{let b,s;try{
 s=spawn('python3',['-B','-c','import sys;from pathlib import Path;from scripts import serve;s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise(ok=>s.stdout.once('data',d=>ok(+d.toString().trim()))),base='http://127.0.0.1:'+port;
 b=await chromium.launch({headless:true,executablePath:chromeBin,args:['--disable-gpu','--disable-background-networking']});
 const ctx=await b.newContext(),p=await ctx.newPage(),requests=[],errors=[];p.on('pageerror',e=>errors.push(String(e)));await ctx.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin===base&&u.pathname==='/api/status'&&q.method()==='GET'&&!q.postData())return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(q.method()+' '+u.href);return r.abort()}return r.continue()});
 await p.goto(base+'/#studio');await p.waitForFunction(()=>studioRecoveryReady&&window.PptxNativeWorkbook&&window.ChartformPresenterAnswer);
 await p.addScriptTag({url:base+"/vendor/pptxgen.bundle.js"});await p.addScriptTag({path:path.join(root,'presenter-source-registry.js')});
 const dir=process.env.PRESENTER_REGISTRY_FIXTURES||path.join(root,'tests','fixtures','presenter-preflight-multi');
 const packetManifest=process.env.PRESENTER_REGISTRY_FIXTURES?null:JSON.parse(fs.readFileSync(path.join(dir,'sources.json'),'utf8'));
 if(packetManifest){for(const k of ['base','duplicateUS','signed','sameValuesOtherBytes','formulaProfit','blankProfit','missingProfit']){const raw=fs.readFileSync(path.join(dir,k+'.xlsx'));A.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),packetManifest[k].sha256,'Synthetic fixture digest '+k)}}
 const packet=Object.fromEntries(['base','duplicateUS','signed','sameValuesOtherBytes','formulaProfit','blankProfit','missingProfit'].map(k=>[k,[...fs.readFileSync(path.join(dir,k+'.xlsx'))]]));
 const result=await p.evaluate(async packet=>{
  const assert=(v,m)=>{if(!v)throw Error(m)},same=(a,b,m)=>assert(JSON.stringify(a)===JSON.stringify(b),m),files=Object.fromEntries(Object.entries(packet).map(([k,v])=>[k,new File([new Uint8Array(v)],'PRIVATE-'+k+'.xlsx')])),R=ChartformPresenterSourceRegistry;
  let current={session:'local-test',revision:1,active:true},reader,api=R.createRegistry(()=>current,f=>reader=f),passes=0,holds=0;
  const snapshot=()=>JSON.stringify({project:serializeDeckProject(),history:[undoStack,redoStack],local:{...localStorage},session:{...sessionStorage}}),before=snapshot(),writes=[];const old=Storage.prototype.setItem;Storage.prototype.setItem=function(...args){writes.push(args[0]);return old.apply(this,args)};
  const held=(x,m)=>{assert(x.status==='held'&&!x.canShow&&!x.canApply&&!x.canExport,m+JSON.stringify(x));holds++},pass=(x,m)=>{assert(x.status!=='held'&&!x.canShow&&!x.canApply&&!x.canExport,m+JSON.stringify(x));passes++};
  const a=async(file,sheet='All',confirmed=true)=>api.attach({file,sheet,confirmed}),choose=async(source,confirmed=true)=>api.select({source,confirmed});
  assert(!api.readActive&&!api.currentSource&&!api.getFile,'raw reader exposed');assert(reader()===null,'initial selection');
  held(await a(files.base,'All',false),'unapproved attachment');
  const hidden=await JSZip.loadAsync(await files.base.arrayBuffer());const xml=await hidden.file('xl/workbook.xml').async('string');hidden.file('xl/workbook.xml',xml.replace(/(<sheet[^>]*name="All"[^>]*?)\/>/,'$1 state="hidden"/>'));const hiddenFile=new File([await hidden.generateAsync({type:'uint8array'})],'synthetic-hidden.xlsx');held(await a(hiddenFile),'hidden worksheet');held(await a(files.base,'absent'),'missing sheet');held(await a(new File(['bad'],'invalid.xlsx')),'invalid source');held(await a(new File(['bad'],'private.csv')),'no CSV');
  const s1=await a(files.base);pass(s1,'attach base');assert(reader()===null,'no automatic selection');assert(!JSON.stringify(s1).includes('PRIVATE-'),'filename leak');assert(!JSON.stringify(s1).includes('120'),'value leak');assert(Object.isFrozen(s1)&&Object.isFrozen(s1.columns[0]),'mutable receipt');
  pass(await choose(s1),'explicit select');assert(reader().file===files.base&&reader().sheet==='All','selected exact genuine File');const r1=reader().attachmentRevision;
  const dupe=new File([await files.base.arrayBuffer()],'different-name.xlsx');held(await a(dupe),'same bytes same sheet');assert(reader()===null,'retire old on attempt');
  const s2=await a(files.base,'FY2026');pass(s2,'same raw different explicit sheet');assert(s1.rawSHA256===s2.rawSHA256&&s1.sheet!==s2.sheet,'identity distinct sheet');
  const s3=await a(files.duplicateUS);pass(s3,'other workbook');const s4=await a(files.sameValuesOtherBytes);pass(s4,'different bytes same semantic values');
  const lookup=api.candidates('Revenue');assert(lookup.status==='disambiguation-required'&&lookup.sources.length===4&&!lookup.canShow&&lookup.requiresExplicitSelection,'ambiguous metric');assert(api.candidates('revenue').status==='not-found','no fuzzy aliases');
  held(await choose(structuredClone(s1)),'cloned handle');held(await choose(s1,false),'no selection approval');pass(await choose(s2),'select different sheet');assert(reader().attachmentRevision>r1&&reader().sheet==='FY2026','source revision monotonic');
  // Existing pure answer owner consumes only selected raw sheet, not registry candidates.
  const req={metricHeader:'Revenue',measure:'Revenue',geographyHeader:'Geography',geography:'US',periodHeader:'Year',period:'2026',unitHeader:null,unit:'USD',scaleHeader:null,scale:1000000,periodMode:'exact-filter',operation:'single',keyHeader:null,grain:null,additive:false,disjoint:false,complete:true,confirmed:true};
  const graph={physicalSlide:1,visible:true,type:'bar'};const engine=ChartformPresenterAnswer.createSession(()=>({...reader(),chartRevision:1,chart:graph,request:req}));
  const cat=await engine.attach();assert(cat.status==='attached-source',JSON.stringify(cat));const preview=await engine.preview(cat);assert(preview.status==='review-required'&&preview.displayValue==='120',JSON.stringify(preview));pass(await choose(s3),'switch to other source');held(await engine.confirm(preview,{showTemporary:true}),'old read-only receipt cannot cross source');
  const oldDigest=SubtleCrypto.prototype.digest;let release;SubtleCrypto.prototype.digest=async function(...args){const v=await oldDigest.apply(this,args);return new Promise(ok=>release=()=>ok(v))};
  const pending=choose(s1);while(!release)await new Promise(ok=>setTimeout(ok,1));current.revision++;SubtleCrypto.prototype.digest=oldDigest;release();held(await pending,'late selection after explicit owner revision');assert(reader()===null,'no late raw lease');
  pass(await choose(s1),'fresh select');const sg=await a(files.signed,'FY2026');pass(sg,'signed workbook');assert(reader()===null,'explicit reselect');pass(await choose(sg),'signed select');
  held(await a(files.formulaProfit,"FY2026"),'formula source');held(await a(files.blankProfit,"FY2026"),'blank source');const missing=await a(files.missingProfit,"FY2026");pass(missing,"valid sheet without Profit");assert(!missing.columns.some(x=>x.header==="Profit"),"missing metric never inferred");held(await a(files.signed,"All"),"capacity bound");
  assert(api.list().length===6,'only verified retained');
  pass(api.remove({source:s4,confirmed:true}),'remove');held(await choose(s4),'removed handle');
  const grant={file:files.signed,sheet:'FY2026',confirmed:true};let release2;SubtleCrypto.prototype.digest=async function(...args){const v=await oldDigest.apply(this,args);return new Promise(ok=>release2=()=>ok(v))};const late=api.attach(grant);while(!release2)await new Promise(ok=>setTimeout(ok,1));grant.confirmed=false;SubtleCrypto.prototype.digest=oldDigest;release2();held(await late,'withdrawn attachment');
  pass(await choose(s1),'fresh active');current.active=false;assert(reader()===null&&api.list().length===0,'route closed drops all');current.active=true;held(await choose(s1),'closed cannot restart');
  same(snapshot(),before,'project/history/storage content unchanged');same(writes,[],'no writes');Storage.prototype.setItem=old;
  return {passes,holds,metadataOnly:true,privateReader:true,sourceConflict:'disambiguate',crossWorkbook:'not implemented'};
 },packet);
 A.deepEqual(requests,[]);A.deepEqual(errors,[]);console.log(result);await ctx.close()
 }finally{await b?.close();if(s&&s.exitCode===null){const done=new Promise(ok=>s.once('exit',ok));s.kill();await done}}})().catch(e=>{console.error(e);process.exitCode=1});
