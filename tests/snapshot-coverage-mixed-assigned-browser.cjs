'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
require('./two-source-test-dom.cjs');
const Pivot=require('../long-data-pivot.js'),Wide=require('../wide-report.js'),X=require('../vendor/xlsx.full.min.js'),W=require('../xlsx-formula-review.js'),C=require('../xlsx-calculated-chart.js'),M=require('../snapshot-coverage-mixed.js');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),ui=fs.readFileSync(path.join(__dirname,'../long-data-pivot-ui.js'),'utf8'),initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))(),clone=structuredClone;
const file=(raw,name='report.csv')=>new File([raw],name),now=()=>true;
const projectBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const oldCsv='Month,Scenario,Revenue\nJan,Actual,100\nJan,Actual,20\nJan,Plan,110\nFeb,Actual,0\nFeb,Plan,\nMar,Actual,-5';
const map=(overrides={})=>({categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD millions',period:'2026 Q1',rowGrain:'One additive transaction',additiveRowsConfirmed:true,chartType:'bar',...overrides});
async function oldProject(){
 const f=file(oldCsv),c=await Pivot.inspect(f),m=map(),r=await Pivot.preview(f,c,m),d=await Pivot.confirm(f,c,m,r,{approved:true,current:now});
 const project=projectBuilder(d,initial,{projectName:'Management Report'},p=>Array.isArray(p.rows)&&p.rows.length===3);
 project.background='#181820';project.color='#2468cc';project.seriesColors={0:'#2468cc',1:'#cb7124'};project.pointColors={'1:0':'#ff1493'};project.chartFont='serif';project.grid=false;project.legendPosition='bottom';
 return project;
}

const wideBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const wideCsv='\ufeffOrders,Quarter,Revenue,PrivateNotes\r\n-2,2024-Q4,0.125,"PRIVATE_UNUSED\r\nMULTILINE"\r\n0,2025-Q1,0.00,PRIVATE_UNUSED\r\n,2025-Q2,-0.05,PRIVATE_UNUSED\r\n';
const plan={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic monthly report',period:'2026Q1',confirmed:true};
async function pair(f=file(wideCsv)){const c=await Wide.inspect(f),r=await Wide.preview(f,c,plan),d=await Wide.confirm(f,c,plan,r,{wholeApproved:true,approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),current:()=>true});return {r,d,projects:d.drafts.map(x=>wideBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic'},()=>true))}}
const headers=['Month','Revenue','Cost','Profit'];
function synthetic(rows){const wb=X.utils.book_new(),ws=X.utils.aoa_to_sheet([headers,...rows]);rows.forEach((_,i)=>{const n=i+2;ws['D'+n].f='B'+n+'-C'+n});X.utils.book_append_sheet(wb,ws,'Monthly');return Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx',compression:true}))}
const xlsx=synthetic([['Jan',0,0,0],['Feb',1.25,.5,.75],['Mar',-4.5,.25,-4.75]]),sameD=synthetic([['Jan',2,2,0],['Feb',1.5,.75,.75],['Mar',-4,.75,-4.75]]);
async function project(f,period='FY2027',unit='USD',scale=1){
 const ins=await W.inspectReview(f),raw=JSON.stringify({selection:ins.selection,headers,fields:headers.slice(1).map(column=>({column,unit,scale,period})),rowCount:3,operation:'subtract'}),d=await C.projectReview(f,raw);
 return {...clone(initial),...clone(d.projection),type:'bar',motion:'none'};
}

const root=path.resolve(__dirname,'..');
const packet=(name,raw)=>({name,mimeType:name.endsWith('.xlsx')?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv',buffer:Buffer.from(raw)});
const book=fs.readFileSync(path.join(__dirname,'fixtures/excel-formula-minimal.xlsx'));
(async()=>{let browser,server;try{
 const grouped=await oldProject(),wide=(await pair()).projects[0],calculated=await project(file(book,'undisclosed.xlsx'));
 const ordinary={...clone(initial),title:'Ordinary',queryAudit:null},hidden={...clone(initial),skipPresentation:true,title:'Unselected synthetic'};
 const deck=[ordinary,grouped,wide,calculated,clone(grouped),clone(calculated),hidden].map(p=>({name:p.title,hidden:p.skipPresentation===true,project:p}));
 server=spawn('python3',['-B','-c','import sys;from pathlib import Path;from scripts import serve;s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});const port=await new Promise((res,rej)=>{server.stdout.once('data',x=>res(Number(x.toString().trim())));server.once('exit',rej)});
 const base='http://127.0.0.1:'+port;browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});const p=await browser.newPage(),errors=[],network=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(u.origin===base&&u.pathname==='/api/status'&&!u.search&&!u.hash&&q.method()==='GET'&&q.postData()===null)return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){network.push(q.url());return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof ChartformMixedSnapshotCoverage?.reviewAssignedSources==='function');
 const out=await p.evaluate(async({deck,oldCsv,wideCsv,book})=>{
 const M=ChartformMixedSnapshotCoverage,file=(bytes,name)=>new File([bytes],name),group=()=>({id:'G',kind:'csv',file:file(oldCsv,'report.csv'),declaration:{period:'2026 Q1',unit:'USD millions',scale:null,confirmed:true}}),wide=()=>({id:'W',kind:'csv',file:file(wideCsv,'report.csv'),declaration:{period:'2026Q1',unit:'USD',scale:1000000,confirmed:true}}),calc=()=>({id:'X',kind:'calculated',file:file(Uint8Array.from(book),'undisclosed.xlsx'),declaration:{sourceB:'Revenue',sourceC:'Cost',period:'FY2027',unit:'USD',scale:1,confirmed:true}}),cards=()=>[group(),wide(),calc()],scope=[1,2,3],assign=scope.map((index,i)=>({index,cardId:['G','W','X'][i]})),yes=()=>true,eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ok=(v,m)=>{if(!v)throw Error(m)},run=(cs=cards(),aa=assign,ss=scope,owner=yes)=>M.reviewAssignedSources(deck,ss,cs,aa,owner);
 const snap=JSON.stringify(deck),workspace=JSON.stringify({state,deck:serializeSlideDeck(),version:explicitSortStateVersion,undo:undoStack,redo:redoStack,projectBytes:workspaceStorage().getItem('chartform-project'),recoveryBytes:sessionStorage.getItem('chartform-working-session')});
 let r=await run();ok(r.kind==='localMixedAssignedSnapshotCoverage'&&r.status==='review-only'&&r.verified===3&&r.canApply===false&&eq(r.rows.map(x=>x.index),scope)&&r.cards.every(x=>x.eligible===1&&x.status==='reviewed')&&M.isCurrent(r)&&!M.isCurrent(structuredClone(r)),JSON.stringify(r));ok(r.rows[0].scale==='not-recorded'&&r.rows[1].scale==='match'&&r.rows[2].name==='not-recorded'&&r.rows[2].coverage.resultRows===3&&!/undisclosed|PRIVATE_UNUSED|PrivateNotes|B2-C2|0\.05|-3\.75/.test(JSON.stringify(r)),'scope leaks');
 let legacy=await M.review(deck,scope,cards(),assign,yes);ok(legacy.verified===0&&legacy.rows.every(x=>x.status==='held-source-scope')&&!M.isCurrent(r),'legacy board widened');
 r=await run(cards(),[{index:1,cardId:'G'},{index:4,cardId:'G'},{index:2,cardId:'W'},{index:3,cardId:'X'},{index:5,cardId:'X'}],[1,4,2,3,5]);ok(r.verified===5&&eq(r.rows.map(x=>x.index),[1,4,2,3,5]),'mixed multi and single scope');
 const wrong=cards();wrong[0].file=file(oldCsv.replace('100','101'),'FRESH_NOT_SHOWN.csv');wrong[1].declaration.scale=1000;wrong[2].declaration.period='FY2028';r=await run(wrong);ok(eq(r.rows.map(x=>x.status),['different-source-bytes','basis-mismatch','period-mismatch'])&&!JSON.stringify(r).includes('FRESH_NOT_SHOWN'),'status mismatch/new name');
 let pending=run();deck[6].project.title='Synthetic edit';let held=await pending;ok(held.status==='held','stale outside sibling not held');deck[6].project.title='Unselected synthetic';
 const a=run(),b=run();ok((await a).status==='held'&&(await b).verified===3,'old review survived');
 ok(JSON.stringify(deck)===snap&&JSON.stringify({state,deck:serializeSlideDeck(),version:explicitSortStateVersion,undo:undoStack,redo:redoStack,projectBytes:workspaceStorage().getItem('chartform-project'),recoveryBytes:sessionStorage.getItem('chartform-working-session')})===workspace,'unexpected mutation');
 return {single:['grouped','wide','native calculated'],mixed:5,held:'stale/old generation',noLeak:true};
 },{deck,oldCsv,wideCsv,book:[...book]});
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('PASS actual browser pure mixed single-assignment source proof',JSON.stringify(out));
 }finally{await browser?.close();if(server&&server.exitCode===null){const end=new Promise(r=>server.once('exit',r));server.kill();await end}}})().catch(e=>{console.error(e);process.exitCode=1});
