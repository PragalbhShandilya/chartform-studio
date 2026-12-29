'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),Pivot=require('../long-data-pivot.js'),Refresh=require('../long-data-pivot-refresh.js');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
// Execute the actual previous producer's project builder, with its genuine
// initial style object. The refresh consumes that exact audit schema.
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,' )).trim().replace(/;$/,''))();
const projectBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const oldCsv='Month,Scenario,Revenue\nJan,Actual,100\nJan,Actual,20\nJan,Plan,110\nFeb,Actual,0\nFeb,Plan,\nMar,Actual,-5';
const newCsv='Revenue,Scenario,Month\n5,Plan,Mar\n0,Plan,Feb\n110,Plan,Jan\n130,Actual,Jan\n0,Actual,Feb';
const file=(csv,name='report.csv')=>new File([csv],name,{type:'text/csv'}),hash=csv=>createHash('sha256').update(csv).digest('hex');
const map=(overrides={})=>({categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD millions',period:'2026 Q1',rowGrain:'One additive transaction',additiveRowsConfirmed:true,chartType:'bar',...overrides});
const nextMap=(overrides={})=>map({categoryIndex:2,seriesIndex:1,metricIndex:0,period:'2026 Q2',...overrides});
const policy=(overrides={})=>({oldPeriod:'2026 Q1',newChartPeriod:'2026 Q2',missingObserved:'clear',fixedCohortConfirmed:true,freshDeclarationsConfirmed:true,unchangedTitleConfirmed:true,...overrides});
const options=(overrides={})=>({approved:true,current:()=>true,...overrides});
let positives=0,helds=0;
async function held(fn,re){await assert.rejects(fn,re);helds++;}
async function oldProject(){
 const f=file(oldCsv),c=await Pivot.inspect(f),m=map(),r=await Pivot.preview(f,c,m),d=await Pivot.confirm(f,c,m,r,options());
 const project=projectBuilder(d,initial,{projectName:'Management Report'},p=>Array.isArray(p.rows)&&p.rows.length===3);
 project.background='#181820';project.color='#2468cc';project.seriesColors={0:'#2468cc',1:'#cb7124'};project.pointColors={'1:0':'#ff1493'};project.chartFont='serif';project.grid=false;project.legendPosition='bottom';
 return project;
}
async function prepare(project,source=file(newCsv,'new.csv'),mapping=nextMap(),p=policy()){
 const catalog=await Refresh.inspect(source),review=await Refresh.preview(project,source,catalog,mapping,p);return {project,file:source,catalog,mapping,policy:p,review};
}
const confirm=(x,opt=options())=>Refresh.confirm(x.project,x.file,x.catalog,x.mapping,x.policy,x.review,opt);
(async()=>{
 const old=await oldProject(),original=structuredClone(old),oldRows=old.rows,oldAudit=old.queryAudit,oldColors=old.seriesColors;
 // Prior live object graph must remain writable/descriptors identical, not
 // merely contain equal values after the immutable review is deep-frozen.
 const priorGraph=new Map();function visit(v){if(!v||typeof v!=='object'||priorGraph.has(v))return;const d=Object.getOwnPropertyDescriptors(v);priorGraph.set(v,{proto:Object.getPrototypeOf(v),descriptors:d});for(const x of Object.values(d))visit(x.value)}
 visit(old);const intactPrior=()=>{for(const [v,w] of priorGraph){assert.equal(Object.getPrototypeOf(v),w.proto);assert.deepEqual(Reflect.ownKeys(v),Reflect.ownKeys(w.descriptors));for(const k of Reflect.ownKeys(w.descriptors)){const actual=Object.getOwnPropertyDescriptor(v,k),prior=w.descriptors[k];assert.equal(actual.value,prior.value);assert.equal(actual.writable,prior.writable);assert.equal(actual.configurable,prior.configurable);assert.equal(actual.enumerable,prior.enumerable)}}};

 assert.deepEqual(Refresh.verifyProject(old),old.queryAudit.longPivot);
 await held(()=>prepare(old,file(newCsv,'new.csv'),nextMap(),policy({missingObserved:'hold'})),/previously observed/i);intactPrior();
 await held(()=>prepare(old,file(newCsv.replace('130,Actual,Jan','130,Actual,Mar'),'new.csv'),nextMap(),policy({missingObserved:'hold'})),/previously observed/i);
 const first=await prepare(old),r=first.review;assert.equal(r.status,'values-changed');assert.equal(r.canApply,false);assert.deepEqual(r.headers,['Month','Actual','Plan']);assert.deepEqual(r.rows,[['Jan',130,110],['Feb',0,0],['Mar',null,5]]);assert.equal(r.summary.valueChanges,4);assert.equal(r.summary.missingObserved,1);
 assert.deepEqual(r.diff.map(x=>[x.category,x.series,x.before.status,x.before.value,x.after.status,x.after.value]),[['Jan','Actual','observed',120,'observed',130],['Jan','Plan','observed',110,'observed',110],['Feb','Actual','observed',0,'observed',0],['Feb','Plan','all-blank',null,'observed',0],['Mar','Actual','observed',-5,'absent',null],['Mar','Plan','absent',null,'observed',5]]);
 assert.equal(r.beforeSource.sha256,hash(oldCsv));assert.equal(r.afterSource.sha256,hash(newCsv));assert.deepEqual(r.diff[0].after.recordOrdinals,[5]);assert.equal(r.rawEvidence[0].record,2);assert.equal(r.rawEvidence[0].metricColumn,1);assert.equal(r.rawEvidence[0].categoryColumn,3);assert.deepEqual(old,original);assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.patch.queryAudit.longPivot.coverage.cells[0]));intactPrior();assert.notEqual(r.diff[0].before,oldAudit.longPivot.coverage.cells[0]);
 const d=await confirm(first);assert.deepEqual(Object.keys(d.patch),['rows','queryAudit','subtitle','sourceNote']);assert.deepEqual(old,original);assert.equal(old.rows,oldRows);assert.equal(old.queryAudit,oldAudit);assert.equal(old.seriesColors,oldColors);intactPrior();
 const renewed={...old,...structuredClone(d.patch)};assert.deepEqual(renewed.headers,old.headers);assert.equal(renewed.seriesColors,old.seriesColors);assert.equal(renewed.pointColors,old.pointColors);assert.equal(renewed.chartFont,old.chartFont);assert.equal(renewed.subtitle,'2026 Q2');assert.equal(renewed.sourceNote,'Local CSV · USD millions · 2026 Q2');assert.equal(Refresh.verifyProject(renewed).source.sha256,hash(newCsv));positives++;
 await held(()=>confirm(first),/review/i);
 // Same exact current source and declarations are a genuine no-op, not an
 // approval or extra history entry. Reordering raw records or a new filename
 // while values match is a distinct provenance-only renewal.
 const no=await prepare(old,file(oldCsv),map(),policy({newChartPeriod:'2026 Q1',missingObserved:'hold'}));assert.equal(no.review.status,'no-op');assert.equal(no.review.summary.valueChanges,0);assert.equal(no.review.summary.coverageChanges,0);await held(()=>confirm(no),/review/i);intactPrior();positives++;
 const provenance=await prepare(old,file(oldCsv,'new-name.csv'),map(),policy({newChartPeriod:'2026 Q1',missingObserved:'hold'}));assert.equal(provenance.review.status,'provenance-only');assert.equal(provenance.review.summary.valueChanges,0);assert.equal(provenance.review.summary.coverageChanges,0);assert.equal((await confirm(provenance)).patch.queryAudit.longPivot.source.name,'new-name.csv');positives++;
 const reverse=oldCsv.split('\n');const shuffled=[reverse[0],...reverse.slice(1).reverse()].join('\n');const reorder=await prepare(old,file(shuffled,'report.csv'),map(),policy({newChartPeriod:'2026 Q1',missingObserved:'hold'}));assert.equal(reorder.review.status,'provenance-only');assert.deepEqual(reorder.review.rows,old.rows);assert.ok(reorder.review.summary.coverageChanges>0);assert.equal(reorder.review.afterSource.sha256,hash(shuffled));await confirm(reorder);positives++;
 const third='Month,Scenario,Revenue\nFeb,Plan,1\nMar,Actual,-2\nJan,Actual,130\nJan,Plan,110\nFeb,Actual,0\nMar,Plan,5';
 const cycle=await prepare(renewed,file(third,'third.csv'),map({period:'2026 Q3'}),policy({oldPeriod:'2026 Q2',newChartPeriod:'2026 Q3',missingObserved:'hold'}));assert.deepEqual(cycle.review.rows,[['Jan',130,110],['Feb',0,1],['Mar',-2,5]]);assert.equal(cycle.review.beforeSource.sha256,hash(newCsv));assert.equal(cycle.review.summary.missingObserved,0);const thirdDraft=await confirm(cycle);assert.equal(Refresh.verifyProject({...renewed,...structuredClone(thirdDraft.patch)}).source.sha256,hash(third));positives++;
 const styled={...old,type:'line',valueMin:'-10',valueMax:'200'};const styledReview=await prepare(styled,file(newCsv,'new.csv'),nextMap({chartType:'line'}));assert.equal(styledReview.review.afterMapping.chartType,'line');await confirm(styledReview);assert.equal(styled.type,'line');assert.equal(styled.valueMin,'-10');positives++;
 for(const [mutate,re] of [
  [p=>p.queryAudit=null,/audit/i],[p=>p.queryAudit.longPivot.source.sha256='wrong',/source metadata/i],[p=>p.queryAudit.longPivot.source.sha256=[hash(oldCsv)],/source metadata/i],[p=>p.queryAudit.longPivot.source.rowCount=7,/metadata/i],
  [p=>p.rows[0][1]=121,/coverage/i],[p=>p.rows[0][1]=-0,/cohort|ordinary/i],[p=>p.rows[1][0]='jan',/cohort/i],[p=>p.headers[2]='actual',/cohort/i],[p=>p.headers.reverse(),/audit/i],
  [p=>p.queryAudit.groups[0][1]=1,/coverage/i],[p=>p.queryAudit.longPivot.coverage.cells[0].recordOrdinals[1]=2,/ordinal/i],[p=>p.queryAudit.longPivot.coverage.cells[3].recordOrdinals[0]=99,/ordinal/i],
  [p=>p.queryAudit.longPivot.coverage.cells[0].exactSum.numerator='121',/sum/i],[p=>p.queryAudit.longPivot.coverage.cells[0].exactSum.denominator='01',/sum/i],[p=>p.queryAudit.longPivot.coverage.cells[0].exactSum={numerator:'240',denominator:'2'},/sum/i],
  [p=>p.queryAudit.longPivot.coverage.cells[0].zero=2,/zero/i],[p=>p.queryAudit.longPivot.coverage.cells[2].zero=0,/zero/i],[p=>p.queryAudit.longPivot.coverage.cells[3].status='absent',/status/i],[p=>p.queryAudit.longPivot.coverage.cells[5].exactSum={numerator:'0',denominator:'1'},/status/i],
  [p=>p.queryAudit.longPivot.coverage.numericRows=4,/coverage/i],[p=>p.queryAudit.longPivot.coverage.absentCells=2,/coverage/i],[p=>p.queryAudit.inputRows=7,/metadata/i],[p=>p.queryAudit.sources=['wrong.csv'],/metadata/i],
  [p=>p.queryAudit.longPivot.mapping.seriesIndex=0,/mapping/i],[p=>p.queryAudit.longPivot.mapping.additiveRowsConfirmed=false,/mapping/i],[p=>p.queryAudit.longPivot.precisionBasis='Claim',/metadata/i],
  [p=>p.subtitle='Custom stale period',/period/i],[p=>p.yTitle='EUR',/period|unit/i],[p=>p.sourceNote='Other source',/period|source/i],[p=>p.xTitle='Different category',/period|source/i],
  [p=>p.type='pie',/ordinary/i],[p=>p.infographic={},/ordinary/i],[p=>p.markers=[{index:0,note:'Old data'}],/ordinary/i],[p=>p.overlays=[{kind:'text'}],/ordinary/i],[p=>p.readout={enabled:true},/ordinary/i],[p=>p.motion='build',/ordinary/i],
  [p=>p.locked=true,/ordinary/i],[p=>p.referenceImage='old',/ordinary/i],[p=>p.valueMax='125',/clip/i],[p=>p.valueMin='-4',/clip/i],[p=>p.sourceLinks=[{url:'https://example.invalid'}],/ordinary/i],
  [p=>Object.defineProperty(p.queryAudit.longPivot,'source',{get(){throw Error('accessor executed')}}),/ordinary explicit/i],
 ]){const x=structuredClone(old);mutate(x);await held(()=>prepare(x),re);}
 for(const [changed,re] of [[newCsv.replace('Mar','Apr'),/fixed cohort/i],[newCsv.replaceAll('Mar','Apr'),/fixed cohort/i],[newCsv.replaceAll('Plan','Budget'),/fixed cohort/i],[newCsv.replace('130,Actual','130,actual'),/ambiguous series/i],[newCsv+'\n1,Other,Jan',/fixed cohort/i]])await held(()=>prepare(old,file(changed,'new.csv')),re);
 for(const [m,p,re] of [[nextMap({unit:'EUR'}),policy(),/same exact/i],[nextMap({rowGrain:'Other measure'}),policy(),/same exact/i],[nextMap({metricHeader:'Wrong'}),policy(),/same exact/i],[nextMap({chartType:'line'}),policy(),/same exact/i],[nextMap(),policy({oldPeriod:'2025'}),/confirm/i],[nextMap(),policy({newChartPeriod:'2026 Q3'}),/confirm/i],[nextMap(),policy({fixedCohortConfirmed:false}),/confirm/i],[nextMap(),policy({freshDeclarationsConfirmed:false}),/confirm/i],[nextMap(),policy({unchangedTitleConfirmed:false}),/confirm/i],[nextMap(),policy({missingObserved:'keep'}),/confirm/i]])await held(()=>prepare(old,file(newCsv,'new.csv'),m,p),re);
 for(const mut of [
  x=>{x.project.rows[0][1]=999},x=>{x.project.seriesColors[0]='#000000'},x=>{x.project.queryAudit.longPivot.source.sha256='changed'},x=>{x.project.rows[0]=x.project.rows[0].slice()},x=>{x.mapping.period='changed'},x=>{x.policy.missingObserved='hold'},
 ]){const x=await prepare(structuredClone(old));await held(()=>confirm(x,options({current:()=>{mut(x);return true}})),/changed|review/i);}
 const stale=await prepare(structuredClone(old));await held(()=>Refresh.confirm(stale.project,file(newCsv,'new.csv'),stale.catalog,stale.mapping,stale.policy,stale.review,options()),/review/i);
 await held(()=>Refresh.confirm(stale.project,stale.file,stale.catalog,stale.mapping,stale.policy,structuredClone(stale.review),options()),/review/i);
 await held(()=>Refresh.confirm(structuredClone(stale.project),stale.file,stale.catalog,stale.mapping,stale.policy,stale.review,options()),/review/i);
 for(const opt of [options({approved:false}),options({current:()=>false}),options({current:async()=>true}),options({current:()=>Promise.resolve(true)}),options({current:()=>{throw Error('fault')}}),options({extra:true})])await held(()=>confirm(stale,opt),/review|changed/i);
 for(const callbackNo of [1,2,3]){const x=await prepare(structuredClone(old));let calls=0;await held(()=>confirm(x,options({current:()=>{if(++calls===callbackNo)x.project.pointColors['1:0']='#000000';return true}})),/changed|review/i);assert.equal(calls,callbackNo);}
 const callbackFile=await prepare(structuredClone(old));let call=0;await held(()=>confirm(callbackFile,options({current:()=>{if(++call===3)Object.defineProperty(callbackFile.file,'arrayBuffer',{value:()=>Promise.resolve(new ArrayBuffer(1))});return true}})),/changed|review/i);
 const changedApproval=await prepare(structuredClone(old)),opt=options();opt.current=()=>{opt.approved=false;return true};await held(()=>confirm(changedApproval,opt),/changed/i);
 const asynchronous=await prepare(structuredClone(old)),pending=confirm(asynchronous);asynchronous.mapping.unit='Changed';await held(()=>pending,/changed|review/i);
 const race=await prepare(structuredClone(old)),result=await Promise.allSettled([confirm(race),confirm(race)]);assert.equal(result.filter(x=>x.status==='fulfilled').length,1);assert.equal(result.filter(x=>x.status==='rejected').length,1);positives++;helds++;
 console.log('PASS grouped refresh '+positives+' positive / '+helds+' held; exact actual prior producer audit, fixed cohorts and coverage, two renewals, no-op/provenance-only, source/target/mapping/approval freshness.');
})().catch(e=>{console.error(e);process.exitCode=1});
