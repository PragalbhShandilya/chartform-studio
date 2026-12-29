// Pure in-memory OOXML patch regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
// Optional local regression. Supply the authorized synthetic fixture directory
// and the original single-series Office donor, in that order. No documents
// are stored in Git. Fail closed on other input or missing fixture files.
const {createHash}=require('node:crypto');
const folder=process.argv[2],donor=process.argv[3];
assert.ok(folder&&donor,'node tests/pptx-office-border.cjs FIXTURE_DIRECTORY DONOR_PPTX');
const hashes={
 'donor.pptx':'00f7506a2308083b3a91b6c6ceca0f67b136c95623bb3693c56b99925acc6e45',
 'office-derived-composite.pptx':'07fa72511e597ea02a72cec7c8378ea1b0e515831a5661d4e3fa4ee7659897bd',
 'generated-baseline.pptx':'2178041a243780caf22e171af839817bc29f192d8a4b4593a34216e94ca26285',
 'cycle-a.xlsx':'1df4b692850ffff341c7a59ba74537a42f014af0efd4ad7b2d82494f6dda3f82',
 'cycle-b.xlsx':'22909142f442c6def64751c5a0eda26529db09ff77fae4791045f685e61f2841',
 'external-synthetic-mapping.json':'870f0222e32c0c0c20a859c27fb4e912868d13d43bc25068aadcc153f57d2adf'
};
function read(name){
 const b=fs.readFileSync(name==='donor.pptx'?donor:folder+'/'+name);
 assert.equal(createHash('sha256').update(b).digest('hex'),hashes[name],name);
 return b;
}
const script=`import sys,json,io,xml.etree.ElementTree as E
try:
 parser=E.iterparse(io.BytesIO(sys.stdin.buffer.read()),events=('start','end','start-ns'))
 scopes={}; stack=[]; pending={}
 for event,el in parser:
  if event=='start-ns': pending[el[0]]=el[1]
  elif event=='start':
   scope={**(stack[-1] if stack else {}),**pending}; pending={}; scopes[id(el)]=scope; stack.append(scope)
  elif event=='end': stack.pop()
 root=parser.root
 def conv(el):
  return {'namespaces':scopes[id(el)],'tag':el.tag,'attributes':dict(el.attrib),'text':el.text or '','tail':el.tail or '','children':[conv(c) for c in list(el)]}
 print(json.dumps(conv(root),ensure_ascii=False))
except Exception as e:
 print(json.dumps({'error':str(e)}))`;
function split(name){const m=name.match(/^\{([^}]+)\}(.*)$/);return m?{namespaceURI:m[1],localName:m[2]}:{namespaceURI:null,localName:name}}
class Node{constructor(data){Object.assign(this,split(data.tag));const prefix=Object.keys(data.namespaces).find(k=>data.namespaces[k]===this.namespaceURI);this.tagName=(prefix?prefix+':':'')+this.localName;this.namespaces=data.namespaces;this.attributes=Object.entries(data.attributes).map(([name,value])=>({...split(name),name,value}));this.children=data.children.map(child=>new Node(child));this._text=data.text;this._tail=data.tail;this.nodeType=1;this.childNodes=[{nodeType:3,nodeValue:data.text},...this.children.flatMap(c=>[c,{nodeType:3,nodeValue:c._tail}])];for(const c of this.children)c.parentElement=this}querySelectorAll(q){assert.equal(q,"*");return this.children.flatMap(c=>[c,...c.querySelectorAll(q)])}lookupNamespaceURI(prefix){return this.namespaces[prefix]??null}getAttributeNS(ns,key){return this.attributes.find(a=>a.namespaceURI===ns&&a.localName===key)?.value??null}hasAttribute(key){return this.getAttribute(key)!==null}getAttribute(key){return this.attributes.find(a=>a.namespaceURI===null&&a.localName===key)?.value??null}get textContent(){return this._text+this.children.map(c=>c.textContent+c._tail).join('')}getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.localName===name&&(ns==='*'||c.namespaceURI===ns)?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}getElementsByTagName(name){return this.getElementsByTagNameNS('*',name)}}
const xmlCache=new Map();global.DOMParser=class{parseFromString(xml){if(xmlCache.has(xml))return xmlCache.get(xml);const result=spawnSync('python3',['-c',script],{input:xml,encoding:'utf8',maxBuffer:16*1024*1024});if(result.error)throw result.error;const data=JSON.parse(result.stdout);if(data.error)return {getElementsByTagName:()=>[{}],getElementsByTagNameNS:()=>[{}]};const root=new Node(data);const doc={documentElement:root,getElementsByTagName:name=>[...(root.localName===name?[root]:[]),...root.getElementsByTagName(name)],getElementsByTagNameNS:(ns,name)=>[...(root.localName===name&&(ns==='*'||root.namespaceURI===ns)?[root]:[]),...root.getElementsByTagNameNS(ns,name)]};xmlCache.set(xml,doc);return doc}};
const Import=require('../pptx-import.js'),Revision=require('../pptx-revise.js');
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout});c.window=c;c.navigator={userAgent:''};c.document={createElement(){return {remove(){}}},head:{append(){}}};try{vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),c)}catch(e){console.error(e.message);process.exit(1)}const Zip=c.JSZip;

const JSZip=Zip,R=Revision,W=require('../pptx-native-workbook.js'),M=require('../pptx-native-mixed.js'),api=require('../pptx-native-source-chart-body.js'),engine=api.withUnchangedSecond;
const inputs=Object.fromEntries(['office-derived-composite.pptx','cycle-a.xlsx','cycle-b.xlsx'].map(n=>[n,read(n)])),mapping=JSON.parse(read('external-synthetic-mapping.json'));
(async()=>{
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ok=(v,m)=>{if(!v)throw Error(m)},digest=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const file=(b,name)=>new File([Uint8Array.from(b)],name),bookA=file(inputs['cycle-a.xlsx'],'cycle-a.xlsx'),bookB=file(inputs['cycle-b.xlsx'],'cycle-b.xlsx');
  async function makeTarget(original,source,oldPeriod,newPeriod){
   const catalog=await R.listChartFrames(original,1),frame=catalog.frames[0];
   ok(catalog.frames.length===1&&frame?.supported,'Frame unsupported: '+JSON.stringify(catalog));
   const plan=await R.previewFrame(original,frame.identity),actual=plan.series.find(s=>s.name===mapping.actualSeries),planned=plan.series.find(s=>s.name===mapping.planSeries);
   ok(actual&&planned,'Expected exact Actual and Plan native series');
   const found=await M.withSameSlide.discoverTargets(original,[1,2]),group=found.bodies.find(b=>b.slideNumber===1);
   ok(group?.targets.length===1,'Expected one same-slide body. Discovery '+JSON.stringify(found));
   const body=Object.fromEntries(['identity','placement','target'].map(k=>[k,group.targets[0][k]]));
   const sheet=(await W.inspect(source)).sheets.find(x=>x.name===mapping.worksheet);
   ok(sheet?.selectable,'Expected visible Data sheet');
   const binding=(s,metric)=>({seriesId:s.id,seriesName:s.name,formula:s.formula,sourceKey:mapping.key,sourceMetric:metric,chartUnit:mapping.unit,sourceUnit:mapping.unit,chartPeriod:newPeriod,sourcePeriod:newPeriod});
   return {target:{chart:{identity:Object.fromEntries(Object.entries(frame.identity).filter(([k])=>k!=='chartRelId')),frameIdentity:frame.identity,geometry:frame.geometry},body,selection:sheet,mapping:binding(actual,mapping.actualMetric),secondMapping:binding(planned,mapping.planMetric),declarationsConfirmed:true,narrative:{template:mapping.template,category:mapping.category,oldPeriod}},plan};
  }
  async function parts(original,output,expected){const a=await JSZip.loadAsync(await original.arrayBuffer()),b=await JSZip.loadAsync(await output.arrayBuffer()),names=Object.keys(a.files).sort(),changed=[];ok(eq(names,Object.keys(b.files).sort()),'ZIP part list changed');for(const n of names){if(a.files[n].dir)continue;if(await a.file(n).async('base64')!==await b.file(n).async('base64'))changed.push(n)}ok(eq(changed.sort(),expected.slice().sort()),'Unexpected changed parts '+changed);return {a,b,unchanged:names.filter(n=>!a.files[n].dir).length-changed.length}}
  async function innerParts(a,b,name,expected){const aa=await JSZip.loadAsync(await a.file(name).async('uint8array')),bb=await JSZip.loadAsync(await b.file(name).async('uint8array')),names=Object.keys(aa.files).sort(),changes=[];ok(eq(names,Object.keys(bb.files).sort()),'Embedded part list changed');for(const n of names){if(aa.files[n].dir)continue;if(await aa.file(n).async('base64')!==await bb.file(n).async('base64'))changes.push(n)}ok(eq(changes.sort(),expected.slice().sort()),'Unexpected inner changed parts '+changes);return {aa,bb,unchanged:names.filter(n=>!aa.files[n].dir).length-changes.length}}
  const refusals=[];async function refuse(label,fn){let thrown=null;try{await fn()}catch(e){thrown=String(e.message||e)}ok(thrown,label+' unexpectedly passed');refusals.push({label,reason:thrown})}
  async function cycle(original,source,oldPeriod,newPeriod,number,previous){
   const oldHash=await digest(original),sourceHash=await digest(source),{target:t,plan}=await makeTarget(original,source,oldPeriod,newPeriod);
   const expectedBefore=number===1?[4,5,6]:[4,5,4],expectedAfter=number===1?[4,5,4]:[4,5,5],beforeValue=expectedBefore[2],afterValue=expectedAfter[2];
   ok(eq(plan.series.map(s=>s.values),[expectedBefore,[5,5,5]]),'Fresh original values differ: '+JSON.stringify(plan.series.map(s=>s.values)));
   const beforeText='Actual — Mar: '+beforeValue+' % ('+oldPeriod+')',afterText='Actual — Mar: '+afterValue+' % ('+newPeriod+')';ok(t.body.target.text===beforeText,'Wrong existing callout '+t.body.target.text);
   const reviewed=await engine.preview(original,source,t,{JSZip});ok(reviewed.originalSHA256===oldHash&&reviewed.sourceSHA256===sourceHash&&reviewed.candidates.length===3&&reviewed.candidates.every(c=>c.checked===false),'Fresh three candidates unchecked');
   const value=reviewed.candidates.find(c=>c.kind==='seriesValue'),coverage=reviewed.candidates.find(c=>c.kind==='unchangedSeries'),body=reviewed.candidates.find(c=>c.kind==='bodyText');
   ok(value?.category==='Mar'&&value.before===beforeValue&&value.after===afterValue&&coverage?.matched===3&&eq(coverage.rows.map(x=>x.value),[5,5,5])&&body?.before===beforeText&&body.after===afterText,'Expected exact value, unchanged coverage and fixed body candidates');
   const audit=await api.auditClaim(original,source,t,reviewed,{claim:mapping.claim,orderConfirmed:false,requestEpoch:number,mode:'unchangedSecond'},{JSZip});
   ok(audit.originalAudit.status===(number===1?'supported':'contradicted')&&audit.proposedAudit.status==='contradicted'&&audit.originalAudit.evidence.actual===(number===1?1:-1)&&audit.proposedAudit.evidence.actual===(number===1?-1:0),'Exact +1 pp claim outcome');
   ok(eq(audit.rows.map(x=>x.key),['Jan','Feb','Mar'])&&eq(audit.rows.map(x=>x.proposed),expectedAfter),'Full claim cohort in native order');
   const ids=reviewed.candidates.map(c=>c.id);
   await refuse('cycle '+number+' partial approval',()=>engine.stageSelection(original,source,t,reviewed,ids.slice(0,2),{JSZip}));
   if(previous){
    await refuse('cycle B stale cycle A target',()=>engine.preview(original,source,previous.target,{JSZip}));
    await refuse('cycle B stale cycle A proposal',()=>engine.stageSelection(original,source,t,previous.reviewed,previous.ids,{JSZip}));
   }
   const staged=await engine.stageSelection(original,source,t,reviewed,ids,{JSZip});
   ok(staged.originalSHA256===oldHash&&staged.sourceSHA256===sourceHash&&staged.acknowledgedUnchangedSecond===coverage.id,'Fresh approved review binds exact current bytes');
   await refuse('cycle '+number+' no final explicit approval',()=>engine.revise(original,source,t,reviewed,staged,{JSZip,approveAll:false}));
   if(previous)await refuse('cycle B stale cycle A staged approval',()=>engine.revise(original,source,t,reviewed,previous.staged,{JSZip,approveAll:true}));
   const result=await engine.revise(original,source,t,reviewed,staged,{JSZip,approveAll:true}),next=new File([result.file],original.name+'-cycle-'+number+'.pptx'),nextHash=await digest(next),identity=t.chart.identity;
   ok(nextHash===result.sha256&&nextHash!==oldHash,'New actual output SHA');
   const expectedParts=[identity.chartPart,identity.workbookPart,t.body.identity.slidePart];
   const outer=await parts(original,next,expectedParts),inner=await innerParts(outer.a,outer.b,identity.workbookPart,result.changedWorkbookParts);
   ok(result.verifiedUnchangedSecondSeries?.verifiedRows===3&&result.verifiedUnchangedSecondSeries.seriesSHA256===coverage.proof.seriesSHA256&&eq(result.verifiedUnchangedSecondSeries.cellSHA256,coverage.proof.cellSHA256),'Actual Plan lexical series + cells unchanged');
   const newFrame=(await R.listChartFrames(next,1)).frames[0],newPlan=await R.previewFrame(next,newFrame.identity);
   ok(eq(newPlan.series.map(s=>s.values),[expectedAfter,[5,5,5]]),'Actual reimported native chart and embedded workbook values');
   const oldSlide=await outer.a.file(t.body.identity.slidePart).async('string'),newSlide=await outer.b.file(t.body.identity.slidePart).async('string');
   ok(oldSlide.includes(beforeText)&&newSlide===oldSlide.replace(beforeText,afterText),'Only exact callout text changed in slide; same-slide control byte intact');
   ok(oldSlide.includes('Same-slide unrelated control')&&newSlide.includes('Same-slide unrelated control'),'Control shape retained');
   ok(await digest(original)===oldHash&&await digest(source)===sourceHash,'Original and source untouched after output');
   const newDiscovery=await M.withSameSlide.discoverTargets(next,[1,2]);ok(newDiscovery.bodies.find(b=>b.slideNumber===1)?.targets[0]?.target?.text===afterText,'Native body rediscovered and exact changed text');

   if(original.name.startsWith('office-')){
    const readXML=(z,n)=>z.file(n).async('string');
    const raw=await readXML(outer.a,identity.chartPart),sheet='xl/worksheets/sheet1.xml';
    // No reserialization of the chart or workbook cells, even if an edit
    // would render the same. Entire Plan series and all Plan cells included.
    const point=v=>'<c:pt idx="2"><c:v>'+v+'</c:v></c:pt>';
    const cell=v=>'<c r="B4" s="1"><v>'+v+'</v></c>';
    assert.equal(await readXML(outer.b,identity.chartPart),raw.replace(point(beforeValue),point(afterValue)));
    assert.deepEqual(result.changedWorkbookParts,[sheet]);
    assert.equal(await readXML(inner.bb,sheet),(await readXML(inner.aa,sheet)).replace(cell(beforeValue),cell(afterValue)));
    assert.deepEqual([outer.unchanged,inner.unchanged],[28,11]);
   }
   return {next,target:t,reviewed,ids,staged,summary:{originalSHA:oldHash,outputSHA:nextHash,planProof:result.verifiedUnchangedSecondSeries}};
  }
  async function cycles(original){
   refusals.length=0;
   const A=await cycle(original,bookA,'Baseline','Cycle A',1,null);
   const B=await cycle(A.next,bookB,'Cycle A','Cycle B',2,A);
   assert.equal(B.summary.originalSHA,A.summary.outputSHA);
   assert.equal(await digest(A.next),A.summary.outputSHA);
   assert.deepEqual(A.summary.planProof,B.summary.planProof);
   assert.equal(refusals.length,7);
  }
const donorFile=file(read('donor.pptx'),'donor.pptx');
const catalog=await R.listChartFrames(donorFile,1),donorPlan=await R.previewFrame(donorFile,catalog.frames[0].identity);
assert.deepEqual(donorPlan.series.map(s=>[s.formula,s.values,s.sourceErrors]),[['Sheet1!$B$2:$B$4',[20,8,5],[null,null,null]]]);
await assert.rejects(()=>R.preview(donorFile,1),/non-text shape/);
const original=file(inputs['office-derived-composite.pptx'],'office-derived-composite.pptx');
await cycles(original);
console.log('PASS two Office-derived cycles, exact lexical output, claims +1 to -1 to 0 pp and seven approval guards');
// Rebind to each mutated package's actual hash. A stale hash refusal is not
// evidence that an invalid style, relationship or physical cell was detected.
const {target}=await makeTarget(original,bookA,'Baseline','Cycle A');
const identity=target.chart.frameIdentity,bookName=identity.workbookPart;
const binding=({seriesId,seriesName,formula})=>({seriesId,seriesName,formula});
async function proof(f,series=target.secondMapping){
 const sha256=await digest(f),body=structuredClone(target.body);
 body.identity.sha256=sha256;
 return R.verifyUnchangedSeriesFrameCells(f,{...identity,sha256},binding(series),{geometry:target.chart.geometry,body});
}
const build=zip=>zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
async function mutate(fn){
 const z=await Zip.loadAsync(await original.arrayBuffer()),w=await Zip.loadAsync(await z.file(bookName).async('uint8array'));
 await fn(z,w);
 z.file(bookName,await build(w),{createFolders:false});
 return file(await build(z),'mutated.pptx');
}
async function replace(zip,part,before,after){
 const xml=await zip.file(part).async('string');
 assert.ok(xml.includes(before),part+' missing '+before);
 zip.file(part,xml.replace(before,()=>after),{createFolders:false});
}
const style='xl/styles.xml',sheet='xl/worksheets/sheet1.xml',table='xl/tables/table1.xml',chart=identity.chartPart;
assert.equal((await proof(await mutate(()=>{}))).verifiedRows,3);
// Test the unmodified donor separately. Its empty title placeholders are
// intentionally ineligible for body edits. Exercise the one-series style
// verifier with the original chart and embed on a synthetic body shell too.
const donorZip=await Zip.loadAsync(await donorFile.arrayBuffer());
const transplant=await Zip.loadAsync(await original.arrayBuffer());
transplant.remove(bookName);
for(const name of ['ppt/charts/chart1.xml','ppt/charts/_rels/chart1.xml.rels','ppt/embeddings/Microsoft_Excel_Worksheet.xlsx'])
 transplant.file(name,await donorZip.file(name).async('uint8array'),{createFolders:false});
const graft=file(await build(transplant),'one-series.pptx');
const graftIdentity=(await R.listChartFrames(graft,1)).frames[0].identity;
const donorBody=structuredClone(target.body);donorBody.identity.sha256=await digest(graft);
const graftProof=await R.verifyUnchangedSeriesFrameCells(graft,graftIdentity,{seriesId:'0',seriesName:'Volume',formula:'Sheet1!$B$2:$B$4'},{body:donorBody,geometry:target.chart.geometry});
assert.equal(graftProof.verifiedRows,3);
assert.deepEqual(graftProof.cellSHA256.map(x=>x.address),['B2','B3','B4']);
console.log('PASS one-series graft');
const {secondMapping,...solo}=target;
const single=await api.preview(original,bookA,solo,{JSZip});
const audit=await api.auditClaim(original,bookA,solo,single,{claim:mapping.claim,orderConfirmed:false,requestEpoch:21,mode:'single'},{JSZip});
assert.equal(audit.originalAudit.status,'supported');assert.equal(audit.proposedAudit.status,'contradicted');
assert.equal(audit.originalAudit.evidence.actual,1);assert.equal(audit.proposedAudit.evidence.actual,-1);
console.log('PASS independent single-series claim check');
const generated=file(read('generated-baseline.pptx'),'generated.pptx');
await cycles(generated);
console.log('PASS generated control with unchanged strict default');

// Values and labels vary independently of the structural fingerprints.
// Prove a different metric, a fractional observation and renamed categories.
const variant=await mutate(async(z,w)=>{
 await replace(z,chart,'<c:v>4</c:v>','<c:v>3.75</c:v>');
 await replace(w,sheet,'r="B2" s="1"><v>4','r="B2" s="1"><v>3.75');
 await replace(z,chart,'<c:v>Actual<','<c:v>Observed<');
 for(const part of ['xl/sharedStrings.xml',table])await replace(w,part,'Actual','Observed');
 for(const part of [chart,'xl/sharedStrings.xml']){
  const pkg=part===chart?z:w,xml=await pkg.file(part).async('string');
  pkg.file(part,xml.replaceAll('>Jan<','>Alpha<'),{createFolders:false});
 }
});
assert.equal((await proof(variant)).verifiedRows,3);
assert.equal((await proof(variant,{...target.mapping,seriesName:'Observed'})).verifiedRows,3);
const cases=[
 ["unknown ignorable", "xl/styles.xml", "x14ac x16r2 xr", "x14ac x16r2 xr foo"],
 ["missing ignorable", "xl/styles.xml", " mc:Ignorable=\"x14ac x16r2 xr\"", ""],
 ["wrong namespace", "xl/styles.xml", "http://schemas.microsoft.com/office/spreadsheetml/2015/02/main", "urn:malformed"],
 ["extra declared alias", "xl/styles.xml", "<styleSheet ", "<styleSheet xmlns:a=\"urn:unknown\" "],
 ["style unknown child", "xl/styles.xml", "<fonts ", "<unknown/><fonts "],
 ["extra dxf", "xl/styles.xml", "<dxfs count=\"1\">", "<dxfs count=\"2\"><dxf/>"],
 ["numeric dxf", "xl/styles.xml", "<dxf><border", "<dxf><numFmt numFmtId=\"9\" formatCode=\"0%\"/><border"],
 ["wrong dxf color", "xl/styles.xml", "indexed=\"12\"", "indexed=\"13\""],
 ["dxf fill", "xl/styles.xml", "<dxf><border", "<dxf><fill/><border"],
 ["base numfmt", "xl/styles.xml", "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\"", "<cellStyleXfs count=\"1\"><xf numFmtId=\"9\""],
 ["selected style numfmt", "xl/styles.xml", "<xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyBorder", "<xf numFmtId=\"9\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyBorder"],
 ["unknown ext", "xl/styles.xml", "EB79DEF2-80B8-43e5-95BD-54CBDDF9020C", "00000000-0000-0000-0000-000000000000"],
 ["malformed extension namespace", "xl/styles.xml", "http://schemas.microsoft.com/office/spreadsheetml/2009/9/main", "urn:unknown"],
 ["unknown slicer default", "xl/styles.xml", "SlicerStyleLight1", "SlicerStyleDark1"],
 ["unknown timeline default", "xl/styles.xml", "TimeSlicerStyleLight1", "TimeSlicerStyleDark1"],
 ["active slicer styles", "xl/styles.xml", "<x14:slicerStyles defaultSlicerStyle=\"SlicerStyleLight1\"/>", "<x14:slicerStyles defaultSlicerStyle=\"SlicerStyleLight1\"><x14:slicerStyle/></x14:slicerStyles>"],
 ["extra extension", "xl/styles.xml", "</extLst>", "<ext uri=\"unknown\"/></extLst>"],
 ["duplicate font collection", "xl/styles.xml", "</fonts>", "</fonts><fonts count=\"0\"/>"],
 ["changed knownFonts", "xl/styles.xml", "x14ac:knownFonts=\"1\"", "x14ac:knownFonts=\"0\""],
 ["wrong builtin style", "xl/styles.xml", "defaultTableStyle=\"TableStyleMedium2\"", "defaultTableStyle=\"custom\""],
 ["external entity", "xl/styles.xml", "<styleSheet ", "<!DOCTYPE styleSheet [<!ENTITY x \"no\">]><styleSheet "],
 ["selected style missing", "xl/worksheets/sheet1.xml", "r=\"B2\" s=\"1\"", "r=\"B2\""],
 ["selected unknown style", "xl/worksheets/sheet1.xml", "r=\"B2\" s=\"1\"", "r=\"B2\" s=\"99\""],
 ["unchanged Plan unknown style", "xl/worksheets/sheet1.xml", "r=\"C2\" s=\"1\"", "r=\"C2\" s=\"99\""],
 ["header hidden style", "xl/worksheets/sheet1.xml", "r=\"A1\" s=\"1\"", "r=\"A1\" s=\"99\""],
 ["formula", "xl/worksheets/sheet1.xml", "<c r=\"B2\" s=\"1\"><v>4</v>", "<c r=\"B2\" s=\"1\"><f>2+2</f><v>4</v>"],
 ["additional cell", "xl/worksheets/sheet1.xml", "<c r=\"C2\" s=\"1\"><v>5</v></c>", "<c r=\"C2\" s=\"1\"><v>5</v></c><c r=\"D2\" s=\"99\"><v>9</v></c>"],
 ["duplicate cell", "xl/worksheets/sheet1.xml", "<c r=\"C2\" s=\"1\"><v>5</v></c>", "<c r=\"C2\" s=\"1\"><v>5</v></c><c r=\"C2\" s=\"1\"><v>5</v></c>"],
 ["hidden row", "xl/worksheets/sheet1.xml", "<row r=\"2\"", "<row hidden=\"1\" r=\"2\""],
 ["row style", "xl/worksheets/sheet1.xml", "<row r=\"2\"", "<row s=\"1\" r=\"2\""],
 ["hidden col", "xl/worksheets/sheet1.xml", "<col min=\"1\"", "<col hidden=\"1\" min=\"1\""],
 ["styled col", "xl/worksheets/sheet1.xml", "<col min=\"1\"", "<col style=\"1\" min=\"1\""],
 ["conditionalFormatting", "xl/worksheets/sheet1.xml", "<pageMargins ", "<conditionalFormatting sqref=\"B2\"><cfRule dxfId=\"0\"/></conditionalFormatting><pageMargins "],
 ["autofilter", "xl/worksheets/sheet1.xml", "<pageMargins ", "<autoFilter ref=\"A1:C4\"/><pageMargins "],
 ["sortstate", "xl/worksheets/sheet1.xml", "<pageMargins ", "<sortState ref=\"A1:C4\"/><pageMargins "],
 ["wrong table relationship", "xl/worksheets/sheet1.xml", "<tablePart r:id=\"rId1\"/>", "<tablePart r:id=\"rId2\"/>"],
 ["two table owners", "xl/worksheets/sheet1.xml", "<tableParts count=\"1\">", "<tableParts count=\"2\"><tablePart r:id=\"rId1\"/>"],
 ["ambiguous row", "xl/worksheets/sheet1.xml", "<row r=\"5\"", "<row r=\"4\""],
 ["hidden no-op style", "xl/worksheets/sheet1.xml", "<row r=\"2\"", "<row hidden=\"0\" r=\"2\""],
 ["lexical blank source", "xl/worksheets/sheet1.xml", "<v>4</v></c><c r=\"C2\"", "<v/></c><c r=\"C2\""],
 ["wrong dxf id", "xl/tables/table1.xml", "tableBorderDxfId=\"0\"", "tableBorderDxfId=\"1\""],
 ["missing dxf id", "xl/tables/table1.xml", " tableBorderDxfId=\"0\"", ""],
 ["column data dxf", "xl/tables/table1.xml", "<tableColumn id=\"2\"", "<tableColumn dataDxfId=\"0\" id=\"2\""],
 ["table filter", "xl/tables/table1.xml", "<tableColumns ", "<autoFilter ref=\"A1:C4\"/><tableColumns "],
 ["table ref wrong", "xl/tables/table1.xml", "ref=\"A1:C4\"", "ref=\"A1:C5\""],
 ["table style named", "xl/tables/table1.xml", "<tableStyleInfo ", "<tableStyleInfo name=\"custom\" "],
 ["table header renamed", "xl/tables/table1.xml", "name=\"Actual\"", "name=\"Renamed\""],
 ["external target", "xl/worksheets/_rels/sheet1.xml.rels", " Target=\"../tables/table1.xml\"", " Target=\"https://invalid.example/tables/table1.xml\" TargetMode=\"External\""],
 ["wrong owner", "xl/worksheets/_rels/sheet1.xml.rels", "../tables/table1.xml", "../tables/table2.xml"],
 ["sheet hidden", "xl/workbook.xml", "name=\"Sheet1\"", "name=\"Sheet1\" state=\"hidden\""]
];
for(const extra of ['xl/slicers/slicer1.xml','xl/timelines/timeline1.xml','XL/styles.xml','xl/tables/table2.xml'])cases.push(['extra '+extra,extra,null,'<unknown/>']);
cases.push(
 ['XML-escaped physical number',sheet,'r="B2" s="1"><v>4','r="B2" s="1"><v>&#52;'],
 ['XML-escaped chart number',chart,'<c:v>4</c:v>','<c:v>&#52;</c:v>'],
 ['wrong workbook type','[Content_Types].xml','spreadsheetml.sheet"','spreadsheetml.template"'],
 ['conflicting override','[Content_Types].xml','</Types>','<Override PartName="/'+bookName+'" ContentType="application/octet-stream"/></Types>'],
 ['conflicting chart type','[Content_Types].xml','drawingml.chart+xml','drawingml.diagramData+xml'],
 ['bad relationship type','ppt/slides/_rels/slide1.xml.rels','officeDocument/2006/relationships/chart','officeDocument/2006/other/chart'],
 ['unchanged shadow cell',sheet,'<pageMargins ','<c r="C4" s="1"><v>5</v></c><pageMargins '],
 ['malformed lexical value',sheet,'r="B4" s="1"><v>6','r="B4" s="1"><v>06'],
 ['wrong Plan column formula',chart,'$C$2:$C$4','$B$2:$B$4'],
 ['selected XF',sheet,'r="B4" s="1"','r="B4" s="0"'],
 ['wrong title string',sheet,'t="s"><v>1</v>','t="s"><v>2</v>'],
 ['shared category',sheet,'t="s"><v>3</v>','t="s"><v>4</v>'],
 ['category disagreement','xl/sharedStrings.xml','>Jan<','>Apr<'],
 ['renamed table',table,'name="Plan"','name="Different"'],
 ['duplicate column uid',table,'60080894-EE25','50080894-EE25'],
 ['missing active value',sheet,'r="B4" s="1"><v>6</v>','r="B4" s="1"><v/>'],
 ['wrong cache on other series',sheet,'r="B4" s="1"><v>6</v>','r="B4" s="1"><v>8</v>'],
 ['chosen style qualified',sheet,'r="C2" s="1"','r="C2" xr:s="1"'],
 ['formula on first series',sheet,'r="B4" s="1"><v>6','r="B4" s="1"><f>3+3</f><v>6'],
 ['conditional formatting in a dependency','xl/theme/theme1.xml','</a:theme>','<a:conditionalFormatting dxfId="0"/></a:theme>'],
 ['shadow formula','xl/workbook.xml','<calcPr ','<definedNames><definedName name="test">Sheet1!B4</definedName></definedNames><calcPr '],
 ['zero height',sheet,'<row r="3"','<row ht="0" r="3"'],
 ['wrong range',chart,'$B$2:$B$4','$C$2:$C$4'],
 ['chart percent',chart,'>General<','>0%<'],
 ['category cross reference',chart,'$A$2:$A$4','$C$2:$C$4'],
 ['malformed cache',chart,'<c:v>6</c:v>','<c:v xml:lang="en">6</c:v>'],
 ['active workbook refresh',chart,'<c:autoUpdate val="0"','<c:autoUpdate val="1"'],
 ['chart owner alias','ppt/slides/_rels/slide2.xml.rels','</Relationships>','<Relationship Id="rId901" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/CHART1.xml"/></Relationships>']
);

for(const [label,part,before,after] of cases){
 const f=await mutate((z,w)=>before===null?w.file(part,after,{createFolders:false}):replace(part.startsWith('ppt/')||part==='[Content_Types].xml'?z:w,part,before,after));
 await assert.rejects(()=>proof(f),e=>{

  return e.name==='Error'&&!/stale|SHA256|changed while|not a function|not defined/i.test(e.message);
 },label);
}
console.log('PASS',cases.length,'mutated inputs with fresh identity');


// Removing the dxf definition cannot silently downgrade to ordinary General.
const stripped=await mutate(async(_,w)=>{
 const xml=await w.file(style).async('string');
 w.file(style,xml.replace(' mc:Ignorable="x14ac x16r2 xr"','').replace(' x14ac:knownFonts="1"','')
  .replace(/<dxfs .*?<\/dxfs>/,'<dxfs count="0"/>').replace(/<extLst>.*?<\/extLst>/,''),{createFolders:false});
});
await assert.rejects(()=>proof(stripped),/Unresolved embedded table differential style/);
console.log('PASS stripped style cannot authorize table border');
})().catch(e=>{console.error(e);process.exitCode=1});
