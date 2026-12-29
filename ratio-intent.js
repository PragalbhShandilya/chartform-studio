(function(root){
'use strict';
// Prospective local request recognition only. No calculation without separate
// explicit declarations and no chart mutation, even for append requests.
const help='Choose one exact current numerator and denominator, matching unit and period declarations, then percentage or fraction. I can prepare a read-only per-row table; the chart will not change.';
const other=()=>({kind:'other'}),held=reason=>({kind:'held',reason,message:reason+' '+help});
const label=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const near=s=>s.normalize('NFKC').toLowerCase();
function token(s){if(s.startsWith('"')&&s.endsWith('"')&&!s.slice(1,-1).includes('"'))return label(s.slice(1,-1))?s.slice(1,-1):null;return label(s)&&/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(s)&&!/\b(?:and|or|then|also|with|except|for|from|of|by|per|as|times|plus|minus)\b/i.test(s)?s:null}
function intent(prompt,headers,{externalScope=false}={}){
 if(typeof prompt!=='string'||!prompt.trim())return other();
 const p=prompt.trim(),visible=p.replace(/"[^"]*"/g,'');
 if(externalScope||/\b(?:uploaded|attached)\s+(?:file|dataset|workbook|spreadsheet|report|data|csv|excel|xlsx)\b/i.test(visible)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*[^\s"']+\.(?:csv|xlsx?|pptx?|docx?|txt|md)\b/i.test(visible)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*"[^"]+\.(?:csv|xlsx?|pptx?|docx?|txt|md)"/i.test(p)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*(?:reference slide|previous slide|slide\s+\d+|web|internet|online|https?:\/\/)/i.test(visible))return other();
 // Existing local sort/filter/period/rank/aggregate should run before this
 // recognizer; do not capture general definitions or ordinary visual edits.
 const command=/^(?:please\s+)?(?:calculate|compute|derive|show|give me)\b/i.test(p),
 append=/^(?:please\s+)?(?:add|append|create|insert)\b/i.test(p)&&/\b(?:column|series)\b/i.test(visible),
 ratio=/(?:\b(?:ratio|margin|divide|divided by)\b|\/)/i.test(visible)||/\b(?:percentages?|percents?|fractions?)\b/i.test(visible)&&(append||/^(?:please\s+)?(?:(?:do not|don't|never)\s+)?(?:calculate|compute|derive)\b/i.test(p)||/\b(?:per row|each row|each current row)\b/i.test(visible));
 if(/^\s*(?:please\s+)?(?:do not|don't|never)\s+(?:calculate|compute|add|append)\b/i.test(p)&&ratio)return held('No ratio operation was applied.');
 if(!(command||append)||!ratio)return other();
 if(/\b(?:percentage|percent|absolute|relative)\s+change\b|\b(?:yoy|mom|qoq)\b/i.test(visible))return other();
 if(p.length>500||/[;\r\n]/.test(p))return held('Use one exact ratio request only.');
 if(append)return held('Adding a different-unit series to the existing chart is not performed. Review an exact row calculation separately.');
 const m=/^(?:please\s+)?(?:calculate|compute|derive)\s+("[^"]+"|[^"]+?)\s*(?:\/| divided by )\s*("[^"]+"|[^"]+?)\s+as\s+(percent(?:age)?|fraction|ratio)\s+(?:per row|for each current row)[.!?]?$/i.exec(p);
 if(!m)return held('Specify one exact numerator, denominator and row-level output representation, without an additional operation.');
 const a=token(m[1]),b=token(m[2]);if(!a||!b||!Array.isArray(headers)||Object.getPrototypeOf(headers)!==Array.prototype||headers.length<3||headers.length>8||Reflect.ownKeys(headers).length!==headers.length+1)return held('Current headers must be exact and complete.');
 const h=[];for(let i=0;i<headers.length;i++){const d=Object.getOwnPropertyDescriptor(headers,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value')||!label(d.value))return held('Current headers must be exact and complete.');h.push(d.value)}
 const select=s=>{const hits=h.flatMap((x,i)=>near(x)===near(s)?[i]:[]);return hits.length===1&&hits[0]>0&&h[hits[0]]===s?hits[0]:null};
 const n=select(a),d=select(b);if(n===null||d===null||n===d)return held('Choose two distinct exact current numeric columns.');
 return {kind:'ratio-review',requestedEdit:false,requiresDeclarations:true,canApply:false,numeratorIndex:n,numeratorHeader:a,denominatorIndex:d,denominatorHeader:b,representation:/^percent/i.test(m[3])?'percent':'fraction'};
}
const api=Object.freeze({intent});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformRatioIntent=api;
})(globalThis);
