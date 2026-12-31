'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const Pivot=require('../long-data-pivot.js'),Refresh=require('../long-data-pivot-refresh.js'),Batch=require('../long-data-pivot-batch.js');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const projectBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const oldCsv='Month,Scenario,Revenue,Orders\nJan,Actual,100,2\nJan,Actual,20,3\nJan,Plan,110,6\nFeb,Actual,0,0\nFeb,Plan,,\nMar,Actual,5,1';
const nextCsv='Orders,Scenario,Month,Revenue\n,Plan,Feb,0\n1,Actual,Mar,15\n6,Plan,Jan,110\n0,Actual,Feb,0\n3,Actual,Jan,40\n2,Actual,Jan,90';
const file=(csv,name='report.csv')=>new File([csv],name,{type:'text/csv'});
const hash=csv=>createHash('sha256').update(csv).digest('hex');
const basis=(metricHeader,metricIndex,overrides={})=>({categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex,metricHeader,unit:metricHeader==='Revenue'?'USD millions':'Orders',period:'2026 Q1',rowGrain:'One additive transaction',additiveRowsConfirmed:true,chartType:'bar',...overrides});
const maps=(next=true,overrides={})=>['Revenue','Orders'].map((m,i)=>basis(m,next?[3,0][i]:[2,3][i],{...(next?{categoryIndex:2,seriesIndex:1,period:'2026 Q2'}:{}),...overrides}));
const policy=(period='2026 Q2',missingObserved='hold')=>({oldPeriod:'2026 Q1',newChartPeriod:period,missingObserved,fixedCohortConfirmed:true,freshDeclarationsConfirmed:true,unchangedTitleConfirmed:true});
const plan=(targets,m=maps(),policies=[policy(),policy()])=>targets.map((t,i)=>({index:t.index,mapping:m[i],policy:policies[i]}));
const approvals=(review,current=()=>true)=>({approved:true,targetApprovals:review.targets.map(t=>({index:t.index,approved:true,clearApproved:!!t.review.summary.missingObserved})),current});
async function create(csv=oldCsv,name='report.csv',mappings=maps(false)){
 const f=file(csv,name),catalog=await Pivot.inspect(f);
 const p=[];for(const m of mappings){const r=await Pivot.preview(f,catalog,m),d=await Pivot.confirm(f,catalog,m,r,{approved:true,current:()=>true});p.push(projectBuilder(d,initial,{projectName:'Management report'},()=>true))}
 p[0].color='#245abc';p[0].seriesColors={0:'#245abc',1:'#bc5724'};p[1].color='#117744';p[1].seriesColors={0:'#117744',1:'#aa5522'};
 return p.map((project,i)=>({index:[0,2][i],project}))
}
function graph(value){const entries=new Map();function visit(v){if(!v||typeof v!=='object'||entries.has(v))return;const d=Object.getOwnPropertyDescriptors(v);entries.set(v,{proto:Object.getPrototypeOf(v),d});for(const x of Object.values(d))visit(x.value)}visit(value);return ()=>{for(const [v,w] of entries){assert.equal(Object.getPrototypeOf(v),w.proto);assert.deepEqual(Object.getOwnPropertyDescriptors(v),w.d)}}}
async function prep(targets=undefined,source=file(nextCsv),plans=undefined){targets??=await create();plans??=plan(targets);const catalog=await Batch.inspect(source);const review=await Batch.preview(targets,source,catalog,plans);return {targets,source,catalog,plans,review}}
const conf=(t,options=approvals(t.review))=>Batch.confirm(t.targets,t.source,t.catalog,t.plans,t.review,options);
const take=(t,d,o)=>Batch.take(t.targets,t.source,t.catalog,t.plans,d,o.current);
let held=0,positive=0;
async function rejects(fn,reason){await assert.rejects(fn,reason);held++}
function refused(fn,reason){assert.throws(fn,reason);held++}
(async()=>{
 const targets=await create(),saved=structuredClone(targets),intact=graph(targets),p=await prep(targets),r=p.review;
 assert.equal(r.status,'changed');assert.equal(r.canApply,false);assert.deepEqual(r.targets.map(x=>[x.index,x.review.status]),[[0,'values-changed'],[2,'provenance-only']]);
 assert.deepEqual(r.targets[0].review.rows,[['Jan',130,110],['Feb',0,0],['Mar',15,null]]);
 assert.deepEqual(r.targets[1].review.rows,[['Jan',5,6],['Feb',0,null],['Mar',1,null]]);
 assert.equal(r.beforeSource.sha256,hash(oldCsv));assert.equal(r.afterSource.sha256,hash(nextCsv));
 assert.deepEqual(r.targets[0].review.diff.map(d=>d.after.recordOrdinals),r.targets[1].review.diff.map(d=>d.after.recordOrdinals));
 assert(Object.isFrozen(r)&&Object.isFrozen(r.targets[1].review.patch));intact();assert.deepEqual(targets,saved);
 const op=approvals(r),d=await conf(p,op);assert.deepEqual(d.targets.map(x=>x.index),[0,2]);
 for(let i=0;i<2;i++){assert.deepEqual(Object.keys(d.targets[i].patch),['rows','queryAudit','subtitle','sourceNote']);const next={...targets[i].project,...structuredClone(d.targets[i].patch)};assert.equal(next.seriesColors,targets[i].project.seriesColors);assert.equal(Refresh.verifyProject(next).source.sha256,hash(nextCsv));}
 assert.equal(take(p,d,op),d);refused(()=>take(p,d,op),/one-use/);await rejects(()=>conf(p,op),/review/i);intact();positive++;
 const no=await prep(targets,file(oldCsv),plan(targets,maps(false),[policy('2026 Q1'),policy('2026 Q1')]));
 assert.equal(no.review.status,'no-op');await rejects(()=>conf(no),/review/i);positive++;
 const missing=file(nextCsv.replace('0,Actual,Feb,0','0,Actual,Feb,'));
 await rejects(()=>prep(targets,missing),/previously observed/i);
 const clear=await prep(targets,missing,plan(targets,maps(),[policy('2026 Q2','clear'),policy()]));
 assert.equal(clear.review.targets[0].review.summary.missingObserved,1);assert.equal(clear.review.targets[1].review.summary.missingObserved,0);
 const missingApproval=approvals(clear.review);missingApproval.targetApprovals[0].clearApproved=false;await rejects(()=>conf(clear,missingApproval),/approve/i);
 const clearApproval=approvals(clear.review),cleared=await conf(clear,clearApproval);assert.deepEqual(cleared.targets[0].patch.rows[1],['Feb',null,0]);take(clear,cleared,clearApproval);intact();positive++;
 const absentCsv=nextCsv.replace('1,Actual,Mar,15','0,Plan,Mar,');
 await rejects(()=>prep(targets,file(absentCsv),plan(targets,maps(),[policy('2026 Q2','clear'),policy()])),/previously observed/i);
 const absent=await prep(targets,file(absentCsv),plan(targets,maps(),[policy('2026 Q2','clear'),policy('2026 Q2','clear')]));
 assert.deepEqual(absent.review.targets.map(x=>x.review.summary.missingObserved),[1,1]);const absentApproval=approvals(absent.review),ad=await conf(absent,absentApproval);take(absent,ad,absentApproval);positive++;
 for(const mutate of [
  t=>t[1].index=t[0].index,t=>t[1].project=t[0].project,t=>t[1].project.queryAudit.longPivot.source.name='different.csv',
  t=>t[1].project.queryAudit.longPivot.source.sha256='a'.repeat(64),t=>t[1].project.queryAudit.longPivot.mapping.period='2025',
  t=>t[1].project.skipPresentation=true,t=>t[1].project.locked=true,t=>t[1].project.valueMax='4'
 ]){const t=await create();mutate(t);await rejects(()=>prep(t),/./)}
 for(const mutate of [
  p=>p[1].index=1,p=>p[1].mapping.metricIndex=p[0].mapping.metricIndex,p=>p[1].mapping.metricHeader='Revenue',p=>p[1].mapping.categoryIndex=1,
  p=>p[1].mapping.period='2026 Q3',p=>p[1].policy.newChartPeriod='2026 Q3',p=>p[1].mapping.unit='USD',p=>p[1].mapping.rowGrain='Other',
  p=>p[1].policy.freshDeclarationsConfirmed=false,p=>p[1].policy.unchangedTitleConfirmed=false
 ]){const t=await create(),plans=plan(t);mutate(plans);await rejects(()=>prep(t,file(nextCsv),plans),/./)}
 for(const csv of [nextCsv.replace('15','-15'),nextCsv.replace('1,Actual,Mar','-1,Actual,Mar'),nextCsv.replace('Mar','Apr').replace('Mar','Apr'),nextCsv.replace('Jan,110','Jan,not numeric')]){
  await rejects(()=>prep(targets,file(csv)),/./)
 }
 // The prior source is consistency evidence only. Independently inconsistent
 // retained grouping identities must hold even when each audit is internally valid.
 const ordinalMismatch=await create(),cells=ordinalMismatch[1].project.queryAudit.longPivot.coverage.cells;
 cells[0].recordOrdinals=[2,4];cells[1].recordOrdinals=[3];Refresh.verifyProject(ordinalMismatch[1].project);
 await rejects(()=>prep(ordinalMismatch),/same prior local source/i);
 const mixed=await create(),alternative=await create(oldCsv.replace('Jan,Actual,100,2','Jan,Actual,100,4'));
 mixed[1].project=alternative[1].project;mixed[1].project.queryAudit.longPivot.source.sha256=mixed[0].project.queryAudit.longPivot.source.sha256;
 await rejects(()=>prep(mixed,file(oldCsv),plan(mixed,maps(false),[policy('2026 Q1'),policy('2026 Q1')])),/one target is unchanged/i);
 // Independent synthetic quarter fixture: both measures genuinely change,
 // with a duplicated additive pair, plus a nonzero observed amount clearing.
 const gb='Quarter,Series,Revenue,Orders\nQ1,Actual,100,10\nQ1,Plan,90,9\nQ2,Actual,0,0\nQ2,Plan,80,8\nQ3,Actual,70,7';
 const gn='Quarter,Series,Revenue,Orders\nQ1,Actual,110,11\nQ1,Plan,90,9\nQ1,Plan,10,1\nQ2,Actual,0,0\nQ2,Plan,80,8\nQ3,Actual,70,7';
 const gm=maps(false,{categoryHeader:'Quarter',seriesHeader:'Series'}),gt=await create(gb,'report.csv',gm);
 const gp=await prep(gt,file(gn),plan(gt,maps(false,{categoryHeader:'Quarter',seriesHeader:'Series',period:'2026 Q2'})));
 assert.deepEqual(gp.review.targets.map(x=>x.review.status),['values-changed','values-changed']);
 assert.deepEqual(gp.review.targets.map(x=>x.review.rows),[[['Q1',110,100],['Q2',0,80],['Q3',70,null]],[['Q1',11,10],['Q2',0,8],['Q3',7,null]]]);
 assert.deepEqual(gp.review.targets.map(x=>x.review.diff[1].after.recordOrdinals),[[3,4],[3,4]]);
 const ga=approvals(gp.review);take(gp,await conf(gp,ga),ga);positive++;
 const gc='Orders,Series,Quarter,Revenue\n7,Actual,Q3,70\n8,Plan,Q2,\n0,Actual,Q2,0\n9,Plan,Q1,90\n10,Actual,Q1,100';
 const cp=await prep(gt,file(gc),plan(gt,maps(true,{categoryHeader:'Quarter',seriesHeader:'Series'}),[policy('2026 Q2','clear'),policy()]));
 assert.deepEqual(cp.review.targets.map(x=>x.review.status),['values-changed','provenance-only']);
 assert.deepEqual(cp.review.targets[0].review.rows,[['Q1',100,90],['Q2',0,null],['Q3',70,null]]);
 assert.deepEqual(cp.review.targets.map(x=>x.review.summary.missingObserved),[1,0]);
 const ca=approvals(cp.review);take(cp,await conf(cp,ca),ca);positive++;
 // Any new or removed labels, even with source record counts unchanged, hold.
 const q=await prep();const forged=structuredClone(await conf(q));refused(()=>take(q,forged,approvals(q.review)),/one-use/);
 const stale=await prep();const a=approvals(stale.review),good=await conf(stale,a);stale.targets[1].project.title='Later title';refused(()=>take(stale,good,a),/one-use/);
 const changed=await prep();const co=approvals(changed.review);co.targetApprovals[1].approved=false;await rejects(()=>conf(changed,co),/approve/i);
 const first=await prep();let checks=0;const withdrawn=approvals(first.review,()=>{checks++;return checks<8});await rejects(()=>conf(first,withdrawn),/changed|approval/i);await rejects(()=>conf(first),/review/i);
 const late=await prep();const options=approvals(late.review,()=>{late.targets[1].project.title='Changed sibling';return true});await rejects(()=>conf(late,options),/changed/i);
 const during=await create(),np=plan(during),f=file(nextCsv),catalog=await Batch.inspect(f);const promise=Batch.preview(during,f,catalog,np);during[1].project.title='Changed during preview';await rejects(()=>promise,/changed/i);
 assert.deepEqual(targets,saved);intact();
 console.log('Grouped batch pure review PASS',positive,'positive batches and',held,'held/refused; distinct metric, values/provenance, zero/blank, common source and one-use confirmation.')
})().catch(e=>{console.error(e);process.exitCode=1});
