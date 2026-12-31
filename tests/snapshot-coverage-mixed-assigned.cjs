'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./two-source-test-dom.cjs');
const Pivot=require('../long-data-pivot.js'),Wide=require('../wide-report.js'),X=require('../vendor/xlsx.full.min.js'),W=require('../xlsx-formula-review.js'),C=require('../xlsx-calculated-chart.js'),M=require('../snapshot-coverage-mixed.js'),S=require('../snapshot-coverage.js'),K=require('../snapshot-coverage-calculated.js');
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
const scope=[0,1,2,3,4,5,6],run=(deck,cs=cards(),a=assign(),s=scope,cur=now)=>M.reviewAssignedSources(deck,s,cs,a,cur);
let pass=0;
function check(r,status){assert.equal(r.status,'review-only',JSON.stringify(r));assert.deepEqual(r.rows.map(x=>x.status),status);assert.equal(r.verified,status.filter(x=>x==='verified').length);assert.equal(r.canApply,false);assert(!/PRIVATE_UNUSED|PrivateNotes|private.xlsx|B2-C2|"sourceB"|"sourceC"|0\.75|-4\.75/.test(JSON.stringify(r)));pass++}
function hold(r){assert.equal(r.status,'held',JSON.stringify(r));assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);pass++}

(async()=>{
 const native=fs.readFileSync(path.join(__dirname,'fixtures/excel-formula-minimal.xlsx'));
 const g=await oldProject(),w=(await pair()).projects[0],x=await project(file(native,'never-show.xlsx')),sheetjs=await project(file(xlsx,'never-show.xlsx'));
 const ordinary={...clone(initial),title:'Ordinary',queryAudit:null},hidden={...clone(initial),skipPresentation:true,title:'Private hidden'};
 const deck=[ordinary,g,w,x,sheetjs,clone(g),clone(w),clone(x),hidden].map(wrap),before=JSON.stringify(deck);
 const cardNative=()=>xf(native,'never-show.xlsx'),cardSet=()=>[cf('G',oldCsv,'2026 Q1','USD millions'),cf('W',wideCsv,'2026Q1','USD',1000000),cardNative()];
 const scoped=[1,2,3],assigned=scoped.map((index,i)=>({index,cardId:['G','W','X'][i]}));
 function exact(r,states){check(r,states);assert.equal(r.kind,'localMixedAssignedSnapshotCoverage');assert(!/never-show|FRESH_PRIVATE_NAME/.test(JSON.stringify(r)));}
 const a=await run(deck,cardSet(),assigned,scoped);exact(a,['verified','verified','verified']);assert.deepEqual(a.rows.map(r=>r.index),scoped);assert.deepEqual(a.rows.map(r=>r.slide),[2,3,4]);assert.equal(a.cards.every(c=>c.eligible===1&&c.status==='reviewed'),true);assert.deepEqual(a.scope,{included:3,excludedVisible:5,excludedHidden:1});assert.equal(a.rows[0].scale,'not-recorded');assert.equal(a.rows[1].scale,'match');assert.equal(a.rows[2].name,'not-recorded');assert.deepEqual(a.rows[2].coverage,{resultRows:3,zeroRows:0,nonzeroRows:3});assert(!/0\.05|-3\.75|B2-C2|never-show/.test(JSON.stringify(a)));assert(M.isCurrent(a)&&!M.isCurrent(clone(a)));
 const old=await M.review(deck,scoped,cardSet(),assigned,now);assert.equal(old.kind,'localMixedSnapshotCoverage');assert(old.rows.every(x=>x.status==='held-source-scope'));assert(!M.isCurrent(a));
 await assert.rejects(S.review(deck,[1],file(oldCsv),'2026 Q1',now));const legacy=await K.review(deck,[3],file(native,'never-show.xlsx'),cardNative().declaration,now);assert.equal(legacy.status,'held');
 const singleCsv=await S.reviewAssignedSlot(deck,1,file(oldCsv,'report.csv'),'2026 Q1',now);assert.equal(singleCsv.kind,'localGroupedAssignedSlotCoverage');assert.equal(singleCsv.rows[0].index,1);assert.equal(singleCsv.rows[0].status,'verified');assert.equal(singleCsv.intended.name,'selected-not-shown');assert(S.isCurrent(singleCsv));
 const singleX=await K.reviewAssignedSlot(deck,3,file(native,'never-show.xlsx'),cardNative().declaration,now);assert.equal(singleX.kind,'localCalculatedAssignedSlotCoverage');assert.equal(singleX.rows[0].status,'verified');assert.equal(singleX.rows[0].index,3);assert(K.isCurrent(singleX));assert(!K.isCurrent(clone(singleX)));
 const jointScope=[1,5,2,3,7],jointAssign=[{index:1,cardId:'G'},{index:5,cardId:'G'},{index:2,cardId:'W'},{index:3,cardId:'X'},{index:7,cardId:'X'}];exact(await run(deck,cardSet(),jointAssign,jointScope),Array(5).fill('verified'));
 const sheetCs=[cf('G',oldCsv,'2026 Q1','USD millions'),xf(xlsx,'never-show.xlsx')];exact(await run(deck,sheetCs,[{index:1,cardId:'G'},{index:4,cardId:'X'}],[1,4]),['verified','verified']);
 let cs=cardSet();cs[0].file=file(oldCsv,'FRESH_PRIVATE_NAME.csv');cs[2].file=file(native,'never-show.xlsx');exact(await run(deck,cs,assigned,scoped),['source-name-mismatch','verified','verified']);
 cs=cardSet();cs[0].file=file(oldCsv.replace('100','101'));cs[1].declaration.scale=1000;cs[2].declaration.period='FY2028';exact(await run(deck,cs,assigned,scoped),['different-source-bytes','basis-mismatch','period-mismatch']);
 cs=cardSet();cs[1].declaration.scale=null;exact(await run(deck,cs,assigned,scoped),['verified','basis-required','verified']);
 cs=cardSet();cs[2].file=file(sameD,'never-show.xlsx');exact(await run(deck,cs,assigned,scoped),['verified','verified','different-source-bytes']);
 cs=cardSet();cs[2].declaration.sourceC='Wrong';exact(await run(deck,cs,assigned,scoped),['verified','verified','source-reconstruction-held']);
 const forged=clone(deck);forged[3].project.rows[0][1]=999;exact(await run(forged,cardSet(),assigned,scoped),['verified','verified','source-reconstruction-held']);
 const ambiguous=clone(deck);ambiguous[1].project.queryAudit.calculatedWorksheet={};exact(await run(ambiguous,cardSet(),assigned,scoped),['unsupported','verified','verified']);
 const unsupported=clone(deck);unsupported[2].project.comparisonAnnotation={};exact(await run(unsupported,cardSet(),assigned,scoped),['verified','unsupported','verified']);
 cs=cardSet();cs[0].file=file(new ArrayBuffer(3),'report.csv');exact(await run(deck,cs,assigned,scoped),['source-review-held','verified','verified']);
 exact(await run(deck,[cardNative(),cf('W',wideCsv,'2026Q1','USD',1000000)],[{index:1,cardId:'X'},{index:2,cardId:'W'},{index:3,cardId:null}],scoped),['wrong-profile','verified','unassigned']);
 const empty=[{index:0,cardId:'G'},{index:3,cardId:'X'}];const e=await run(deck,[cf('G',oldCsv,'2026 Q1','USD millions'),cardNative()],empty,[0,3]);exact(e,['no-evidence','verified']);assert.equal(e.cards[0].eligible,0);assert.equal(e.cards[0].status,'held-scope');
 for(const [cc,aa,ss,cur] of [[cardSet(),assigned.slice(1),scoped,now],[cardSet(),[{index:1,cardId:'G'},{index:2,cardId:'W'},{index:3,cardId:'X'}],[1,2,8],now],[cardSet(),assigned,[1,1,3],now],[cardSet(),assigned,[1,2,3],()=>false],[cardSet(),assigned,scoped,async()=>true]])hold(await run(deck,cc,aa,ss,cur));
 hold(await run(deck,[cardNative()],[{index:3,cardId:'X'}],[3],now));
 const aliased=deck.slice();aliased[5]=aliased[1];hold(await run(aliased,cardSet(),assigned,scoped));
 cs=cardSet();let pending=run(deck,cs,assigned,scoped);cs[0].file=file(oldCsv);hold(await pending);
 cs=cardSet();pending=run(deck,cs,assigned,scoped);cs[2].declaration.period='FY2028';hold(await pending);
 const changed=clone(assigned);pending=run(deck,cardSet(),changed,scoped);changed[1].cardId='G';hold(await pending);
 const altered=clone(deck);pending=run(altered,cardSet(),assigned,scoped);altered[8].project.title='Edited sibling';hold(await pending);
 let live=true;const result=await run(deck,cardSet(),assigned,scoped,()=>live);assert(M.isCurrent(result));live=false;assert(!M.isCurrent(result));
 const p=run(deck,cardSet(),assigned,scoped),q=run(deck,cardSet(),assigned,scoped);hold(await p);exact(await q,['verified','verified','verified']);
 await assert.rejects(S.reviewAssignedSlot(deck,[1],file(oldCsv),'2026 Q1',now));await assert.rejects(S.reviewAssignedSlot(deck,8,file(oldCsv),'2026 Q1',now));hold(await K.reviewAssignedSlot(deck,8,file(native,'never-show.xlsx'),cardNative().declaration,now));
 assert.equal(JSON.stringify(deck),before);assert(!Object.isFrozen(g));assert(Object.isFrozen(a.rows[0].coverage));
 console.log('PASS opt-in genuine single-slot mixed source coverage '+pass+' outcomes including native General+SheetJS, unchanged standalone/mounted min2, no padded scope or new names');
})().catch(e=>{console.error(e);process.exitCode=1});
