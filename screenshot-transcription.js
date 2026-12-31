// Manual printed-value transcription; no OCR, pixel estimates, provenance verification or persistence.
(function(root){
'use strict';
const fail=m=>{throw Error(m)},own=(v,k)=>Object.hasOwn(v,k),fields=(v,ks)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===ks.length&&ks.every(k=>{const d=Object.getOwnPropertyDescriptor(v,k);return d?.enumerable&&own(d,'value')});
const dense=(v,min,max)=>Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=min&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.getOwnPropertyDescriptor(v,String(i))).every(d=>d?.enumerable&&own(d,'value'));
const safe=(v,max=120)=>typeof v==='string'&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v);
const norm=v=>v.normalize('NFKC').toLowerCase(),uint=v=>Number.isSafeInteger(v)&&v>=0,sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),dim=v=>uint(v)&&v>=1&&v<=32768;
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
const canonicalDecimal=t=>{const [whole,fraction='']=t.split('.'),f=fraction.replace(/0+$/,'');return whole+(f?'.'+f:'')};
function value(t){
 if(typeof t!=='string'||t.length>24||! /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]{1,6})?$/.test(t))fail('Enter a complete printed signed decimal (up to six fractional digits); no formulas, separators or exponent.');
 const c=canonicalDecimal(t),n=Number(c);
 if(!Number.isFinite(n)||Object.is(n,-0)||Math.abs(n)>1e12||c.replace(/[-.]/g,'').replace(/^0+/,'').length>15||String(n)!==c)fail('Printed value exceeds exact decimal bounds or negative zero is ambiguous.');
 return n;
}
function normalize(input){
 const t=input;
 if(!fields(t,['image','scope','chartType','title','categoryHeader','seriesHeaders','axisUnit','rows'])||!fields(t.image,['sha256','epoch','width','height','size'])||!sha(t.image.sha256)||!uint(t.image.epoch)||!dim(t.image.width)||!dim(t.image.height)||t.image.width*t.image.height>100000000||!uint(t.image.size)||t.image.size<16||t.image.size>25*1024*1024)fail('Choose the current bounded decoded static image.');
 const s=t.scope;if(!fields(s,['slideId','projectRevision','requestEpoch','target'])||typeof s.slideId!=='string'||! /^[a-zA-Z0-9_-]{1,100}$/.test(s.slideId)||!uint(s.projectRevision)||!uint(s.requestEpoch)||s.requestEpoch!==t.image.epoch||s.target!=='ordinary-chart')fail('Choose the exact current ordinary chart target.');
 if(!['line','bar'].includes(t.chartType)||!safe(t.title)||!safe(t.categoryHeader,80)||!safe(t.axisUnit,80)||!dense(t.seriesHeaders,1,t.chartType==='line'?2:1)||!t.seriesHeaders.every(h=>safe(h,80))||new Set([t.categoryHeader,...t.seriesHeaders].map(norm)).size!==t.seriesHeaders.length+1||!dense(t.rows,1,500))fail('Enter a complete chart title, distinct headers, unit, and 1–500 categories.');
 const seen=new Set(),rows=[],entered=[];
 for(const r of t.rows){if(!dense(r,t.seriesHeaders.length+1,t.seriesHeaders.length+1)||!safe(r[0])||seen.has(norm(r[0])))fail('Enter each distinct nonblank category in visible order with every series value.');seen.add(norm(r[0]));rows.push([r[0],...r.slice(1).map(value)]);entered.push([...r]);}
 return freeze({request:{image:{...t.image},scope:{...s},chartType:t.chartType,title:t.title,categoryHeader:t.categoryHeader,seriesHeaders:[...t.seriesHeaders],axisUnit:t.axisUnit,rows:entered},rows,canApply:false,estimated:false,verified:false,warning:'Values manually transcribed by the user from the selected image. Not OCR, independently verified, or authenticated source data.'});
}
async function verify(file,t,current){
 // Boundary: the existing raster decoder validates PNG/JPEG/WebP static type and dimensions before this pure review.
 // Re-read exact selected File bytes rather than relying on a displayed filename or previously cached digest.
 if(!(file instanceof File)||Object.getOwnPropertyDescriptor(Blob.prototype,'size').get.call(file)!==t.image.size||typeof current!=='function'||current()!==true)fail('Current selected image or chart target changed. Review again.');
 const bytes=await Blob.prototype.arrayBuffer.call(file);if(bytes.byteLength!==t.image.size||current()!==true)fail('Current selected image or chart target changed. Review again.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==t.image.sha256||current()!==true)fail('Current selected image or chart target changed. Review again.');
}
const receipts=new WeakMap();
async function review(file,input,current){const proof=normalize(input);const snapshot=JSON.stringify(proof);await verify(file,proof.request,current);if(JSON.stringify(normalize(input))!==snapshot||current()!==true)fail('Current transcription changed. Review again.');receipts.set(proof,{file,current,snapshot});return proof;}
async function confirm(file,input,proof,{approved=false,current,approvalCurrent}={}){
 const receipt=receipts.get(proof);if(!receipt)fail('Review the exact current transcription again.');
 // Retire on every attempt, including refused, stale or concurrent approval.
 receipts.delete(proof);
 const live=()=>typeof approvalCurrent==='function'&&approvalCurrent()===true&&current()===true;
 if(approved!==true||current!==receipt.current||file!==receipt.file||JSON.stringify(normalize(input))!==receipt.snapshot||!live())fail('Current transcription or approval changed. Review again.');
 await verify(file,proof.request,live);
 if(JSON.stringify(normalize(input))!==receipt.snapshot||!live())fail('Current transcription or approval changed. Review again.');
 const t=proof.request;
 return freeze({kind:'reviewedManualImageTranscription',scope:t.scope,image:t.image,patch:{type:t.chartType,title:t.title,subtitle:'User-transcribed image values',xTitle:t.categoryHeader,yTitle:t.axisUnit,headers:[t.categoryHeader,...t.seriesHeaders],rows:proof.rows,source:'User-transcribed image · not independently verified',sourceNote:'User-entered printed values; not independently verified source data.',link:''},estimated:false,verified:false,note:proof.warning});
}
const api=Object.freeze({review,confirm});if(typeof module==='object'&&module.exports)module.exports=api;else root.ChartformScreenshotTranscription=api;
})(globalThis);
