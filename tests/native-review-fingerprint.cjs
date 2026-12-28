// Pure verified review binding regression; no browser/network required.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const Workbook=require('../pptx-native-workbook.js');
(async()=>{
 const table={headers:['Category','Actual','Identical alternative'],types:[['text','numeric','numeric'],['text','numeric','numeric']]},mapping={seriesId:'0',seriesName:'Revenue',formula:'Sheet1!$B$2:$B$3',sourceKey:'Category',sourceMetric:'Actual',chartUnit:'USDm',sourceUnit:'USDm',chartPeriod:'2027-01',sourcePeriod:'2027-01'};
 const evidence=Workbook.mappingEvidence(table,mapping,'general');assert.deepEqual(evidence,{category:{label:'Category',columnIndex:1,type:'text'},metric:{label:'Actual',columnIndex:2,type:'numeric',numericMode:'general'}});assert(Object.isFrozen(evidence.metric));
 assert.equal(Workbook.mappingEvidence(table,{...mapping,sourceMetric:'Identical alternative'},'general').metric.columnIndex,3);
 assert.throws(()=>Workbook.mappingEvidence({...table,types:[['text','text','numeric']]},mapping,'general'),/differs/);assert.throws(()=>Workbook.mappingEvidence(table,mapping,'unknown'),/Unsupported/);
 const proposal={kind:'review',originalSHA256:'a'.repeat(64),sourceSHA256:'b'.repeat(64),targets:[{mapping,sourceMapping:evidence,selection:{name:'Sheet',sheetId:'1'},frame:{geometry:{x:1,y:2,w:3,h:4}},matched:2,changed:2}],candidates:[{id:'row-0',raw:'3',before:2,after:3,checked:false}]};
 const reversed=v=>Array.isArray(v)?v.map(reversed):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).reverse().map(k=>[k,reversed(v[k])])):v,canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const before=structuredClone(proposal),digest=await Workbook.reviewFingerprint(proposal);assert.equal(digest,crypto.createHash('sha256').update(JSON.stringify(canonical(proposal))).digest('hex'));assert.equal(await Workbook.reviewFingerprint(reversed(proposal)),digest);
 for(const edit of [p=>{p.targets[0].mapping.chartPeriod=p.targets[0].mapping.sourcePeriod='2030-12'},p=>{p.targets[0].mapping.sourceMetric='Identical alternative';p.targets[0].sourceMapping=Workbook.mappingEvidence(table,p.targets[0].mapping,'general')},p=>{p.targets[0].selection.sheetId='2'},p=>{p.targets[0].frame.geometry.x=2},p=>{p.candidates[0].raw='3.0'},p=>{p.sourceSHA256='c'.repeat(64)}]){const copy=structuredClone(proposal);edit(copy);assert.notEqual(await Workbook.reviewFingerprint(copy),digest)}
 assert.deepEqual(proposal,before);console.log('PASS verified whole-proposal digest exact, canonical object order, mapping/period/source/raw/frame/worksheet binding and type guard');
})().catch(e=>{console.error(e);process.exitCode=1});
