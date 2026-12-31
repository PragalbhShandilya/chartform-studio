'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),Wide=require('../wide-report.js'),Board=require('../snapshot-coverage.js');
const root=path.resolve(__dirname,'..'),app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ui=fs.readFileSync(path.join(root,'long-data-pivot-ui.js'),'utf8');
const initial=Function('return '+app.slice(app.indexOf('const initial = {')+'const initial = '.length,app.indexOf('// Isolate QA,')).trim().replace(/;$/,''))();
const projectBuilder=Function('d','precision','initial','state','recoverableProject',ui.slice(ui.indexOf('function projectForWide('),ui.indexOf('function wideSvg('))+';return projectForWide(d,precision)');
const csv='\ufeffOrders,Quarter,Revenue,PrivateNotes\r\n-2,2024-Q4,0.125,"PRIVATE_UNUSED\r\nMULTILINE"\r\n0,2025-Q1,0.00,PRIVATE_UNUSED\r\n,2025-Q2,-0.05,PRIVATE_UNUSED\r\n';
const file=(text=csv,name='wide.csv')=>new File([text],name,{type:'text/csv'}),hash=text=>createHash('sha256').update(text).digest('hex');
const plan={category:{index:1,header:'Quarter'},metrics:[{index:2,header:'Revenue',chartType:'line',measure:'Revenue',unit:'USD',scale:1000000,cadence:'quarter',confirmed:true},{index:0,header:'Orders',chartType:'horizontal',measure:'Orders',unit:'count',scale:1,cadence:null,confirmed:true}],snapshot:'Synthetic monthly report',period:'2026Q1',confirmed:true};
const wrap=p=>({name:p.title,hidden:p.skipPresentation===true,project:p}),scope=[0,1],run=(a,b,f=file(),p='2026Q1',current=()=>true)=>Board.review([wrap(a),wrap(b)],scope,f,p,current);
let positives=0,holds=0;
async function pair(f=file()){const c=await Wide.inspect(f),r=await Wide.preview(f,c,plan),d=await Wide.confirm(f,c,plan,r,{wholeApproved:true,approvals:r.slides.map(s=>({slot:s.slot,metricIndex:s.mapping.metric.index,approved:true})),current:()=>true});return {r,d,projects:d.drafts.map(x=>projectBuilder(x,d.precisionBasis,initial,{projectName:'Synthetic'},()=>true))}}
(async()=>{
 const {r,d,projects:[a,b]}=await pair(),before=JSON.stringify([a,b]),results=await run(a,b);
 assert.equal(results.verified,2);assert.deepEqual(results.rows.map(x=>x.profile),['wide-selected-metric','wide-selected-metric']);assert.deepEqual(results.rows.map(x=>x.coverage),r.slides.map(s=>s.coverage));assert.deepEqual(results.rows.map(x=>[x.recorded.categoryColumn,x.recorded.metricColumn,x.recorded.scale]),[[2,3,1000000],[2,1,1]]);assert.equal(results.intended.sha256,hash(csv));assert.deepEqual(a.rows,[['2024-Q4',.125],['2025-Q1',0],['2025-Q2',-.05]]);assert.deepEqual(b.rows,[['2024-Q4',-2],['2025-Q1',0],['2025-Q2',null]]);
 assert(!JSON.stringify(results).includes('PRIVATE_UNUSED'));assert(!JSON.stringify(results).includes('PrivateNotes'));assert(!Object.isFrozen(a.queryAudit.wideReport));assert.equal(JSON.stringify([a,b]),before);assert(Board.isCurrent(results));positives++;
 // Shared exact projection returns only the selected metric; original
 // two-metric plan and unselected field values are not in its output.
 for(const [i,p] of [a,b].entries()){
  const audit=Wide.verifyRetainedMetric(p),projection=await Wide.reprojectMetric(file(),audit.mapping,p.type),{slot,evidence,...expected}=r.slides[i];
  assert.deepEqual(projection,{kind:'wideCsvMetricProjection',canApply:false,precisionBasis:r.precisionBasis,...expected});assert(!JSON.stringify(projection).includes(i?'Revenue':'Orders'));assert.doesNotMatch(JSON.stringify(projection),/PRIVATE_UNUSED|PrivateNotes|"raw"|"evidence"/);positives++;
 }
 const partial=await run(a,{...structuredClone(initial),source:'Manual',title:'Unrelated chart'});assert.equal(partial.rows[0].status,'verified');assert.equal(partial.rows[1].status,'no-evidence');positives++;
 const named=await run(a,b,file(csv,'new.csv'));assert.equal(named.rows[0].status,'source-name-mismatch');assert.equal(named.rows[0].recomputation,'matches');positives++;
 const period=await run(a,b,file(),'2025Q1');assert.equal(period.rows[0].status,'period-mismatch');assert.equal(period.rows[0].recomputation,'matches');positives++;
 const other=await run(a,b,file(csv.replace('-2,2024-Q4','-3,2024-Q4')));assert.equal(other.rows[0].status,'different-source-bytes');assert.equal(other.rows[0].coverage,null);positives++;
 for(const [mut,status] of [[p=>p.rows[0][1]=.25,'source-reconstruction-held'],[p=>p.queryAudit.wideReport.source.size++,'source-reconstruction-held'],[p=>p.queryAudit.wideReport.source.bom=false,'source-reconstruction-held'],[p=>p.queryAudit.wideReport.source.columnCount=5,'source-reconstruction-held'],[p=>p.queryAudit.wideReport.mapping.metric.columnOrdinal=2,'inconsistent-record'],[p=>{p.queryAudit.wideReport.mapping.metric.columnOrdinal=4;p.queryAudit.wideReport.mapping.metric.index=3},'source-reconstruction-held'],[p=>p.queryAudit.wideReport.coverage.recordOrdinals.reverse(),'inconsistent-record'],[p=>p.queryAudit.wideReport.coverage.zero=0,'inconsistent-record'],[p=>p.queryAudit.wideReport.mapping.metric.scale=1,'inconsistent-record'],[p=>p.yTitle='USD','inconsistent-record'],[p=>p.title='Other measure','inconsistent-record'],[p=>p.subtitle='Other period','inconsistent-record'],[p=>p.queryAudit.wideReport.chronology.last='2025-Q3','inconsistent-record'],[p=>p.type='pie','unsupported'],[p=>p.locked=true,'unsupported'],[p=>p.hiddenLegends=[0],'unsupported'],[p=>p.valueMax='0.01','unsupported'],[p=>p.queryAudit=null,'inconsistent-record']]){
  const x=structuredClone(a);mut(x);const v=await run(x,b);assert.equal(v.rows[0].status,status,mut.toString());assert.equal(v.rows[1].status,'verified');assert.equal(v.rows[0].coverage,null);holds++;
 }
 const moved=structuredClone(b);moved.rows[0][1]=null;moved.rows[2][1]=-2;assert.ok(Wide.verifyRetainedMetric(moved));const bad=await run(a,moved);assert.equal(bad.rows[1].status,'source-reconstruction-held');holds++;
 // Original producer still holds unrelated formula-like fields, while
 // projection only inspects selected cells (cannot establish original plan).
 const forgedSource=csv.replace('PRIVATE_UNUSED','=-1');
 const sameFile=file(forgedSource),cat=await Wide.inspect(sameFile);await assert.rejects(()=>Wide.preview(sameFile,cat,plan),/Formula-like unrelated/);
 const selectedOnly=await Wide.reprojectMetric(sameFile,a.queryAudit.wideReport.mapping,a.type);
 assert.deepEqual(selectedOnly.rows,a.rows);assert.doesNotMatch(JSON.stringify(selectedOnly),/PRIVATE_UNUSED|PrivateNotes/);
 const m=structuredClone(a.queryAudit.wideReport.mapping),pending=Wide.reprojectMetric(file(),m,a.type);m.period='changed';await assert.rejects(()=>pending,/changed/);holds++;
 const live=[wrap(a),wrap(b)];let current=true;const pendingBoard=Board.review(live,scope,file(),'2026Q1',()=>current);current=false;await assert.rejects(()=>pendingBoard,/changed/);holds++;
 if(process.argv[2]){
  const fixtures=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));assert.equal(fixtures.cases.length,20);
  for(const f of fixtures.cases){const p=structuredClone(f.project),source=file(f.intended.raw,f.intended.name);assert.equal(hash(f.intended.raw),f.intended.sha256);
   if(p.skipPresentation){await assert.rejects(()=>run(p,structuredClone(p),source,f.intended.declaredPeriod),/visible/);continue}
   const result=await run(p,structuredClone(p),source,f.intended.declaredPeriod);
   assert.equal(result.rows[0].status,f.status,f.id);assert.equal(result.rows[1].status,f.status,f.id);
   if(result.rows[0].recomputation==='matches')assert.deepEqual(result.rows[0].coverage,f.independentSelectedProjection.coverage);
   if(result.rows[0].recomputation==='held')assert.equal(result.rows[0].coverage,null);
   assert.doesNotMatch(JSON.stringify(result),/SYNTHETIC_UNUSED_PRIVATE|PrivateNotes/);
  }
  console.log('PASS 20 independently generated actual wide-report fixture cases.');
 }
 assert.equal(JSON.stringify([a,b]),before);console.log('PASS wide selected projection '+positives+' positive / '+holds+' held; exact signed/zero/null and source/physical column/row evidence, no unrelated field, no mutation.');
})().catch(e=>{console.error(e);process.exitCode=1});
