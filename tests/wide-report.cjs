'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),R=require('../wide-report.js');
const csvFile=(text,name='synthetic-wide.csv')=>new File([text],name,{type:'text/csv'});
const physical='\ufeffOrders,Region,Revenue,Private note\r\n-2,North,100,"PRIVATE\r\nMULTILINE"\r\n0,South,0.00,"PRIVATE ZERO"\r\n,East,-5,"PRIVATE NULL"\r\n';
const clone=x=>JSON.parse(JSON.stringify(x)),sha=text=>createHash('sha256').update(text).digest('hex');
function plan(cat=1,metricA=2,metricB=0,headers=['Orders','Region','Revenue','Private note']){
 return {category:{index:cat,header:headers[cat]},metrics:[{index:metricA,header:headers[metricA],chartType:'bar',measure:'Revenue',unit:'USD',scale:1000000,cadence:null,confirmed:true},{index:metricB,header:headers[metricB],chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic monthly report',period:'FY2026',confirmed:true};
}
function options(review,current=()=>true){return {approvals:review.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),wholeApproved:true,current}}
let held=0,positive=0;
async function reject(fn,reason){await assert.rejects(fn,reason);held++}
async function ready(text=physical,make=c=>plan(1,2,0,c.headers)){
 const file=csvFile(text),catalog=await R.inspect(file),p=make(catalog),review=await R.preview(file,catalog,p);assert.equal(review.canApply,false);return {file,catalog,p,review}
}
async function confirmed(f){const before=JSON.stringify(f.p),v=await R.confirm(f.file,f.catalog,f.p,f.review,options(f.review));assert.equal(v.canApply,false);assert.equal(v.kind,'confirmedWideCsvReportDraft');assert.equal(v.drafts.length,2);assert.equal(JSON.stringify(f.p),before);assert(Object.isFrozen(v)&&Object.isFrozen(v.drafts[0].rows[0]));positive++;return v}
(async()=>{
 const f=await ready(),{file,catalog,p,review}=f;
 assert.equal(catalog.sha256,sha(physical));assert.equal(catalog.size,Buffer.byteLength(physical));assert.equal(catalog.bom,true);assert.deepEqual(catalog.headers,['Orders','Region','Revenue','Private note']);assert.equal(catalog.rowCount,3);
 assert.equal(review.status,'review-required');assert.equal(review.source.sha256,catalog.sha256);assert.equal(review.source.recordOrdinalBasis,'Decoded rectangular CSV records; header = 1, not physical text lines.');
 assert.deepEqual(review.slides[0].headers,['Region','Revenue']);assert.deepEqual(review.slides[0].rows,[['North',100],['South',0],['East',-5]]);
 assert.deepEqual(review.slides[1].headers,['Region','Orders']);assert.deepEqual(review.slides[1].rows,[['North',-2],['South',0],['East',null]]);
 assert.deepEqual(review.slides[0].coverage,{observed:3,missing:0,zero:1,recordOrdinals:[2,3,4]});assert.deepEqual(review.slides[1].coverage,{observed:2,missing:1,zero:1,recordOrdinals:[2,3,4]});
 assert.deepEqual(review.slides[0].evidence.map(x=>[x.recordOrdinal,x.categoryColumnOrdinal,x.metricColumnOrdinal,x.raw]),[[2,2,3,'100'],[3,2,3,'0.00'],[4,2,3,'-5']]);
 assert.deepEqual(review.slides[1].evidence.map(x=>[x.recordOrdinal,x.categoryColumnOrdinal,x.metricColumnOrdinal,x.raw]),[[2,2,1,'-2'],[3,2,1,'0'],[4,2,1,'']]);
 assert.doesNotMatch(JSON.stringify(review),/Private note|PRIVATE|MULTILINE/);
 assert(!Object.isFrozen(p)&&!Object.isFrozen(p.metrics[0]));
 const draft=await confirmed(f);assert.deepEqual(draft.drafts.map(d=>[d.slot,d.chartType,d.headers,d.rows]),[[1,'bar',['Region','Revenue'],review.slides[0].rows],[2,'horizontal',['Region','Orders'],review.slides[1].rows]]);
 assert.equal(draft.drafts[0].yTitle,'USD × 1,000,000');assert.equal(draft.drafts[1].xTitle,'count');assert.equal(draft.drafts[1].yTitle,'Region');
 assert.doesNotMatch(JSON.stringify(draft),/Private note|PRIVATE|MULTILINE|"evidence"|"raw"|approval|history/);
 assert(!JSON.stringify(draft.drafts[0]).includes('Orders'));assert(!JSON.stringify(draft.drafts[1]).includes('Revenue'));
 await reject(()=>R.confirm(file,catalog,p,review,options(review)),/exact current/);
 // Actual second metric can be missing while a complete declared line is valid.
 const lineText='Region,Revenue,Orders,Notes\n2024-Q4,10,0,omit\n2025-Q1,20,,omit';
 const line=await ready(lineText,c=>{const p=plan(0,1,2,c.headers);p.metrics[0].chartType='line';p.metrics[0].cadence='quarter';return p});assert.deepEqual(line.review.slides[0].chronology,{cadence:'quarter',format:'YYYY-Qn',first:'2024-Q4',last:'2025-Q1',count:2});assert.equal(line.review.slides[1].rows[1][1],null);await confirmed(line);
 for(const [text,reason] of [['Region,Revenue,Orders\n2024-Q4,,1\n2025-Q1,20,2',/Line requires complete/],['Region,Revenue,Orders\n2024-Q4,10,1\n2025-Q2,20,2',/Line requires complete/],['Region,Revenue,Orders\n2025-Q1,10,1\n2024-Q4,20,2',/Line requires complete/],['Region,Revenue,Orders\n2024Q4,10,1\n2025-Q1,20,2',/Line requires complete/]]){
  await reject(()=>ready(text,c=>{const p=plan(0,1,2,c.headers);p.metrics[0].chartType='line';p.metrics[0].cadence='quarter';return p}),reason)
 }
 const max=await ready('Region,Revenue,Orders\n'+Array.from({length:100},(_,i)=>'Region '+i+','+i+','+(i*2)).join('\n'),c=>plan(0,1,2,c.headers));assert.equal(max.review.slides[0].rows.length,100);await confirmed(max);
 for(const [text,reason] of [
  ['Region,Revenue,Orders\nA,1,2',/2–100/],
  ['Region,Revenue,Orders\n'+Array.from({length:101},(_,i)=>'R'+i+',1,2').join('\n'),/2–100/],
  ['Region,Revenue,Orders\nA,1,2\na,3,4',/ambiguous/],
  ['Region,Revenue,Orders\nA,1,2\nＡ,3,4',/ambiguous/],
  ['Region,Revenue,Orders\nA,1,2\nA,3,4',/ambiguous/],
  ['Region,Revenue,Orders\n A,1,2\nB,3,4',/untrusted|ambiguous/],
  ['Region,Revenue,Orders\n=key,1,2\nB,3,4',/ambiguous/],
  ['Region,Revenue,Orders\nA,1,2\nB,-0.00,4',/Negative zero/],
  ['Region,Revenue,Orders\nA,1,2\nB,3,-0e1',/Negative zero/],
  ['Region,Revenue,Orders\nA,1,2\nB,3,0.1234567890123456',/15 significant/],
  ['Region,Revenue,Orders\nA,1,2\nB,3,1e101',/15 significant/],
  ['Region,Revenue,Orders\nA,1,2\nB,=3,4',/exact finite/],
  ['Region,Revenue,Orders\nA,1,2\nB,3, 4',/exact finite/],
  ['Region,Revenue,Orders\nA,,2\nB,,4',/observed numbers/],
  ['Region,Revenue,Orders\nA,1,\nB,3,',/observed numbers/],
  ['Region,Revenue,Orders,Note\nA,1,2,=1+1\nB,3,4,plain',/Formula-like unrelated/],
  ['Region,Revenue,Orders,Unused\nA,1,2,-8\nB,3,4,9',/Formula-like unrelated/],
  ['Region,Revenue,Orders\nA,1,2\nB,3',/rectangular/],
  ['Region,Revenue,Orders\n"A,1,2\nB,3,4',/Unclosed/],
  ['Region,Revenue,REVENUE\nA,1,2\nB,3,4',/distinct safe/],
 ])await reject(()=>ready(text,c=>plan(0,1,2,c.headers)),reason);
 const badUtf8=new File([Uint8Array.from([0xff,0x41])],'bad.csv');await reject(()=>R.inspect(badUtf8),/UTF-8/);
 await reject(()=>R.inspect(csvFile('x'.repeat(1048577))),/1 MiB/);
 const fake=csvFile(physical);fake.arrayBuffer=()=>Promise.resolve(new ArrayBuffer(0));await reject(()=>R.inspect(fake),/unmodified/);
 for(const mutate of [p=>p.metrics[1].index=p.metrics[0].index,p=>p.metrics[1].header='wrong',p=>p.category.index=0,p=>p.metrics[0].confirmed=false,p=>p.confirmed=false,p=>p.snapshot='',p=>p.metrics[0].scale=2,p=>p.metrics[0].chartType='pie',p=>p.metrics[0].chartType='line']){
  const file=csvFile(physical),c=await R.inspect(file),p=plan();mutate(p);await reject(()=>R.preview(file,c,p))
 }
 const shadow=await ready();await reject(()=>R.preview(shadow.file,clone(shadow.catalog),shadow.p),/current exact/);
 await reject(()=>R.confirm(csvFile(physical),shadow.catalog,shadow.p,shadow.review,options(shadow.review)),/exact current/);
 await reject(()=>R.confirm(shadow.file,shadow.catalog,clone(shadow.p),shadow.review,options(shadow.review)),/exact current/);
 await reject(()=>R.confirm(shadow.file,shadow.catalog,shadow.p,clone(shadow.review),options(shadow.review)),/exact current/);
 for(const mutate of [o=>o.wholeApproved=false,o=>o.approvals[0].approved=false,o=>o.approvals[1].slot=1,o=>o.approvals[0].metricIndex=0,o=>o.current=async()=>true,o=>o.approvals.pop()]){
  const g=await ready(),o=options(g.review);mutate(o);await reject(()=>R.confirm(g.file,g.catalog,g.p,g.review,o))
 }
 const stale=await ready();stale.p.metrics[0].unit='EUR';await reject(()=>R.confirm(stale.file,stale.catalog,stale.p,stale.review,options(stale.review)),/changed/);
 const equivalent=await ready();equivalent.p.metrics[0]=clone(equivalent.p.metrics[0]);await reject(()=>R.confirm(equivalent.file,equivalent.catalog,equivalent.p,equivalent.review,options(equivalent.review)),/changed/);
 const late=await ready();let calls=0;const o=options(late.review,()=>{if(++calls===2)o.approvals[1].approved=false;return true});await reject(()=>R.confirm(late.file,late.catalog,late.p,late.review,o),/expired/);
 await reject(()=>R.confirm(late.file,late.catalog,late.p,late.review,options(late.review)),/exact current/);
 const early=await ready();await reject(()=>R.confirm(early.file,early.catalog,early.p,early.review,options(early.review,()=>false)),/expired/);
 const newer=await ready();await R.preview(newer.file,newer.catalog,newer.p);await reject(()=>R.confirm(newer.file,newer.catalog,newer.p,newer.review,options(newer.review)),/exact current/);
 const race=await ready();const promises=await Promise.allSettled([R.confirm(race.file,race.catalog,race.p,race.review,options(race.review)),R.confirm(race.file,race.catalog,race.p,race.review,options(race.review))]);assert.equal(promises.filter(x=>x.status==='fulfilled').length,1);assert.equal(promises.filter(x=>x.status==='rejected').length,1);held++;
 const pendingFile=csvFile(physical),pendingCat=await R.inspect(pendingFile),pendingPlan=plan(),pending=R.preview(pendingFile,pendingCat,pendingPlan);pendingPlan.metrics[0].period='changed';await reject(()=>pending,/changed|Declare/);
 console.log('Wide report pure PASS',positive,'confirmed independent reports,',held,'held/replay cases, exact byte SHA/BOM and decoded record/column ordinals, two distinct selected-only drafts.');
})().catch(e=>{console.error(e);process.exitCode=1});
