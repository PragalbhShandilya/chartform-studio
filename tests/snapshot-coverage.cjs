'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),Pivot=require('../long-data-pivot.js'),Refresh=require('../long-data-pivot-refresh.js');
const Board=require('../snapshot-coverage.js');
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

const wrap=project=>({name:project.title,hidden:project.skipPresentation===true,project});
const scope=[0,1],period='2026 Q1';
const run=(slides,selection=scope,source=file(oldCsv),p=period,cur=()=>true)=>Board.review(slides,selection,source,p,cur);
let reviewed=0;
(async()=>{
 const a=await oldProject(),b=await oldProject(),old=structuredClone(a),hidden={...structuredClone(initial),skipPresentation:true},outside={...structuredClone(initial),title:'Outside'};
 const slides=[wrap(a),wrap(b),wrap(hidden),wrap(outside)];
 const base=await run(slides);assert.equal(base.verified,2);assert.deepEqual(base.scope,{included:2,excludedVisible:1,excludedHidden:1});
 assert.equal(base.intended.sha256,hash(oldCsv));assert.equal(base.canApply,false);assert.equal(base.rows[0].slide,1);assert.equal(base.rows[1].slide,2);
 assert.deepEqual(base.rows[0].coverage,{numericRows:5,blankRows:1,absentCells:1,blankCells:1,zeroRecords:1,cells:6});assert.equal(base.rows[0].audit,'internally-consistent');assert.ok(Board.isCurrent(base));
 assert.deepEqual(a,old);assert.ok(!Object.isFrozen(a.queryAudit.longPivot.coverage));assert.ok(Object.isFrozen(base.rows[0].coverage));assert.ok(!Board.isCurrent(structuredClone(base)));reviewed++;
 const named=await run(slides,scope,file(oldCsv,'renamed.csv'));assert.equal(named.rows[0].status,'source-name-mismatch');assert.equal(named.rows[0].bytes,'match');assert.equal(named.rows[0].recomputation,'matches');assert.equal(named.rows[0].period,'match');assert.ok(!Board.isCurrent(base));reviewed++;
 const other=await run(slides,scope,file(oldCsv), '2026 Q2');assert.equal(other.rows[0].status,'period-mismatch');assert.equal(other.rows[0].bytes,'match');assert.equal(other.rows[0].recomputation,'matches');reviewed++;
 const shuffled=oldCsv.split('\n');const different=await run(slides,scope,file([shuffled[0],...shuffled.slice(1).reverse()].join('\n')),'2026 Q2');assert.equal(different.rows[0].status,'different-source-bytes');assert.equal(different.rows[0].name,'match');assert.equal(different.rows[0].period,'different');assert.equal(different.rows[0].audit,'internally-consistent');assert.equal(different.rows[0].recomputation,'not-reviewed');assert.equal(different.rows[0].coverage,null);reviewed++;
 const coherent=structuredClone(a);coherent.rows[0][1]=121;coherent.queryAudit.longPivot.coverage.cells[0].value=121;coherent.queryAudit.longPivot.coverage.cells[0].exactSum.numerator='121';
 assert.ok(Refresh.verifyProject(coherent));const forged=await run([wrap(coherent),wrap(b)]);assert.equal(forged.rows[0].status,'source-reconstruction-held');assert.equal(forged.rows[0].audit,'internally-consistent');assert.equal(forged.rows[0].bytes,'match');assert.equal(forged.rows[0].recomputation,'held');assert.equal(forged.rows[0].coverage,null);reviewed++;
 const reordered=structuredClone(a);reordered.rows.reverse();reordered.queryAudit.groups.reverse();const cells=reordered.queryAudit.longPivot.coverage.cells;
 reordered.queryAudit.longPivot.coverage.cells=[];for(const row of reordered.rows)for(const label of reordered.headers.slice(1))reordered.queryAudit.longPivot.coverage.cells.push(cells.find(c=>c.category===row[0]&&c.series===label));assert.ok(Refresh.verifyProject(reordered));const order=await run([wrap(reordered),wrap(b)]);assert.equal(order.rows[0].status,'verified');reviewed++;
 for(const [mut,status] of [[p=>p.rows[0][1]=121,'inconsistent-record'],[p=>p.queryAudit.longPivot.coverage.cells[0].recordOrdinals=[2,2],'inconsistent-record'],[p=>p.queryAudit.longPivot.source.size++,'source-reconstruction-held'],[p=>p.queryAudit.longPivot.source.bom=true,'source-reconstruction-held'],[p=>p.locked=true,'unsupported'],[p=>p.markers=[{}],'unsupported'],[p=>p.comparisonAnnotation={},'unsupported'],[p=>p.queryAudit=null,'inconsistent-record'],[p=>p.source='Wrong source designation','inconsistent-record'],[p=>{p.source='Manual';p.queryAudit=null},'no-evidence'],[p=>p.queryAudit={wideReport:{}},'unsupported'],[p=>p.infographic={blocks:[]},'unsupported']]){
  const p=structuredClone(a);mut(p);const x=await run([wrap(p),wrap(b)]);assert.equal(x.rows[0].status,status);assert.equal(x.rows[1].status,'verified');reviewed++;
 }
 const stray=oldCsv.replace('Revenue','Revenue,privateNote').split('\n').map((l,i)=>i?l+',PRIVATE_SENTINEL_741':l).join('\n');
 const ff=file(stray),cc=await Pivot.inspect(ff),mm=map(),rr=await Pivot.preview(ff,cc,mm),dd=await Pivot.confirm(ff,cc,mm,rr,options());
 const withPrivate=projectBuilder(dd,initial,{projectName:'Management Report'},p=>Array.isArray(p.rows));const privateReview=await run([wrap(withPrivate),wrap(structuredClone(withPrivate))],scope,ff);assert.equal(privateReview.verified,2);assert.ok(!JSON.stringify(privateReview).includes('PRIVATE_SENTINEL_741')&&!JSON.stringify(privateReview).includes('privateNote'));reviewed++;
 await held(()=>run(slides,[0,0]),/distinct/);await held(()=>run(slides,[0,2]),/visible/);await held(()=>run(slides,[0]),/2–10/);await held(()=>run([wrap(a),wrap(a)]),/distinct/);await held(()=>run(slides,scope,file(oldCsv),' '),/period/);await held(()=>run(slides,scope,file(oldCsv),period,async()=>true),/current/);
 await held(()=>run(slides,scope,file(oldCsv),period,()=>false),/changed/);await held(()=>run(slides,scope,file(oldCsv),period,()=>Promise.resolve(true)),/changed/);await held(()=>run(slides,scope,file(oldCsv),period,()=>{outside.title='Changed';return true}),/changed/);outside.title='Outside';
 const s=[0,1],pending=run(slides,s);s.reverse();await held(()=>pending,/changed/);
 const current=await run(slides);outside.rows=structuredClone(outside.rows);assert.ok(!Board.isCurrent(current));
 const race1=run(slides),race2=run(slides);await held(()=>race1,/changed/);assert.equal((await race2).verified,2);
 let active=true;const revoked=await run(slides,scope,file(oldCsv),period,()=>active);active=false;assert.ok(!Board.isCurrent(revoked));
 const fake=file(oldCsv);Object.defineProperty(fake,'arrayBuffer',{value:()=>Promise.resolve(new ArrayBuffer(1))});await held(()=>run(slides,scope,fake),/exact local/);
 await held(()=>run(slides,scope,file('x,y\n1,2')),/headers/);
 if(process.argv[2]){
  const packet=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),expected=['verified','source-name-mismatch','different-source-bytes','period-mismatch','different-source-bytes','verified','inconsistent-record','inconsistent-record','source-reconstruction-held','unsupported','hidden','no-evidence','inconsistent-record','inconsistent-record'];
  assert.equal(packet.fixtures.length,expected.length);
  for(const [i,f] of packet.fixtures.entries()){
   const originalName=f.project.title,p=structuredClone(f.project),source=file(f.source.rawCSV,f.source.name),pair=[wrap(p),wrap(structuredClone(p))];
   assert.equal(hash(f.source.rawCSV),f.source.sha256);assert.equal(p.title,originalName);
   if(expected[i]==='hidden'){await assert.rejects(()=>run(pair,scope,source,f.source.declaredPeriod),/visible/);continue}
   const r=await run(pair,scope,source,f.source.declaredPeriod);assert.equal(r.rows[0].status,expected[i],f.id);assert.equal(r.rows[1].status,expected[i],f.id);
   if(i===4)assert.equal(r.rows[0].period,'different');
   // A retained grouped source designation with missing audit is inconsistent,
   // rather than an ordinary slide that merely has no grouped evidence.
   if(i===12)assert.equal(r.rows[0].audit,'inconsistent');
   if(i===8)assert.equal(r.rows[0].audit,'internally-consistent');
  }
  console.log('PASS 14 independently prepared Gemma ordinary fixture cases against actual coverage kernel.');
 }
 assert.deepEqual(a,old);
 console.log('PASS snapshot coverage '+reviewed+' ordinary reviewed cases / '+helds+' whole-scope holds; exact real grouped producer, byte/name/period distinction, internally coherent wrong source reconstruction, hidden/excluded and zero/null/absent, no unrelated fields or mutation.');
})().catch(e=>{console.error(e);process.exitCode=1});
