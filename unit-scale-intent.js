(function(root){
'use strict';
// Prospective structured same-dimension current-series scale review only.
const help='Choose the exact current column, same dimension/currency, different decimal scale and confirmed period. Preview is read-only; the existing chart is not changed.';
const other=()=>({kind:'other'}),held=reason=>({kind:'held',reason,message:reason+' '+help});
const near=s=>s.normalize('NFKC').toLowerCase();
const valid=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const unitHead=/^(.+) \(([A-Z]{3}|count) (units|thousands|millions|billions)\)$/;
function intent(prompt,headers,{externalScope=false}={}){
 if(typeof prompt!=='string'||!prompt.trim())return other();
 const p=prompt.trim(),outside=p.replace(/"[^"]*"/g,'');
 if(externalScope||/\b(?:uploaded|attached)\s+(?:file|dataset|workbook|spreadsheet|report|data|csv|excel|xlsx)\b/i.test(outside)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*[^\s"']+\.(?:csv|xlsx?|pptx?|docx?|txt|md)\b/i.test(outside)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*"[^"]+\.(?:csv|xlsx?|pptx?|docx?|txt|md)"/i.test(p)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*(?:reference slide|previous slide|slide\s+\d+|web|internet|online|https?:\/\/)/i.test(outside))return other();
 // Simple explicit chart-type changes are not stored-value conversions.
 if(/^(?:please\s+)?convert\s+(?:the\s+)?(?:[\p{L}\p{N} _-]+\s+)?chart\s+(?:to|into)\s+(?:a\s+)?(?:bar|line|area|horizontal|scatter|pie|donut|doughnut|waterfall|histogram|column)(?:\s+chart)?[.!?]?$/iu.test(p))return other();
 // Display-only requests are separate from stored-value scale transformations.
 if(/^(?:please\s+)?(?:display|format|show)\b/i.test(p)&&!/^\s*(?:please\s+)?(?:display|format|show)\s+(?:the\s+)?(?:converted|scaled)\b/i.test(p))return other();
 const command=/^(?:please\s+)?(?:convert|scale|rescale|rebase)\b/i.test(p);
 const currentMetric=Array.isArray(headers)&&headers.length<=9&&Array.from({length:headers.length},(_,i)=>Object.getOwnPropertyDescriptor(headers,String(i))?.value).slice(1).some(h=>valid(h)&&[h,unitHead.exec(h)?.[1]].filter(Boolean).some(v=>p.toLowerCase().includes(v.toLowerCase())));
 const scaleCue=currentMetric||/\b(?:stored values|numeric values|numbers|data column|chart series)\b/i.test(p)||/\b(?:units?|thousands?|millions?|billions?|lakhs?|crores?|hundreds?|decimal scale)\b/i.test(p)||/\b(?:scale|rescale|rebase|convert)\b.*\b(?:by|times|factor|to)\s+[+-]?\d/i.test(p)||/\bto\s+[A-Z]{3}(?:[.!?]|$)/.test(p);
 if(/^\s*(?:please\s+)?(?:do not|don't|never)\s+(?:convert|scale|rescale|rebase)\b/i.test(p)&&scaleCue)return held('No stored-value scaling was performed.');
 const append=/^(?:please\s+)?(?:add|append|create|insert)\b/i.test(p)&&/\b(?:column|series)\b/i.test(outside)&&/\b(?:convert|scale|rescale|rebase|converted|scaled)\b/i.test(outside);
 if(append&&scaleCue)return held('A converted series is not appended to the existing chart.');
 if(/^(?:please\s+)?(?:show|display|format)\s+(?:the\s+)?(?:converted|scaled)\b/i.test(p)&&scaleCue)return held('Request one exact decimal scale conversion.');
 if(!command||!scaleCue)return other();
 if(p.length>400||/[;\r\n]/.test(p)||/\b(?:and then|then|also|including|excluding|except|instead|without|do not)\b/i.test(outside))return held('Use one exact stored-value scale request only.');
 const m=/^(?:please\s+)?(?:convert|scale|rescale|rebase)\s+("[^"]+"|[^"]+?)\s+to\s+([A-Z]{3}|count)\s+(units|thousands|millions|billions)[.!?]?$/i.exec(p);
 if(!m)return held('Source column and target dimension/decimal scale must be explicit.');
 let source=m[1],quoted=source.startsWith('"')&&source.endsWith('"');
 if(quoted)source=source.slice(1,-1);
 if(!valid(source)||!quoted&&/\b(?:and|or|then|using|from|by|across)\b/i.test(source))return held('Quote an exact source column containing conjunctions or ambiguous punctuation.');
 const h=unitHead.exec(source);if(!h||!Array.isArray(headers)||Object.getPrototypeOf(headers)!==Array.prototype||headers.length<2||headers.length>9||Reflect.ownKeys(headers).length!==headers.length+1)return held('Choose a complete current header with explicit supported source unit/decimal scale.');
 const [,metric,sourceDimension,sourceScale]=h,targetDimension=m[2],targetScale=m[3];
 if(!valid(metric)||sourceDimension!==targetDimension)return held('Dimension/currency conversion is not performed. Only the exact same dimension may be rebased.');
 if(targetScale!==targetScale.toLowerCase()||sourceScale===targetScale)return held('Choose a different supported decimal scale with exact unit label.');
 const hs=[];for(let i=0;i<headers.length;i++){const d=Object.getOwnPropertyDescriptor(headers,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value')||!valid(d.value))return held('Current headers are incomplete or invalid.');hs.push(d.value)}
 const hits=hs.flatMap((v,i)=>near(v)===near(source)?[i]:[]),targetHeader=metric+' ('+targetDimension+' '+targetScale+')';
 if(hits.length!==1||hits[0]===0||hs[hits[0]]!==source||hs.some((v,j)=>j!==hits[0]&&near(v)===near(targetHeader)))return held('Choose a unique exact current numeric header and non-conflicting output header.');
 return {kind:'scale-review',requiresDeclarations:true,canApply:false,metric,seriesIndex:hits[0],sourceHeader:source,targetHeader,sourceDimension,targetDimension,sourceScale,targetScale};
}
const api=Object.freeze({intent});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformUnitScaleIntent=api;
})(globalThis);
