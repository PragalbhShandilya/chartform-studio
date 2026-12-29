// Narrow sample-verified wrapper for the independently observed official
// IND;USA Population annual 2020:2022 response. No network or editor writes.
(function(root){
'use strict';
const common=typeof module!=='undefined'&&module.exports,D=common?require('./worldbank-source.js'):root.ChartformKnownWorldBank;
const expected=Object.freeze({countryIds:Object.freeze(['IND','USA']),indicatorId:'SP.POP.TOTL',startYear:2020,endYear:2022});
function request(input){const q=D.request(input);if(q.indicatorId!==expected.indicatorId||q.startYear!==expected.startYear||q.endYear!==expected.endYear||q.countryIds.length!==2||q.countryIds.some((c,i)=>c!==expected.countryIds[i]))throw Error('Only the observed India + United States population 2020–2022 source scope is currently supported.');return q}
async function validate(input,rawBytes,responseURL,fetchedAt){request(input);if(!(rawBytes instanceof Uint8Array))throw Error('Exact raw connector response required.');const bytes=rawBytes.slice(),r=await D.parse(input,bytes,responseURL);
 // D.parse already rejects duplicate keys, invalid UTF8 and malformed JSON.
 // Re-read only literal metadata type from the exact same validated snapshot:
 // canonical display metadata alone would coerce numeric sourceid 2 to "2".
 const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)),meta=parsed[0],own=(v,k)=>Object.hasOwn(v,k);
 if(!own(meta,'sourceid')||meta.sourceid!=='2'||r.providerReportedMetadata.sourceId!=='2')throw Error('Expected the observed literal World Development Indicators source metadata ID 2.');
 if(typeof fetchedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(fetchedAt)||!Number.isFinite(Date.parse(fetchedAt))||new Date(fetchedAt).toISOString()!==fetchedAt||!own(meta,'lastupdated')||typeof meta.lastupdated!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(meta.lastupdated)||!Number.isFinite(Date.parse(meta.lastupdated+'T00:00:00Z'))||new Date(meta.lastupdated+'T00:00:00Z').toISOString().slice(0,10)!==meta.lastupdated||meta.lastupdated>fetchedAt.slice(0,10))throw Error('Expected valid provider-reported update date no later than the explicitly captured UTC fetch date.');
 for(const o of parsed[1])if(!own(o.indicator,'value')||o.indicator.value!=='Population, total'||!own(o.country,'id')||o.country.id!==({IND:'IN',USA:'US'})[o.countryiso3code]||!own(o,'obs_status')||o.obs_status!==''||!own(o,'unit')||o.unit!==''||!own(o,'decimal')||o.decimal!==0||!own(o,'value')||o.value!==null&&(!Number.isSafeInteger(o.value)||o.value<0||Object.is(o.value,-0)))throw Error('Expected exact observed population metadata and nonnegative safe integer or reported null.');
 return r;
}
const api=Object.freeze({request,validate});if(common)module.exports=api;else root.ChartformObservedWorldBankScope=api;
})(globalThis);
