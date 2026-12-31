'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),Pivot=require('../long-data-pivot.js'),Wide=require('../wide-report.js'),Summary=require('../executive-summary.js');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const groupedBuilder=Function('d','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectFor(d)'),ui.indexOf('let lastAdd=null;'))+';return projectFor(d)');
const wideBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const groupedCsv='Month,Scenario,Revenue,Notes\nJan,Actual,100,PRIVATE_SENTINEL\nJan,Actual,20,PRIVATE_SENTINEL\nJan,Plan,110,PRIVATE_SENTINEL\nFeb,Actual,0,PRIVATE_SENTINEL\nFeb,Plan,,PRIVATE_SENTINEL\nMar,Actual,-5,PRIVATE_SENTINEL';
const wideCsv='Orders,Quarter,Revenue,Notes\n-2,2024-Q4,.1,PRIVATE_SENTINEL\n0,2025-Q1,.3,PRIVATE_SENTINEL\n,2025-Q2,-.05,PRIVATE_SENTINEL';
const hash=s=>createHash('sha256').update(s).digest('hex');
async function grouped(raw=groupedCsv){const f=new File([raw],'grouped.csv'),c=await Pivot.inspect(f),m={categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD millions',period:'FY2026',rowGrain:'One additive record',additiveRowsConfirmed:true,chartType:'bar'},r=await Pivot.preview(f,c,m),d=await Pivot.confirm(f,c,m,r,{approved:true,current:()=>true});return groupedBuilder(d,initial,{projectName:'Synthetic'},()=>true)}
async function wide(raw=wideCsv){const f=new File([raw],'wide.csv'),c=await Wide.inspect(f),m={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic quarter report',period:'FY2027',confirmed:true},r=await Wide.preview(f,c,m),d=await Wide.confirm(f,c,m,r,{wholeApproved:true,approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),current:()=>true});return d.drafts.map(x=>wideBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic'},()=>true))}
const wrap=p=>({name:p.title,hidden:p.skipPresentation===true,project:p}),f=(index,header,columnIndex,points,basis,mode=points.length===1?'reported-value':'absolute-change')=>({slideIndex:index,mode,series:{columnIndex,header},points:points.map(([rowIndex,category])=>({rowIndex,category})),basis,confirmed:true});
const groupedBasis={measure:'Revenue',unit:'USD millions',scale:1,period:'FY2026',snapshot:'grouped.csv'},wideBasis={measure:'Revenue',unit:'USD',scale:1000000,period:'FY2027',snapshot:'Synthetic quarter report'},ordersBasis={...wideBasis,measure:'Orders',unit:'count',scale:1};
const facts=()=>[f(0,'Actual',1,[[0,'Jan']],groupedBasis),f(2,'Revenue',1,[[0,'2024-Q4'],[1,'2025-Q1']],wideBasis)];
let positives=0,holds=0;function held(slides,scope,requests,why,current=()=>true){const r=Summary.review(slides,scope,requests,current);assert.equal(r.status,'held');assert.equal(r.canApply,false);assert(!r.sentences);if(why)assert.match(r.reason,why);assert(!Summary.isCurrent(r));holds++}
(async()=>{
 const a=await grouped(),[b,c]=await wide(),other={...structuredClone(initial),title:'Other manual chart'},hidden={...structuredClone(initial),title:'Hidden chart',skipPresentation:true},slides=[wrap(a),wrap(other),wrap(b),wrap(c),wrap(hidden)],scope=[0,2],requests=facts(),before=JSON.stringify(slides);
 const result=Summary.review(slides,scope,requests,()=>true);assert.equal(result.status,'review-required');assert.equal(result.canApply,false);assert.equal(result.sentences.length,2);assert.deepEqual(result.sentences.map(x=>[x.slideNumber,x.profile,x.result.exact]),[[1,'grouped-sum',{numerator:'120',denominator:'1'}],[3,'wide-selected-metric',{numerator:'1',denominator:'5'}]]);
 assert.equal(result.sentences[0].recordedSource.sha256,hash(groupedCsv));assert.equal(result.sentences[1].recordedSource.sha256,hash(wideCsv));
 assert.deepEqual(result.sentences[0].points[0].source,{categoryColumn:1,seriesColumn:2,metricColumn:3,recordOrdinals:[2,3],numericRecords:2,blankRecords:0,zeroRecords:0,basis:'Retained grouped sum of observed stored values; decoded CSV record ordinals, not physical lines.'});
 assert.deepEqual(result.sentences[1].points.map(x=>[x.source.categoryColumn,x.source.metricColumn,x.source.recordOrdinals,x.canonicalStoredValue]),[[2,3,[2],'0.1'],[2,3,[3],'0.3']]);
 assert.match(result.sentences[0].text,/120 "USD millions"/);assert.match(result.sentences[1].text,/changed by \+0\.2 "USD" × 1,000,000.*from "2024-Q4" to "2025-Q1"/);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_SENTINEL|Notes/);assert.ok(Object.isFrozen(result.sentences[0].points[0].source.recordOrdinals));assert(!Object.isFrozen(a.queryAudit));assert.equal(JSON.stringify(slides),before);assert(Summary.isCurrent(result));assert(!Summary.isCurrent(structuredClone(result)));positives++;
 const zeroNegative=Summary.review(slides,[0,3],[f(0,'Actual',1,[[1,'Feb']],groupedBasis),f(3,'Orders',1,[[1,'2025-Q1'],[0,'2024-Q4']],ordersBasis)],()=>true);assert.deepEqual(zeroNegative.sentences.map(x=>x.result.display),['0','-2']);assert.match(zeroNegative.sentences[1].text,/-2 "count"/);assert(!Summary.isCurrent(result));positives++;
 const noChange=Summary.review(slides,scope,[f(0,'Actual',1,[[0,'Jan'],[2,'Mar']],groupedBasis),f(2,'Revenue',1,[[1,'2025-Q1']],wideBasis)],()=>true);assert.equal(noChange.sentences[0].result.display,'-125');assert.equal(noChange.sentences[1].result.display,'0.3');positives++;
 const hi=await grouped(groupedCsv.replace('100,PRIVATE_SENTINEL','123456789012300,PRIVATE_SENTINEL'));const rounded=Summary.review([wrap(hi),wrap(b)],[0,1],[f(0,'Actual',1,[[0,'Jan']],groupedBasis),f(1,'Revenue',1,[[0,'2024-Q4']],wideBasis)],()=>true);assert.equal(rounded.status,'review-required');assert.equal(rounded.sentences[0].result.exact.numerator,'123456789012320');assert.equal(rounded.sentences[0].result.displayApproximate,true);assert.match(rounded.sentences[0].text,/≈/);positives++;
 const equal=await wide(wideCsv.replace('.3,PRIVATE_SENTINEL','.1,PRIVATE_SENTINEL'));const unchanged=Summary.review([wrap(a),wrap(equal[0])],[0,1],[f(0,'Actual',1,[[0,'Jan']],groupedBasis),f(1,'Revenue',1,[[0,'2024-Q4'],[1,'2025-Q1']],wideBasis)],()=>true);assert.equal(unchanged.sentences[1].result.display,'0');assert.doesNotMatch(unchanged.sentences[1].text,/\+0/);positives++;
 const enormous=await wide(wideCsv.replace('.1,PRIVATE_SENTINEL','-1e100,PRIVATE_SENTINEL').replace('.3,PRIVATE_SENTINEL','1e100,PRIVATE_SENTINEL'));held([wrap(a),wrap(enormous[0])],[0,1],[facts()[0],f(1,'Revenue',1,[[0,'2024-Q4'],[1,'2025-Q1']],wideBasis)],/normal display range/);
 const tiny=await wide(wideCsv.replace('.1,PRIVATE_SENTINEL','2.22507385850721e-308,PRIVATE_SENTINEL').replace('.3,PRIVATE_SENTINEL','2.22507385850722e-308,PRIVATE_SENTINEL'));held([wrap(a),wrap(tiny[0])],[0,1],[facts()[0],f(1,'Revenue',1,[[0,'2024-Q4'],[1,'2025-Q1']],wideBasis)],/normal display range/);
 // Values can be internally coherent historical records without proving
 // that original bytes were true. Never label a recorded receipt as live verification.
 assert.match(unchanged.precisionBasis,/historical recorded audit consistency only, not independent source verification/);
 for(const [mut,why] of [[f=>f[0].basis.unit='USD',/basis/],[f=>f[0].basis.scale=1000000,/basis/],[f=>f[0].basis.snapshot='Other',/basis/],[f=>f[1].basis.period='FY2026',/basis/],[f=>f[0].basis.measure='Orders',/basis/],[f=>f[1].points[0].rowIndex=2,/literal/],[f=>f[0].series.header='actual',/literal/],[f=>{f[0].mode='absolute-change';f[0].points.push({...f[0].points[0]})},/bind/],[f=>f[0].confirmed=false,/confirm/],[f=>f[0].mode='relativePercent',/bind/],[f=>f[1].slideIndex=0,/bind/],[f=>f[1].basis.measure='Revenue\nSynthetic claim',/confirm/]]){
  const q=structuredClone(facts());mut(q);held(slides,scope,q,why);
 }
 const missing=facts();missing[0]=f(0,'Plan',2,[[1,'Feb']],groupedBasis);held(slides,scope,missing,/missing/);
 const absent=facts();absent[0]=f(0,'Plan',2,[[2,'Mar']],groupedBasis);held(slides,scope,absent,/missing/);
 held(slides,[0,3],[facts()[0],f(3,'Orders',1,[[2,'2025-Q2']],ordersBasis)],/missing/);
 held(slides,[0,4],facts(),/visible/);held(slides,[0,0],facts(),/distinct/);held(slides,[0,1],[facts()[0],f(1,'Actual',1,[[0,'Jan']],groupedBasis)],/retained local/);
 for(const [mut,why] of [[p=>p.rows[0][1]=121,/coverage/],[p=>p.rows[1][0]='jan',/ambiguous/],[p=>p.queryAudit=null,/retained local/],[p=>p.motion='build',/ordinary/],[p=>p.hiddenLegends=[0],/ordinary/],[p=>p.comparisonAnnotation={},/ordinary/],[p=>p.webDataEdited=true,/ordinary/],[p=>p.queryAudit.longPivot.coverage.cells[0].recordOrdinals.reverse(),/ordinal/]]){
  const x=structuredClone(a);mut(x);held([wrap(x),wrap(b)],[0,1],[facts()[0],f(1,'Revenue',1,[[0,'2024-Q4']],wideBasis)],why);
 }
 const stale=Summary.review(slides,scope,facts(),()=>true);other.rows=structuredClone(other.rows);assert(!Summary.isCurrent(stale));
 const q=facts(),receipt=Summary.review(slides,scope,q,()=>true);q[0].points[0].rowIndex=1;assert(!Summary.isCurrent(receipt));
 let current=true;const late=Summary.review(slides,scope,facts(),()=>current);current=false;assert(!Summary.isCurrent(late));held(slides,scope,facts(),/changed/,()=>Promise.resolve(true));held(slides,scope,facts(),/changed/,()=>{other.title='Changed';return true});other.title='Other manual chart';
 const good=Summary.review(slides,scope,facts(),()=>true);held(slides,scope,[],/distinct/);assert(!Summary.isCurrent(good));
 if(process.argv[2]){
  const packet=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));assert.equal(packet.cases.length,15);
  const pair=packet.projects.map(p=>wrap(structuredClone(p)));
  const basisFor=p=>p.queryAudit.longPivot?{measure:p.queryAudit.longPivot.mapping.metricHeader,unit:p.queryAudit.longPivot.mapping.unit,scale:1,period:p.queryAudit.longPivot.mapping.period,snapshot:p.queryAudit.longPivot.source.name}:{measure:p.queryAudit.wideReport.mapping.metric.measure,unit:p.queryAudit.wideReport.mapping.metric.unit,scale:p.queryAudit.wideReport.mapping.metric.scale,period:p.queryAudit.wideReport.mapping.period,snapshot:p.queryAudit.wideReport.mapping.snapshot};
  for(const c of packet.cases){const index=c.physicalSlide-1,p=pair[index].project,points=[c.from,...c.to===null?[]:[c.to]],other=index===0?1:0,op=pair[other].project;
   const chosen=f(index,c.series,p.headers.indexOf(c.series),points.map(x=>[p.rows.findIndex(r=>r[0]===x),x]),c.basisOverride||basisFor(p));
   const sibling=f(other,op.headers[1],1,[[0,op.rows[0][0]]],basisFor(op)),result=Summary.review(pair,[index,other],[chosen,sibling],()=>true);
   if(c.expected==='hold'){assert.equal(result.status,'held',c.id);assert(!result.sentences);continue;}
   assert.equal(result.status,'review-required',c.id);assert.deepEqual(result.sentences[0].result.exact,c.exactResult,c.id);
   assert.deepEqual(result.sentences[0].points[0].source.recordOrdinals,c.actualRetainedFrom.sourceOrdinals,c.id);if(c.actualRetainedTo)assert.deepEqual(result.sentences[0].points[1].source.recordOrdinals,c.actualRetainedTo.sourceOrdinals,c.id);
  }
  console.log('PASS 15 independently prepared exact retained fact/hold cases, physical source ordinals and rational output.');
 }
 console.log('PASS executive summary '+positives+' exact read-only drafts / '+holds+' held; two physical source-backed charts, signed delta/zero, exact rational and rounding, physical source evidence, stale scope and no unrelated field.');
})().catch(e=>{console.error(e);process.exitCode=1});
