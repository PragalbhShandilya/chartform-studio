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
// Separate default-off text projection for two explicitly reviewed original
// workbooks. This validates exact arithmetic and proof shape, never authority.
// The future host must separately bind the actual privately shown current receipt.
const crossOwn=(o,k)=>data(own(o,k))&&own(o,k).enumerable===true;
const crossFields=(o,fields)=>keys(o,fields)&&fields.every(k=>crossOwn(o,k));
const crossKeys=['kind','operandA','operandB','unit','scale','basis','difference','percentage'],crossOperandKeys=['metric','geography','period','exactValue'];
const crossLabel=v=>displayLabel(v)&&/[^\p{White_Space}\p{M}\u2800]/u.test(v)&&!/[\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const crossOperand=o=>crossFields(o,crossOperandKeys)&&[o.metric,o.geography,o.period].every(crossLabel)&&decimal(o.exactValue);
const crossName=(role,o)=>role+' · '+o.metric+' · '+o.geography+' · '+o.period;
const crossCopy=o=>Object.freeze({metric:o.metric,geography:o.geography,period:o.period,exactValue:o.exactValue});
function crossParts(raw){const [whole,fraction='']=raw.split('.');return {n:BigInt(whole+fraction),scale:fraction.length}}
function crossDiff(a,b){const x=crossParts(a),y=crossParts(b),scale=Math.max(x.scale,y.scale);return {n:x.n*10n**BigInt(scale-x.scale)-y.n*10n**BigInt(scale-y.scale),scale}}
function crossFormat(n,scale){if(n===0n)return '0';const sign=n<0n?'-':'',s=(n<0n?-n:n).toString().padStart(scale+1,'0');return sign+(scale?s.slice(0,-scale)+(s.slice(-scale).replace(/0+$/,'')?'.'+s.slice(-scale).replace(/0+$/,''):''):s)}
function crossGcd(a,b){a=a<0n?-a:a;while(b){const x=a%b;a=b;b=x}return a}
function crossPercentage(p,b,d){if(!crossFields(p,percentageKeys)||p.baseline!==crossName('B',b)||!advancedDecimal(p.displayValue)||!signedInteger(p.exactNumerator)||!positiveInteger(p.exactDenominator)||typeof p.approximate!=='boolean')return false;
 const x=crossParts(b.exactValue);if(x.n<=0n)return false;
 let n=d.n*100n*10n**BigInt(x.scale),den=x.n*10n**BigInt(d.scale);const gcd=crossGcd(n,den);n/=gcd;den/=gcd;
 const abs=n<0n?-n:n,scaled=abs*1000000n,remainder=scaled%den;let rounded=scaled/den;if(remainder*2n>=den)rounded++;if(n<0n)rounded=-rounded;
 return p.exactNumerator===String(n)&&p.exactDenominator===String(den)&&p.displayValue===crossFormat(rounded,6)&&p.approximate===(remainder!==0n)&&p.direction===(n<0n?'negative':n>0n?'positive':'zero');
}
function validateCrossWorkbook(p){try{if(!crossFields(p,crossKeys)||p.kind!=='cross-workbook-comparison'||!crossOperand(p.operandA)||!crossOperand(p.operandB)||!units.has(p.unit)||!scales.has(p.scale)||p.basis!=='mapped'||!advancedDecimal(p.difference))return null;
 const d=crossDiff(p.operandA.exactValue,p.operandB.exactValue);if(p.difference!==crossFormat(d.n,d.scale)||p.percentage!==null&&!crossPercentage(p.percentage,p.operandB,d))return null;
 const pct=p.percentage===null?null:Object.freeze(Object.fromEntries(percentageKeys.map(k=>[k,p.percentage[k]])));
 return Object.freeze({kind:p.kind,operandA:crossCopy(p.operandA),operandB:crossCopy(p.operandB),unit:p.unit,scale:p.scale,basis:p.basis,difference:p.difference,percentage:pct});
 }catch{return null}}
function projectCrossWorkbookAnswer(r){try{
 const expected=['status','canShow','canApply','canExport','session','physicalSlide','chartRevision','comparison','unit','scale','displayUnit','formula','operandA','operandB','difference','percentage','basis','limitations'];
 if(!crossFields(r,expected)||r.status!=='temporary-presenter-cross-workbook-comparison'||r.canShow!==false||r.canApply!==false||r.canExport!==false||!text(r.session,80)||!Number.isSafeInteger(r.physicalSlide)||r.physicalSlide<1||r.physicalSlide>500||!Number.isSafeInteger(r.chartRevision)||r.chartRevision<1||!['difference','difference-and-percent'].includes(r.comparison)||r.formula!=='A − B'||!units.has(r.unit)||!scales.has(r.scale)||r.displayUnit!==r.unit+' × '+r.scale||!crossFields(r.basis,['unitScaleMapped','completeDeclared','comparableDeclared'])||!Object.values(r.basis).every(v=>v===true)||(!arr(r.limitations,4,4)||!r.limitations.every(x=>text(x,500))))return null;
 const roles=['metricCell','geographyCell','periodCell','unitCell','scaleCell'],sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
 const project=(o,role)=>{if(!crossFields(o,['label','measure','geography','period','displayValue','cell','source']))return null;const out={metric:o.measure,geography:o.geography,period:o.period,exactValue:o.displayValue};if(!crossOperand(out)||o.label!==crossName(role,out))return null;
  const src=o.source,c=o.cell;if(!crossFields(src,['sha256','sheet','worksheetPart','worksheetRows','excludedOtherPeriod','excludedOtherGeography'])||!crossFields(c,['worksheetRow',...roles])||!sha(src.sha256)||!text(src.sheet,31)||!text(src.worksheetPart,160)||!Number.isSafeInteger(src.worksheetRows)||src.worksheetRows<1||src.worksheetRows>500||![src.excludedOtherPeriod,src.excludedOtherGeography].every(v=>Number.isSafeInteger(v)&&v>=0&&v<src.worksheetRows)||1+src.excludedOtherPeriod+src.excludedOtherGeography!==src.worksheetRows||!Number.isSafeInteger(c.worksheetRow)||c.worksheetRow<2||c.worksheetRow>src.worksheetRows+1)return null;
  const addresses=roles.map(k=>c[k]);if(new Set(addresses).size!==roles.length||addresses.some(a=>typeof a!=='string'||!new RegExp('^(?:[A-Z]|A[A-F])'+c.worksheetRow+'$').test(a)))return null;return out};
 const a=project(r.operandA,'A'),b=project(r.operandB,'B');if(!a||!b||r.operandA.source.sha256===r.operandB.source.sha256)return null;
 let percentage=null;if(r.comparison==='difference-and-percent'){const p=r.percentage;if(!crossFields(p,[...percentageKeys,'formula','roundedToFractionalPlaces','rounding'])||p.formula!=='(A − B) / B × 100'||p.roundedToFractionalPlaces!==(p.approximate===true?6:null)||!text(p.rounding,200))return null;percentage=Object.fromEntries(percentageKeys.map(k=>[k,p[k]]))}else if(r.percentage!==null)return null;
 return validateCrossWorkbook({kind:'cross-workbook-comparison',operandA:a,operandB:b,unit:r.unit,scale:r.scale,basis:'mapped',difference:r.difference,percentage});
 }catch{return null}}
// Separate opt-in only. Category proof is private until a future current host
// explicitly reviews this exact payload; never infer matching or fallback.
const categoryWireKeys=['kind','operandA','operandB','unit','scale','basis','order','rows'],categoryContextKeys=['metric','period'],categoryRowKeys=['category','exactA','exactB','difference'];
const categoryNear=v=>v.normalize('NFKC').toLowerCase();
const categoryArray=(a,min,max)=>arr(a,min,max)&&Array.from({length:a.length},(_,i)=>crossOwn(a,String(i))).every(Boolean);
const categoryContext=o=>crossFields(o,categoryContextKeys)&&[o.metric,o.period].every(crossLabel);
function validateCrossWorkbookCategories(p){try{
 if(!crossFields(p,categoryWireKeys)||p.kind!=='cross-workbook-category-comparison'||!categoryContext(p.operandA)||!categoryContext(p.operandB)||!units.has(p.unit)||!scales.has(p.scale)||p.basis!=='mapped'||p.order!=='a-physical-order'||!categoryArray(p.rows,2,10))return null;
 const seen=new Set(),rows=[];for(const r of p.rows){if(!crossFields(r,categoryRowKeys)||!crossLabel(r.category)||seen.has(categoryNear(r.category))||![r.exactA,r.exactB,r.difference].every(advancedDecimal))return null;const d=crossDiff(r.exactA,r.exactB);if(r.difference!==crossFormat(d.n,d.scale))return null;seen.add(categoryNear(r.category));rows.push(Object.freeze({category:r.category,exactA:r.exactA,exactB:r.exactB,difference:r.difference}))}
 return Object.freeze({kind:p.kind,operandA:Object.freeze({metric:p.operandA.metric,period:p.operandA.period}),operandB:Object.freeze({metric:p.operandB.metric,period:p.operandB.period}),unit:p.unit,scale:p.scale,basis:p.basis,order:p.order,rows:Object.freeze(rows)});
 }catch{return null}}
function projectCrossWorkbookCategories(r){try{
 const expected=['status','canShow','canApply','canExport','session','physicalSlide','chartRevision','comparison','unit','scale','displayUnit','formula','scope','order','categoryCount','operandA','operandB','rows','basis','limitations'];
 if(!crossFields(r,expected)||r.status!=='temporary-presenter-cross-workbook-category-comparison'||r.canShow!==false||r.canApply!==false||r.canExport!==false||!text(r.session,80)||!Number.isSafeInteger(r.physicalSlide)||r.physicalSlide<1||r.physicalSlide>500||!Number.isSafeInteger(r.chartRevision)||r.chartRevision<1||r.comparison!=='category-difference'||r.formula!=='A − B'||r.scope!=='all-eligible'||r.order!=='a-physical-order'||!units.has(r.unit)||!scales.has(r.scale)||r.displayUnit!==r.unit+' × '+r.scale||!crossFields(r.basis,['unitScaleMapped','completeDeclared','comparableDeclared'])||!Object.values(r.basis).every(v=>v===true)||!categoryArray(r.rows,2,10)||r.categoryCount!==r.rows.length||!categoryArray(r.limitations,4,4)||!r.limitations.every(v=>text(v,300)))return null;
 const roles=['metricCell','geographyCell','periodCell','unitCell','scaleCell'],sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
 const operand=o=>{if(!crossFields(o,['measure','period','geographyHeader','source'])||![o.measure,o.period,o.geographyHeader].every(crossLabel))return null;const src=o.source;if(!crossFields(src,['sha256','sheet','worksheetPart','worksheetRows','excludedOtherPeriod'])||!sha(src.sha256)||!text(src.sheet,31)||!text(src.worksheetPart,160)||!Number.isSafeInteger(src.worksheetRows)||src.worksheetRows<2||src.worksheetRows>500||!Number.isSafeInteger(src.excludedOtherPeriod)||src.excludedOtherPeriod<0||src.excludedOtherPeriod+r.categoryCount!==src.worksheetRows)return null;return {metric:o.measure,period:o.period}};
 const a=operand(r.operandA),b=operand(r.operandB);if(!a||!b||r.operandA.source.sha256===r.operandB.source.sha256)return null;
 const seenRows=[new Set(),new Set()],columns=[null,null],privateOperands=[r.operandA,r.operandB];let previousA=1;
 function cell(v,i){if(!crossFields(v,['displayValue','cell'])||!advancedDecimal(v.displayValue))throw Error('invalid row proof');const c=v.cell;if(!crossFields(c,['worksheetRow',...roles])||!Number.isSafeInteger(c.worksheetRow)||c.worksheetRow<2||c.worksheetRow>privateOperands[i].source.worksheetRows+1||seenRows[i].has(c.worksheetRow)||i===0&&c.worksheetRow<=previousA)throw Error('invalid row proof');const addresses=roles.map(k=>c[k]),prefix=addresses.map(a=>{const m=typeof a==='string'&&/^(A[A-F]|[A-Z])([1-9]\d*)$/.exec(a);if(!m||m[2]!==String(c.worksheetRow))throw Error('invalid physical cell');return m[1]});if(new Set(prefix).size!==roles.length||columns[i]&&columns[i].some((k,j)=>k!==prefix[j]))throw Error('invalid physical mapping');columns[i]=prefix;seenRows[i].add(c.worksheetRow);if(i===0)previousA=c.worksheetRow;return v.displayValue}
 const rows=[];for(const row of r.rows){if(!crossFields(row,['category','operandA','operandB','difference']))return null;rows.push({category:row.category,exactA:cell(row.operandA,0),exactB:cell(row.operandB,1),difference:row.difference})}
 return validateCrossWorkbookCategories({kind:'cross-workbook-category-comparison',operandA:a,operandB:b,unit:r.unit,scale:r.scale,basis:'mapped',order:r.order,rows});
 }catch{return null}}
// Separate opt-in display-only linked temporary chart projection. The original
// receipt/renderer/owner must be independently witnessed by a real host; these
// functions establish consistency of a plain shape, not permission or freshness.
const linkedWireKeys=['kind','mode','type','title','subtitle','category','measure','categoryAxis','valueAxis','rows'];
const linkedTypes=new Set(['bar','line']),linkedModes=new Set(['type-only','source-metric']);
const linkedText=(v,n,empty=false)=>text(v,n,empty)&&(v===''&&empty||/[^\p{White_Space}\p{M}\u2800]/u.test(v))&&!/[\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v);
const linkedLabel=v=>linkedText(v,120);
function validateLinkedTemporary(p){try{
 if(linkedProxy(p)||!crossFields(p,linkedWireKeys)||p.kind!=='linked-temporary-chart'||!linkedModes.has(p.mode)||!linkedTypes.has(p.type)||!linkedText(p.title,240,true)||!linkedText(p.subtitle,160,true)||!linkedLabel(p.category)||!linkedLabel(p.measure)||norm(p.category)===norm(p.measure)||!linkedText(p.categoryAxis,90,true)||!linkedText(p.valueAxis,90,true)||linkedProxy(p.rows)||!categoryArray(p.rows,2,10))return null;
 const seen=new Set(),rows=[];for(const r of p.rows){if(linkedProxy(r)||!crossFields(r,operandKeys)||!linkedLabel(r.label)||seen.has(norm(r.label))||!decimal(r.exactValue))return null;seen.add(norm(r.label));rows.push(copyOperand(r))}
 return Object.freeze({kind:p.kind,mode:p.mode,type:p.type,title:p.title,subtitle:p.subtitle,category:p.category,measure:p.measure,categoryAxis:p.categoryAxis,valueAxis:p.valueAxis,rows:Object.freeze(rows)});
 }catch{return null}}
const linkedProxy=common?require('node:util').types.isProxy:()=>false;
function linkedSnapshot(o){let nodes=0,chars=0;const active=new Set();
 function walk(v,depth){if(++nodes>50000||depth>40)throw Error('invalid linked graph');if(v===null||typeof v==='boolean')return v;if(typeof v==='string'){chars+=v.length;if(chars>1000000)throw Error('invalid linked graph');return v}if(typeof v==='number'){if(!Number.isFinite(v)||Object.is(v,-0))throw Error('invalid linked number');return v}
 if(!v||typeof v!=='object'||linkedProxy(v)||active.has(v))throw Error('invalid linked graph');active.add(v);let out;
 if(Array.isArray(v)){if(!categoryArray(v,0,50000))throw Error('invalid linked rows');out=Array.from({length:v.length},(_,i)=>walk(value(v,String(i)),depth+1))}
 else{const ks=Reflect.ownKeys(v);if(Object.getPrototypeOf(v)!==Object.prototype||!ks.every(k=>typeof k==='string'&&crossOwn(v,k)))throw Error('invalid linked object');out=Object.fromEntries(ks.map(k=>[k,walk(value(v,k),depth+1)]))}
 active.delete(v);return out
 }return walk(o,0)}
const linkedEq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function storedDecimal(v){if(!number(v))return null;const m=/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(v));if(!m)return null;const d=m[2]+(m[3]||''),i=m[2].length+Number(m[4]||0),raw=m[1]+(i<=0?'0.'+'0'.repeat(-i)+d:i>=d.length?d+'0'.repeat(i-d.length):d.slice(0,i)+'.'+d.slice(i));return decimal(raw)&&Object.is(exactPlotNumber(raw),v)?raw:null}
const linkedFlags=(r,status)=>r.status===status&&r.canShow===false&&r.canApply===false&&r.canExport===false;
function linkedMaster(m){return m&&typeof m==='object'&&linkedTypes.has(m.type)&&categoryArray(m.headers,2,2)&&categoryArray(m.rows,2,10)&&m.rows.every(r=>categoryArray(r,2,2))&&command?.dataOnly(m)&&!command?.eligible(m)}
function linkedWire(v,mode,rows){return validateLinkedTemporary({kind:'linked-temporary-chart',mode,type:v.type,title:v.title,subtitle:v.subtitle,category:v.headers[0],measure:v.headers[1],categoryAxis:v.xTitle,valueAxis:v.yTitle,rows})}
function projectLinkedType(master,receipt){try{
 const m=linkedSnapshot(master),r=linkedSnapshot(receipt);
 if(!linkedMaster(m)||!crossFields(r,['status','canShow','canApply','canExport','label','view'])||!linkedFlags(r,'temporary-linked-type-view')||!linkedTypes.has(r.view?.type)||r.label!==command.labels[r.view.type]||!linkedEq(r.view,{...m,type:r.view.type}))return null;
 return linkedWire(r.view,'type-only',m.rows.map(([label,v])=>({label,exactValue:storedDecimal(v)})));
 }catch{return null}}
const linkedSourceDecimal=v=>decimal(v)&&v.replace(/[^0-9]/g,'').replace(/^0+|0+$/g,'').length<=15;
const linkedRoles=['categoryCell','currentCell','targetCell','periodCell','unitCell','scaleCell'];
function projectLinkedMetric(master,receipt){try{
 const m=linkedSnapshot(master),r=linkedSnapshot(receipt);
 if(!linkedMaster(m)||!crossFields(r,['status','canShow','canApply','canExport','view','proof'])||!linkedFlags(r,'temporary-linked-metric-view'))return null;
 const n=m.rows.length,q=m.queryAudit,p=r.proof,src=p?.source,b=p?.basis,t=q.recipe.tableSources[0];
 if(t.table!==0||q.inputRows!==n||q.usedRows!==n||q.groups.some(g=>g[1]!==1)||!crossFields(p,['source','rows','changed','basis','currentMetric','targetMetric','categoryHeader'])||!crossFields(src,['sha256','size','sheet','worksheetPart'])||src.sha256!==t.fingerprint||!Number.isSafeInteger(src.size)||src.size<22||src.size>2*1024*1024||!linkedText(src.sheet,31)||!linkedText(src.worksheetPart,160)||!/^xl\/worksheets\/[^/\\]+\.xml$/.test(src.worksheetPart)||!crossFields(b,['unit','scale','period','unitScaleMapped','completeDeclared'])||!units.has(b.unit)||!scales.has(b.scale)||!linkedText(b.period,160)||b.unitScaleMapped!==true||b.completeDeclared!==true||p.currentMetric!==m.headers[1]||p.categoryHeader!==m.headers[0]||![p.currentMetric,p.targetMetric,p.categoryHeader].every(linkedLabel)||new Set([p.currentMetric,p.targetMetric,p.categoryHeader].map(norm)).size!==3||!categoryArray(p.rows,n,n))return null;
 const basisText=[b.unit+({1:'',1000:' thousands',1000000:' millions',1000000000:' billions'}[b.scale]),b.unit+' × '+b.scale];
 if(m.xTitle&&m.xTitle!==p.categoryHeader||m.yTitle&&!basisText.includes(m.yTitle)||m.subtitle&&m.subtitle!==b.period)return null;
 const seen=new Set(),rows=[],targetRows=[];let columns=null,changed=0;
 for(let i=0;i<n;i++){const x=p.rows[i],[label,old]=m.rows[i];if(!crossFields(x,['category','currentValue','targetValue','targetNumber','worksheetRow',...linkedRoles])||x.category!==label||!linkedSourceDecimal(x.currentValue)||!linkedSourceDecimal(x.targetValue)||!number(x.targetNumber)||!Object.is(exactPlotNumber(x.currentValue),old)||!Object.is(exactPlotNumber(x.targetValue),x.targetNumber)||!Number.isSafeInteger(x.worksheetRow)||x.worksheetRow<2||x.worksheetRow>n+1||seen.has(x.worksheetRow))return null;
 const prefixes=linkedRoles.map(k=>{const a=typeof x[k]==='string'&&/^(A[A-F]|[A-Z])([1-9]\d*)$/.exec(x[k]);if(!a||a[2]!==String(x.worksheetRow))throw Error('invalid linked cell');return a[1]});
 if(new Set(prefixes).size!==linkedRoles.length||columns&&columns.some((v,j)=>v!==prefixes[j]))return null;columns=prefixes;seen.add(x.worksheetRow);if(!Object.is(old,x.targetNumber))changed++;rows.push({label,exactValue:x.targetValue});targetRows.push([label,x.targetNumber])
 }
 if(seen.size!==n||!changed||p.changed!==changed)return null;
 const expected={...m,headers:[p.categoryHeader,p.targetMetric],rows:targetRows,title:p.targetMetric+' by '+p.categoryHeader,subtitle:b.period,xTitle:p.categoryHeader,yTitle:basisText[1],source:'Temporary local Excel view',sourceNote:'Separate reviewed local source evidence. Original chart and recipe unchanged.',queryAudit:{temporaryLinkedMetric:true},link:''};
 if(!linkedEq(r.view,expected)||command.eligible(r.view)||command.dataOnly(r.view))return null;
 return linkedWire(r.view,'source-metric',rows)
 }catch{return null}}
// Derive local geometry only from the approved sanitized table. Null means
// keep the exact text table; do not attempt a different chart or invent marks.
function plotLinkedTemporary(payload){try{
 const p=validateLinkedTemporary(payload);if(!p)return null;
 const plan=plotLiteralSeries({kind:'literal-series',measure:p.measure,geography:p.category,unit:'units',scale:1,basis:'declared',rows:p.rows});if(!plan)return null;
 if(p.type==='line')return plan;
 const {width,height,left,right,top,bottom,zero,points}=plan,barWidth=Math.min((right-left)/p.rows.length*.56,42),bars=points.map(({x,y},i)=>{
 const v=sign(p.rows[i].exactValue),h=Math.abs(y-zero);if(v==='zero'?h!==0:v==='positive'?y>=zero:y<=zero)throw Error('inconsistent linked mark');return Object.freeze({center:x,x:x-barWidth/2,y:Math.min(y,zero),width:barWidth,height:h,zero:v==='zero',sign:v})});
 if(!Number.isFinite(barWidth)||barWidth<=0||bars.some(b=>b.x<left||b.x+b.width>right||b.y<top||b.y+b.height>bottom+1e-9))return null;
 return Object.freeze({width,height,left,right,top,bottom,zero,bars:Object.freeze(bars)})
 }catch{return null}}
// Independent opt-in text-only reviewed mini-report scalar projection. The
// actual operator-private, visible confirmed proof must be supplied by a
// separately mounted host's currentness callback; shape alone grants nothing.
const miniReportWireKeys=['kind','metric','category','period','exactValue','unit','scale','basis'],miniReportProofKeys=['status','canApply','canShow','canExport','metric','category','categoryHeader','period','unit','scale','declaredOnly','value','metricCell','categoryCell','periodCell','worksheetRow','limitations'];
const miniReportLabel=x=>crossLabel(x)&&[...x].length<=24&&!/^[-=+@]|[{}]{2}/.test(x);
function miniReportDecimal(x){try{return decimal(x)&&x.length<=24&&(x.split('.')[1]||'').length<=8&&linkedSourceDecimal(x)&&Math.abs(Number(x))<=1e12&&storedDecimal(Number(x))===x}catch{return false}}
function validateMiniReportAnswer(p){try{if(linkedProxy(p)||!crossFields(p,miniReportWireKeys)||p.kind!=='mini-report-answer'||![p.metric,p.category,p.period].every(miniReportLabel)||!miniReportDecimal(p.exactValue)||!units.has(p.unit)||!scales.has(p.scale)||p.basis!=='declared')return null;return Object.freeze({kind:p.kind,metric:p.metric,category:p.category,period:p.period,exactValue:p.exactValue,unit:p.unit,scale:p.scale,basis:p.basis})}catch{return null}}
function projectMiniReportAnswer(r,current){try{
 if(linkedProxy(r)||!crossFields(r,miniReportProofKeys)||!Object.isFrozen(r)||!linkedFlags(r,'private-mini-report-ask-proof')||!miniReportLabel(r.categoryHeader)||norm(r.categoryHeader)===norm(r.metric)||r.declaredOnly!==true||!Number.isSafeInteger(r.worksheetRow)||r.worksheetRow<2||r.worksheetRow>11||linkedProxy(r.limitations)||!arr(r.limitations,1,1)||!Object.isFrozen(r.limitations)||r.limitations[0]!=='Exact selected local report worksheet row. Unit and scale were declared by the report author, not verified from source metadata. No source truth or freshness claim.')return null;
 const columns=[r.metricCell,r.categoryCell,r.periodCell].map(v=>{const m=typeof v==='string'&&/^(A[A-F]|[A-Z])([1-9]\d*)$/.exec(v);if(!m||m[2]!==String(r.worksheetRow))throw Error('invalid private physical identity');return m[1]});if(new Set(columns).size!==3)return null;
 const payload=validateMiniReportAnswer({kind:'mini-report-answer',metric:r.metric,category:r.category,period:r.period,exactValue:r.value,unit:r.unit,scale:r.scale,basis:'declared'});if(!payload||typeof current!=='function'||current(r)!==true)return null;return payload;
 }catch{return null}}
// Separate mini-report temporary chart. No operator SVG, source data or
// coordinates on the wire. Safe compact geometry is independently derived at
// both endpoints; unsafe local chart geometry is held, not a different chart.
const miniViewTypes=new Set(['bar','horizontal','line']),miniViewWireKeys=['kind','type','metric','category','period','unit','scale','basis','rows'],miniViewProofKeys=['status','canApply','canShow','canExport','operation','fromMetric','fromType','metric','categoryHeader','period','unit','scale','declaredOnly','categoryCount','renderPatch','evidence','limitations'],miniViewPatchKeys=['type','title','subtitle','headers','rows','decimals','xTitle','yTitle','source','sourceNote','queryAudit'],miniViewEvidenceKeys=['worksheetRow','category','categoryCell','periodCell','metricCell','exactValue'];
function miniViewWire(p){try{if(linkedProxy(p)||!crossFields(p,miniViewWireKeys)||p.kind!=='mini-report-view'||!miniViewTypes.has(p.type)||![p.metric,p.category,p.period].every(miniReportLabel)||norm(p.metric)===norm(p.category)||!units.has(p.unit)||!scales.has(p.scale)||p.basis!=='declared'||linkedProxy(p.rows)||!arr(p.rows,2,10)||!p.rows.every(r=>!linkedProxy(r)&&crossFields(r,operandKeys)&&miniReportLabel(r.label)&&miniReportDecimal(r.exactValue))||new Set(p.rows.map(r=>norm(r.label))).size!==p.rows.length)return null;return Object.freeze({kind:p.kind,type:p.type,metric:p.metric,category:p.category,period:p.period,unit:p.unit,scale:p.scale,basis:p.basis,rows:Object.freeze(p.rows.map(copyOperand))})}catch{return null}}
function miniViewGeometry(p){try{
 const values=p.rows.map(r=>exactPlotNumber(r.exactValue));if(values.some(x=>x===null))return null;const horizontal=p.type==='horizontal',line=p.type==='line',width=640,height=330,maxLabel=Math.max(...p.rows.map(r=>Array.from(r.label).length)),left=horizontal?Math.max(105,maxLabel*12+14):105,right=615,top=26,bottom=278,span=horizontal?right-left:bottom-top,step=(horizontal?bottom-top:right-left)/values.length,lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo;
 if(!Number.isFinite(range)||range<0||span<=0||step<=0||left>302||(!horizontal&&maxLabel*12>step-4)||horizontal&&maxLabel*12>left-14)return null;
 const position=v=>range===0?(horizontal?left:bottom):horizontal?left+(v-lo)/range*span:bottom-(v-lo)/range*span,zero=position(0),ends=values.map(position),start=horizontal?left:top,end=horizontal?right:bottom;
 if(!Number.isFinite(zero)||zero<start||zero>end||ends.some((e,i)=>!Number.isFinite(e)||e<start||e>end||values[i]!==0&&(Math.abs(e-zero)<(line?1.5:2)||(horizontal?values[i]>0?e<=zero:e>=zero:values[i]>0?e>=zero:e<=zero))))return null;
 for(let i=0;i<ends.length;i++)for(let j=0;j<i;j++)if(values[i]!==values[j]&&Math.abs(ends[i]-ends[j])<1.5)return null;
 if(line){const points=Object.freeze(ends.map((y,i)=>Object.freeze({x:left+step*(i+.5),y})));if(points.some(q=>!Number.isFinite(q.x)||q.x<left||q.x>right))return null;return Object.freeze({width,height,left,right,top,bottom,zero,points})}
 const thick=Math.min(step*.56,42);if(!Number.isFinite(thick)||thick<=0)return null;const bars=Object.freeze(ends.map((v,i)=>{const center=(horizontal?top:left)+step*(i+.5),extent=Math.abs(v-zero),a=horizontal?{x:Math.min(v,zero),y:center-thick/2,width:extent,height:thick}:{x:center-thick/2,y:Math.min(v,zero),width:thick,height:extent};return Object.freeze({center,...a,zero:values[i]===0,sign:values[i]===0?'zero':values[i]>0?'positive':'negative'})}));if(bars.some(b=>![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.x<left||b.y<top||b.x+b.width>right+1e-9||b.y+b.height>bottom+1e-9||(b.zero?(horizontal?b.width:b.height)!==0:(horizontal?b.width:b.height)<2)))return null;return Object.freeze({width,height,left,right,top,bottom,zero,bars})
 }catch{return null}}
function validateMiniReportView(p){const wire=miniViewWire(p);return wire&&miniViewGeometry(wire)?wire:null}
function plotMiniReportView(p){const wire=miniViewWire(p);return wire?miniViewGeometry(wire):null}
function projectMiniReportView(r,currentRendered){try{
 if(linkedProxy(r)||!crossFields(r,miniViewProofKeys)||!Object.isFrozen(r)||!linkedFlags(r,'private-mini-report-view-proof')||!['metric','type'].includes(r.operation)||!['bar','horizontal'].includes(r.fromType)||![r.fromMetric,r.metric,r.categoryHeader,r.period].every(miniReportLabel)||norm(r.categoryHeader)===norm(r.metric)||norm(r.categoryHeader)===norm(r.fromMetric)||r.declaredOnly!==true||!units.has(r.unit)||!scales.has(r.scale)||!Number.isSafeInteger(r.categoryCount)||r.categoryCount<2||r.categoryCount>10||linkedProxy(r.limitations)||!arr(r.limitations,2,2)||!Object.isFrozen(r.limitations)||r.limitations[0]!=='Exact current report worksheet and ordered categories; no aggregation, inferred metric, conversion or source truth claim. Unit and scale are declared, not authenticated.'||r.limitations[1]!=='Categorical source order is not chronological time. A separate host must verify safe geometry and actual trusted temporary rendering. No chaining, audience, Keep, master or export authority.')return null;
 const p=r.renderPatch,horizontal=p?.type==='horizontal',basis=r.unit+' × '+r.scale;if(linkedProxy(p)||!crossFields(p,miniViewPatchKeys)||!Object.isFrozen(p)||!miniViewTypes.has(p.type)||(r.operation==='metric'?(r.metric===r.fromMetric||norm(r.metric)===norm(r.fromMetric)||p.type!==r.fromType):(r.fromType!=='bar'||p.type!=='line'||r.fromMetric!==r.metric))||p.title!==r.metric+' by '+r.categoryHeader||p.subtitle!==r.period+' · '+basis||p.xTitle!==(horizontal?basis:r.categoryHeader)||p.yTitle!==(horizontal?r.categoryHeader:basis)||p.source!=='Temporary reviewed Excel report view'||p.sourceNote!=='Exact selected local report values · declared basis · private temporary view'||linkedProxy(p.queryAudit)||!crossFields(p.queryAudit,['temporaryMiniReportView'])||p.queryAudit.temporaryMiniReportView!==true||!Object.isFrozen(p.queryAudit)||linkedProxy(p.headers)||!arr(p.headers,2,2)||!Object.isFrozen(p.headers)||p.headers[0]!==r.categoryHeader||p.headers[1]!==r.metric||linkedProxy(p.rows)||!arr(p.rows,r.categoryCount,r.categoryCount)||!Object.isFrozen(p.rows)||linkedProxy(r.evidence)||!arr(r.evidence,r.categoryCount,r.categoryCount)||!Object.isFrozen(r.evidence))return null;
 let columns=null,precision=0;const rows=[];for(let i=0;i<r.categoryCount;i++){const row=p.rows[i],e=r.evidence[i];if(linkedProxy(row)||!arr(row,2,2)||!Object.isFrozen(row)||linkedProxy(e)||!crossFields(e,miniViewEvidenceKeys)||!Object.isFrozen(e)||!miniReportLabel(row[0])||e.category!==row[0]||e.worksheetRow!==i+2||!miniReportDecimal(e.exactValue)||typeof row[1]!=='number'||!Object.is(exactPlotNumber(e.exactValue),row[1]))return null;const cols=[e.categoryCell,e.periodCell,e.metricCell].map(v=>{const m=typeof v==='string'&&/^(A[A-F]|[A-Z])([1-9]\d*)$/.exec(v);if(!m||m[2]!==String(e.worksheetRow))throw Error('invalid private physical cell');return m[1]});if(new Set(cols).size!==3||columns&&columns.some((v,j)=>v!==cols[j]))return null;columns=cols;precision=Math.max(precision,(e.exactValue.split('.')[1]||'').length);rows.push({label:row[0],exactValue:e.exactValue})}if(p.decimals!==precision)return null;
 const payload=validateMiniReportView({kind:'mini-report-view',type:p.type,metric:r.metric,category:r.categoryHeader,period:r.period,unit:r.unit,scale:r.scale,basis:'declared',rows});if(!payload||typeof currentRendered!=='function'||currentRendered(r)!==true)return null;return payload
 }catch{return null}}
const nonce=v=>typeof v==='string'&&/^[0-9a-f]{32,128}$/.test(v),time=v=>Number.isFinite(v)&&v>=0,origin=v=>{try{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))}catch{return false}},peerOK=p=>!!p&&(typeof p==='object'||typeof p==='function');
const event=(e,o,p)=>!!e&&e.origin===o&&e.source===p&&plain(e.data),message=(kind,child,token,seq,payload)=>Object.freeze({protocol,kind,child,token,seq,...(kind==='show'?{payload}: {})}),is=(d,kind,k)=>keys(d,k)&&d.protocol===protocol&&d.kind===kind;
const helloKeys=['protocol','kind','child'],welcomeKeys=[...helloKeys,'token'],frameKeys=[...welcomeKeys,'seq'];
function createOperator({origin:o,peer,token,current,now,advanced=false,scoped=false,series=false,groupedBar=false,crossWorkbook=false,crossWorkbookCategories=false,linkedTemporary=false,miniReportAsk=false,miniReportView=false}={}){
 if(!origin(o)||!peerOK(peer)||!nonce(token)||typeof current!=='function'||!time(now)||(typeof advanced!=='boolean'||typeof scoped!=='boolean'||typeof series!=='boolean'||typeof groupedBar!=='boolean'||typeof crossWorkbook!=='boolean'||typeof crossWorkbookCategories!=='boolean'||typeof linkedTemporary!=='boolean'||typeof miniReportAsk!=='boolean'||typeof miniReportView!=='boolean'))throw Error('Invalid audience operator binding');
 let state='waiting',child=null,seq=0,started=now,last=now,shown=null,preview=null;
 const clock=t=>time(t)&&t>=last&&(last=t,true),send=(k,p)=>message(k,child,token,++seq,p),live=w=>{try{return w!=null&&current()===w}catch{return false}},ready=t=>state==='ready'&&clock(t),blank=()=>{shown=null;preview=null;return send('clear')};
 function receive(e,t){if(!clock(t)||!event(e,o,peer)||state==='retired'||t-started>handshakeTTL&&state!=='ready')return null;const d=e.data;
  if(state==='waiting'&&is(d,'hello',helloKeys)&&nonce(d.child)&&d.child!==token){child=d.child;state='welcomed';return Object.freeze({protocol,kind:'welcome',child,token})}
  if(state==='welcomed'&&is(d,'ack',welcomeKeys)&&d.child===child&&d.token===token){state='ready';return null}return null;
 }
 function propose(payload,witness,t){if(!ready(t)||!live(witness)){preview=null;return null}const safe=validate(payload)||(advanced?validateAdvanced(payload):null)||(scoped?validateScoped(payload):null)||(series?validateSeries(payload):null)||(groupedBar?validateGroupedBar(payload):null)||(crossWorkbook?validateCrossWorkbook(payload):null)||(crossWorkbookCategories?validateCrossWorkbookCategories(payload):null)||(linkedTemporary?validateLinkedTemporary(payload):null)||(miniReportAsk?validateMiniReportAnswer(payload):null)||(miniReportView?validateMiniReportView(payload):null);if(!safe){preview=null;return null}const ticket=Object.freeze({payload:safe});preview={ticket,witness};return ticket}
 function publish(ticket,approval,t){if(!ready(t)||ticket!==preview?.ticket||!ticket||!keys(approval,['trusted','confirmed'])||approval.trusted!==true||approval.confirmed!==true||!live(preview.witness))return null;shown=preview.witness;preview=null;return send('show',ticket.payload)}
 function tick(t){if(!ready(t))return null;if(preview&&!live(preview.witness))preview=null;if(shown&&!live(shown))return blank();return send('heartbeat')}
 function clear(t){if(!ready(t)){shown=preview=null;return null}return blank()}
 function retire(t){if(!clock(t))return null;const out=state==='ready'?send('close'):null;state='retired';shown=preview=null;return out}
 return Object.freeze({receive,propose,publish,tick,clear,retire,status:()=>state});
}
function createAudience({origin:o,peer,child,now,advanced=false,scoped=false,series=false,groupedBar=false,crossWorkbook=false,crossWorkbookCategories=false,linkedTemporary=false,miniReportAsk=false,miniReportView=false}={}){
 if(!origin(o)||!peerOK(peer)||!nonce(child)||!time(now)||(typeof advanced!=='boolean'||typeof scoped!=='boolean'||typeof series!=='boolean'||typeof groupedBar!=='boolean'||typeof crossWorkbook!=='boolean'||typeof crossWorkbookCategories!=='boolean'||typeof linkedTemporary!=='boolean'||typeof miniReportAsk!=='boolean'||typeof miniReportView!=='boolean'))throw Error('Invalid audience receiver binding');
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
  if(kind==='show'){if(!is(d,'show',[...frameKeys,'payload']))return broken();const safe=validate(d.payload)||(advanced?validateAdvanced(d.payload):null)||(scoped?validateScoped(d.payload):null)||(series?validateSeries(d.payload):null)||(groupedBar?validateGroupedBar(d.payload):null)||(crossWorkbook?validateCrossWorkbook(d.payload):null)||(crossWorkbookCategories?validateCrossWorkbookCategories(d.payload):null)||(linkedTemporary?validateLinkedTemporary(d.payload):null)||(miniReportAsk?validateMiniReportAnswer(d.payload):null)||(miniReportView?validateMiniReportView(d.payload):null);if(!safe)return broken();display=safe}else if(['heartbeat','clear','close'].includes(kind)&&is(d,kind,frameKeys)){if(kind!=='heartbeat')display=null;if(kind==='close')state='retired'}else return broken();
  seq=ds.value;lease=t+ttl;return null;
 }
 function tick(t){if(!clock(t))return null;expire(t);return display}
 function retire(){state='retired';display=null}
 return Object.freeze({hello,receive,tick,retire,status:()=>state,display:()=>display});
}
const api=Object.freeze({projectChart,projectAnswer,validate,projectAdvancedAnswer,validateAdvanced,projectScopedAnswer,validateScoped,projectSeriesAnswer,validateSeries,plotLiteralSeries,projectGroupedBarAnswer,validateGroupedBar,plotGroupedBar,projectCrossWorkbookAnswer,validateCrossWorkbook,projectCrossWorkbookCategories,validateCrossWorkbookCategories,projectLinkedType,projectLinkedMetric,validateLinkedTemporary,plotLinkedTemporary,projectMiniReportAnswer,validateMiniReportAnswer,projectMiniReportView,validateMiniReportView,plotMiniReportView,createOperator,createAudience,protocol,ttl,handshakeTTL});if(common)module.exports=api;else root.ChartformPresenterAudienceCore=api;
})(globalThis);
