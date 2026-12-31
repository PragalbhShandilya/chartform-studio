'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
require('./two-source-test-dom.cjs');
const X=require('../vendor/xlsx.full.min.js'),W=require('../xlsx-formula-review.js'),C=require('../xlsx-calculated-chart.js'),S=require('../executive-summary-calculated.js');
const app=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))(),clone=structuredClone,now=()=>true;
const headers=['Month','Revenue','Cost','Profit'],labels=['Jan','Feb','Mar'];
function synthetic(op,rows){const wb=X.utils.book_new(),ws=X.utils.aoa_to_sheet([headers,...rows]);rows.forEach((_,i)=>{const n=i+2;ws['D'+n].f=op==='sum'?'SUM(B'+n+':C'+n+')':'B'+n+(op==='subtract'?'-':'+')+'C'+n});X.utils.book_append_sheet(wb,ws,'Monthly');return new File([X.write(wb,{type:'buffer',bookType:'xlsx',compression:true})],'synthetic.xlsx')}
async function context(file,op='subtract',unit='USD',scale=1,period='FY2027'){
 const ins=await W.inspectReview(file),raw=JSON.stringify({selection:ins.selection,headers,fields:headers.slice(1).map(column=>({column,unit,scale,period})),rowCount:3,operation:op}),p=clone((await C.projectReview(file,raw)).projection);
 const project={...clone(initial),...p,type:'bar',motion:'none'},slides=[{name:'S1',hidden:false,project},{name:'S2',hidden:false,project:{...clone(initial),type:'line'}}],a=p.queryAudit.calculatedWorksheet;
 const basis={measure:a.metricHeader,unit:a.unit,scale:a.scale,period:a.period,profile:a.profile,sheet:a.sheet,operation:a.operation,sourceSHA256:a.sourceSHA256,sourceBytes:a.sourceBytes},fact=(mode,...rows)=>({slideIndex:0,mode,series:{columnIndex:1,header:a.metricHeader},points:rows.map(i=>({rowIndex:i,category:labels[i],cell:'D'+(i+2)})),basis:clone(basis),confirmed:true});
 return {slides,project,file,raw,fact};
}
const held=async(slides,fact,file,raw,current=now)=>{const d=await S.review(slides,fact,file,raw,current);assert.equal(d.status,'held');assert.deepEqual(Object.keys(d).sort(),['canApply','reason','status']);assert.equal(d.canApply,false)};
const value=async(c,mode,rows,n,d=1)=>{const f=c.fact(mode,...rows),snap=JSON.stringify(c.slides),r=await S.review(c.slides,f,c.file,c.raw,now);assert.equal(r.status,'read-only-draft',JSON.stringify(r));assert.deepEqual(r.result.exact,{numerator:String(n),denominator:String(d)});assert.equal(r.canApply,false);assert.equal(JSON.stringify(c.slides),snap);assert(S.isCurrent(r));assert(!/Revenue|Cost|B2-C2|precedents|synthetic.xlsx/.test(JSON.stringify(r)));return r};
(async()=>{
 const c=await context(synthetic('subtract',[['Jan',0,0,0],['Feb',1.25,.5,.75],['Mar',-4.5,.25,-4.75]]));const {slides,project,file,raw,fact}=c;
 await value(c,'reported-value',[0],0);await value(c,'reported-value',[2],-19,4);await value(c,'absolute-change',[1,2],-11,2);await value(c,'absolute-change',[2,1],11,2);await value(c,'absolute-change',[0,1],3,4);
 const add=await context(synthetic('add',[['Jan',9,-9,0],['Feb',-4.25,.5,-3.75],['Mar',.5,.25,.75]]),'add');await value(add,'absolute-change',[1,2],9,2);
 const sum=await context(synthetic('sum',[['Jan',3.25,-.25,3],['Feb',-1.5,1.5,0],['Mar',-3.5,.25,-3.25]]),'sum','EUR',1000);assert((await value(sum,'reported-value',[2],-13,4)).text.includes('1,000'));
 let count=0;async function reject(change){const f=fact('reported-value',0),ss=clone(slides);const args={slides:ss,fact:f,file,raw,current:now};change(args);await held(args.slides,args.fact,args.file,args.raw,args.current);count++}
 for(const fn of [
  a=>a.file=null,a=>a.file=synthetic('subtract',[['Jan',2,2,0],['Feb',2,.5,1.5],['Mar',-4.5,.25,-4.75]]),
  a=>a.slides[0].project.rows[0][1]=1,a=>a.slides[0].project.queryAudit.calculatedWorksheet.sourceBytes++,a=>a.slides[0].project.queryAudit.calculatedWorksheet.sourceSHA256='0'.repeat(64),
  a=>a.slides[0].project.queryAudit.calculatedWorksheet.lastResultCell='D2',a=>a.slides[0].project.queryAudit.calculatedWorksheet.extra='invented',a=>a.slides[0].project.rows.reverse(),
  a=>a.fact.basis.unit='EUR',a=>a.fact.basis.scale=1000,a=>a.fact.basis.period='FY2026',a=>a.fact.basis.operation='add',a=>a.fact.basis.sourceSHA256='0'.repeat(64),
  a=>a.fact.points[0].cell='D3',a=>a.fact.points[0].category='Feb',a=>a.fact.points[0].rowIndex=5,a=>a.fact.series.columnIndex=2,
  a=>{a.fact.mode='absolute-change';a.fact.points.push(clone(a.fact.points[0]))},a=>a.fact.mode='relative-change',a=>a.fact.confirmed=false,
  a=>{a.slides[0].hidden=true;a.slides[0].project.skipPresentation=true},a=>a.slides.reverse(),a=>a.slides[0].project.hiddenLegends=['Profit'],a=>a.current=()=>false,
  a=>a.raw='{}',a=>{a.slides[0].project.rows[0][1]=999;a.slides[0].project.queryAudit.calculatedWorksheet.sourceSHA256=crypto.createHash('sha256').update('fabrication').digest('hex');a.fact.basis.sourceSHA256=a.slides[0].project.queryAudit.calculatedWorksheet.sourceSHA256}
 ])await reject(fn);
 const pending=S.review(slides,fact('reported-value',0),file,raw,now);slides[1].project.title='Late change';assert.equal((await pending).status,'held');count++;
 const r=await value(c,'reported-value',[0],0);slides[1].project.title='Another change';assert(!S.isCurrent(r));count++;
 await held(slides,fact('reported-value',0),null,raw);assert(!S.isCurrent(r));count++;
 await assert.rejects(()=>context(synthetic('subtract',[['Jan',-1e100,0,-1e100],['Feb',1e100,0,1e100],['Mar',0,0,0]])));count++;
 const conflicting=synthetic('add',[['Jan',0.1,0.2,0.3],['Feb',0,0,0],['Mar',0,0,0]]);await assert.rejects(()=>context(conflicting,'add'));count++;
 const nativeDir=process.env.CALCULATED_NATIVE_FIXTURES;
 if(nativeDir){for(const [op,mode,rows,n,d] of [['add','reported-value',[1],-15,4],['subtract','absolute-change',[1,2],-11,2],['sum','absolute-change',[0,2],-25,4]]){const f=new File([fs.readFileSync(path.join(nativeDir,op+'-fresh.xlsx'))],'safe-native.xlsx');await value(await context(f,op),mode,rows,n,d)}
 for(const name of ['missing_cache','wrong_cache','row_reordered','multiply']){const native=await context(new File([fs.readFileSync(path.join(nativeDir,'subtract-fresh.xlsx'))],'fresh.xlsx'));await held(native.slides,native.fact('reported-value',0),new File([fs.readFileSync(path.join(nativeDir,name+'.xlsx'))],'bad.xlsx'),native.raw);count++}}
 console.log('PASS calculated summary local exact 7 positive; '+count+' holds and scope invalidation; independent native profile '+(nativeDir?'3 additional facts':'not selected'));
})().catch(e=>{console.error(e);process.exitCode=1});
