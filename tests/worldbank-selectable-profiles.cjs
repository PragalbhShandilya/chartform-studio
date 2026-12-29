'use strict';const assert=require('node:assert/strict'),fs=require('node:fs'),A=require('../worldbank-selectable-profiles.js'),D=require('../worldbank-source-profile-kernel.js'),enc=x=>new TextEncoder().encode(JSON.stringify(x)),clone=structuredClone,fetched='2026-12-30T00:00:00.000Z',iso={IND:['IN','India'],USA:['US','United States'],CHN:['CN','China'],GBR:['GB','United Kingdom']};let passed=0,refused=0;const ok=async fn=>{await fn();passed++},no=async(label,fn)=>{await assert.rejects(async()=>fn(),undefined,label);refused++};
const profiles=A.registry(),ids=Object.keys(profiles),qFor=(id)=>({indicatorId:id,countryIds:profiles[id].countries.slice(),startYear:profiles[id].start,endYear:profiles[id].end});
function valueFor(id,c,y){if(id==='SP.POP.TOTL')return (c==='IND'?1400000000:c==='USA'?330000000:1410000000)+y;if(id==='NY.GDP.MKTP.CD')return c==='CHN'&&y===2022?18316765021690.2:c==='IND'&&y===2022?3257326738089.27:1234567890.125;if(id==='NY.GDP.MKTP.KD.ZG')return c==='IND'&&y===2020?-5.77772470687303:c==='USA'&&y===2020?-2.081375977796:4.12567890123456;return c==='GBR'?45000.125:2450.123456789}
function fixture(q){const p=profiles[q.indicatorId],rows=[];for(const c of q.countryIds)for(let y=q.endYear;y>=q.startYear;y--)rows.push({indicator:{id:q.indicatorId,value:p.label},country:{id:iso[c][0],value:iso[c][1]},countryiso3code:c,date:String(y),value:valueFor(q.indicatorId,c,y),unit:'',obs_status:'',decimal:p.decimal});return [{page:1,pages:1,per_page:2000,total:rows.length,sourceid:'2',lastupdated:'2026-12-16'},rows]}
(async()=>{
 const synthetic=[];
 for(const id of ids){const q=qFor(id),x=fixture(q),r=await A.validate(q,enc(x),A.request(q).endpoint,fetched);assert.deepEqual(r.rows.map(r=>r.slice(1)),Array.from({length:q.endYear-q.startYear+1},(_,i)=>q.countryIds.map(c=>valueFor(id,c,q.startYear+i))));assert.equal(r.coverage.numeric,q.countryIds.length*(q.endYear-q.startYear+1));assert.equal(r.profile.label,profiles[id].label);assert.equal(r.profile.decimalMetadata,profiles[id].decimal);synthetic.push({id,rows:r.rows,synthetic:true});passed++}
 // Exact prior real-observed population sample is not a newly fabricated grid.
 const raw=new Uint8Array(fs.readFileSync(require('node:path').join(__dirname,'fixtures/worldbank-observed-population.json'))),realQ={indicatorId:'SP.POP.TOTL',countryIds:['IND','USA'],startYear:2020,endYear:2022},real=await A.validate(realQ,raw,A.request(realQ).endpoint,fetched);assert.equal(real.rawSHA256,'5f923ba13ce1e6bc1cad3268b4665b652a5ddac1ebed09570366a6eb3835a045');passed++;
 function subsets(a){const out=[];function add(prefix,rest){if(prefix.length)out.push(prefix);for(let i=0;i<rest.length;i++)add([...prefix,rest[i]],rest.filter((_,j)=>i!==j))}add([],a);return out}
 let selectorChecks=0,gridChecks=0;
 for(const id of ids){const p=profiles[id];for(const countryIds of subsets(p.countries))for(let startYear=p.start;startYear<=p.end;startYear++)for(let endYear=startYear;endYear<=p.end;endYear++){const q={indicatorId:id,countryIds,startYear,endYear},r=A.request(q);assert.equal(r.endpoint,'https://api.worldbank.org/v2/country/'+countryIds.join(';')+'/indicator/'+id+'?format=json&date='+startYear+':'+endYear+'&per_page=2000');assert.equal(r.expectedCount,countryIds.length*(endYear-startYear+1));selectorChecks++;
  if(selectorChecks%7===0){const x=fixture(q);x[1][0].value=null;if(x[1].length>1)x[1][1].value=0;const v=await A.validate(q,enc(x),r.endpoint,fetched);assert.equal(v.coverage.reportedNull,1);assert.equal(v.rows.flat().filter(x=>x===null).length,1);if(x[1].length>1)assert.equal(v.rows.flat().filter(x=>x===0).length,1);gridChecks++}
 }}
 const pop=qFor('SP.POP.TOTL'),gdp=qFor('NY.GDP.MKTP.CD'),growth=qFor('NY.GDP.MKTP.KD.ZG'),pcap=qFor('NY.GDP.PCAP.CD');
 for(const q of [{...pop,countryIds:['IND','USA','CHN','GBR']},{...pop,countryIds:['IND','GBR']},{...pcap,countryIds:['USA']},{...pcap,startYear:2019},{...pop,endYear:2023},{...pop,startYear:2018},{...pop,countryIds:['WLD']},{...pop,countryIds:['IND','IND']},{...pop,countryIds:['IND;USA']},{...pop,indicatorId:'FP.CPI.TOTL.ZG'},{...pop,url:'https://example.invalid'},{...pop,countryIds:['ind']}])await no('out-of-profile selector',()=>A.request(q));
 async function mutation(q,label,mut,when=fetched){const x=fixture(q);mut(x);await no(label,()=>A.validate(q,enc(x),A.request(q).endpoint,when))}
 for(const q of [pop,gdp,growth,pcap]){
  for(const [label,mut] of [['wrong indicator label',x=>x[1][0].indicator.value='Population growth (annual %)'],['wrong indicator ID',x=>x[1][0].indicator.id='WRONG'],['missing indicator label',x=>delete x[1][0].indicator.value],['missing ISO2',x=>delete x[1][0].country.id],['wrong ISO2',x=>x[1][0].country.id='ZZ'],['missing obs_status',x=>delete x[1][0].obs_status],['forecast marker',x=>x[1][0].obs_status='F'],['missing unit',x=>delete x[1][0].unit],['nonempty unit',x=>x[1][0].unit=profiles[q.indicatorId].unit],['wrong decimal metadata',x=>x[1][0].decimal=2],['string decimal metadata',x=>x[1][0].decimal=String(x[1][0].decimal)],['missing decimal metadata',x=>delete x[1][0].decimal],['missing grid row',x=>x[1].pop()],['duplicate grid row',x=>x[1][0]=clone(x[1][1])],['extra grid row',x=>x[1].push(clone(x[1][0]))],['numeric string',x=>x[1][0].value='1'],['boolean',x=>x[1][0].value=true],['missing value',x=>delete x[1][0].value],['unknown source',x=>x[0].sourceid='3'],['numeric source id',x=>x[0].sourceid=2],['missing source id',x=>delete x[0].sourceid],['missing provider date',x=>delete x[0].lastupdated],['future provider date',x=>x[0].lastupdated='2027-01-01'],['bad calendar date',x=>x[0].lastupdated='2026-02-31'],['unsafe magnitude',x=>x[1][0].value=Number.MAX_SAFE_INTEGER+1]])await mutation(q,label,mut);
  await ok(async()=>{const x=fixture(q);x[1][0].value=null;x[1][1].value=0;const r=await A.validate(q,enc(x),A.request(q).endpoint,fetched);assert.equal(r.coverage.reportedNull,1);assert(r.rows.some(row=>row.includes(0)))});
 }
 // Gemma's useful ideas corrected to complete exact schema; decimal metadata
 // does not constrain GDP/per-capita or growth fractional numeric values.
 await mutation(pop,'fractional population',x=>x[1][0].value=100.5);await mutation(pop,'negative population',x=>x[1][0].value=-1);await mutation(gdp,'negative GDP',x=>x[1][0].value=-500);await mutation(pcap,'negative GDP per capita',x=>x[1][0].value=-500);
 await ok(async()=>{const x=fixture(growth);x[1][0].value=-500;assert((await A.validate(growth,enc(x),A.request(growth).endpoint,fetched)).rows.some(row=>row.includes(-500)))});
 await ok(async()=>{const x=fixture(gdp);x[1][0].value=100.5;assert((await A.validate(gdp,enc(x),A.request(gdp).endpoint,fetched)).rows.some(row=>row.includes(100.5)))});
 await ok(async()=>{const x=fixture(pcap);x[1][0].value=50000.123456;assert((await A.validate(pcap,enc(x),A.request(pcap).endpoint,fetched)).rows.some(row=>row.includes(50000.123456)))});
 await no('explicit fetched time missing',()=>A.validate(pop,enc(fixture(pop)),A.request(pop).endpoint,undefined));await no('future provider date relative to fetched time',()=>A.validate(pop,enc(fixture(pop)),A.request(pop).endpoint,'2026-12-15T23:59:59.999Z'));await no('arbitrary URL',()=>A.validate(pop,enc(fixture(pop)),'https://example.invalid',fetched));await no('source query injection',()=>A.validate(pop,enc(fixture(pop)),A.request(pop).endpoint+'&source=2',fetched));
 const s=A.createSession(),scope={chartId:'ordinary1',projectRevision:2,requestEpoch:4},after={...scope,projectRevision:3},url=A.request(gdp).endpoint,bytes=enc(fixture(gdp)),input={request:gdp,rawBytes:bytes,responseURL:url,fetchedAt:fetched,scope,current:()=>true};
 const review=await s.previewNew(input),chart={headers:review.source.headers,rows:review.source.rows};assert.equal(review.canApply,false);passed++;
 await no('review clone',()=>s.bindCreated({review:clone(review),chart,scope:after,approved:true,current:()=>true}));
 const broad=D.createSession(),bad=fixture(gdp);bad[1][0].value=-1;const broadReview=await broad.previewNew({...input,rawBytes:enc(bad)});await no('broad session bypass',()=>s.bindCreated({review:broadReview,chart:{headers:broadReview.source.headers,rows:broadReview.source.rows},scope:after,approved:true,current:()=>true}));
 const bind=s.bindCreated({review,chart,scope:after,approved:true,current:()=>true});passed++;const next=fixture(gdp);next[1][0].value=null;next[1][1].value=0;const ri={binding:bind,chart,scope:after,rawBytes:enc(next),responseURL:url,fetchedAt:fetched,current:()=>true,approvedReviewOnly:true},r=await s.previewRefresh(ri);assert.equal(r.canApply,false);assert.equal(r.canMerge,false);assert(r.groups.some(v=>v.status==='value-to-reported-null'));assert(r.groups.some(v=>v.after===0));passed++;
 await no('stale binding',()=>s.previewRefresh({...ri,scope:{...after,projectRevision:4}}));await no('forged binding',()=>s.previewRefresh({...ri,binding:clone(bind)}));await no('cross-session binding',()=>A.createSession().previewRefresh(ri));await no('wrong current chart',()=>s.previewRefresh({...ri,chart:{...chart,rows:chart.rows.slice(1)}}));await no('unrequested review',()=>s.previewRefresh({...ri,approvedReviewOnly:false}));
 let k=0;const drift=ri.rawBytes.slice();await no('mutable source during refresh',()=>s.previewRefresh({...ri,rawBytes:drift,current:()=>{if(++k===2)drift[10]^=1;return true}}));k=0;const drift2=bytes.slice();await no('mutable source during creation',()=>s.previewNew({...input,rawBytes:drift2,current:()=>{if(++k===2)drift2[10]^=1;return true}}));
 // QA-held races: old wrapper observed mutable callers only after first await
 // and checked raw before its final callback. Reproduce mutation in actual
 // asynchronous validation and each callback boundary, with strict metadata.
 assert.equal(review.source.localFetchedAt,fetched);assert.equal(review.source.profile.indicatorId,gdp.indicatorId);
 assert.equal(bind.localFetchedAt,fetched);assert.equal(bind.profile.unit,'Current US$');
 assert.equal(r.originalLocalFetchedAt,fetched);assert.equal(r.currentLocalFetchedAt,fetched);assert.equal(r.profile.indicatorId,gdp.indicatorId);
 const newA=()=>({...input,request:clone(gdp),scope:clone(scope),rawBytes:bytes.slice(),current:()=>true});
 const refreshA=()=>({...ri,scope:clone(after),chart:clone(chart),rawBytes:ri.rawBytes.slice(),current:()=>true});
 async function race(label,make,run,change){const a=make(),promise=run(a);change(a);await no(label,()=>promise)}
 await race('QA new scope drift during validation',newA,a=>s.previewNew(a),a=>Object.assign(a.scope,{chartId:'chartB',projectRevision:99,requestEpoch:99}));
 await race('new request selector drift',newA,a=>s.previewNew(a),a=>a.request.countryIds.reverse());
 await race('new raw pointer drift',newA,a=>s.previewNew(a),a=>a.rawBytes=a.rawBytes.slice());
 await race('new fetch time drift',newA,a=>s.previewNew(a),a=>a.fetchedAt='2026-12-31T00:00:00.000Z');
 await race('new response URL drift',newA,a=>s.previewNew(a),a=>a.responseURL+='&source=2');
 await race('refresh stale initial scope then repaired',()=>({...refreshA(),scope:{...after,projectRevision:999}}),a=>s.previewRefresh(a),a=>a.scope.projectRevision=after.projectRevision);
 await race('refresh stale initial chart then repaired',()=>({...refreshA(),chart:{headers:clone(chart.headers),rows:clone(chart.rows.slice(1))}}),a=>s.previewRefresh(a),a=>a.chart.rows=clone(chart.rows));
 await race('refresh current chart drift',refreshA,a=>s.previewRefresh(a),a=>a.chart.rows[0][1]=123);
 await race('refresh current scope drift',refreshA,a=>s.previewRefresh(a),a=>a.scope.requestEpoch++);
 await race('refresh raw drift',refreshA,a=>s.previewRefresh(a),a=>a.rawBytes[10]^=1);
 await race('refresh timestamp drift',refreshA,a=>s.previewRefresh(a),a=>a.fetchedAt='2026-12-31T00:00:00.000Z');
 // Probe exact positive callback counts, then corrupt on each possible call,
 // including the last (original QA fifth-call reproduction also covered).
 for(const [name,make,run] of [['new',newA,a=>s.previewNew(a)],['refresh',refreshA,a=>s.previewRefresh(a)]]){
  let calls=0;const a=make();a.current=()=>{calls++;return true};await run(a);assert(calls>=5);passed++;
  for(let position=1;position<=calls;position++)for(const [label,change] of [['raw',a=>a.rawBytes[10]^=1],['scope',a=>a.scope.projectRevision++],['request or chart',a=>name==='new'?a.request.countryIds.reverse():a.chart.rows[0][1]=1],['callback error',()=>{throw Error('callback failed')}],['callback returns false',()=>false]]){
   const a=make();let n=0;a.current=()=>{if(++n===position){const result=change(a);if(result===false)return false}return true};
   await no(name+' '+label+' callback '+position+'/'+calls,()=>run(a))
  }
 }
 const fresh=await s.previewNew(newA()),freshChart={headers:fresh.source.headers,rows:fresh.source.rows};
 await no('forged guarded metadata',()=>s.bindCreated({review:{...fresh,source:{...fresh.source,localFetchedAt:'2026-12-31T00:00:00.000Z'}},chart:freshChart,scope:after,approved:true,current:()=>true}));
 let bc=0;const mutableAfter=clone(after);await no('bind callback changes scope',()=>s.bindCreated({review:fresh,chart:freshChart,scope:mutableAfter,approved:true,current:()=>{if(++bc===1)mutableAfter.chartId='wrong';return true}}));
 const guardedAgain=await s.previewNew(newA()),freshBound=s.bindCreated({review:guardedAgain,chart:freshChart,scope:after,approved:true,current:()=>true});
 await no('forged bound timestamp',()=>s.previewRefresh({...refreshA(),binding:{...freshBound,localFetchedAt:'2026-12-31T00:00:00.000Z'}}));
 const futureFetch='2026-12-31T00:00:00.000Z',freshRefresh=await s.previewRefresh({...refreshA(),binding:freshBound,fetchedAt:futureFetch});assert.equal(freshRefresh.originalLocalFetchedAt,fetched);assert.equal(freshRefresh.currentLocalFetchedAt,futureFetch);passed++;
 let gotGetter=false;const badScope={...scope};Object.defineProperty(badScope,'chartId',{enumerable:true,get(){gotGetter=true;return scope.chartId}});await no('scope getter held without invocation',()=>s.previewNew({...newA(),scope:badScope}));assert.equal(gotGetter,false);
 const shadowBytes=bytes.slice();Object.defineProperty(shadowBytes,'length',{get(){throw Error('Unexpected getter')}});await no('shadowed typed length held',()=>s.previewNew({...newA(),rawBytes:shadowBytes}));
 await no('oversized caller raw rejected before copy',()=>s.previewNew({...newA(),rawBytes:new Uint8Array(1024*1024+1)}));
 const shared=new Uint8Array(new SharedArrayBuffer(bytes.length));shared.set(bytes);await no('shared mutable buffer held',()=>s.previewNew({...newA(),rawBytes:shared}));
 // Identical-value replacement is not the original captured witness.
 await race('new scope identical reference replacement',newA,a=>s.previewNew(a),a=>a.scope=clone(a.scope));
 await race('new request identical reference replacement',newA,a=>s.previewNew(a),a=>a.request=clone(a.request));
 await race('refresh scope identical reference replacement',refreshA,a=>s.previewRefresh(a),a=>a.scope=clone(a.scope));
 await race('refresh chart identical reference replacement',refreshA,a=>s.previewRefresh(a),a=>a.chart=clone(a.chart));
 for(const [name,make,run,keys] of [['new',newA,a=>s.previewNew(a),['scope','request']],['refresh',refreshA,a=>s.previewRefresh(a),['scope','chart']]]){
  let n=0;const probe=make();probe.current=()=>{n++;return true};await run(probe);
  for(const key of keys)for(const at of [1,n]){const a=make();let k=0;a.current=()=>{if(++k===at)a[key]=clone(a[key]);return true};await no(name+' callback identical reference replacement '+key+' '+at,()=>run(a))}
 }
 const br=await s.previewNew(newA()),ba={review:br,scope:clone(after),chart:clone(chart),approved:true,current:()=>{ba.chart=clone(ba.chart);return true}};await no('bind identical chart replacement',()=>s.bindCreated(ba));
 console.log(JSON.stringify({passed,refused,selectorChecks,gridChecks,exactOldObservedSample:real.rawSHA256}));
})().catch(e=>{console.error(e);process.exit(1)})
