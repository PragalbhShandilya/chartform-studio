'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),Wide=require('../wide-report.js'),Refresh=require('../wide-report-refresh.js');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const projectBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const oldCsv='Orders,Quarter,Revenue,PrivateNotes\n-2,2024-Q4,100,PRIVATE_A\n0,2025-Q1,0,PRIVATE_B\n,2025-Q2,-5,PRIVATE_C';
const nextCsv='Revenue,PrivateNotes,Orders,Quarter\n120,PRIVATE_NEW_A,-2,2024-Q4\n0,PRIVATE_NEW_B,0,2025-Q1\n-5,PRIVATE_NEW_C,,2025-Q2';
const clearCsv=nextCsv.replace('0,PRIVATE_NEW_B,0,2025-Q1','0,PRIVATE_NEW_B,,2025-Q1');
const file=(text=oldCsv,name='report.csv')=>new File([text],name,{type:'text/csv'}),sha=text=>createHash('sha256').update(text).digest('hex');
function plan({fresh=false,period=fresh?'FY2027':'FY2026',type='line'}={}){
 return {category:{index:fresh?3:1,header:'Quarter'},metrics:[{index:fresh?0:2,header:'Revenue',chartType:type,measure:'Revenue',unit:'USD',scale:1000000,cadence:type==='line'?'quarter':null,confirmed:true},{index:fresh?2:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic report',period,confirmed:true};
}
const policies=(clear=false)=>[1,4].map((index,i)=>({index,oldPeriod:'FY2026',missingObserved:clear&&i===1?'clear':'hold',fixedOrderConfirmed:true,freshBasisConfirmed:true}));
async function original({type='line',source=file()}={}){
 const c=await Wide.inspect(source),p=plan({type}),r=await Wide.preview(source,c,p),d=await Wide.confirm(source,c,p,r,{approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),wholeApproved:true,current:()=>true});
 return d.drafts.map((x,i)=>({index:[1,4][i],project:{...projectBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic'},()=>true),background:'#123456',seriesColors:{0:'#aabbcc'}}}));
}
async function prepare(targets,source=file(nextCsv),p=plan({fresh:true}),o=policies()){
 const c=await Refresh.inspect(source),r=await Refresh.preview(targets,source,c,p,o);return {targets,source,c,p,o,r}
}
const opts=(x,current=()=>true)=>({approved:true,targetApprovals:x.r.targets.map(t=>({index:t.index,approved:true,clearApproved:!!t.summary.missingObserved})),current});
const confirm=(x,o=opts(x))=>Refresh.confirm(x.targets,x.source,x.c,x.p,x.o,x.r,o);
const take=(x,d,o)=>Refresh.take(x.targets,x.source,x.c,x.p,x.o,d,o.current);
let positive=0,held=0;async function reject(fn,reason){await assert.rejects(fn,reason);held++}
(async()=>{
 const targets=await original(),before=JSON.stringify(targets),refs=targets.map(t=>[t.project,t.project.rows,t.project.queryAudit,t.project.seriesColors]);
 const x=await prepare(targets),r=x.r;assert.equal(r.status,'changed');assert.equal(r.canApply,false);assert.equal(r.beforeSource.sha256,sha(oldCsv));assert.equal(r.afterSource.sha256,sha(nextCsv));
 assert.deepEqual(r.targets.map(t=>[t.index,t.status,t.summary]),[[1,'values-changed',{valuesChanged:1,missingObserved:0}],[4,'provenance-only',{valuesChanged:0,missingObserved:0}]]);
 assert.deepEqual(r.targets[0].patch.rows,[['2024-Q4',120],['2025-Q1',0],['2025-Q2',-5]]);assert.deepEqual(r.targets[1].patch.rows,[['2024-Q4',-2],['2025-Q1',0],['2025-Q2',null]]);
 assert.deepEqual(r.targets.map(t=>[t.afterMapping.category.columnOrdinal,t.afterMapping.metric.columnOrdinal]),[[4,1],[4,3]]);assert.equal(r.targets[0].patch.subtitle,'FY2027');
 assert.doesNotMatch(JSON.stringify(r),/PRIVATE_|PrivateNotes/);assert(!Object.isFrozen(targets[0].project.queryAudit));assert.equal(JSON.stringify(targets),before);assert.ok(Object.isFrozen(r.targets[0].patch.rows));
 const approval=opts(x),d=await confirm(x,approval);assert.equal(d.kind,'confirmedWideCsvRefreshDraft');assert.equal(d.canApply,false);assert.equal(take(x,d,approval),d);assert.equal(JSON.stringify(targets),before);
 for(const [i,t] of targets.entries()){assert.deepEqual([t.project,t.project.rows,t.project.queryAudit,t.project.seriesColors],refs[i]);const merged={...t.project,...structuredClone(d.targets[i].patch)};assert.equal(merged.seriesColors,refs[i][3]);assert.equal(merged.title,t.project.title);assert.equal(merged.type,t.project.type);assert.equal(Wide.verifyRetainedMetric(merged).source.sha256,sha(nextCsv))}
 assert.throws(()=>take(x,d,approval),/one-use/);held++;await reject(()=>confirm(x),/approve/);positive++;
 const noop=await prepare(targets,file(oldCsv),plan(),policies());assert.equal(noop.r.status,'no-op');assert.deepEqual(noop.r.targets.map(t=>t.status),['no-op','no-op']);await reject(()=>confirm(noop),/approve/);positive++;
 const renamed=await prepare(targets,file(oldCsv,'renamed.csv'),plan(),policies());assert.deepEqual(renamed.r.targets.map(t=>t.status),['provenance-only','provenance-only']);await confirm(renamed);positive++;
 const period=await prepare(targets,file(oldCsv),plan({period:'FY2027'}),policies());assert.deepEqual(period.r.targets.map(t=>t.status),['provenance-only','provenance-only']);positive++;
 await reject(()=>prepare(targets,file(clearCsv)),/explicit clear-to-null/);
 const c=await prepare(targets,file(clearCsv),plan({fresh:true}),policies(true));assert.deepEqual(c.r.targets[1].summary,{valuesChanged:1,missingObserved:1});assert.equal(c.r.targets[1].patch.rows[1][1],null);const denied=opts(c);denied.targetApprovals[1].clearApproved=false;await reject(()=>confirm(c,denied),/approve/);await confirm(c);positive++;
 await reject(()=>prepare(targets,file(nextCsv.replace('120,PRIVATE_NEW_A',' ,PRIVATE_NEW_A'))),/numeric|number|exact finite/);
 await reject(()=>prepare(targets,file(nextCsv.replace('120,PRIVATE_NEW_A',',PRIVATE_NEW_A'))),/Line requires complete/);
 const rows=nextCsv.split('\n');await reject(()=>prepare(targets,file([rows[0],...rows.slice(1).reverse()].join('\n'))),/Line requires|row order/);
 const rectangular=await original({type:'bar'});await reject(()=>prepare(rectangular,file([rows[0],...rows.slice(1).reverse()].join('\n')),plan({fresh:true,type:'bar'})),/row order/);
 await reject(()=>prepare(rectangular,file(nextCsv.replace('2025-Q2','2025-Q3')),plan({fresh:true,type:'bar'})),/cohort/);
 await reject(()=>prepare(rectangular,file(nextCsv.replace('2025-Q2','2025-Q1')),plan({fresh:true,type:'bar'})),/ambiguous/);
 for(const mutate of [t=>t[1].project.queryAudit.wideReport.source.sha256='a'.repeat(64),t=>t[1].project.queryAudit.wideReport.source.name='other.csv',t=>t[1].index=t[0].index,t=>t[1].project=t[0].project,t=>t[1].project.rows[0][1]=null,t=>t[1].project.locked=true,t=>t[0].project.queryAudit.wideReport.coverage.recordOrdinals.reverse()]){
  const t=structuredClone(targets);mutate(t);await reject(()=>prepare(t));
 }
 for(const mut of [p=>p.snapshot='Other',p=>p.category.header='Other',p=>p.metrics[0].unit='EUR',p=>p.metrics[0].scale=1,p=>p.metrics[0].header='Orders',p=>p.metrics[0].index=2,p=>p.metrics[0].chartType='horizontal',p=>p.metrics[0].cadence='month',p=>p.confirmed=false]){
  const p=plan({fresh:true});mut(p);await reject(()=>prepare(targets,file(nextCsv),p));
 }
 for(const mutate of [p=>p[0].oldPeriod='wrong',p=>p[0].freshBasisConfirmed=false,p=>p[0].fixedOrderConfirmed=false,p=>p[0].missingObserved='keep',p=>p[1].index=1]){
  const p=policies();mutate(p);await reject(()=>prepare(targets,file(nextCsv),plan({fresh:true}),p));
 }
 for(const mutation of [x=>x.targets[0].project.rows[0][1]=999,x=>x.targets[1].project.seriesColors[0]='#000000',x=>x.targets[1].project.rows[0]=x.targets[1].project.rows[0].slice(),x=>x.p.period='Changed',x=>x.o[1].missingObserved='clear']){
  const y=await prepare(structuredClone(targets));await reject(()=>confirm(y,opts(y,()=>{mutation(y);return true})),/changed/);
 }
 const y=await prepare(structuredClone(targets));for(const bad of [opts(y,async()=>true),opts(y,()=>Promise.resolve(true)),opts(y,()=>false),{...opts(y),approved:false},{...opts(y),targetApprovals:opts(y).targetApprovals.reverse()}]){const z=await prepare(structuredClone(targets));await reject(()=>confirm(z,bad));}
 const y2=await prepare(structuredClone(targets)),opt=opts(y2),draft=await confirm(y2,opt);opt.approved=false;assert.throws(()=>take(y2,draft,opt),/one-use/);held++;
 const race=await prepare(structuredClone(targets)),raceResult=await Promise.allSettled([confirm(race),confirm(race)]);assert.equal(raceResult.filter(v=>v.status==='fulfilled').length,1);assert.equal(raceResult.filter(v=>v.status==='rejected').length,1);held++;positive++;
 const old=await prepare(structuredClone(targets));await prepare(old.targets);await reject(()=>confirm(old),/approve/);
 if(process.argv[2]){
  const packet=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));assert.equal(packet.fixtures.length,16);
  for(const f of packet.fixtures){
   const pair=packet.prior.map((project,i)=>({index:[1,4][i],project:structuredClone(project)})),source=file(f.source.raw,f.source.name);assert.equal(sha(f.source.raw),f.source.sha256);
   const catalog=await Refresh.inspect(source),prior=pair.map(t=>t.project.queryAudit.wideReport.mapping);
   const plan={category:{index:catalog.headers.indexOf(prior[0].category.header),header:prior[0].category.header},metrics:prior.map((m,i)=>({index:catalog.headers.indexOf(m.metric.header),header:m.metric.header,chartType:pair[i].project.type,measure:m.metric.measure,unit:m.metric.unit,scale:m.metric.scale,cadence:m.cadence,confirmed:true})),snapshot:prior[0].snapshot,period:f.source.period,confirmed:true};
   const policies=pair.map((t,i)=>({index:t.index,oldPeriod:prior[i].period,missingObserved:f.explicitClears.includes(prior[i].metric.header)?'clear':'hold',fixedOrderConfirmed:true,freshBasisConfirmed:true}));
   if(f.prospectiveExpected==='hold'){await assert.rejects(()=>Refresh.preview(pair,source,catalog,plan,policies));continue}
   const r=await Refresh.preview(pair,source,catalog,plan,policies);assert.deepEqual(r.targets.map(t=>t.status),f.prospectiveExpected,f.id);
   for(const [i,t] of r.targets.entries()){assert.deepEqual(t.patch.rows,f.actualIndependentProjections[i].rows,f.id);assert.deepEqual(t.afterCoverage,f.actualIndependentProjections[i].coverage);assert.deepEqual(t.afterMapping,f.actualIndependentProjections[i].mapping)}
   if(r.status==='changed'){const state={targets:pair,source,c:catalog,p:plan,o:policies,r},approval=opts(state),draft=await confirm(state,approval);assert.equal(take(state,draft,approval),draft);}
  }
  const alt=packet.prior.map((p,i)=>({index:[1,4][i],project:structuredClone(i?packet.additionalHolds[0].project:p)})),f=packet.fixtures[0],source=file(f.source.raw,f.source.name),catalog=await Refresh.inspect(source);
  const prior=packet.prior.map(p=>p.queryAudit.wideReport.mapping),fresh={category:{index:3,header:'Region'},metrics:prior.map((m,i)=>({index:[0,2][i],header:m.metric.header,chartType:packet.prior[i].type,measure:m.metric.measure,unit:m.metric.unit,scale:m.metric.scale,cadence:m.cadence,confirmed:true})),snapshot:prior[0].snapshot,period:f.source.period,confirmed:true};
  const policy=[1,4].map(index=>({index,oldPeriod:'FY2025',missingObserved:'hold',fixedOrderConfirmed:true,freshBasisConfirmed:true}));
  await assert.rejects(()=>Refresh.preview(alt,source,catalog,fresh,policy),/same source/);
  const pair=packet.prior.map((p,i)=>({index:[1,4][i],project:structuredClone(p)})),stale=structuredClone(fresh);stale.category.index=1;stale.metrics[0].index=2;stale.metrics[1].index=0;await assert.rejects(()=>Refresh.preview(pair,source,catalog,stale,policy));
  const different=structuredClone(fresh);different.metrics[0].scale=1;await assert.rejects(()=>Refresh.preview(pair,source,catalog,different,policy));
  await assert.rejects(()=>Refresh.preview(pair,file(f.source.raw,f.source.name),catalog,fresh,policy));
  console.log('PASS 16 independently prepared recurring fixtures and 4 additional scope holds.');
 }
 assert.equal(JSON.stringify(targets),before);console.log('PASS recurring wide report '+positive+' positive / '+held+' held; two exact independent metric projections, fixed raw cohort/order, signed/zero/null, explicit clear, no-op/provenance, exact one-use confirmation and no edits.');
})().catch(e=>{console.error(e);process.exitCode=1});
