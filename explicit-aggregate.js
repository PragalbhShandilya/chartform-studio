(function(root){
'use strict';
// Prospective grammar only; no chart/API changes. Existing explicit filter,
// sort, period, rank, uploaded/other source routes establish their own scope.
const help='Choose one exact current numeric column, for example “What is the total Revenue?” or “What is the average Revenue for North?”';
const other=()=>({kind:'other'}),held=reason=>({kind:'held',reason,message:help+' '+reason});
const near=s=>s.normalize('NFKC').toLowerCase();
const valid=s=>typeof s==='string'&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(s);
const prefix=String.raw`(?:(?:what (?:is|was)|calculate|compute|tell me|can you (?:calculate|compute))\s+(?:the\s+)?)?`;
const op=String.raw`(?:total|sum|average|mean|unweighted mean|arithmetic mean)`;
const direct=new RegExp('^(?:please\\s+)?'+prefix+'(?:(?:weighted|rolling|moving|monthly|annual)\\s+)?'+op+'\\b','i');
const parse=new RegExp('^(?:please\\s+)?'+prefix+'('+op+')(?:\\s+of)?(?:\\s+(.+))?$','i');
const blocked=/\b(?:then|also|and|or|except|excluding|including|after|before|instead|between|versus|using|across|from|in|with|together|weighted|moving|rolling|by|for|of|as|percentage|percent|ratio)\b/i;
function labelToken(raw){
 let quoted=false,value=raw;
 if(raw.startsWith('"')&&raw.endsWith('"')&&!raw.slice(1,-1).includes('"')){quoted=true;value=raw.slice(1,-1)}
 if(!valid(value)||!quoted&&(!/^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u.test(value)||blocked.test(value)))return null;
 return value;
}
// Match a named pair, never infer a weight from a percentage or a nearby
// column. A conjunction or separator inside a quoted header is literal.
function weighted(text,headers){
 const reason='Name one metric and one distinct weight column, for example “Calculate the weighted average of Score by Responses”. Use quotes around punctuation.';
 const hold=()=>({kind:'held',message:reason,reason:'explicit-weighted-pair-required'});
 if(text.length>400||/[;\r\n]/.test(text)||/[?!.]{2,}$/.test(text))return hold();
 const request=text.replace(/[?!.]$/,'').replace(/^(?:please\s+)?(?:(?:what (?:was|is)|calculate|compute|tell me|show|give me|can you (?:calculate|compute))\s+(?:(?:the|a)\s+)?)?/i,'');
 const head=/^(weighted\s+)?(?:mean|average)(?: of)? (.+)$/i.exec(request);
 if(!head)return hold();
 const pair=/^("[^"]+"|[^"]+?) (weighted by|by|using) ("[^"]+"|[^"]+)$/i.exec(head[2]);
 if(!pair||!head[1]&&!/^weighted by$/i.test(pair[2]))return hold();
 const metric=labelToken(pair[1]),weight=labelToken(pair[3]);
 if(!metric||!weight||metric===weight||!Array.isArray(headers)||Object.getPrototypeOf(headers)!==Array.prototype||
    headers.length<3||headers.length>9||Reflect.ownKeys(headers).length!==headers.length+1)return hold();
 const names=[];
 for(let i=0;i<headers.length;i++){
  const d=Object.getOwnPropertyDescriptor(headers,String(i));
  if(!d?.enumerable||!Object.hasOwn(d,'value')||!valid(d.value))return hold();
  names.push(d.value);
 }
 if(new Set(names.map(near)).size!==names.length||names.indexOf(metric)<1||names.indexOf(weight)<1)return hold();
 return Object.freeze({kind:'weighted-review',metric,weight,canApply:false});
}
function intent(prompt,headers,{externalScope=false}={}){
 if(typeof prompt!=='string'||!prompt.trim())return other();
 const text=prompt.trim(),unquoted=text.replace(/"[^"]*"/g,'');
 // Explicit named uploaded/attached file or separately chosen external source
 // stays on the pre-existing route; this helper never consumes an unseen file.
 if(externalScope||/\b(?:uploaded|attached)\s+(?:file|dataset|workbook|spreadsheet|report|data|csv|excel|xlsx|pptx|docx)\b/i.test(unquoted)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*[^\s"']+\.(?:csv|xlsx?|pptx?|docx?|txt|md)\b/i.test(unquoted)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*"[^"]+\.(?:csv|xlsx?|pptx?|docx?|txt|md)"/i.test(text)||/\b(?:from|in|using)\s+(?:(?:the|only)\s+)*(?:reference slide|previous slide|slide\s+\d+|web|internet|online|https?:\/\/)/i.test(unquoted))return other();
 if(/^\s*(?:what (?:is|was) (?:a|an) |how (?:does|do) |what does )/i.test(text)&&!/^what (?:is|was) a weighted (?:mean|average) .+ (?:by|using) /i.test(text))return other();
 if(/\bweighted[-\s]+(?:mean|average)\b|\b(?:mean|average)\b[\s\S]*\bweighted\s+by\b/i.test(unquoted)){
  // A named workbook may also lead the instruction (“Use report.xlsx ...”).
  if(/\b(?:use|using|from|in|with|on)\s+(?:(?:the|only)\s+)*(?:"[^"]+"|[^\s"']+)\.(?:csv|xlsx?|pptx?|docx?|txt|md)\b/i.test(text)||
     /\b(?:use|with|on)\s+(?:(?:the|only)\s+)*"[^"]+\.(?:csv|xlsx?|pptx?|docx?|txt|md)"/i.test(text))return other();
  if(/\bweighted\s+(?:mean|average)\b/i.test(unquoted)&&!/\b(?:by|using)\b/i.test(unquoted))
   return held('Without a named weight column, weighted, rolling, or inferred scope is excluded. Try “Calculate the weighted average of Score by Responses”.');
  return weighted(text,headers);
 }
 if(/^\s*(?:please\s+)?(?:do not|don't|never)\s+(?:calculate|compute)\s+(?:the\s+)?(?:total|sum|mean|average)\b/i.test(text))return held('No aggregate was calculated.');
 if(!direct.test(text)||/^total reset$/i.test(text))return other();
 if(text.length>400||/[;\r\n]/.test(text)||/[?!.]{2,}$/.test(text))return held('Ask one aggregate question at a time.');
 const m=parse.exec(text.replace(/[?!.]$/,''));
 if(!m||!m[2])return held('Specify an exact numeric column; weighted, rolling, or inferred scope is excluded.');
 // Literal token may contain “for” only inside paired quotes; split one
 // unquoted exact “ for ” separator, never reinterpret hidden conjunctions.
 const rest=m[2],q=/^("[^"]+"|[^"]+?)(?: for ("[^"]+"|[^"]+))?$/i.exec(rest);
 if(!q)return held('Use one quoted literal header and optional exact category.');
 const metric=labelToken(q[1]),category=q[2]===undefined?undefined:labelToken(q[2]);
 if(!metric||q[2]!==undefined&&!category||!Array.isArray(headers))return held('Use exact labels, quoting punctuation or conjunctions. No mixed operation.');
 if(Object.getPrototypeOf(headers)!==Array.prototype||headers.length<2||headers.length>9||Reflect.ownKeys(headers).length!==headers.length+1)return held('Current header list is invalid or incomplete.');
 const h=[];for(let i=0;i<headers.length;i++){const d=Object.getOwnPropertyDescriptor(headers,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value')||!valid(d.value))return held('Current header list is invalid or incomplete.');h.push(d.value)}
 const hits=h.flatMap((v,i)=>near(v)===near(metric)?[i]:[]);
 if(hits.length!==1||hits[0]===0||h[hits[0]]!==metric)return held('Choose a unique exact numeric header; no alias or inferred column.');
 return {kind:'aggregate',spec:{metric,operation:/^(?:total|sum)$/i.test(m[1])?'sum':'mean',scope:category===undefined?'all':'category',unit:null,...(category===undefined?{}:{category})}};
}
const api=Object.freeze({intent});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformExplicitAggregate=api;
})(globalThis);
