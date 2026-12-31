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
const Portable=require('../executive-summary-portable.js');
const portableSource=fs.readFileSync(path.join(root,'executive-summary-portable.js'),'utf8'),hashSection=portableSource.slice(portableSource.indexOf('const K=Uint32Array'),portableSource.indexOf('function resolvePreparation('));
const digestSync=Function('const fail=m=>{throw Error(m)};'+hashSection+';return digestSync')();
(async()=>{
 for(const value of ['','abc','你好世界','🔬𝄞',JSON.stringify('\ud800'),JSON.stringify('\udc00'),...Array.from({length:16},(_,i)=>'a'.repeat([54,55,56,57,62,63,64,65,118,119,120,121,126,127,128,129][i])),'漢字🌍'.repeat(16384),'a'.repeat(1024*1024)]){const expected=hash(value);assert.equal(digestSync(value),expected);assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex'),expected)}
 assert.equal(digestSync('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 const a=await grouped(),[b,c]=await wide(),other={...structuredClone(initial),title:'Other manual chart'},slides=[wrap(a),wrap(other),wrap(b),wrap(c)],scope=[0,2];
 const before=JSON.stringify(slides);
 const create=(ss=slides,fs=facts(),current=()=>true)=>Portable.reviewCreation(ss,scope,fs,current);
 const r=await create();assert.equal(r.status,'review-required',r.reason);
 assert.equal(r.configPreview.bindings.length,2);assert.match(r.configPreview.configSHA256,/^[0-9a-f]{64}$/);
 assert.doesNotMatch(JSON.stringify(r.configPreview),/storedValue|numerator|denominator|recordOrdinals|sentences|PRIVATE_SENTINEL|Recorded /);
 assert.equal(JSON.stringify(slides),before);assert(!Object.isFrozen(a));
 const rclone=structuredClone(r);assert.equal(Portable.confirmCreation(rclone,{approved:true}).status,'needs-review');
 const auth=Portable.confirmCreation(r,{approved:true});assert.equal(auth.status,'authorized');
 assert.equal(Portable.confirmCreation(r,{approved:true}).status,'needs-review');
 const config=JSON.parse(JSON.stringify(auth.config)),reopened=JSON.parse(before);
 const resolved=await Portable.resolve(reopened,config);assert.equal(resolved.status,'resolved',resolved.reason);assert.deepEqual(Portable.resolveSync(reopened,config),resolved);
 assert.deepEqual(resolved.sentences.map(x=>x.result.exact),[{numerator:'120',denominator:'1'},{numerator:'1',denominator:'5'}]);
 assert.equal(await Promise.resolve(JSON.stringify(reopened)),before);
 const equivalent=JSON.parse(before);equivalent[0]=wrap(JSON.parse(JSON.stringify(a)));assert.equal((await Portable.resolve(equivalent,config)).status,'resolved');
 const appended=JSON.parse(before);appended.push(wrap({...structuredClone(initial),title:'Summary slide placeholder'}));assert.equal((await Portable.resolve(appended,config)).status,'resolved');
 let holds=0;
 async function held(ss,cc=config,current=()=>true){const got=await Portable.resolve(ss,cc,current);assert.equal(got.status,'needs-review');assert.equal(Portable.resolveSync(ss,cc,()=>current()===true).status,'needs-review');assert(!got.sentences);assert(!got.config);holds++}
 for(const mut of [
  d=>d[0].project.rows[0][1]=121,
  d=>d[0].project.title='Changed',
  d=>d.splice(0,1),
  d=>[d[0],d[1]]=[d[1],d[0]],
  d=>d.push(structuredClone(d[0])),
  d=>{const other=structuredClone(d[0]);other.project.comparisonChartId='chart:rev-other';d.push(other)},
  d=>{d[0].hidden=true;d[0].project.skipPresentation=true},
  d=>d[2].project.comparisonChartId='chart:something',
  d=>d[0].project.comparisonIdentityConflict=true,
  d=>d[3].project.rows[0][1]=NaN,
 ]){const d=JSON.parse(before);mut(d);await held(d)}
 for(const mut of [
 c=>c.version=2,c=>c.bindings[0].slideIndex=1,c=>c.bindings[0].fact.points[0].category='Feb',
 c=>c.bindings[0].projectSHA256='0'.repeat(64),c=>c.configSHA256='0'.repeat(64),c=>c.bindings[0].fact.text='injected claim',
 c=>c.bindings[0].fact.basis.unit='USD',c=>c.extra='unexpected',c=>c.bindings.pop(),
 ]){const t=structuredClone(config);mut(t);await held(reopened,t)}
 await held(reopened,config,()=>false);
 let switched=0;await held(reopened,config,()=>++switched===1);
 // Force transient mutation between source digest and config digest. The
 // approved configuration must be the exact original reviewed declaration.
 const raceFacts=facts(),oldPoint=raceFacts[0].points[0],originalDigest=crypto.subtle.digest,realDigest=originalDigest.bind(crypto.subtle);let calls=0;
 crypto.subtle.digest=(...args)=>{calls++;if(calls===1)raceFacts[0].points[0]={rowIndex:1,category:'Feb'};if(calls===3)raceFacts[0].points[0]=oldPoint;return realDigest(...args)};
 try{const raced=await create(slides,raceFacts);assert.equal(raced.status,'review-required');assert.equal(calls,3);const accepted=Portable.confirmCreation(raced,{approved:true});assert.equal(accepted.status,'authorized');assert.equal(accepted.config.bindings[0].fact.points[0].category,'Jan');assert.equal(Portable.resolveSync(slides,accepted.config).sentences[0].result.display,'120')}finally{crypto.subtle.digest=originalDigest;raceFacts[0].points[0]=oldPoint}
 const decline=await create();assert.equal(Portable.confirmCreation(decline,{approved:false}).status,'needs-review');assert.equal(Portable.confirmCreation(decline,{approved:true}).status,'needs-review');
 const stale=await create();a.title='Edited';assert.equal(Portable.confirmCreation(stale,{approved:true}).status,'needs-review');a.title=JSON.parse(before)[0].project.title;
 const one=await create();const two=await create();assert.equal(Portable.confirmCreation(one,{approved:true}).status,'needs-review');assert.equal(Portable.confirmCreation(two,{approved:true}).status,'authorized');
 const duplicate=JSON.parse(before);duplicate.push(structuredClone(duplicate[0]));assert.equal((await create(duplicate)).status,'needs-review');
 const identifiable=JSON.parse(before);identifiable[0].project.comparisonChartId='chart:abc';const withId=await create(identifiable),idAuth=Portable.confirmCreation(withId,{approved:true});assert.equal(idAuth.status,'authorized');assert.equal(idAuth.config.bindings[0].stableChartId,'chart:abc');assert.equal((await Portable.resolve(structuredClone(identifiable),idAuth.config)).status,'resolved');
 const dupId=structuredClone(identifiable);dupId[3].project.comparisonChartId='chart:abc';await held(dupId,idAuth.config);assert.equal((await create(dupId)).status,'needs-review');
 const huge=await wide(wideCsv.replace('.1,PRIVATE_SENTINEL','-1e100,PRIVATE_SENTINEL').replace('.3,PRIVATE_SENTINEL','1e100,PRIVATE_SENTINEL'));const precisionDeck=JSON.parse(before);precisionDeck[2]=wrap(huge[0]);assert.equal((await create(precisionDeck)).status,'needs-review');
 console.log('PASS portable executive summary: exact reopen, equivalent content, append, one-shot review, stable ID and '+holds+' resolve holds; precision and stale/duplicate approval held');
})().catch(e=>{console.error(e);process.exitCode=1});
