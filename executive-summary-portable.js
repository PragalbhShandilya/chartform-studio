// Local portable content binding. SHA-256 detects inconsistent edits, not malicious
// re-signing, authorship, original source authenticity or object provenance.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,Summary=common?require('./executive-summary.js'):root.ChartformExecutiveSummary;
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k),fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,n)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length===n&&Reflect.ownKeys(v).length===n+1&&Array.from({length:n},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s),id=s=>s===null||typeof s==='string'&&/^chart:[a-z0-9_-]{1,64}$/.test(s);
function canonical(v){
 const ancestors=new Set();let count=300000,bytes=0;
 function word(s){bytes+=s.length;if(bytes>48*1024*1024)fail('Portable content exceeds bounds.');return s}
 function walk(x,depth){
  if(--count<0||depth>56)fail('Portable content exceeds bounds.');
  if(x===null||typeof x==='boolean'||typeof x==='string'||typeof x==='number'&&Number.isFinite(x)&&!Object.is(x,-0))return word(JSON.stringify(x));
  if(!x||typeof x!=='object'||ancestors.has(x))fail('Ordinary portable JSON values required.');
  ancestors.add(x);let result;
  if(Array.isArray(x)&&x.length<=1500&&dense(x,x.length))result='['+x.map(y=>walk(y,depth+1)).join(',')+']';
  else if(Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===Object.keys(x).length&&Object.keys(x).every(k=>own(Object.getOwnPropertyDescriptor(x,k),'value')))
   result='{'+Object.keys(x).sort().map(k=>word(JSON.stringify(k))+':'+walk(Object.getOwnPropertyDescriptor(x,k).value,depth+1)).join(',')+'}';
  else fail('Ordinary portable JSON values required.');
  ancestors.delete(x);return result
 }
 return walk(v,0)
}
async function digest(s){return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
function chartId(p){const x=own(p,'comparisonChartId')?p.comparisonChartId:null;if(!id(x)||p.comparisonIdentityConflict)fail('Invalid or conflicting stored chart identity.');return x}
function capture(slides){
 const source=canonical(slides),copy=JSON.parse(source);
 if(!dense(slides,slides?.length)||slides.length<2||slides.length>100||!copy.every(s=>fields(s,['name','hidden','project'])&&typeof s.name==='string'&&typeof s.hidden==='boolean'&&s.project&&Object.getPrototypeOf(s.project)===Object.prototype&&s.hidden===(s.project.skipPresentation===true)))fail('Current physical deck unavailable.');
 const refs=slides.map(s=>[s,s.project]);
 const contentWithoutId=copy.map(s=>{const {comparisonChartId,...p}=s.project;return canonical(p)});
 return {source,copy,refs,content:copy.map(s=>canonical(s.project)),contentWithoutId,ids:copy.map(s=>chartId(s.project))}
}
function still(slides,shot,current){
 try{return canonical(slides)===shot.source&&slides.every((s,i)=>s===shot.refs[i][0]&&s.project===shot.refs[i][1])&&current()===true&&canonical(slides)===shot.source&&slides.every((s,i)=>s===shot.refs[i][0]&&s.project===shot.refs[i][1])}catch{return false}
}
function unique(shot,i){const c=shot.contentWithoutId[i],x=shot.ids[i];return shot.contentWithoutId.filter(y=>y===c).length===1&&(x===null||shot.ids.filter(y=>y===x).length===1)}
const latest=new WeakMap(),receipts=new WeakMap();
const safeHeld=()=>Object.freeze({status:'needs-review',canApply:false,reason:'NEEDS REVIEW: exact portable source binding unavailable.'});
function request(f){return {slideIndex:f.slideIndex,mode:f.mode,series:{columnIndex:f.series.columnIndex,header:f.series.header},points:f.points.map(p=>({rowIndex:p.rowIndex,category:p.category})),basis:{measure:f.basis.measure,unit:f.basis.unit,scale:f.basis.scale,period:f.basis.period,snapshot:f.basis.snapshot},confirmed:true}}
async function reviewCreation(slides,scope,facts,current){
 if(slides&&typeof slides==='object')latest.delete(slides);
 try{
  const e={slides,scope,facts,current,shot:capture(slides)};
  latest.set(slides,e);
  const review=Summary.review(slides,scope,facts,()=>latest.get(slides)===e&&still(slides,e.shot,current));
  if(review.status!=='review-required')return safeHeld();
  e.review=review;
  const originals=review.sentences.map(f=>f.slideIndex);
  if(!originals.every(i=>unique(e.shot,i)))return safeHeld();
  // Snapshot exact reviewed declarations before yielding to the digest. A transient
  // change that is restored before the final owner check cannot change config.
  const requests=freeze(facts.map(request));
  if(!valid(e))return safeHeld();
  const bindings=await Promise.all(originals.map(async(i,j)=>({slideIndex:i,projectSHA256:await digest(e.shot.content[i]),stableChartId:e.shot.ids[i],fact:requests[j]})));
  const body={kind:'portableExecutiveSummary',version:1,bindings};
  const config=freeze({...body,configSHA256:await digest(canonical(body))});
  if(!valid(e))return safeHeld();
  const receipt=freeze({status:'review-required',canApply:false,sentences:review.sentences,precisionBasis:review.precisionBasis,configPreview:config});
  e.config=config;receipts.set(receipt,e);return receipt
 }catch{return safeHeld()}
}
function valid(e){return latest.get(e.slides)===e&&Summary.isCurrent(e.review)&&still(e.slides,e.shot,e.current)&&Summary.isCurrent(e.review)}
// Every approval attempt consumes its receipt, including declined/stale attempts.
function confirmCreation(receipt,{approved=false}={}){
 const e=receipts.get(receipt);if(!e)return safeHeld();
 receipts.delete(receipt);
 const ok=approved===true&&valid(e);if(latest.get(e.slides)===e)latest.delete(e.slides);
 return ok?freeze({status:'authorized',canApply:true,config:e.config}):safeHeld()
}
function validConfig(c){
 return fields(c,['kind','version','bindings','configSHA256'])&&c.kind==='portableExecutiveSummary'&&c.version===1&&sha(c.configSHA256)&&dense(c.bindings,2)&&c.bindings.every(b=>fields(b,['slideIndex','projectSHA256','stableChartId','fact'])&&Number.isSafeInteger(b.slideIndex)&&b.slideIndex>=0&&!Object.is(b.slideIndex,-0)&&sha(b.projectSHA256)&&id(b.stableChartId)&&fields(b.fact,['slideIndex','mode','series','points','basis','confirmed'])&&b.fact.slideIndex===b.slideIndex&&b.fact.confirmed===true)&&c.bindings[0].slideIndex!==c.bindings[1].slideIndex
}
// Synchronous SHA-256 for render-only use: checked against WebCrypto in the
// async creation/resolve path and pure fixtures. No cached numeric result.
const K=Uint32Array.from([
 0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
 0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
 0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
 0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const rot=(x,n)=>(x>>>n)|(x<<(32-n));
function digestSync(text){
 const src=new TextEncoder().encode(text);if(src.length>48*1024*1024)fail('Portable source too large.');
 const size=Math.ceil((src.length+9)/64)*64,bytes=new Uint8Array(size),view=new DataView(bytes.buffer);
 bytes.set(src);bytes[src.length]=128;view.setUint32(size-4,src.length*8);
 const h=Uint32Array.from([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),w=new Uint32Array(64);
 for(let off=0;off<size;off+=64){
  for(let i=0;i<16;i++)w[i]=view.getUint32(off+i*4);
  for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=w[i-16]+(rot(a,7)^rot(a,18)^(a>>>3))+w[i-7]+(rot(b,17)^rot(b,19)^(b>>>10))}
  let [a,b,c,d,e,f,g,j]=h;
  for(let i=0;i<64;i++){const s1=rot(e,6)^rot(e,11)^rot(e,25),ch=(e&f)^(~e&g),t1=(j+s1+ch+K[i]+w[i])>>>0,s0=rot(a,2)^rot(a,13)^rot(a,22),maj=(a&b)^(a&c)^(b&c),t2=(s0+maj)>>>0;j=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0}
  [a,b,c,d,e,f,g,j].forEach((x,i)=>h[i]+=x)
 }
 return [...h].map(x=>x.toString(16).padStart(8,'0')).join('')
}
function resolvePreparation(slides,config,current){
 const shot=capture(slides),original=canonical(config),c=JSON.parse(original);
 if(!validConfig(c))fail('Invalid config.');
 const {configSHA256,...body}=c;
 const proof=()=>still(slides,shot,current)&&canonical(config)===original;
 const bindings=c.bindings.map(b=>{const i=b.slideIndex;if(i>=shot.copy.length||shot.copy[i].hidden||!unique(shot,i)||shot.ids[i]!==b.stableChartId)fail('Invalid binding.');return [shot.content[i],b.projectSHA256]});
 return {shot,c,proof,bindings:[[canonical(body),configSHA256],...bindings]}
}
function resolved(p){
 if(!p.proof())return safeHeld();
 // Validate historical source evidence anew on a private snapshot.
 const r=Summary.review(p.shot.copy,p.c.bindings.map(b=>b.slideIndex),p.c.bindings.map(b=>b.fact),p.proof);
 if(r.status!=='review-required'||!Summary.isCurrent(r)||!p.proof())return safeHeld();
 return freeze({status:'resolved',canApply:false,sentences:r.sentences,precisionBasis:r.precisionBasis})
}
function resolveSync(slides,config,current=()=>true){
 try{const p=resolvePreparation(slides,config,current);if(!p.bindings.every(([s,h])=>digestSync(s)===h))return safeHeld();return resolved(p)}catch{return safeHeld()}
}
async function resolve(slides,config,current=()=>true){
 try{const p=resolvePreparation(slides,config,current);for(const [s,h] of p.bindings)if(await digest(s)!==h||!p.proof())return safeHeld();return resolved(p)}catch{return safeHeld()}
}
function isCurrentCreation(receipt){const e=receipts.get(receipt);return !!e&&valid(e)}
const api=Object.freeze({reviewCreation,confirmCreation,isCurrentCreation,resolve,resolveSync});
if(common)module.exports=api;else root.ChartformExecutiveSummaryPortable=api;
})(globalThis);
