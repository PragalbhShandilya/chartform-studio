(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports;
// Read-only diagnostic over upstream verified metadata; never an approval.
const declarations=['chartUnit','sourceUnit','chartPeriod','sourcePeriod'];
const fields=['slideTitle','seriesName','worksheetName','sourceKey','sourceMetric',...declarations];
const slotKey=(n,k)=>'slot'+n+k[0].toUpperCase()+k.slice(1);
const recipeKeys=n=>['kind','version','format','count',...Array.from({length:n},(_,i)=>fields.map(k=>slotKey(i+1,k))).flat()];
const currentKeys=['originalSha','sourceSha','entries','coverageMode','eligibleSlides','sheetNames'];
const entryKeys=['identity','sourceSha','title','worksheet','sheetSelectable','seriesName','seriesId','formula','verified','seriesCatalog','headers','chartKeys','sourceKeys','types','confirmation'];
const identityKeys=['sha256','slideNumber','slidePart','frameId','chartPart','workbookPart'];
const unsafe=/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u;
const label=s=>typeof s==='string'&&s.length>0&&s.length<=160&&s===s.trim()&&!unsafe.test(s)&&/[^\p{White_Space}\p{M}\u2800]/u.test(s);
const near=s=>s.normalize('NFKC').toLowerCase(),sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const numId=s=>typeof s==='string'&&/^\d+$/.test(s);
const slideNum=n=>Number.isInteger(n)&&n>=1&&n<=30;
const safePart=s=>typeof s==='string'&&s.length>0&&s.length<=500&&s.split('/').every(v=>v!=='.'&&v!=='..'&&/^[A-Za-z0-9_.\[\]-]+$/.test(v));
const fail=code=>{throw Error(code)};
function obj(x,keys){
 if(!x||Object.getPrototypeOf(x)!==Object.prototype||Reflect.ownKeys(x).length!==keys.length)fail('invalid-shape');
 const out={};for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!Object.hasOwn(d,'value'))fail('invalid-shape');out[k]=d.value;}return out;
}
function arr(x,max){
 if(!Array.isArray(x)||Object.getPrototypeOf(x)!==Array.prototype||x.length>max||Reflect.ownKeys(x).length!==x.length+1)fail('invalid-array');
 const out=[];for(let i=0;i<x.length;i++){const d=Object.getOwnPropertyDescriptor(x,String(i));if(!d||!Object.hasOwn(d,'value'))fail('invalid-array');out.push(d.value);}return out;
}
const unique=xs=>xs.length>0&&xs.every(label)&&new Set(xs.map(near)).size===xs.length;
const matching=d=>declarations.every(k=>label(d[k]))&&d.chartUnit===d.sourceUnit&&d.chartPeriod===d.sourcePeriod;
function diagnose(recipe,current){
 let activeSlot=0;
 try{
  const count=Object.getOwnPropertyDescriptor(recipe||{},'count')?.value;
  if(count!==4&&count!==5)fail('recipe-count');
  const r=obj(recipe,recipeKeys(count)),c=obj(current,currentKeys),issues=[],put=(slot,code)=>issues.push({slot,code});
  if(r.kind!=='chartform-native-large-report-recipe'||r.version!==1||r.format!=='xlsx-general')fail('invalid-recipe');
  const slots=Array.from({length:count},(_,i)=>Object.fromEntries(fields.map(k=>[k,r[slotKey(i+1,k)]])));
  if(slots.some(s=>fields.some(k=>!label(s[k]))||!matching(s)||near(s.sourceKey)===near(s.sourceMetric))||!unique(slots.map(s=>s.slideTitle)))fail('invalid-recipe-labels-or-declarations');
  if(!sha(c.originalSha)||!sha(c.sourceSha)||typeof c.coverageMode!=='boolean')fail('invalid-current-identity-or-mode');
  const entries=arr(c.entries,5);
  if(entries.length!==count)fail('current-slot-count');
  const eligible=arr(c.eligibleSlides,30).map(x=>obj(x,['slideNumber','title']));
  if(!eligible.length||eligible.some(x=>!slideNum(x.slideNumber)||!label(x.title))||new Set(eligible.map(x=>x.slideNumber)).size!==eligible.length)put(0,'eligible-catalog-invalid');
  const sheets=arr(c.sheetNames,500);
  if(!unique(sheets))put(0,'sheet-catalog-invalid-or-ambiguous');
  const seenSlides=new Set(),seenParts=new Set();let total=0;
  for(let n=0;n<count;n++){
   activeSlot=n+1;
   const s=slots[n],e=obj(entries[n],entryKeys),id=obj(e.identity,identityKeys);
   if(id.sha256!==c.originalSha||e.sourceSha!==c.sourceSha)put(activeSlot,'original-or-source-identity-mismatch');
   if(!slideNum(id.slideNumber)||!numId(id.frameId)||e.verified!==true)put(activeSlot,'current-frame-unverified');
   if(seenSlides.has(id.slideNumber))put(activeSlot,'duplicate-slide');
   seenSlides.add(id.slideNumber);
   for(const p of [id.slidePart,id.chartPart,id.workbookPart]){
    if(!safePart(p)){put(activeSlot,'invalid-package-part');continue;}
    const folded=p.toLowerCase();if(seenParts.has(folded))put(activeSlot,'shared-package-part');seenParts.add(folded);
   }
   if(e.title!==s.slideTitle||!label(e.title))put(activeSlot,'slot-slide-title-mismatch');
   if(eligible.every(x=>label(x.title))){
    const matches=eligible.filter(x=>near(x.title)===near(s.slideTitle));
    if(matches.length!==1||matches[0].title!==s.slideTitle||matches[0].slideNumber!==id.slideNumber)put(activeSlot,'visible-title-ambiguous-or-mismatched');
   }
   if(e.worksheet!==s.worksheetName||e.sheetSelectable!==true||!sheets.includes(e.worksheet))put(activeSlot,'slot-worksheet-mismatch-or-hidden');
   const seriesCatalog=arr(e.seriesCatalog,500).map(x=>obj(x,['id','name','formula','verified']));
   if(!unique(seriesCatalog.map(x=>x.name))||seriesCatalog.some(x=>!numId(x.id)||!label(x.formula))||new Set(seriesCatalog.map(x=>x.id)).size!==seriesCatalog.length)put(activeSlot,'series-catalog-invalid-or-ambiguous');
   const match=seriesCatalog.filter(x=>x.id===e.seriesId&&x.name===e.seriesName&&x.formula===e.formula&&x.verified===true);
   if(e.seriesName!==s.seriesName||!numId(e.seriesId)||!label(e.formula)||match.length!==1)put(activeSlot,'slot-series-identity-mismatch');
   const headers=arr(e.headers,32),chart=arr(e.chartKeys,200),source=arr(e.sourceKeys,200),types=arr(e.types,200).map(x=>arr(x,32));
   total+=source.length;
   const hOK=unique(headers),cOK=unique(chart),sOK=unique(source);
   if(!hOK)put(activeSlot,'headers-invalid-or-ambiguous');
   if(!cOK)put(activeSlot,'chart-categories-invalid-or-ambiguous');
   if(!sOK)put(activeSlot,'source-categories-invalid-or-ambiguous');
   if(types.length!==source.length||types.some(t=>t.length!==headers.length||t.some(x=>typeof x!=='string')))put(activeSlot,'typed-source-shape-mismatch');
   else if(hOK){
    for(const [name,type,code] of [[s.sourceKey,'text','source-key'],[s.sourceMetric,'numeric','source-metric']]){
     const col=headers.indexOf(name);if(col<0)put(activeSlot,code+'-missing');else if(types.some(t=>t[col]!==type))put(activeSlot,code+'-wrong-type');
    }
   }
   if(cOK&&sOK){
    const cs=new Set(chart),ss=new Set(source),folded=new Map(chart.map(x=>[near(x),x]));
    if(chart.some(x=>!ss.has(x)))put(activeSlot,'source-category-missing');
    if(source.some(x=>!cs.has(x)))put(activeSlot,'source-category-extra');
    if(source.some(x=>folded.has(near(x))&&folded.get(near(x))!==x))put(activeSlot,'source-category-near-collision');
   }
   const f=obj(e.confirmation,['confirmed',...declarations]);
   if(f.confirmed!==true||!matching(f))put(activeSlot,'fresh-declarations-required-or-mismatch');
  }
  if(total>1000)put(0,'total-row-cap');
  return {status:issues.length?'held':'ready-to-attempt-verifier',canApply:false,issues};
 }catch(e){return {status:'held',canApply:false,issues:[{slot:activeSlot,code:typeof e?.message==='string'?e.message:'invalid-input'}]};}
}
const api=Object.freeze({diagnose});if(common)module.exports=api;else root.ChartformReportDiagnostic=api;

})(globalThis);
