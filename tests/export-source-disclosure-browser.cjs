'use strict';
const A=require('node:assert/strict'),fs=require('node:fs/promises'),crypto=require('node:crypto'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser();
const root=path.resolve(__dirname,'..'),baseline=process.env.BASELINE,notice='Verify AI-generated or AI-derived values before sharing. The export may omit this warning.';
const width=Number(process.argv[2]||320),digest=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{let browser;try{
 browser=await chromium.launch({headless:true,executablePath:chromeBin,args:['--disable-gpu','--disable-background-networking']});
 async function run(source,changed,artifacts){
 let server,ctx;try{
 server=spawn('python3',['-B','-c','from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler;s=ThreadingHTTPServer(("127.0.0.1",0),SimpleHTTPRequestHandler);print(s.server_port,flush=True);s.serve_forever()'],{cwd:source,stdio:['ignore','pipe','ignore']});
 const port=await new Promise((yes,no)=>{server.stdout.once('data',x=>yes(+x.toString()));server.once('exit',no)}),base='http://127.0.0.1:'+port;
 ctx=await browser.newContext({viewport:{width,height:width===320?720:900},acceptDownloads:true,reducedMotion:'reduce'});
 const p=await ctx.newPage(),requests=[],errors=[];p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(String(e)));
 await ctx.addInitScript(()=>{const D=Date,fixed=Date.UTC(2027,0,1,0,0,0);window.Date=class extends D{constructor(...a){super(...(a.length?a:[fixed]))}static now(){return fixed}};let seed=11;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);window.voiceCalls=0;if(navigator.mediaDevices)Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:()=>{voiceCalls++;throw Error('no actual mic')},configurable:true})});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/status')return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(u.pathname);return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring);
 const c=id=>p.locator('#'+id),bundle=()=>p.evaluate(()=>JSON.stringify({state,deck:serializeDeckProject(),history:[undoStack,redoStack]})),warning=async(id,yes)=>A.equal((await c(id).innerText()).includes(notice),Boolean(changed&&yes),id);
 const fixture=await p.evaluate(()=>{
 const base={...structuredClone(initial),title:'Synthetic export',projectName:'Synthetic export',type:'bar',motion:'none',headers:['Region','Revenue','Blank'],rows:[['A',12,null],['B',0,null]],source:'Unverified AI-generated data',sourceNote:'Verify values before use.',sourceLinks:[],sourceRows:[],sourceRetrievedAt:'',overlays:[],markers:[],readout:null,infographic:null};
 const chart={id:'chart',kind:'chart',title:'Chart',chartType:'bar',chartSeries:[1],x:32,y:32,width:750,height:400,chartOptions:{fullFrame:true}},text={id:'text',kind:'text',body:'Decorative only',x:32,y:32,width:750,height:100};
 const info=(blocks,extra={})=>({...base,...extra,infographic:InfographicStudio.normalize({format:'landscape',blocks})});
 const verified={source:'User-provided data',sourceNote:'Unused AI-derived data caption',sourceLinks:[]},independent={headers:['Region','Revenue'],rows:[['A',13],['B',0]],source:'AI-derived data',sourceNote:'Synthetic private note',sourceLinks:[]};
 const cases=[
  ['shared',info([chart]),true],
  ['independent',info([{...chart,localTable:independent}],verified),true],
  ['ordinary',base,false],
  ['verified',info([chart],verified),false],
  ['datafree',info([text]),false],
  ['live numeric text',info([{...text,body:'Revenue {{=SUM([Revenue])}}'}]),true],
  ['live zero text',info([{...text,body:'Net {{=SUM([Revenue])|2}}'}],{rows:[['A',10,null],['B',-10,null]]}),true],
  ['live signed text',info([{...text,body:'Net {{=SUM([Revenue])}}'}],{rows:[['A',-12,null],['B',0,null]]}),true],
  ['live independent text',info([{...text,body:'Net {{=SUM([Revenue])}}',localTable:independent}],verified),true],
  ['live verified text',info([{...text,body:'Revenue {{=SUM([Revenue])}}'}],verified),false],
  ['text title placeholder',info([{...text,body:'{{title}}'}]),false],
  ['literal numeric text',info([{...text,body:'Revenue 12 (illustrative)'}]),false],
  ['constant formula',info([{...text,body:'{{=1+2}}'}]),false],
  ['invalid formula',info([{...text,body:'{{=SUM([Unknown])}}'}]),false],
  ['unclosed formula',info([{...text,body:'{{=SUM([Revenue])'}]),false],
  ['invalid precision',info([{...text,body:'{{=SUM([Revenue])|9}}'}]),false],
  ['null formula',info([{...text,body:'{{=SUM([Blank])}}'}]),false],
  ['empty source formula',info([{...text,body:'{{=SUM([Revenue])}}'}],{rows:[]}),false],
  ['imported',info([{...chart,localTable:{...independent,source:'Imported data'}}]),false],
  ['no visible numeric marks',info([{...chart,chartSeries:[2]}]),false],
  ['blank table',info([{...chart,localTable:{...independent,rows:[['A',null]]}}],verified),false]
 ];
 if(typeof infographicExportNeedsVerification==='function')for(const [name,project,want] of cases)if(infographicExportNeedsVerification(project)!==want)throw Error('pure '+name);
 return cases;
 });
 async function open(project){await p.evaluate(project=>openDeckProject(project),project);await c('export').click();await c('exports').waitFor({state:'visible'});}
 async function close(){await p.evaluate(()=>$('exports').close());await p.waitForFunction(()=>!$('exports').open&&$('exportPreviewGraphic').childElementCount===0)}
 async function realDownload(format){const item=p.waitForEvent('download');await c('exports').locator('[data-export="'+format+'"]').click();const d=await item;return Buffer.from(await fs.readFile(await d.path()))}
 const hashes={};
 for(const [name,project,want] of fixture){await open(project);const before=await bundle();await warning('deckExportHint',want);await warning('exportPreviewCaption',want);
 A.match(await c('exportPreviewCaption').innerText(),/Current slide preview/);A.doesNotMatch(await c('deckExportHint').innerText(),/Synthetic private note|Unused AI-derived data caption/);
 if(name==='shared'||name==='independent'||name==='live numeric text'){
 await c('transparentExport').check();await warning('exportPreviewCaption',want);A.match(await c('exportPreviewCaption').innerText(),/Transparent preview/);await c('transparentExport').uncheck();
 if(artifacts){for(const format of ['svg','png','pptx','pdf']){if(!(await c('exports').isVisible())){await c('export').click();await c('exports').waitFor({state:'visible'})}const data=await realDownload(format);hashes[name+':'+format]=digest(data);if(await c('exports').isVisible()&&(format==='pptx'||format==='pdf'))await p.waitForFunction(()=>!deckExportBusy);}}
 }
 A.equal(await bundle(),before);if(await c('exports').isVisible())await close();console.log('PASS',changed?'candidate':'baseline',width,name);
 }
 // Independent panel warning on full deck, not verified-only selected scope or preview.
 
 // Set exact deck via existing production project importer rather than synthetic selection state.
 await p.evaluate(([a,b])=>{openDeckProject(a);addProjectSlides([b]);},[fixture[3][1],fixture[1][1]]);
 // Implementation-specific addSlide restores active; ensure two slide project data is exact before selection.
 const entries=await p.evaluate(()=>deckExportProjects().map(x=>x.source));
 if(entries.length===2){await c('export').click();await warning('deckExportHint',true);await c('deckExportSelected').check();const inputs=c('deckExportSlideList').locator('input');await inputs.nth(0).check();await warning('deckExportHint',false);await warning('exportPreviewCaption',true);await inputs.nth(1).check();await warning('deckExportHint',true);await inputs.nth(1).uncheck();await warning('deckExportHint',false);await close();await c('export').click();await warning('deckExportHint',true);await warning('exportPreviewCaption',true);await close()}
 else throw Error('two-slide selection fixture not established');
 A.deepEqual(requests,[]);A.deepEqual(errors,[]);A.equal(await p.evaluate(()=>voiceCalls),0);return hashes;
 }finally{await ctx?.close();if(server&&server.exitCode===null){const done=new Promise(ok=>server.once('exit',ok));server.kill();await done}}
 }
 const target=await run(root,true,true);console.log('candidate artifact hashes',JSON.stringify(target));if(baseline){const old=await run(baseline,false,true);console.log('baseline artifact hashes',JSON.stringify(old));A.deepEqual(target,old)}console.log('PASS source disclosure preview scope, state, actual artifact parity',width);
 }finally{await browser?.close()}})().catch(e=>{console.error(e);process.exitCode=1});
