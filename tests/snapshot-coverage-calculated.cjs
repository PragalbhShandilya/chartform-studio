'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
require('./two-source-test-dom.cjs');
const X=require('../vendor/xlsx.full.min.js'),W=require('../xlsx-formula-review.js'),C=require('../xlsx-calculated-chart.js'),S=require('../snapshot-coverage-calculated.js');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))(),clone=structuredClone,now=()=>true;
const headers=['Month','Revenue','Cost','Profit'];
function synthetic(rows){const wb=X.utils.book_new(),ws=X.utils.aoa_to_sheet([headers,...rows]);rows.forEach((_,i)=>{const n=i+2;ws['D'+n].f='B'+n+'-C'+n});X.utils.book_append_sheet(wb,ws,'Monthly');return Buffer.from(X.write(wb,{type:'buffer',bookType:'xlsx',compression:true}))}
const raw=synthetic([['Jan',0,0,0],['Feb',1.25,.5,.75],['Mar',-4.5,.25,-4.75]]),sameD=synthetic([['Jan',2,2,0],['Feb',1.5,.75,.75],['Mar',-4,.75,-4.75]]);
const file=(bytes=raw,name='private-source.xlsx')=>new File([bytes],name),decl=(o={})=>({sourceB:'Revenue',sourceC:'Cost',period:'FY2027',unit:'USD',scale:1,confirmed:true,...o});
async function project(f,period='FY2027',unit='USD',scale=1){
 const ins=await W.inspectReview(f),raw=JSON.stringify({selection:ins.selection,headers,fields:headers.slice(1).map(column=>({column,unit,scale,period})),rowCount:3,operation:'subtract'}),d=await C.projectReview(f,raw);
 return {...clone(initial),...clone(d.projection),type:'bar',motion:'none'};
}
const wrap=p=>({name:p.title,hidden:p.skipPresentation===true,project:p}),run=(slides,scope=[0,1],f=file(),d=decl(),cur=now)=>S.review(slides,scope,f,d,cur),count={reviewed:0,held:0};
function held(r){assert.equal(r.status,'held');assert.deepEqual(Object.keys(r).sort(),['canApply','reason','status']);count.held++}
function check(r,statuses){assert.equal(r.status,'review-only',JSON.stringify(r));assert.equal(r.canApply,false);assert.deepEqual(r.rows.map(a=>a.status),statuses);assert.equal(r.verified,statuses.filter(x=>x==='verified').length);assert(!/Revenue|Cost|private-source|renamed|B2-C2|precedents|PRIVATE_UNSELECTED|0\.75|-4\.75/.test(JSON.stringify(r)));assert(r.rows.every(x=>x.name==='not-recorded'));count.reviewed++}
(async()=>{
 const f=file(),a=await project(f),b={...clone(a),color:'#ffaabb'},c=await project(f,'FY2026'),d=await project(f,'FY2027','EUR',1000),e=await project(file(sameD)),hidden={...clone(a),skipPresentation:true},outside={...clone(initial),title:'PRIVATE_UNSELECTED',queryAudit:null,rows:[['PRIVATE_UNSELECTED',12345]]};
 const deck=[wrap(a),wrap(b),wrap(c),wrap(d),wrap(e),wrap(hidden),wrap(outside)],snap=JSON.stringify(deck);
 const r=await run(deck,[0,1,2,3,4],f);check(r,['verified','verified','period-mismatch','basis-mismatch','different-source-bytes']);assert.deepEqual(r.scope,{included:5,excludedVisible:1,excludedHidden:1});
 assert.deepEqual(r.rows[0].coverage,{resultRows:3,zeroRows:1,nonzeroRows:2});assert.equal(r.rows[2].recomputation,'matches');assert.equal(r.rows[2].period,'different');assert.equal(r.rows[3].unit,'different');assert.equal(r.rows[3].scale,'different');assert.equal(r.rows[4].audit,'metadata-only');assert.equal(r.rows[4].coverage,null);assert.equal(r.rows[4].recomputation,'not-reviewed');
 assert.equal(JSON.stringify(deck),snap);assert(S.isCurrent(r));assert(!S.isCurrent(clone(r)));assert(Object.isFrozen(r.rows[0].coverage));assert(!Object.isFrozen(a.rows));assert.equal(r.intended.sha256,crypto.createHash('sha256').update(raw).digest('hex'));
 check(await run(deck,[0,1],file(raw,'renamed.xlsx')),['verified','verified']);assert(!S.isCurrent(r));
 check(await run(deck,[0,1],file(sameD)),['different-source-bytes','different-source-bytes']);
 check(await run(deck,[0,1],f,decl({period:'FY2028',unit:'GBP',scale:1000})),['period-mismatch','period-mismatch']);
 const forged=clone(a);forged.rows[1][1]=99;check(await run([wrap(forged),wrap(b)]),['source-reconstruction-held','verified']);
 const wrongMeta=clone(a);wrongMeta.queryAudit.calculatedWorksheet.sourceBytes++;check(await run([wrap(wrongMeta),wrap(b)]),['source-reconstruction-held','verified']);
 for(const mut of [
  p=>p.queryAudit.calculatedWorksheet.profile='minimal',p=>p.queryAudit.calculatedWorksheet.operation='sum',p=>p.queryAudit.calculatedWorksheet.sheetId='wrong',p=>p.rows.reverse(),p=>p.title='Renamed chart',p=>p.hiddenLegends=['Profit'],p=>p.motion='build'
 ]){const t=clone(a);mut(t);check(await run([wrap(t),wrap(b)]),['source-reconstruction-held','verified'])}
 for(const mut of [p=>p.queryAudit.calculatedWorksheet.lastResultCell='D2',p=>p.queryAudit.calculatedWorksheet.sourceSHA256='missing',p=>p.queryAudit.calculatedWorksheet.extra='wrong',p=>p.queryAudit=null]){const t=clone(a);mut(t);check(await run([wrap(t),wrap(b)]),['inconsistent-record','verified'])}
 check(await run([wrap({...clone(a),queryAudit:{wideReport:{}},source:'Reviewed local wide CSV snapshot'}),wrap(b)]),['unsupported','verified']);
 check(await run([wrap({...clone(outside),title:'Manual chart'}),wrap(b)]),['no-evidence','verified']);check(await run(deck,[0,1],f,decl({sourceB:'Wrong declaration'})),['source-reconstruction-held','source-reconstruction-held']);
 for(const selection of [[0],[0,0],[0,5],[0,7],[0,1,2,3,4,6]])held(await run(deck,selection,f));
 held(await run([wrap(a),wrap(a)],[0,1],f));held(await run(deck,[0,1],null));held(await run(deck,[0,1],f,decl({confirmed:false})));held(await run(deck,[0,1],f,decl({period:'wrong'})));held(await run(deck,[0,1],f,decl(),async()=>true));held(await run(deck,[0,1],f,decl(),()=>false));
 const fake=file();Object.defineProperty(fake,'arrayBuffer',{value:()=>Promise.resolve(new ArrayBuffer(1))});held(await run(deck,[0,1],fake));
 const selected=[0,1],pending=run(deck,selected,f);selected.reverse();held(await pending);
 const dd=decl(),pending2=run(deck,[0,1],f,dd);dd.period='FY2028';held(await pending2);
 const pending3=run(deck,[0,1],f);outside.title='Changed';held(await pending3);
 const valid=await run(deck,[0,1],f);assert(S.isCurrent(valid));outside.rows=clone(outside.rows);assert(!S.isCurrent(valid));
 const r1=run(deck,[0,1],f),r2=run(deck,[0,1],f);held(await r1);check(await r2,['verified','verified']);
 const p1=await run(deck,[0,1],f);held(await run(deck,[0,0],f));assert(!S.isCurrent(p1));
 const nativeDir=process.env.CALCULATED_NATIVE_FIXTURES;
 if(nativeDir){
  const n=file(fs.readFileSync(path.join(nativeDir,'subtract-old.xlsx'))),old=await project(n),n2=clone(old);
  const variants=['same_D_new_bytes','wrong_cache','missing_cache','row_reordered','multiply'];
  for(const v of variants){
   const ff=file(fs.readFileSync(path.join(nativeDir,v+'.xlsx')));
   if(v==='same_D_new_bytes'){check(await run([wrap(old),wrap(n2)],[0,1],ff),['different-source-bytes','different-source-bytes']);continue}
   const forged=clone(old),ins=await W.inspectReview(ff);forged.queryAudit.calculatedWorksheet.sourceSHA256=ins.selection.sourceSHA256;forged.queryAudit.calculatedWorksheet.sourceBytes=ff.size;
   check(await run([wrap(forged),wrap(n2)],[0,1],ff),['source-reconstruction-held','different-source-bytes']);
  }
  check(await run([wrap(old),wrap(n2)],[0,1],n),['verified','verified']);assert.deepEqual((await run([wrap(old),wrap(n2)],[0,1],n)).rows[0].coverage,{resultRows:3,zeroRows:1,nonzeroRows:2});
 }
 console.log('PASS calculated report coverage',count,'native fixtures='+!!nativeDir);
})().catch(e=>{console.error(e);process.exitCode=1});
