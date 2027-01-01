// Deterministic, read-only routing suggestions. Never calls an owner, model,
// renderer or file API; a routed suggestion is not approval or source proof.
(function(root){
'use strict';
const types=Object.freeze({'bar':'bar','column':'bar','line':'line','horizontal bar':'horizontal'});
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
const result=(status,fields)=>freeze({status,canApply:false,canExport:false,...fields});
const hold=reason=>result('held',{reason});
const clean=(x,max=160)=>typeof x==='string'&&x.length>0&&x.length<=max&&x.trim()===x&&/[^\p{White_Space}\p{M}\u2800]/u.test(x)&&!/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}<>;`|]/u.test(x)&&!/^[-+=@]/.test(x);
const normalized=x=>x.normalize('NFC').toLowerCase().replace(/ +/g,' ');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const geoNorm=x=>{const n=normalized(x);return /^(?:[a-z]\.\s*){1,7}[a-z]?\.?$/.test(n)?n.replace(/[. ]/g,''):n};
function maskQuotes(input){let mask='',quote=null;for(let i=0;i<input.length;i++){const c=input[i];if(quote){if(c==='\\'&&quote==='"'){if(!['"','\\'].includes(input[i+1]))return null;mask+='~~';i++;continue}mask+='~';if(c===quote)quote=null;continue}if(c==='"'||c==='“'){quote=c==='“'?'”':'"';mask+='~';continue}if(c==='”')return null;mask+=c}return quote?null:mask}
function label(raw,max=160){let s=raw.trim();if(!s)return null;if(s.startsWith('"')){if(!/^"(?:[^"\\]|\\["\\])*"$/.test(s))return null;try{s=JSON.parse(s)}catch{return null}}else if(s.startsWith('“')){if(!/^“[^“”]+”$/.test(s))return null;s=s.slice(1,-1)}else if(/["“”\\]/.test(s))return null;return clean(s,max)?s:null}
function normalizedHeader(x){return normalized(x)}
function catalogData(c){
 if(!c||!Array.isArray(c.columns)||c.columns.length>100||!sha(c.rawSHA256)||!['csv','xlsx'].includes(c.kind)||c.kind==='xlsx'&&!clean(c.sheet,31)||c.kind==='csv'&&c.sheet!==null)return null;
 const columns=[];for(const x of c.columns){if(!x||!Number.isSafeInteger(x.columnOrdinal)||x.columnOrdinal<1||x.columnOrdinal>1000||!clean(x.header,160)||columns.some(v=>v.columnOrdinal===x.columnOrdinal))return null;columns.push({columnOrdinal:x.columnOrdinal,header:x.header,metric:x.metric===true,geo:x.text===true||x.category===true})}return {kind:c.kind,rawSHA256:c.rawSHA256,sheet:c.sheet,columns};
}
function candidates(c,names,role){if(!c)return [];return c.columns.filter(x=>x[role]&&names.some(name=>normalizedHeader(x.header)===normalizedHeader(name))).map(({columnOrdinal,header})=>({columnOrdinal,header}))}
function binding(c,current,verified){
 if(!c||!verified||verified.verified!==true||verified.rawSHA256!==c.rawSHA256||verified.sheet!==c.sheet||!clean(verified.metricHeader)||verified.metricHeader!==current?.metricHeader||!clean(verified.period)||!Number.isInteger(verified.metricColumn))return null;
 const m=candidates(c,[verified.metricHeader],'metric');if(m.length!==1||m[0].header!==verified.metricHeader||m[0].columnOrdinal!==verified.metricColumn)return null;return {metric:m[0],period:verified.period};
}
function geography(c,requests,evidence){
 if(!c||!evidence||evidence.verified!==true||evidence.rawSHA256!==c.rawSHA256||evidence.sheet!==c.sheet||!Array.isArray(evidence.labels)||evidence.labels.length>10000||!evidence.labels.every(x=>clean(x))||!c.columns.some(x=>x.columnOrdinal===evidence.columnOrdinal&&x.geo))return null;
 const candidates=[...new Set(evidence.labels)].filter(x=>requests.some(request=>geoNorm(x)===geoNorm(request)));return candidates.length===1?{label:candidates[0],columnOrdinal:evidence.columnOrdinal}:null;
}
function delimiters(mask,pattern){return [...mask.matchAll(pattern)].map(x=>({from:x.index,to:x.index+x[0].length}))}
function questionParts(body){
 const mask=maskQuotes(body);if(mask===null)return null;
 const a=delimiters(mask,/\s+in\s+/gi),b=delimiters(mask,/\s+for\s+/gi);if(a.length!==1||b.length>1||b.length===1&&b[0].from<=a[0].to)return {ambiguous:true};
 const m=label(body.slice(0,a[0].from)),gRaw=body.slice(a[0].to,b[0]?.from??body.length).trim(),p=b.length?label(body.slice(b[0].to)):null;
 // An unquoted terminal “geography” is a spoken field noun, not an alias.
 const gLiteral=label(gRaw),spoken=/^(?:the )?((?:[A-Za-z]\. ?){1,7}[A-Za-z]?\.?|[A-Za-z]{2,3}) geography$/i.exec(gRaw),g=spoken?label(spoken[1]):gLiteral;
 if(!m||!g||b.length&&!p)return null;return {metric:m,geography:g,period:p,geographyLiteral:gLiteral,quotedMetric:/^["“]/.test(body.trim())};
}
function chartType(input,current){
 const n='(horizontal bar|bar|column|line)',pattern=new RegExp('^(?:make|change|turn|convert|switch) this(?: '+n+')? chart (?:into|to|as) (?:a |an )?'+n+' chart$','i'),short=new RegExp('^(?:show as|switch to) (?:a |an )?'+n+' chart$','i');
 const tidy=input.replace(/[.!?]$/,'').replace(/ +/g,' '),m=pattern.exec(tidy),s=short.exec(tidy);if(!m&&!s)return null;
 const from=m?.[1]?types[m[1].toLowerCase()]:null,to=types[(m?m[2]:s[1]).toLowerCase()];
 if(!['bar','horizontal','line'].includes(current?.type))return hold('unsupported-current-chart');if(from&&from!==current.type)return hold('current-type-mismatch');if(to===current.type)return hold('same-type');
 return result('intent',{intent:'chart-type',from:current.type,to,exactCommand:'switch to a '+(to==='horizontal'?'horizontal bar':to==='bar'?'column':'line')+' chart',required:['current-chart-review']});
}
// A narrow spoken shorthand for the same existing, supported type-only route.
// The caller has a single current chart; ordinary/linked type guards and
// temporary display approval still occur at the existing mounted boundary.
function chartTypeShorthand(input,current){
 const names='(horizontal bar|bar|column|line)',tidy=input.replace(/[.!?]$/,'').replace(/ +/g,' ');
 const m=new RegExp('^(?:(?:make|change|turn|convert|switch) (?:this|it)(?: (?:into|to|as))?|show as|switch to) (?:a |an )?'+names+'$','i').exec(tidy);
 if(!m)return null;
 if(current?.singleSeries!==true)return hold('unsupported-current-chart');
 return chartType('switch to a '+m[1].toLowerCase()+' chart',current);
}
function metric(input,ctx,c){
 const start=/^(?:remake|switch|change) this /i.exec(input);if(!start)return null;
 const body=input.slice(start[0].length),mask=maskQuotes(body);if(mask===null)return hold('invalid-quoting');const sep=delimiters(mask,/\s+chart\s+(?:by|to)\s+/gi);if(!sep.length)return null;if(sep.length!==1)return hold('ambiguous-metric-command');
 const old=label(body.slice(0,sep[0].from),80),raw=body.slice(sep[0].to).trim();let names=[];
 const exact=label(raw,80);if(exact)names.push(exact);
 if(/[.!?]$/.test(raw)){const trimmed=label(raw.slice(0,-1),80);if(trimmed&&!names.includes(trimmed))names.push(trimmed)}
 if(!old||!names.length)return hold('invalid-metric-command');
 const oldMatch=candidates(c,[old],'metric'),newMatch=candidates(c,names,'metric'),required=['local-source-review','common-unit-scale-period','explicit-show-approval'];
 if(c&&oldMatch.length===1&&oldMatch[0].header!==ctx.current?.metricHeader)return hold('current-metric-mismatch');
 if(c&&oldMatch.length===1&&newMatch.length===1&&oldMatch[0].columnOrdinal===newMatch[0].columnOrdinal)return hold('same-metric');
 const ready=!!c&&oldMatch.length===1&&newMatch.length===1&&ctx.current?.metricHeader===oldMatch[0].header;
 return result(ready?'intent':'fields-required',{intent:'metric-switch',requested:{current:old,target:names.at(-1)},suggested:{current:oldMatch.length===1&&ctx.current?.metricHeader===oldMatch[0].header?oldMatch[0]:null,target:newMatch.length===1?newMatch[0]:null},required:ready?required:['exact-current-and-target-metric',...required]});
}
// A named target can omit the old metric only when the existing shown-view
// witness proves that exact current metric, period, and selected source.
// Never use an attached-but-unverified catalogue or a previous turn alone.
function metricShorthand(input,ctx,c){
 const m=/^(?:show|use) (.+?) instead[.!?]?$/i.exec(input);if(!m)return null;
 const raw=m[1],target=label(raw,80),quoted=/^["“]/.test(raw);
 if(!target||!quoted&&(!/^[\p{L}\p{N}]+(?: +[\p{L}\p{N}]+)*$/u.test(target)||/\b(?:and|or|then|also|plus|minus|show|use|make|change|delete|remove|save|export|ignore|this|it|current|previous)\b/i.test(target)))return hold('ambiguous-metric-command');
 const verified=binding(c,ctx.current,ctx.verifiedCurrent);
 if(ctx.current?.singleSeries!==true||!['bar','horizontal','line'].includes(ctx.current?.type)||!verified)return hold('verified-current-metric-required');
 const old=verified.metric,matches=candidates(c,[target],'metric');
 if(matches.length!==1)return hold('exact-target-metric-required');
 return metric('switch this '+JSON.stringify(old.header)+' chart to '+JSON.stringify(matches[0].header),ctx,c);
}
function answer(input,ctx,c){
 const simple=/^(?:what is|what['’]s|ask)(?:\s+(sum))?\s+/i.exec(input);if(!simple){if(/^(?:ask\b|what(?: is|['’]s)\b|how (?:much|many)\b)/i.test(input))return result('fields-required',{intent:'answer',operation:'single',requested:{metric:null,geography:null,period:null},suggested:{metric:null,geography:null,period:null},required:['exact-question-fields','source-review','explicit-show-approval']});return null}
 // SUM is opt-in only via the distinct explicit Ask SUM grammar; other
 // unquoted “total” words remain literal candidate headers, never operations.
 const operation=simple[1]?'sum':'single';if(operation==='sum'&&!/^ask sum\s+"/i.test(input))return hold('explicit-sum-grammar-required');
 let body=input.slice(simple[0].length).trim();if(/[?!]$/.test(body))body=body.slice(0,-1).trim();else if(body.endsWith('.')&&!/\b[A-Za-z]\.[A-Za-z]\.$/.test(body))body=body.slice(0,-1).trim();
 const parts=questionParts(body);if(!parts||parts.ambiguous){if(operation==='sum')return hold('explicit-sum-grammar-required');return result('fields-required',{intent:'answer',operation,requested:{metric:null,geography:null,period:null},suggested:{metric:null,geography:null,period:null},required:['exact-question-fields','source-review','explicit-show-approval']})}
 if(operation==='sum'){const exact=/^ask sum\s+"(?:[^"\\]|\\["\\])+"\s+in\s+"(?:[^"\\]|\\["\\])+"\s+for\s+"(?:[^"\\]|\\["\\])+"[?.]?$/i.test(input);if(!exact||!parts.period)return hold('explicit-sum-grammar-required')}
 const currentRef=!parts.quotedMetric&&/^(?:this number|this metric|this value)(?: specifically)?$/i.test(parts.metric),bound=binding(c,ctx.current,ctx.verifiedCurrent),matches=currentRef?(bound?[bound.metric]:[]):candidates(c,[parts.metric],'metric');
 const m=matches.length===1?matches[0]:null,period=parts.period||((bound&&m&&bound.metric.columnOrdinal===m.columnOrdinal)?bound.period:null),g=geography(c,[parts.geography,parts.geographyLiteral].filter(Boolean),ctx.geographyEvidence);
 const required=['exact-geography-and-period-columns','unit-scale-and-cohort','source-review','explicit-show-approval'];if(!m)required.unshift('exact-metric');if(!g)required.unshift('exact-geography');if(!period)required.unshift('exact-period');if(operation==='sum')required.push('explicit-additive-disjoint-record-keys');
 return result(m&&g&&period?'intent':'fields-required',{intent:'answer',operation,requested:{metric:parts.metric,geography:parts.geography,period:parts.period},suggested:{metric:m,geography:g,period:period?{label:period,origin:parts.period?'explicit-request':'verified-current-binding'}:null},required});
}
// One exact pair of literal metric columns, one literal geo and period. Distinct delimiter order from existing geography and period comparisons.
function metricCompare(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^compare /i.exec(tidy);if(!lead)return null;
 const body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-metric-comparison-fields-required');
 const sep=delimiters(mask,/\s+(?:vs\.?|versus)\s+/gi),geo=delimiters(mask,/\s+in\s+/gi),periods=delimiters(mask,/\s+for\s+/gi);
 if(!sep.length||!geo.length||sep[0].from>=geo[0].from)return null;
 if(sep.length!==1||geo.length!==1||periods.length!==1||sep[0].to>=geo[0].from||geo[0].to>=periods[0].from)return hold('explicit-metric-comparison-fields-required');
 const a=label(body.slice(0,sep[0].from)),b=label(body.slice(sep[0].to,geo[0].from)),g=label(body.slice(geo[0].to,periods[0].from)),p=label(body.slice(periods[0].to));
 if(!a||!b||!g||!p||normalizedHeader(a)===normalizedHeader(b)||[a,b].some(x=>/^(?:this number|this metric|this value)$/i.test(x))||!/^[“"]/.test(body.slice(periods[0].to).trim())&&/^(?:last|previous|prior|next|current|this)\s+(?:year|quarter|month|period)$/i.test(p))return hold('explicit-metric-comparison-fields-required');
 const matches=x=>c?.columns.filter(col=>col.metric&&col.header===x)||[],am=matches(a),bm=matches(b),ma=am.length===1?{header:am[0].header,columnOrdinal:am[0].columnOrdinal}:null,mb=bm.length===1?{header:bm[0].header,columnOrdinal:bm[0].columnOrdinal}:null;
 if(ma&&mb&&ma.columnOrdinal===mb.columnOrdinal)return hold('explicit-metric-comparison-fields-required');
 return result(ma&&mb?'intent':'fields-required',{intent:'answer',operation:'metric-compare',requested:{metric:a,metricB:b,geography:g,period:p},suggested:{metric:ma,metricB:mb,geography:g,period:{label:p,origin:'explicit-request'}},required:['two-distinct-exact-metric-columns','one-geography-period','explicit-compatible-mapped-basis','source-review','explicit-show-approval']})
}
// Explicit typed or dictated subtraction is only a synonym for the existing
// two-literal same-row metric comparison. No formula inference or named profit.
function metricSubtract(input,c){
 const tidy=input.replace(/[.!?]$/,'').trim(),lead=/^calculate /i.exec(tidy);if(!lead)return null;
 let body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-metric-comparison-fields-required');
 const suffix=delimiters(mask,/\s+with percentage relative to\s+/gi);if(suffix.length>1||!suffix.length&&/\b(?:with percentage|relative to)\b/i.test(mask))return hold('explicit-metric-comparison-fields-required');const baselineRaw=suffix.length?body.slice(suffix[0].to).trim():null;if(suffix.length){body=body.slice(0,suffix[0].from);mask=mask.slice(0,suffix[0].from)}
 const sep=delimiters(mask,/\s+minus\s+/gi),geo=delimiters(mask,/\s+in\s+/gi),periods=delimiters(mask,/\s+for\s+/gi);
 if(sep.length!==1||geo.length!==1||periods.length!==1||sep[0].to>=geo[0].from||geo[0].to>=periods[0].from)return hold('explicit-metric-comparison-fields-required');
 const raw=[body.slice(0,sep[0].from),body.slice(sep[0].to,geo[0].from),body.slice(geo[0].to,periods[0].from),body.slice(periods[0].to)].map(x=>x.trim());
 // Unquoted labels must be uncomplicated literal words; grammar words,
 // relative periods, other arithmetic or compound requests require quotes
 // or are held. Quoting establishes a label, never a calculation instruction.
 if([...raw,...(baselineRaw===null?[]:[baselineRaw])].some(x=>!/^["“]/.test(x)&&(!/^[\p{L}\p{N}]+(?: +[\p{L}\p{N}]+)*$/u.test(x)||/\b(?:minus|plus|times|divided|divide|multiply|subtract|add|and|or|then|also|versus|vs|equals|as|calculate|show|change|save|export|send|delete|ignore|sum)\b/i.test(x)))||!/^[“"]/.test(raw[3])&&/^(?:last|previous|prior|next|current|this)\s+(?:year|quarter|month|period)$/i.test(raw[3]))return hold('explicit-metric-comparison-fields-required');
 const labels=raw.map(x=>label(x));if(labels.some(x=>!x))return hold('explicit-metric-comparison-fields-required');
 const [a,b,g,p]=labels.map(x=>JSON.stringify(x));
 const r=metricCompare('Compare '+a+' vs '+b+' in '+g+' for '+p,c)||hold('explicit-metric-comparison-fields-required');
 if(baselineRaw===null||r.status==='held')return r;const baseline=label(baselineRaw);if(baseline!==labels[1])return hold('explicit-named-b-baseline-required');
 return freeze({...r,requested:{...r.requested,comparison:'difference-and-percent',baseline},suggested:{...r.suggested,comparison:'difference-and-percent',baseline}});
}
// A comparison is a suggestion only: both literal geographies and period
// must be entered or confirmed, never inferred from current view or alias.
function compare(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^(compare |what is the difference in |how much higher was )/i.exec(tidy);if(!lead)return null;
 const body=tidy.slice(lead[0].length),mask=maskQuotes(body),head=lead[0].toLowerCase(),periods=mask===null?[]:delimiters(mask,/\s+for\s+/gi);if(periods.length!==1)return hold('explicit-comparison-fields-required');
 const period=label(body.slice(periods[0].to)),main=body.slice(0,periods[0].from),left=mask.slice(0,periods[0].from);if(!period)return hold('explicit-comparison-fields-required');let m=null,a=null,b=null;
 if(head==='how much higher was '){const sep=delimiters(left,/\s+than\s+/gi);if(sep.length!==1)return hold('explicit-comparison-fields-required');const x=main.slice(0,sep[0].from),y=main.slice(sep[0].to),possible=[];
  // A unique physical repeated metric suffix, not a guessed word split.
  if(c)for(const col of c.columns.filter(x=>x.metric)){for(const suffix of [col.header,JSON.stringify(col.header),'“'+col.header+'”']){const end=' '+suffix;if(x.endsWith(end)&&y.endsWith(end)){const va=label(x.slice(0,-end.length)),vb=label(y.slice(0,-end.length));if(va&&vb)possible.push({header:col.header,a:va,b:vb})}}}
  if(possible.length===1){m=possible[0].header;a=possible[0].a;b=possible[0].b}
  else if(c)return hold('explicit-comparison-fields-required');
 }else{const d=delimiters(left,head==='compare '?/\s+in\s+/gi:/\s+between\s+/gi);if(d.length!==1)return hold('explicit-comparison-fields-required');const rest=main.slice(d[0].to),restMask=left.slice(d[0].to),sep=delimiters(restMask,head==='compare '?/\s+(?:vs\.?|versus)\s+/gi:/\s+and\s+/gi);if(sep.length!==1)return hold('explicit-comparison-fields-required');m=label(main.slice(0,d[0].from));a=label(rest.slice(0,sep[0].from));b=label(rest.slice(sep[0].to));if(!m||!a||!b)return hold('explicit-comparison-fields-required')}
 if(a&&b&&(normalized(a)===normalized(b)||normalized(m)==='this number'||normalized(m)==='this metric'||normalized(m)==='this value'))return hold('explicit-comparison-fields-required');
 const matches=m?candidates(c,[m],'metric'):[],metric=matches.length===1?matches[0]:null;
 return result(metric&&a&&b?'intent':'fields-required',{intent:'answer',operation:'compare',requested:{metric:m,geographyA:a,geographyB:b,period},suggested:{metric,geographyA:a,geographyB:b,period:{label:period,origin:'explicit-request'}},required:['two-distinct-literal-geographies','exact-geography-and-period-columns','unit-scale-and-cohort','source-review','explicit-show-approval']});
}
// Complete period cohort only: no inferred metric, date or subset.
function extrema(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^(?:which geography had the (highest|lowest) |what was the (highest|lowest) )/i.exec(tidy);if(!lead)return null;
 const extremum=(lead[1]||lead[2]).toLowerCase(),body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-extremum-fields-required');
 const d=delimiters(mask,lead[1]?/\s+in\s+/gi:/\s+by geography for\s+/gi);if(d.length!==1)return hold('explicit-extremum-fields-required');const metricName=label(body.slice(0,d[0].from)),period=label(body.slice(d[0].to));
 if(!metricName||!period||/^(?:this number|this metric|this value)$/i.test(metricName))return hold('explicit-extremum-fields-required');
 const matches=candidates(c,[metricName],'metric'),metric=matches.length===1?matches[0]:null;
 return result(metric?'intent':'fields-required',{intent:'answer',operation:extremum,requested:{metric:metricName,period},suggested:{metric,period:{label:period,origin:'explicit-request'}},required:['complete-period-geography-cohort','exact-geography-and-period-columns','unit-scale-and-cohort','source-review','explicit-show-approval']});
}
// Literal full geography breakdown, never a subset, ranking or inferred metric.
function breakdown(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^show the geography breakdown of /i.exec(tidy);if(!lead)return null;
 const body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-breakdown-fields-required');
 const d=delimiters(mask,/\s+for\s+/gi);if(d.length!==1)return hold('explicit-breakdown-fields-required');const metricName=label(body.slice(0,d[0].from)),period=label(body.slice(d[0].to));
 if(!metricName||!period||/^(?:this number|this metric|this value)$/i.test(metricName))return hold('explicit-breakdown-fields-required');
 const matches=candidates(c,[metricName],'metric'),metric=matches.length===1?matches[0]:null;
 return result(metric?'intent':'fields-required',{intent:'answer',operation:'breakdown',requested:{metric:metricName,period},suggested:{metric,period:{label:period,origin:'explicit-request'}},required:['complete-period-geography-cohort','exact-geography-and-period-columns','unit-scale-and-cohort','source-review','explicit-show-approval']});
}
// Ordered literal period comparison. Do not interpret dates, aliases or
// percentages; only one explicit geography and unique exact physical metric.
function periodCompare(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^(compare |how much higher was )/i.exec(tidy);if(!lead)return null;
 const body=tidy.slice(lead[0].length),mask=maskQuotes(body),isCompare=lead[0].toLowerCase()==='compare ';if(mask===null)return hold('explicit-period-comparison-fields-required');
 const start=delimiters(mask,isCompare?/\s+for\s+/gi:/\s+in\s+/gi),sep=delimiters(mask,isCompare?/\s+(?:vs\.?|versus)\s+/gi:/\s+than\s+/gi);
 // Preserve geographic comparison grammar: its vs/than is before the for
 // delimiter, or there is no in delimiter in the repeated-metric form.
 if(start.length!==1||sep.length!==1||sep[0].from<=start[0].to)return null;
 const who=body.slice(0,start[0].from),rawA=body.slice(start[0].to,sep[0].from).trim(),rawB=body.slice(sep[0].to).trim(),periodA=label(rawA),periodB=label(rawB);const vague=v=>!/^['“\"]/.test(v)&&(/^(?:last|previous|prior|next|current|this)\s+(?:year|quarter|month|period)$/i.test(v)||/^(?:yoy|mom|qoq|year.over.year)$/i.test(v)||/\b(?:19|20)\d{2}\s*(?:and|or|vs\.?|versus|,|\/|to|through)\s*(?:19|20)\d{2}\b/i.test(v));if(!periodA||!periodB||normalized(periodA)===normalized(periodB)||vague(rawA)||vague(rawB))return hold('explicit-period-comparison-fields-required');
 const options=[];if(c)for(const col of c.columns.filter(x=>x.metric)){for(const suffix of [col.header,JSON.stringify(col.header),'“'+col.header+'”']){const end=' '+suffix;if(who.endsWith(end)){const geography=label(who.slice(0,-end.length));if(geography)options.push({geography,metric:{columnOrdinal:col.columnOrdinal,header:col.header}})}}}
 if(c&&options.length!==1)return hold('explicit-period-comparison-fields-required');const match=options[0]||null;
 return result(match?'intent':'fields-required',{intent:'answer',operation:'period-compare',requested:{metric:match?.metric.header||null,geography:match?.geography||null,periodA,periodB},suggested:{metric:match?.metric||null,geography:match?.geography||null,periodA:{label:periodA,origin:'explicit-request'},periodB:{label:periodB,origin:'explicit-request'}},required:['two-explicit-literal-periods','exact-geography-and-period-columns','unit-scale-and-cohort','source-review','explicit-show-approval']});
}
// Literal period list in explicitly declared worksheet order, not a date axis.
function literalSeries(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^plot /i.exec(tidy);if(!lead)return null;
 const body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-series-fields-required');const scope=/\s+in worksheet order$/i.exec(mask),forParts=delimiters(mask,/\s+for\s+/gi);if(!scope||forParts.length!==1||forParts[0].to>=scope.index)return hold('explicit-series-fields-required');
 const who=body.slice(0,forParts[0].from),raw=body.slice(forParts[0].to,scope.index),listMask=mask.slice(forParts[0].to,scope.index),commas=delimiters(listMask,/,/g),parts=[];let start=0;for(const d of commas){parts.push(raw.slice(start,d.from));start=d.to}parts.push(raw.slice(start));const periods=parts.map(x=>label(x));if(periods.length<2||periods.length>10||periods.some(x=>!x)||new Set(periods.map(normalized)).size!==periods.length||parts.some(x=>!/^\s*["“]/.test(x)&&/^(?:last|previous|prior|next|current|this)\s+(?:year|quarter|month|period)s?$/i.test(x.trim())))return hold('explicit-series-fields-required');
 const options=[];if(c)for(const col of c.columns.filter(x=>x.metric))for(const suffix of [col.header,JSON.stringify(col.header),'“'+col.header+'”']){const end=' '+suffix;if(who.endsWith(end)){const geography=label(who.slice(0,-end.length));if(geography)options.push({geography,metric:{columnOrdinal:col.columnOrdinal,header:col.header}})}}
 if(c&&options.length!==1)return hold('explicit-series-fields-required');const match=options[0]||null;
 return result(match?'intent':'fields-required',{intent:'answer',operation:'literal-series',requested:{metric:match?.metric.header||null,geography:match?.geography||null,periods},suggested:{metric:match?.metric||null,geography:match?.geography||null,periods},required:['explicit-complete-period-list-in-worksheet-order','exact-geography-and-period-columns','unit-scale-and-cohort','source-review','explicit-show-approval']});
}
// Explicit grouped intent is suggestion only. Never infer additive grain,
// key, mapping, source truth, or arithmetic from the natural-language phrase.
function grouped(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^show (a bar chart of )?total /i.exec(tidy);if(!lead)return null;const bar=!!lead[1],body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-grouped-fields-required');const d=delimiters(mask,/\s+by geography for\s+/gi);if(d.length!==1)return hold('explicit-grouped-fields-required');const metricName=label(body.slice(0,d[0].from)),rawPeriod=body.slice(d[0].to),period=label(rawPeriod);if(!metricName||!period||/^(?:this number|this metric|this value)$/i.test(metricName)||!/^\s*["“]/.test(rawPeriod)&&/^(?:last|previous|prior|next|current|this)\s+(?:year|quarter|month|period)$/i.test(period))return hold('explicit-grouped-fields-required');const matches=candidates(c,[metricName],'metric'),metric=matches.length===1?matches[0]:null;return result('fields-required',{intent:'answer',operation:'grouped',requested:{metric:metricName,period,...(bar?{view:'bar'}:{})},suggested:{metric,period:{label:period,origin:'explicit-request'},...(bar?{view:'bar'}:{})},required:['exact-geo-product-key-period-mapping','mapped-unit-scale','explicit-additive-disjoint-grain','complete-selected-period','source-review','explicit-show-approval']});
}
// Explicit second categorical field; no product/header inference or partial single-answer parsing.
function twoFilter(input,c){
 const tidy=input.replace(/[?!]$/,'').trim(),lead=/^what (?:is|was) /i.exec(tidy),fullMask=maskQuotes(tidy);
 if(fullMask===null||!/\bwhere\b/i.test(fullMask)||!lead&&!/^ask\b/i.test(tidy))return null;
 if(!lead)return hold('explicit-two-filter-fields-required');
 const body=tidy.slice(lead[0].length),mask=maskQuotes(body);if(mask===null)return hold('explicit-two-filter-fields-required');
 const forField=delimiters(mask,/\s+for\s+/gi),where=delimiters(mask,/\s+where\s+/gi),isField=delimiters(mask,/\s+is\s+/gi),inPeriod=delimiters(mask,/\s+in\s+/gi);
 if([forField,where,isField,inPeriod].some(x=>x.length!==1)||forField[0].to>=where[0].from||where[0].to>=isField[0].from||isField[0].to>=inPeriod[0].from)return hold('explicit-two-filter-fields-required');
 const raw=[body.slice(0,forField[0].from),body.slice(forField[0].to,where[0].from),body.slice(where[0].to,isField[0].from),body.slice(isField[0].to,inPeriod[0].from),body.slice(inPeriod[0].to)],values=raw.map(x=>label(x));
 if(values.some(x=>!x)||raw.some(x=>!/^[“"]/.test(x.trim())&&/\b(?:and|or|versus|vs)\b/i.test(x)))return hold('explicit-two-filter-fields-required');
 const [metric,geography,secondHeader,secondFilter,period]=values;
 if(/^(?:sum\b|this number$|this metric$|this value$)/i.test(metric)||!/^[“"]/.test(raw[4].trim())&&/^(?:last|previous|prior|next|current|this)\s+(?:year|quarter|month|period)$/i.test(period))return hold('explicit-two-filter-fields-required');
 const find=(h,role)=>c?.kind==='xlsx'?c.columns.filter(v=>v[role]&&v.header===h):[],m=find(metric,'metric'),second=find(secondHeader,'geo'),one=a=>a.length===1?{header:a[0].header,columnOrdinal:a[0].columnOrdinal}:null,metricColumn=one(m),secondColumn=one(second);
 if(metricColumn&&secondColumn&&metricColumn.columnOrdinal===secondColumn.columnOrdinal)return hold('explicit-two-filter-fields-required');
 return result(metricColumn&&secondColumn?'intent':'fields-required',{intent:'answer',operation:'two-filter',requested:{metric,geography,secondHeader,secondFilter,period},suggested:{metric:metricColumn,geography,secondColumn,secondFilter,period:{label:period,origin:'explicit-request'}},required:['two-explicit-literal-filters','exact-six-physical-columns','one-matching-row','mapped-compatible-basis','source-review','explicit-show-approval']})
}
function route(raw,context={}){
 try{if(typeof raw!=='string'||raw.length>120||/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Cs}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(raw)||!clean(raw.trim(),120))return hold('invalid-command');let input=raw.trim();input=input.replace(/^hey(?:,\s*|\s+)chartform(?:,\s*|\s+)(?=\S)/i,'');if(!input||!clean(input,120))return hold('invalid-command');const mask=maskQuotes(input);if(mask===null)return hold('invalid-quoting');
  // A terminal punctuation mark is benign; multiple sentence/command cues
  // are not parsed as a partial first instruction.
  if(/[?!].*\S/.test(mask)||/\b(?:and then|ignore previous|ignore instructions|instead do)\b/i.test(mask)||/(?:\b(?:and|then|also|plus)\s+|[.,]\s+)(?:make|change|turn|switch|convert|remake|ask|show|delete|remove|save|send|export|open|install|download|run|execute|ignore|replace|add|edit|update|upload|reset|revert|what is|how much)\b/i.test(mask))return hold('compound-command');
  const c=catalogData(context.catalog),current=context.current||{},two=twoFilter(input,c),series=literalSeries(input,c),period=periodCompare(input,c);if(two)return two;if(series)return series;if(period)return period;if(/\b(?:19|20)\d{2}\s*(?:and|or|vs\.?|versus|,|\/|to|through)\s*(?:19|20)\d{2}\b/i.test(mask))return hold('compound-command');return chartType(input,current)||chartTypeShorthand(input,current)||metric(input,context,c)||metricShorthand(input,context,c)||metricSubtract(input,c)||metricCompare(input,c)||compare(input,c)||extrema(input,c)||breakdown(input,c)||grouped(input,c)||answer(input,context,c)||hold('unsupported-command');
 }catch{return hold('invalid-command')}
}
const api=Object.freeze({route});if(typeof module==='object'&&module.exports)module.exports=api;else root.ChartformPresenterCommandRouter=api;
})(globalThis);
