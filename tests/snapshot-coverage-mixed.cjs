'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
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

const wrap=p=>({name:p.title,hidden:p.skipPresentation===true,project:p});
const cf=(id,raw,period,unit,scale=null,name='report.csv')=>({id,kind:'csv',file:file(raw,name),declaration:{period,unit,scale,confirmed:true}});
const xf=(raw=xlsx,name='private.xlsx',d={})=>({id:'X',kind:'calculated',file:file(raw,name),declaration:{sourceB:'Revenue',sourceC:'Cost',period:'FY2027',unit:'USD',scale:1,confirmed:true,...d}});
const cards=()=>[cf('G',oldCsv,'2026 Q1','USD millions'),cf('W',wideCsv,'2026Q1','USD',1000000),xf()];
const assign=(ids=['G','G','W','W','X','X',null])=>ids.map((cardId,index)=>({index,cardId}));
const scope=[0,1,2,3,4,5,6],run=(deck,cs=cards(),a=assign(),s=scope,cur=now)=>M.review(deck,s,cs,a,cur);
let pass=0;
function check(r,status){assert.equal(r.status,'review-only',JSON.stringify(r));assert.deepEqual(r.rows.map(x=>x.status),status);assert.equal(r.verified,status.filter(x=>x==='verified').length);assert.equal(r.canApply,false);assert(!/PRIVATE_UNUSED|PrivateNotes|private.xlsx|B2-C2|"sourceB"|"sourceC"|0\.75|-4\.75/.test(JSON.stringify(r)));pass++}
function hold(r){assert.equal(r.status,'held',JSON.stringify(r));assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);pass++}
(async()=>{
 const g=await oldProject(),w=(await pair()).projects[0],x=await project(file(xlsx,'private.xlsx')),ordinary={...clone(initial),title:'Ordinary chart',queryAudit:null},hidden={...clone(initial),skipPresentation:true,title:'Private hidden'};
 const deck=[g,clone(g),w,clone(w),x,clone(x),ordinary,hidden].map(wrap),before=JSON.stringify(deck);
 const good=['verified','verified','verified','verified','verified','verified','unassigned'];
 check(await run(deck,[],assign(Array(7).fill(null))),Array(7).fill('unassigned'));
 const r=await run(deck);check(r,good);assert.equal(r.rows[0].scale,'not-recorded');assert.equal(r.rows[2].scale,'match');assert.equal(r.rows[4].name,'not-recorded');assert.deepEqual(r.scope,{included:7,excludedVisible:0,excludedHidden:1});assert.equal(M.isCurrent(r),true);assert.equal(M.isCurrent(clone(r)),false);assert(!Object.isFrozen(g));assert(Object.isFrozen(r.rows[0].coverage));
 let cs=cards();cs[0].file=file(oldCsv,'renamed.csv');cs[2].file=file(xlsx,'renamed.xlsx');check(await run(deck,cs),['source-name-mismatch','source-name-mismatch',...good.slice(2)]);assert(!M.isCurrent(r));
 cs=cards();cs[0].file=file(new ArrayBuffer(3),'report.csv');check(await run(deck,cs),['source-review-held','source-review-held',...good.slice(2)]);
 cs=cards();cs[0].file=file(oldCsv.replace('100','101'),'report.csv');cs[2].file=file(sameD,'private.xlsx');check(await run(deck,cs),['different-source-bytes','different-source-bytes','verified','verified','different-source-bytes','different-source-bytes','unassigned']);
 cs=cards();cs[1].declaration.scale=1000;cs[2].declaration.period='FY2028';check(await run(deck,cs),['verified','verified','basis-mismatch','basis-mismatch','period-mismatch','period-mismatch','unassigned']);
 cs=cards();cs[0].declaration.unit='EUR';check(await run(deck,cs),['basis-mismatch','basis-mismatch',...good.slice(2)]);
 cs=cards();cs[1].declaration.scale=null;check(await run(deck,cs),['verified','verified','basis-required','basis-required','verified','verified','unassigned']);
 check(await run(deck,cards(),assign(['G','G','W','W','X',null,'X'])),['verified','verified','verified','verified','held-source-scope','unassigned','no-evidence']);
 check(await run(deck,cards(),assign(['G','X','W','W','X','X','G'])),['held-source-scope','wrong-profile','verified','verified','verified','verified','no-evidence']);
 const forged=clone(deck);forged[4].project.rows[1][1]=987;check(await run(forged),['verified','verified','verified','verified','source-reconstruction-held','verified','unassigned']);
 const ambiguous=clone(deck);ambiguous[0].project.queryAudit.calculatedWorksheet={};check(await run(ambiguous),['unsupported','held-source-scope',...good.slice(2)]);
 for(const a of [assign().slice(1),assign().map((v,i)=>i===2?{index:1,cardId:'W'}:v),assign().map((v,i)=>i===2?{index:2,cardId:'bad'}:v)])hold(await run(deck,cards(),a));
 hold(await run(deck,cards(),assign(),[0,1,2,3,4,5,7]));hold(await run(deck,cards(),assign(),[0,1,2,3,4,5,5]));
 const alias=deck.slice();alias[1]=alias[0];hold(await run(alias));
 cs=cards();cs[1].file=cs[0].file;hold(await run(deck,cs));
 hold(await run(deck,cards(),assign(),scope,async()=>true));hold(await run(deck,cards(),assign(),scope,()=>false));
 cs=cards();let pending=run(deck,cs);cs[1].file=file(wideCsv);hold(await pending);
 cs=cards();pending=run(deck,cs);cs[2].declaration.period='FY2028';hold(await pending);
 const a=assign();pending=run(deck,cards(),a);a[0].cardId='W';hold(await pending);
 const tmp=clone(deck);pending=run(tmp);tmp[7].project.title='edited';hold(await pending);
 const first=run(deck),second=run(deck);hold(await first);check(await second,good);
 let active=true;const live=await run(deck,cards(),assign(),scope,()=>active);assert(M.isCurrent(live));active=false;assert(!M.isCurrent(live));
 const rr=await run(deck);assert(M.isCurrent(rr));deck[7].project.rows=clone(deck[7].project.rows);assert(!M.isCurrent(rr));assert.equal(JSON.stringify(deck),before);
 console.log('PASS mixed genuine-slot coverage '+pass+' independent outcome checks');
})().catch(e=>{console.error(e);process.exitCode=1});
