// Pure in-memory OOXML patch regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
const script=`import sys,json,xml.etree.ElementTree as E
try:
 root=E.fromstring(sys.stdin.buffer.read())
 def conv(el):
  return {'tag':el.tag,'attributes':dict(el.attrib),'text':el.text or '','tail':el.tail or '','children':[conv(c) for c in list(el)]}
 print(json.dumps(conv(root),ensure_ascii=False))
except Exception as e:
 print(json.dumps({'error':str(e)}))`;
function split(name){const m=name.match(/^\{([^}]+)\}(.*)$/);return m?{namespaceURI:m[1],localName:m[2]}:{namespaceURI:null,localName:name}}
class Node{constructor(data){Object.assign(this,split(data.tag));this.tagName=this.localName;this.attributes=Object.entries(data.attributes).map(([name,value])=>({...split(name),value}));this.children=data.children.map(child=>new Node(child));this._text=data.text;this._tail=data.tail;for(const c of this.children)c.parentElement=this}getAttribute(key){return this.attributes.find(a=>a.namespaceURI===null&&a.localName===key)?.value??null}get textContent(){return this._text+this.children.map(c=>c.textContent+c._tail).join('')}getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.localName===name&&(ns==='*'||c.namespaceURI===ns)?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}getElementsByTagName(name){return this.getElementsByTagNameNS('*',name)}}
global.DOMParser=class{parseFromString(xml){const result=spawnSync('python3',['-c',script],{input:xml,encoding:'utf8',maxBuffer:16*1024*1024});if(result.error)throw result.error;const data=JSON.parse(result.stdout);if(data.error)return {getElementsByTagName:()=>[{}],getElementsByTagNameNS:()=>[{}]};const root=new Node(data);return {documentElement:root,getElementsByTagName:name=>[...(root.localName===name?[root]:[]),...root.getElementsByTagName(name)],getElementsByTagNameNS:(ns,name)=>[...(root.localName===name&&(ns==='*'||root.namespaceURI===ns)?[root]:[]),...root.getElementsByTagNameNS(ns,name)]}}};
const Import=require('../pptx-import.js'),Revision=require('../pptx-revise.js');
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout});c.window=c;c.navigator={userAgent:''};c.document={createElement(){return {remove(){}}},head:{append(){}}};try{vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),c)}catch(e){console.error(e.message);process.exit(1)}const Zip=c.JSZip;
const asFile=(bytes,name='synthetic.pptx')=>new File([bytes],name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
const zip=async bytes=>Zip.loadAsync(bytes),names=z=>Object.keys(z.files).sort(),read=(z,n)=>z.file(n).async('uint8array');
async function bytesIdenticalExcept(a,b,changed){const x=await zip(a),y=await zip(b);assert.deepEqual(names(x),names(y));for(const n of names(x)){if(x.files[n].dir)continue;if(changed.includes(n))assert.notDeepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' should change');else assert.deepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' must stay byte-identical')}}
async function mutate(bytes,fn){const z=await zip(bytes);await fn(z);return z.generateAsync({type:'uint8array',compression:'DEFLATE'})}
const Source=require('../pptx-native-source.js');
async function main(){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';
 const slide=g.addSlide();slide.addText('Revenue by quarter',{x:.4,y:.2,w:10,h:.5,fontSize:24});slide.addText('USD millions',{x:.4,y:.85,w:10,h:.3,fontSize:14});slide.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values:[20,8,0]},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',showLegend:true,legendPos:'r',chartColors:['3366AA','449988'],valAxisMinVal:0,valAxisMaxVal:100,showValAxisTitle:true,valAxisTitle:'USD millions'});
 const sibling=g.addSlide();sibling.hidden=true;sibling.addText('Hidden original',{x:.4,y:.2,w:10,h:.5});sibling.addImage({data:'data:image/png;base64,'+png,x:1,y:2,w:1,h:1});
 const bytes=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),original=Buffer.from(bytes),file=asFile(bytes),plan=await Revision.preview(file,1),series=plan.series[0];
 const mapping={seriesId:series.id,seriesName:series.name,formula:series.formula,sourceKey:'Region',sourceMetric:'Actual USDm',chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2026',sourcePeriod:'2026'};
 const csv='\ufeffRegion,Actual USDm,Notes\r\nMar,0,"Quoted, ""note"""\r\nFeb,7,updated\r\nJan,20,unchanged\r\n';
 assert.deepEqual(Source.parseCSV(csv),[['Region','Actual USDm','Notes'],['Mar','0','Quoted, "note"'],['Feb','7','updated'],['Jan','20','unchanged']]);
 assert.deepEqual(Source.parseCSV('a,b\n"x\ny",z'),[['a','b'],['x\ny','z']]);
 const started=performance.now(),p=await Source.preview(plan,csv,mapping),stage=await Source.stageSelection(plan,csv,mapping,p,['row-1']),elapsed=performance.now()-started;
 assert.deepEqual(p.summary,{matched:3,changed:1,unchanged:2});assert.deepEqual(p.candidates,[{id:'row-1',checked:false,rowIndex:1,category:'Feb',sourceRecord:3,sourceColumn:2,sourceHeader:'Actual USDm',raw:'7',before:8,after:7}]);assert(Object.isFrozen(p)&&Object.isFrozen(p.candidates[0]));
 assert.deepEqual(stage.change.edits,[{rowIndex:1,expected:8,value:7}]);assert.equal(stage.report[0].line,3);
 assert.match(p.warnings[1],/footnotes/);
 const result=await Revision.revise(file,stage,{JSZip:Zip}),after=new Uint8Array(await result.file.arrayBuffer());
 await bytesIdenticalExcept(bytes,after,[plan.identity.chartPart,plan.identity.workbookPart]);
 const old=await zip(bytes),next=await zip(after);await bytesIdenticalExcept(await read(old,plan.identity.workbookPart),await read(next,plan.identity.workbookPart),['xl/worksheets/sheet1.xml']);
 const pp=await Revision.preview(asFile(after),1);assert.deepEqual(pp.series[0].values,[20,7,0]);assert.deepEqual(pp.series[1].values,[30,40,50]);assert.deepEqual(Buffer.from(new Uint8Array(await file.arrayBuffer())),original);
 console.log('CSV mapped and staged in '+elapsed.toFixed(2)+' ms; native chart/workbook exact update, source deck + hidden collateral untouched.');
 for(const raw of ['a,b\n"x,z','a,b\nx,"v"junk','a,b\nx,y"z','a,b\nx,y\ra,b','a,b\nx','a,b\nx,y\n\n','a,b\n'+('x'.repeat(4097))+',y','a,b\n'+('x,y\n'.repeat(501)),'a,b\n'+('0'.repeat(1024*1024)),'a,b\nx,\u0000','a,b\nx,\ud800','a,b,'+Array(31).fill('x').join(',')+'\n'+Array(33).fill('1').join(',')])assert.throws(()=>Source.parseCSV(raw));
 const good='Region,Actual USDm\nJan,20\nFeb,7\nMar,0';
 for(const [bad,re] of [
 [good.replace('Feb,7','Feb,'),/exact finite/],[good.replace('Feb,7','Feb,=7'),/exact finite/],[good.replace('Feb,7','Feb,7%'),/exact finite/],[good.replace('Feb,7','Feb,$7'),/exact finite/],[good.replace('Feb,7','Feb,"1,000"'),/exact finite/],[good.replace('Feb,7','Feb,7 '),/exact finite/],[good.replace('Feb,7','Feb,8.000000000000001'),/15 significant/],[good.replace('Feb,7','Feb,3e-324'),/normal range/],[good.replace('Feb,7','Feb,101'),/axis bounds/],[good.replace('Feb,7','Feb,NaN'),/exact finite/],[good.replace('Feb,7','Feb,Infinity'),/exact finite/],
 [good.replace('Feb,7','FEB,7'),/nearly matches/],[good.replace('Feb,7','Ｆｅｂ,7'),/nearly matches/],[good.replace('Feb,7','Feb ,7'),/invalid or untrimmed/],[good.replace('Feb,7','Jan,7'),/duplicate/],[good.replace('Feb,7','jan,7'),/near-colliding/],[good.replace('Mar,0','Apr,0'),/full existing/],[good+'\nApr,4',/full existing/],[good.replace('\nMar,0',''),/full existing/],[good.replace('Actual USDm','Region'),/duplicate/],[good.replace('Actual USDm','Ｒｅｇｉｏｎ'),/near-colliding/],[good.replace('Actual USDm',''),/invalid or untrimmed/],[good.replace('Actual USDm','Other'),/exact unique/]
 ])await assert.rejects(()=>Source.preview(plan,bad,mapping),re,bad);
 for(const [m,re] of [[{...mapping,sourceUnit:'USD'},/match exactly/],[{...mapping,sourcePeriod:'2027'},/match exactly/],[{...mapping,chartUnit:''},/explicit/],[{...mapping,seriesName:'Plan'},/identity/],[{...mapping,sourceMetric:'Region'},/different/],[{...mapping,formula:'Other!A1:A3'},/identity/]])await assert.rejects(()=>Source.preview(plan,good,m),re);
 await assert.rejects(()=>Source.preview({...plan,series:[{...series,sourceErrors:[null,'precision lock',null]},plan.series[1]]},good,mapping),/source-verified/);
 await assert.rejects(()=>Source.preview({...plan,series:[{...series,values:[20,null,0]},plan.series[1]]},good,mapping),/source-verified/);
 await assert.rejects(()=>Source.preview({...plan,series:[{...series,categories:['Jan','JAN','Mar']},plan.series[1]]},good,mapping),/near-colliding/);
 await assert.rejects(()=>Source.preview({...plan,series:[series,{...plan.series[1],name:'Ｒｅｖｅｎｕｅ'}]},good,mapping),/near-colliding/);
 await assert.rejects(()=>Source.preview({...plan,identity:{...plan.identity,chartRelId:'rId1'}},good,mapping),/ordinary/);

 for(const hidden of ['\u200b','\u200f','\u200e','\u061c','\u2060','\u2066','\u202e','\ufeff','\ufe0f','\u034f','\u00ad','\u180e']){
  await assert.rejects(()=>Source.preview(plan,good.replace('Feb,7','Feb'+hidden+',7'),mapping),/invalid or untrimmed/);
  await assert.rejects(()=>Source.preview(plan,good.replace('Feb,7','Jan'+hidden+',7'),mapping),/invalid or untrimmed/);
  await assert.rejects(()=>Source.preview({...plan,series:[{...series,categories:['Jan','Jan'+hidden,'Mar']},plan.series[1]]},good,mapping),/invalid or untrimmed/);
  await assert.rejects(()=>Source.preview(plan,good.replace('Actual USDm','Actual USDm'+hidden),mapping),/invalid or untrimmed/);
  await assert.rejects(()=>Source.preview({...plan,series:[series,{...plan.series[1],name:'Revenue'+hidden}]},good,mapping),/invalid or untrimmed/);
  await assert.rejects(()=>Source.preview(plan,good,{...mapping,chartUnit:'USD millions'+hidden,sourceUnit:'USD millions'+hidden}),/explicit/);
 }
 await assert.rejects(()=>Source.preview(plan,good.replace('Region','"\ufeffRegion"'),mapping),/invalid or untrimmed/);
 const multiline='Region,Actual USDm,Note\nMar,0,"multi\nline"\nFeb,7,updated\nJan,20,ok',ml=await Source.preview(plan,multiline,mapping);
 assert.equal(ml.candidates[0].sourceRecord,3);assert.equal((await Source.stageSelection(plan,multiline,mapping,ml,['row-1'])).report[0].line,3);
 await assert.rejects(()=>Source.stageSelection(plan,csv.slice(1),mapping,p,['row-1']),/changed/);

 for(const changed of [csv+'\r\n',csv.replace('updated','new note'),csv.replace('Feb,7','Feb,6'),csv.replace('Mar,0','Mar,+0e0')])await assert.rejects(()=>Source.stageSelection(plan,changed,mapping,p,['row-1']),/changed|rectangular/);
 await assert.rejects(()=>Source.stageSelection({...plan,identity:{...plan.identity,sha256:'b'.repeat(64)}},csv,mapping,p,['row-1']),/changed/);
 await assert.rejects(()=>Source.stageSelection(plan,csv,{...mapping,sourcePeriod:'2027',chartPeriod:'2027'},p,['row-1']),/changed/);
 const forged=structuredClone(p);forged.candidates[0].raw='6';await assert.rejects(()=>Source.stageSelection(plan,csv,mapping,forged,['row-1']),/changed/);
 await assert.rejects(()=>Source.stageSelection(plan,csv,mapping,p,['row-0']),/only proposed/);
 await assert.rejects(()=>Source.stageSelection(plan,csv,mapping,p,['row-1','row-1']),/distinct/);
 const multi=good.replace('Jan,20','Jan,21'),mp=await Source.preview(plan,multi,mapping);await assert.rejects(()=>Source.stageSelection(plan,multi,mapping,mp,['row-1']),/Acknowledge/);
 const sparse=mp.candidates.map(c=>c.id);delete sparse[0];assert.equal(sparse.length,2);assert(!(0 in sparse));await assert.rejects(()=>Source.stageSelection(plan,multi,mapping,mp,sparse),/distinct proposed/);await assert.rejects(()=>Source.stageSelection(plan,multi,mapping,mp,sparse,{acknowledgeOthers:true}),/distinct proposed/);await assert.rejects(()=>Source.stageSelection(plan,multi,mapping,mp,[undefined,'row-1']),/distinct proposed/);
 assert.deepEqual((await Source.stageSelection(plan,multi,mapping,mp,['row-1'],{acknowledgeOthers:true})).change.edits,[{rowIndex:1,expected:8,value:7}]);
 assert.equal((await Source.preview(plan,good.replace('Feb,7','Feb,8e0'),mapping)).candidates.length,0);
 // 500 records/changes, all distinct exact keys, exercises the stage contract
 // without the separate meeting-note aggregate character/line cap.
 const many=Array.from({length:500},(_,i)=>'Region '+i),largePlan={...plan,series:[{...series,categories:many,values:many.map(()=>1),sourceErrors:many.map(()=>null)}]};
 const largeCsv='Region,Actual USDm\n'+many.map(label=>label+',2').reverse().join('\n'),t=performance.now(),lp=await Source.preview(largePlan,largeCsv,mapping),ls=await Source.stageSelection(largePlan,largeCsv,mapping,lp,lp.candidates.map(x=>x.id));
 assert.equal(ls.change.edits.length,500);assert.deepEqual(ls.change.edits[499],{rowIndex:499,expected:1,value:2});console.log('500 raw lexical cells mapped/staged in '+(performance.now()-t).toFixed(2)+' ms.');
 const circular={...plan,valueConstraint:'nonnegative-positive-total',axisBounds:{min:-100,max:100},series:[{...series,values:[1,1,0]}]};
 await assert.rejects(()=>Source.preview(circular,'Region,Actual USDm\nJan,0\nFeb,0\nMar,0',mapping),/positive total/);
 const circ='Region,Actual USDm\nJan,0\nFeb,0\nMar,1',cp=await Source.preview(circular,circ,mapping);await assert.rejects(()=>Source.stageSelection(circular,circ,mapping,cp,['row-0','row-1'],{acknowledgeOthers:true}),/positive total/);
 console.log('Strict CSV quoting, exact labels/metadata, lexical precision, stale/tampered manifests, explicit subset and original-file native round trip verified.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
