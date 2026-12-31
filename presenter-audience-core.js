// Pure, opt-in display boundary. No DOM, storage, networking, window access or file access.
// Caller must supply fresh exact owner/view/source witness and actual trusted user gestures.
(function(root){'use strict';
const common=typeof module==='object'&&!!module.exports;
const command=common?require('./presenter-chart-command.js'):root.ChartformPresenterChartCommand;
const protocol='chartform-audience-v1',ttl=2500,handshakeTTL=8000,types=new Set(['bar','line','horizontal']),units=new Set(['USD','EUR','GBP','INR','count','units']),scales=new Set([1,1000,1000000,1000000000]);
const own=(o,k)=>Object.getOwnPropertyDescriptor(o,k),plain=o=>!!o&&typeof o==='object'&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null),data=d=>d&&Object.hasOwn(d,'value'),value=(o,k)=>{const d=own(o,k);if(!data(d))throw Error('missing own data');return d.value},keys=(o,expected)=>plain(o)&&Reflect.ownKeys(o).length===expected.length&&expected.every(k=>data(own(o,k)));
const allData=o=>plain(o)&&Reflect.ownKeys(o).every(k=>typeof k==='string'&&data(own(o,k)));
const arr=(a,min,max)=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length>=min&&a.length<=max&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>data(own(a,String(i)))).every(Boolean);
const text=(v,n,empty=false)=>typeof v==='string'&&(empty||v.length>0)&&v.length<=n&&v.trim()===v&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(v);
const norm=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const number=v=>typeof v==='number'&&Number.isFinite(v)&&!Object.is(v,-0)&&Math.abs(v)<=1e100&&(v===0||Math.abs(v)>=2.2250738585072014e-308);
// A confirmed answer retains the engine's exact canonical decimal string, not an inferred Number.
const decimal=v=>typeof v==='string'&&v.length<=450&&/^-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/.test(v)&&v!=='-0';
const chartKeys=['kind','type','title','subtitle','category','measure','categoryAxis','valueAxis','labels','values'],answerKeys=['kind','measure','geography','period','exactValue','unit','scale','basis'];
function validate(p){try{if(!plain(p))return null;const kind=value(p,'kind');if(kind==='chart'){
 if(!keys(p,chartKeys)||!types.has(p.type)||!text(p.title,240,true)||!text(p.subtitle,160,true)||!text(p.category,120)||!text(p.measure,120)||norm(p.category)===norm(p.measure)||!text(p.categoryAxis,90,true)||!text(p.valueAxis,90,true)||!arr(p.labels,2,100)||!arr(p.values,2,100)||p.labels.length!==p.values.length||!p.labels.every(v=>text(v,120))||new Set(p.labels.map(norm)).size!==p.labels.length||!p.values.every(number))return null;
 // Clone only the fixed fields. Original visible chart numbers are exact JS numeric observations.
 return Object.freeze({kind,type:p.type,title:p.title,subtitle:p.subtitle,category:p.category,measure:p.measure,categoryAxis:p.categoryAxis,valueAxis:p.valueAxis,labels:Object.freeze([...p.labels]),values:Object.freeze([...p.values])});
 }if(kind==='answer'){
 if(!keys(p,answerKeys)||!text(p.measure,120)||!text(p.geography,120)||!text(p.period,120)||!decimal(p.exactValue)||!units.has(p.unit)||!scales.has(p.scale)||!['mapped','declared'].includes(p.basis))return null;
 return Object.freeze({kind,measure:p.measure,geography:p.geography,period:p.period,exactValue:p.exactValue,unit:p.unit,scale:p.scale,basis:p.basis});
 }return null}catch{return null}}
function projectChart(p){try{if(!allData(p)||!arr(value(p,'headers'),2,2)||!arr(value(p,'rows'),2,100)||!p.rows.every(r=>arr(r,2,2))||(p.readout!=null&&!allData(p.readout))||!command?.eligible(p))return null;
 const categoryAxis=p.type==='horizontal'?p.yTitle:p.xTitle,valueAxis=p.type==='horizontal'?p.xTitle:p.yTitle;
 return validate({kind:'chart',type:p.type,title:value(p,'title'),subtitle:value(p,'subtitle'),category:p.headers[0],measure:p.headers[1],categoryAxis,valueAxis,labels:p.rows.map(r=>r[0]),values:p.rows.map(r=>r[1])});
 }catch{return null}}
function projectAnswer(r){try{if(!allData(r)||value(r,'status')!=='temporary-presenter-answer'||value(r,'canShow')!==true||value(r,'canApply')!==false||value(r,'canExport')!==false||!['single','sum'].includes(value(r,'operation'))||!allData(value(r,'basis'))||value(r.basis,'completeDeclared')!==true||typeof value(r.basis,'unitScaleMapped')!=='boolean')return null;
 // The actual owner must separately check proof.isCurrent and that this is the displayed confirmed receipt.
 return validate({kind:'answer',measure:value(r,'measure'),geography:value(r,'geography'),period:value(r,'period'),exactValue:value(r,'displayValue'),unit:value(r,'unit'),scale:value(r,'scale'),basis:r.basis.unitScaleMapped?'mapped':'declared'});
 }catch{return null}}
// Separate opt-in exact textual advanced displays. Ordinary validate/projectAnswer stay unchanged.
const advancedDecimal=v=>typeof v==='string'&&v.length<=451&&/^-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/.test(v)&&v!=='-0';
const signedInteger=v=>typeof v==='string'&&v.length<=1000&&/^(?:0|-?[1-9]\d*)$/.test(v),positiveInteger=v=>signedInteger(v)&&v!=='0'&&!v.startsWith('-');
const sign=v=>v==='0'?'zero':v.startsWith('-')?'negative':'positive',basisValue=v=>v==='mapped'||v==='declared';
const comparisonKeys=['kind','mode','measure','geography','period','left','right','difference','unit','scale','basis','percentage'],tableKeys=['kind','mode','measure','period','unit','scale','basis','rows'],operandKeys=['label','exactValue'],percentageKeys=['baseline','displayValue','exactNumerator','exactDenominator','approximate','direction'];
const displayLabel=v=>text(v,160),validOperand=o=>keys(o,operandKeys)&&displayLabel(o.label)&&advancedDecimal(o.exactValue),copyOperand=o=>Object.freeze({label:o.label,exactValue:o.exactValue});
function validPercentage(p,b,difference){return keys(p,percentageKeys)&&displayLabel(p.baseline)&&p.baseline===b.label&&sign(b.exactValue)==='positive'&&advancedDecimal(p.displayValue)&&signedInteger(p.exactNumerator)&&positiveInteger(p.exactDenominator)&&typeof p.approximate==='boolean'&&['negative','positive','zero'].includes(p.direction)&&p.direction===sign(p.exactNumerator)&&p.direction===sign(difference)&&(p.direction==='zero'?p.displayValue==='0'&&!p.approximate&&p.exactDenominator==='1':sign(p.displayValue)===p.direction||p.approximate&&p.displayValue==='0')}
function validateAdvanced(p){try{if(!plain(p))return null;const kind=value(p,'kind');if(kind==='comparison'){
 if(!keys(p,comparisonKeys)||!['geography','period','metric'].includes(p.mode)||!validOperand(p.left)||!validOperand(p.right)||norm(p.left.label)===norm(p.right.label)||!advancedDecimal(p.difference)||!units.has(p.unit)||!scales.has(p.scale)||!basisValue(p.basis))return null;
 const context=p.mode==='geography'?displayLabel(p.measure)&&p.geography===null&&displayLabel(p.period):p.mode==='period'?displayLabel(p.measure)&&displayLabel(p.geography)&&p.period===null:p.measure===null&&displayLabel(p.geography)&&displayLabel(p.period)&&p.basis==='mapped';if(!context||p.percentage!==null&&!validPercentage(p.percentage,p.right,p.difference))return null;
 const pct=p.percentage===null?null:Object.freeze({baseline:p.percentage.baseline,displayValue:p.percentage.displayValue,exactNumerator:p.percentage.exactNumerator,exactDenominator:p.percentage.exactDenominator,approximate:p.percentage.approximate,direction:p.percentage.direction});
 return Object.freeze({kind,mode:p.mode,measure:p.measure,geography:p.geography,period:p.period,left:copyOperand(p.left),right:copyOperand(p.right),difference:p.difference,unit:p.unit,scale:p.scale,basis:p.basis,percentage:pct});
 }if(kind==='table'){
 if(!keys(p,tableKeys)||!['geography','grouped'].includes(p.mode)||!displayLabel(p.measure)||!displayLabel(p.period)||!units.has(p.unit)||!scales.has(p.scale)||!basisValue(p.basis)||!arr(p.rows,2,10)||p.mode==='grouped'&&p.basis!=='mapped')return null;
 const grouped=p.mode==='grouped',rowKeys=grouped?[...operandKeys,'contributingRows']:operandKeys;if(!p.rows.every(r=>keys(r,rowKeys)&&displayLabel(r.label)&&advancedDecimal(r.exactValue)&&(!grouped||Number.isSafeInteger(r.contributingRows)&&r.contributingRows>=1&&r.contributingRows<=500))||new Set(p.rows.map(r=>norm(r.label))).size!==p.rows.length||grouped&&p.rows.reduce((n,r)=>n+r.contributingRows,0)>500)return null;
 return Object.freeze({kind,mode:p.mode,measure:p.measure,period:p.period,unit:p.unit,scale:p.scale,basis:p.basis,rows:Object.freeze(p.rows.map(r=>Object.freeze({label:r.label,exactValue:r.exactValue,...(grouped?{contributingRows:r.contributingRows}:{})})))});
 }return null}catch{return null}}
function projectAdvancedAnswer(r){try{
 if(!allData(r)||value(r,'canShow')!==true||value(r,'canApply')!==false||value(r,'canExport')!==false||!allData(value(r,'basis'))||value(r.basis,'completeDeclared')!==true||typeof value(r.basis,'unitScaleMapped')!=='boolean')return null;
 const status=value(r,'status'),unit=value(r,'unit'),scale=value(r,'scale'),basis=r.basis.unitScaleMapped?'mapped':'declared';if(!units.has(unit)||!scales.has(scale)||value(r,'displayUnit')!==unit+' × '+scale)return null;
 const modes={'temporary-presenter-comparison':'geography','temporary-presenter-period-comparison':'period','temporary-presenter-metric-comparison':'metric'};
 if(Object.hasOwn(modes,status)){
  const mode=modes[status],a=value(r,'operandA'),b=value(r,'operandB'),comparison=value(r,'comparison');if(!allData(a)||!allData(b)||!['difference','difference-and-percent'].includes(comparison)||value(r,'formula')!=='A − B')return null;
  const key=mode==='geography'?'geography':mode==='period'?'period':'measure',left={label:value(a,key),exactValue:value(a,'displayValue')},right={label:value(b,key),exactValue:value(b,'displayValue')};
  const measure=mode==='metric'?null:value(r,'measure'),geography=mode==='geography'?null:value(r,'geography'),period=mode==='period'?null:value(r,'period');
  if(mode==='period'&&(value(a,'geography')!==geography||value(b,'geography')!==geography||value(r,'periodA')!==left.label||value(r,'periodB')!==right.label)||mode==='metric'&&(value(a,'geography')!==geography||value(b,'geography')!==geography||value(a,'period')!==period||value(b,'period')!==period))return null;
  const p=value(r,'percentage');let percentage=null;if(comparison==='difference-and-percent'){
   if(!allData(p)||value(p,'formula')!=='(A − B) / B × 100'||value(p,'roundedToFractionalPlaces')!==(value(p,'approximate')===true?6:null))return null;
   percentage=Object.fromEntries(percentageKeys.map(k=>[k,value(p,k)]));
  }else if(p!==null)return null;
  return validateAdvanced({kind:'comparison',mode,measure,geography,period,left,right,difference:value(r,'difference'),unit,scale,basis,percentage});
 }
 const grouped=status==='temporary-presenter-grouped-breakdown';if(!grouped&&status!=='temporary-presenter-breakdown'||value(r,'scope')!=='all-eligible')return null;
 const rows=value(r,grouped?'groups':'observations');if(!arr(rows,2,10)||value(r,'categoryCount')!==rows.length||!rows.every(allData))return null;
 if(grouped&&(value(r,'order')!=='first-physical-occurrence'||basis!=='mapped'||value(r.basis,'additive')!==true||value(r.basis,'disjoint')!==true))return null;
 const projected=rows.map(row=>({label:value(row,'geography'),exactValue:value(row,'displayValue'),...(grouped?{contributingRows:value(row,'matchedRows')}:{})}));
 const safe=validateAdvanced({kind:'table',mode:grouped?'grouped':'geography',measure:value(r,'measure'),period:value(r,'period'),unit,scale,basis,rows:projected});
 if(!safe||grouped&&(!Number.isSafeInteger(value(r,'eligibleRows'))||safe.rows.reduce((n,row)=>n+row.contributingRows,0)!==r.eligibleRows))return null;return safe;
 }catch{return null}}
// Separate explicit scoped scalar/extremum extension. No host is enabled here.
const twoFilterKeys=['kind','measure','geography','secondField','secondLabel','period','exactValue','unit','scale','basis'];
const extremumKeys=['kind','mode','measure','period','exactValue','unit','scale','basis','winners'];
function compareExact(a,b){const parts=s=>{const [x,y='']=s.split('.');return {n:BigInt(x+y),scale:y.length}},x=parts(a),y=parts(b),scale=Math.max(x.scale,y.scale),d=x.n*10n**BigInt(scale-x.scale)-y.n*10n**BigInt(scale-y.scale);return d<0n?-1:d>0n?1:0}
function validateScoped(p){try{if(!plain(p))return null;const kind=value(p,'kind');if(kind==='two-filter'){
 if(!keys(p,twoFilterKeys)||![p.measure,p.geography,p.secondField,p.secondLabel,p.period].every(displayLabel)||!advancedDecimal(p.exactValue)||!units.has(p.unit)||!scales.has(p.scale)||p.basis!=='mapped')return null;
 return Object.freeze({kind,measure:p.measure,geography:p.geography,secondField:p.secondField,secondLabel:p.secondLabel,period:p.period,exactValue:p.exactValue,unit:p.unit,scale:p.scale,basis:p.basis});
 }if(kind==='extremum'){
 if(!keys(p,extremumKeys)||!['highest','lowest'].includes(p.mode)||!displayLabel(p.measure)||!displayLabel(p.period)||!advancedDecimal(p.exactValue)||!units.has(p.unit)||!scales.has(p.scale)||!basisValue(p.basis)||!arr(p.winners,1,10)||!p.winners.every(o=>validOperand(o)&&o.exactValue===p.exactValue)||new Set(p.winners.map(o=>norm(o.label))).size!==p.winners.length)return null;
 return Object.freeze({kind,mode:p.mode,measure:p.measure,period:p.period,exactValue:p.exactValue,unit:p.unit,scale:p.scale,basis:p.basis,winners:Object.freeze(p.winners.map(copyOperand))});
 }return null}catch{return null}}
function projectScopedAnswer(r){try{
 if(!allData(r)||value(r,'canShow')!==true||value(r,'canApply')!==false||value(r,'canExport')!==false||!allData(value(r,'basis'))||value(r.basis,'completeDeclared')!==true||typeof value(r.basis,'unitScaleMapped')!=='boolean')return null;
 const status=value(r,'status'),unit=value(r,'unit'),scale=value(r,'scale'),basis=r.basis.unitScaleMapped?'mapped':'declared',measure=value(r,'measure'),period=value(r,'period'),exactValue=value(r,'displayValue');if(!units.has(unit)||!scales.has(scale)||value(r,'displayUnit')!==unit+' × '+scale||!advancedDecimal(exactValue))return null;
 if(status==='temporary-presenter-two-filter'){
  const total=value(r,'worksheetRows'),counts=['excludedOtherPeriod','excludedOtherGeography','excludedOtherSecond'].map(k=>value(r,k));
  if(value(r,'operation')!=='two-filter-single'||value(r,'periodMode')!=='exact-filter'||basis!=='mapped'||value(r,'matchedRows')!==1||!Number.isSafeInteger(total)||total<1||total>500||counts.some(n=>!Number.isSafeInteger(n)||n<0||n>=total)||counts.reduce((a,b)=>a+b,1)!==total)return null;
  const source=value(r,'source'),cells=value(source,'cells'),excluded=value(source,'excluded');if(!allData(source)||!arr(cells,1,1)||!cells.every(allData)||!arr(excluded,total-1,total-1)||!excluded.every(allData))return null;
  const physicalRow=o=>value(o,'worksheetRow'),matched=physicalRow(cells[0]),seen=new Set([matched]),actual=[0,0,0],reasons=['other-period','other-geography','other-second-filter'];if(!Number.isSafeInteger(matched)||matched<2||matched>total+1)return null;for(const e of excluded){const n=physicalRow(e),i=reasons.indexOf(value(e,'reason'));if(!Number.isSafeInteger(n)||n<2||n>total+1||seen.has(n)||i<0)return null;seen.add(n);actual[i]++}if(seen.size!==total||actual.some((n,i)=>n!==counts[i]))return null;
  const header=value(r,'secondFilterHeader');if(![measure,value(r,'geographyHeader'),header,value(r,'periodHeader')].every(displayLabel)||new Set([measure,value(r,'geographyHeader'),header,value(r,'periodHeader')].map(norm)).size!==4||value(source,'metricHeader')!==measure)return null;
  return validateScoped({kind:'two-filter',measure,geography:value(r,'geography'),secondField:header,secondLabel:value(r,'secondFilter'),period,exactValue,unit,scale,basis});
 }
 if(status!=='temporary-presenter-extremum'||value(r,'scope')!=='all-eligible')return null;
 const mode=value(r,'extremum'),observations=value(r,'observations'),winners=value(r,'winners'),categoryCount=value(r,'categoryCount'),tieCount=value(r,'tieCount');if(!['highest','lowest'].includes(mode)||!arr(observations,2,10)||!observations.every(allData)||categoryCount!==observations.length||!arr(winners,1,10)||!winners.every(allData)||tieCount!==winners.length||value(r,'allEqual')!==(tieCount===categoryCount))return null;
 const row=o=>({label:value(o,'geography'),exactValue:value(o,'displayValue')}),all=observations.map(row),tied=winners.map(row);if(!all.every(validOperand)||new Set(all.map(o=>norm(o.label))).size!==all.length||!tied.every(validOperand))return null;
 const source=value(r,'source');if(!allData(source)||value(source,'metricHeader')!==measure)return null;const total=value(source,'worksheetRows'),excluded=value(source,'excludedOtherPeriod');if(!Number.isSafeInteger(total)||total<categoryCount||total>500||!Number.isSafeInteger(excluded)||excluded!==total-categoryCount)return null;
 const cellRow=o=>{const c=value(o,'cell');if(!allData(c))throw Error('physical observation required');return value(c,'worksheetRow')};let previous=1;for(const o of observations){const n=cellRow(o);if(!Number.isSafeInteger(n)||n<=previous||n>total+1)return null;previous=n}
 let best=all[0].exactValue;for(const o of all.slice(1)){const c=compareExact(o.exactValue,best);if(mode==='highest'?c>0:c<0)best=o.exactValue}if(best!==exactValue)return null;
 const complete=all.filter(o=>compareExact(o.exactValue,best)===0);if(complete.length!==tied.length||complete.some((o,i)=>o.label!==tied[i].label||o.exactValue!==tied[i].exactValue||cellRow(winners[i])!==cellRow(observations[all.indexOf(o)])))return null;
 return validateScoped({kind:'extremum',mode,measure,period,exactValue,unit,scale,basis,winners:tied});
 }catch{return null}}
// Separate literal-period display: only approved visible text, never the source proof.
// Geometry is derived locally, never sent. Valid but unplotable decimals remain exact table rows.
const seriesKeys=['kind','measure','geography','unit','scale','basis','rows'];
function validateSeries(p){try{
 if(!keys(p,seriesKeys)||p.kind!=='literal-series'||!displayLabel(p.measure)||!displayLabel(p.geography)||!units.has(p.unit)||!scales.has(p.scale)||!basisValue(p.basis)||!arr(p.rows,2,10)||!p.rows.every(validOperand)||new Set(p.rows.map(o=>norm(o.label))).size!==p.rows.length)return null;
 return Object.freeze({kind:p.kind,measure:p.measure,geography:p.geography,unit:p.unit,scale:p.scale,basis:p.basis,rows:Object.freeze(p.rows.map(copyOperand))});
 }catch{return null}}
function projectSeriesAnswer(r){try{
 if(!allData(r)||value(r,'status')!=='temporary-presenter-literal-series'||value(r,'canShow')!==true||value(r,'canApply')!==false||value(r,'canExport')!==false||value(r,'scope')!=='all-eligible'||value(r,'order')!=='physical-source'||value(r,'periodMode')!=='exact-filter'||!allData(value(r,'basis'))||value(r.basis,'completeDeclared')!==true||typeof value(r.basis,'unitScaleMapped')!=='boolean')return null;
 const unit=value(r,'unit'),scale=value(r,'scale'),measure=value(r,'measure'),geography=value(r,'geography'),basis=r.basis.unitScaleMapped?'mapped':'declared',source=value(r,'source'),observations=value(r,'observations'),count=value(r,'categoryCount');
 if(!units.has(unit)||!scales.has(scale)||value(r,'displayUnit')!==unit+' × '+scale||!allData(source)||value(source,'metricHeader')!==measure||!arr(observations,2,10)||count!==observations.length||!observations.every(allData))return null;
 if(![measure,value(r,'geographyHeader'),value(r,'periodHeader')].every(displayLabel)||new Set([measure,value(r,'geographyHeader'),value(r,'periodHeader')].map(norm)).size!==3)return null;
 const total=value(source,'worksheetRows'),excluded=value(source,'excludedOtherGeography');if(!Number.isSafeInteger(total)||total<count||total>500||!Number.isSafeInteger(excluded)||excluded!==total-count)return null;
 let previous=1;for(const o of observations){const c=value(o,'cell'),n=value(c,'worksheetRow'),otherPeriod=value(o,'excludedOtherPeriod'),otherGeo=value(o,'excludedOtherGeography');if(!allData(c)||!Number.isSafeInteger(n)||n<=previous||n>total+1||!Number.isSafeInteger(otherPeriod)||otherPeriod<0||!Number.isSafeInteger(otherGeo)||otherGeo<0||otherGeo>excluded||otherPeriod+otherGeo+1!==total)return null;previous=n}
 // Each other-geography row belongs to at most one of the listed literal periods.
 if(observations.reduce((n,o)=>n+value(o,'excludedOtherGeography'),0)>excluded)return null;
 return validateSeries({kind:'literal-series',measure,geography,unit,scale,basis,rows:observations.map(o=>({label:value(o,'period'),exactValue:value(o,'displayValue')}))});
 }catch{return null}}
// Compare exact decimal rational with a Number's canonical display string even if scientific notation.
function exactPlotNumber(raw){const n=Number(raw);if(!number(n))return null;const m=/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(n));if(!m)return null;const a=raw.split('.'),f=m[3]||'',rawInt=BigInt(a.join('')),rawScale=(a[1]||'').length,v=BigInt(m[1]+m[2]+f),vScale=f.length-Number(m[4]||0),scale=Math.max(rawScale,vScale,0);return rawInt*10n**BigInt(scale-rawScale)===v*10n**BigInt(scale-vScale)?n:null}
function plotLiteralSeries(payload){try{
 const p=validateSeries(payload);if(!p)return null;const values=p.rows.map(o=>exactPlotNumber(o.exactValue));if(values.some(v=>v===null))return null;
 const width=640,height=330,left=105,right=615,top=26,bottom=278,span=bottom-top,lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo,step=(right-left)/values.length;
 if(!Number.isFinite(range)||range<0||p.rows.some(r=>Array.from(r.label).length*12>step-4))return null;
 const position=v=>range===0?bottom:bottom-(v-lo)/range*span,zero=position(0),ys=values.map(position);
 if(!Number.isFinite(zero)||zero<top||zero>bottom||ys.some((y,i)=>!Number.isFinite(y)||y<top||y>bottom||values[i]!==0&&Math.abs(y-zero)<1.5))return null;
 for(let i=0;i<ys.length;i++)for(let j=0;j<i;j++)if(values[i]!==values[j]&&Math.abs(ys[i]-ys[j])<1.5)return null;
 const points=Object.freeze(ys.map((y,i)=>Object.freeze({x:left+step*(i+.5),y})));
 return Object.freeze({width,height,left,right,top,bottom,zero,points});
 }catch{return null}}
// Deliberately opted-in grouped-bar display shape; no source data or geometry is transmitted.
function validateGroupedBar(p){try{if(!keys(p,tableKeys.filter(k=>k!=='mode'))||p.kind!=='grouped-bar')return null;const safe=validateAdvanced({kind:'table',mode:'grouped',measure:p.measure,period:p.period,unit:p.unit,scale:p.scale,basis:p.basis,rows:p.rows});if(!safe)return null;return Object.freeze({kind:'grouped-bar',measure:safe.measure,period:safe.period,unit:safe.unit,scale:safe.scale,basis:safe.basis,rows:safe.rows})}catch{return null}}
function projectGroupedBarAnswer(r){try{const p=projectAdvancedAnswer(r);if(!p||p.kind!=='table'||p.mode!=='grouped')return null;return validateGroupedBar({kind:'grouped-bar',measure:p.measure,period:p.period,unit:p.unit,scale:p.scale,basis:p.basis,rows:p.rows})}catch{return null}}
function plotGroupedBar(payload){try{const p=validateGroupedBar(payload);if(!p)return null;const values=p.rows.map(r=>exactPlotNumber(r.exactValue));if(values.some(v=>v===null))return null;const width=640,height=330,left=105,right=615,top=26,bottom=278,span=bottom-top,lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo,step=(right-left)/values.length,barWidth=Math.min(step*.56,42);
 if(!Number.isFinite(range)||range<0||!Number.isFinite(barWidth)||barWidth<=0||p.rows.some(r=>Array.from(r.label).length*12>step-4))return null;
 const position=v=>range===0?bottom:bottom-(v-lo)/range*span,zero=position(0),ends=values.map(position);if(!Number.isFinite(zero)||zero<top||zero>bottom||ends.some((y,i)=>!Number.isFinite(y)||y<top||y>bottom||values[i]!==0&&(Math.abs(y-zero)<1.5||values[i]>0&&y>=zero||values[i]<0&&y<=zero)))return null;
 for(let i=0;i<ends.length;i++)for(let j=0;j<i;j++)if(values[i]!==values[j]&&Math.abs(ends[i]-ends[j])<1.5)return null;
 const bars=Object.freeze(ends.map((end,i)=>{const center=left+step*(i+.5),x=center-barWidth/2,y=Math.min(end,zero),h=Math.abs(end-zero);return Object.freeze({center,x,y,width:barWidth,height:h,zero:values[i]===0,sign:values[i]===0?'zero':values[i]>0?'positive':'negative'})}));if(bars.some(b=>b.x<left||b.x+b.width>right||b.y<top||b.y+b.height>bottom+1e-9))return null;
 return Object.freeze({width,height,left,right,top,bottom,zero,bars});}catch{return null}}
const nonce=v=>typeof v==='string'&&/^[0-9a-f]{32,128}$/.test(v),time=v=>Number.isFinite(v)&&v>=0,origin=v=>{try{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))}catch{return false}},peerOK=p=>!!p&&(typeof p==='object'||typeof p==='function');
const event=(e,o,p)=>!!e&&e.origin===o&&e.source===p&&plain(e.data),message=(kind,child,token,seq,payload)=>Object.freeze({protocol,kind,child,token,seq,...(kind==='show'?{payload}: {})}),is=(d,kind,k)=>keys(d,k)&&d.protocol===protocol&&d.kind===kind;
const helloKeys=['protocol','kind','child'],welcomeKeys=[...helloKeys,'token'],frameKeys=[...welcomeKeys,'seq'];
function createOperator({origin:o,peer,token,current,now,advanced=false,scoped=false,series=false,groupedBar=false}={}){
 if(!origin(o)||!peerOK(peer)||!nonce(token)||typeof current!=='function'||!time(now)||(typeof advanced!=='boolean'||typeof scoped!=='boolean'||typeof series!=='boolean'||typeof groupedBar!=='boolean'))throw Error('Invalid audience operator binding');
 let state='waiting',child=null,seq=0,started=now,last=now,shown=null,preview=null;
 const clock=t=>time(t)&&t>=last&&(last=t,true),send=(k,p)=>message(k,child,token,++seq,p),live=w=>{try{return w!=null&&current()===w}catch{return false}},ready=t=>state==='ready'&&clock(t),blank=()=>{shown=null;preview=null;return send('clear')};
 function receive(e,t){if(!clock(t)||!event(e,o,peer)||state==='retired'||t-started>handshakeTTL&&state!=='ready')return null;const d=e.data;
  if(state==='waiting'&&is(d,'hello',helloKeys)&&nonce(d.child)&&d.child!==token){child=d.child;state='welcomed';return Object.freeze({protocol,kind:'welcome',child,token})}
  if(state==='welcomed'&&is(d,'ack',welcomeKeys)&&d.child===child&&d.token===token){state='ready';return null}return null;
 }
 function propose(payload,witness,t){if(!ready(t)||!live(witness)){preview=null;return null}const safe=validate(payload)||(advanced?validateAdvanced(payload):null)||(scoped?validateScoped(payload):null)||(series?validateSeries(payload):null)||(groupedBar?validateGroupedBar(payload):null);if(!safe){preview=null;return null}const ticket=Object.freeze({payload:safe});preview={ticket,witness};return ticket}
 function publish(ticket,approval,t){if(!ready(t)||ticket!==preview?.ticket||!ticket||!keys(approval,['trusted','confirmed'])||approval.trusted!==true||approval.confirmed!==true||!live(preview.witness))return null;shown=preview.witness;preview=null;return send('show',ticket.payload)}
 function tick(t){if(!ready(t))return null;if(preview&&!live(preview.witness))preview=null;if(shown&&!live(shown))return blank();return send('heartbeat')}
 function clear(t){if(!ready(t)){shown=preview=null;return null}return blank()}
 function retire(t){if(!clock(t))return null;const out=state==='ready'?send('close'):null;state='retired';shown=preview=null;return out}
 return Object.freeze({receive,propose,publish,tick,clear,retire,status:()=>state});
}
function createAudience({origin:o,peer,child,now,advanced=false,scoped=false,series=false,groupedBar=false}={}){
 if(!origin(o)||!peerOK(peer)||!nonce(child)||!time(now)||(typeof advanced!=='boolean'||typeof scoped!=='boolean'||typeof series!=='boolean'||typeof groupedBar!=='boolean'))throw Error('Invalid audience receiver binding');
 let state='waiting',token=null,seq=0,started=now,last=now,lease=0,display=null;
 const clock=t=>time(t)&&t>=last&&(last=t,true),expire=t=>{if(state==='ready'&&t>=lease||state==='waiting'&&t-started>handshakeTTL){state='retired';display=null;return true}return false};
 function hello(){return state==='waiting'?Object.freeze({protocol,kind:'hello',child}):null}
 function receive(e,t){if(!clock(t)||expire(t)||!event(e,o,peer)||state==='retired')return null;const d=e.data;
  if(state==='waiting'&&is(d,'welcome',welcomeKeys)&&d.child===child&&nonce(d.token)&&d.token!==child){token=d.token;state='ready';lease=t+ttl;return Object.freeze({protocol,kind:'ack',child,token})}
  // Authenticate the established peer and token using own data descriptors before inspecting any frame.
  // Unauthenticated traffic and valid old sequence replays remain inert. An authenticated broken stream
  // cannot safely keep a previous approved disclosure visible: retire, blank, and never catch up.
  const dc=own(d,'child'),dt=own(d,'token');if(state!=='ready'||!data(dc)||!data(dt)||dc.value!==child||dt.value!==token)return null;
  const ds=own(d,'seq');if(data(ds)&&Number.isSafeInteger(ds.value)&&ds.value>=1&&ds.value<=seq)return null;
  const broken=()=>{state='retired';display=null;return null};
  if(!data(ds)||!Number.isSafeInteger(ds.value)||ds.value!==seq+1)return broken();
  const dk=own(d,'kind');if(!data(dk))return broken();const kind=dk.value;
  if(kind==='show'){if(!is(d,'show',[...frameKeys,'payload']))return broken();const safe=validate(d.payload)||(advanced?validateAdvanced(d.payload):null)||(scoped?validateScoped(d.payload):null)||(series?validateSeries(d.payload):null)||(groupedBar?validateGroupedBar(d.payload):null);if(!safe)return broken();display=safe}else if(['heartbeat','clear','close'].includes(kind)&&is(d,kind,frameKeys)){if(kind!=='heartbeat')display=null;if(kind==='close')state='retired'}else return broken();
  seq=ds.value;lease=t+ttl;return null;
 }
 function tick(t){if(!clock(t))return null;expire(t);return display}
 function retire(){state='retired';display=null}
 return Object.freeze({hello,receive,tick,retire,status:()=>state,display:()=>display});
}
const api=Object.freeze({projectChart,projectAnswer,validate,projectAdvancedAnswer,validateAdvanced,projectScopedAnswer,validateScoped,projectSeriesAnswer,validateSeries,plotLiteralSeries,projectGroupedBarAnswer,validateGroupedBar,plotGroupedBar,createOperator,createAudience,protocol,ttl,handshakeTTL});if(common)module.exports=api;else root.ChartformPresenterAudienceCore=api;
})(globalThis);
