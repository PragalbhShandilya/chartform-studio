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
const Batch=require('../pptx-native-batch.js');
async function main(){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';
 function chart(title,series,values,hidden=false){const slide=g.addSlide();if(hidden)slide.hidden=true;slide.addText(title,{x:.4,y:.2,w:10,h:.5,fontSize:24});slide.addChart('bar',[{name:series,labels:['Jan','Feb','Mar'],values}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA'],valAxisMinVal:0,valAxisMaxVal:100});}
 chart('Sales','Revenue',[20,8,null]);chart('Costs','Cost',[10,4,0]);chart('Margin','Margin',[6,2,0]);chart('Hidden','Control',[1,2,3],true);
 const artwork=g.addSlide();artwork.addText('Unrelated artwork',{x:.4,y:.2,w:10,h:.5});artwork.addImage({data:'data:image/png;base64,'+png,x:1,y:2,w:1,h:1});
 const original=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),file=asFile(original),saved=Buffer.from(original);
 const plans=await Promise.all([1,2,3,4].map(i=>Revision.preview(file,i)));
 const title=Revision.stageNotes(plans[0],'Slide 1: Title: "Updated sales"');
 const cost=Revision.stageNotes(plans[1],'Slide 2: Series "Cost", Category "Feb", Value: 7');
 const margin=Revision.stageNotes(plans[2],'Slide 3: Series "Margin", Category "Jan", Value: 9');
 assert.throws(()=>Revision.stageNotes(plans[3],'Slide 4: Title: "Hidden changed"'),/Hidden or invalid-visibility/);
 const hidden={identity:plans[3].identity,change:{kind:'title',target:plans[3].title,value:'Hidden changed'}};
 // Stage the same independent targets through the explicit local meeting
 // router; keep legacy drafts below as adversarial controls.
 const Meeting=require('../pptx-meeting-batch.js');
 const meetingTargets=[{plan:plans[0],mode:'title'},{plan:plans[1],mode:'seriesValues',seriesId:cost.change.seriesId},{plan:plans[2],mode:'seriesValues',seriesId:margin.change.seriesId}];
 const notes='• Slide 3: Change Jan from 6 to 9.\n- Slide 1: Set title to "Updated sales".\n* Slide 2: Change Feb from 4 to 7.';
 const proposal=Meeting.propose(meetingTargets,notes);
 const selected=Meeting.stageSelection(meetingTargets,notes,proposal,proposal.candidates.map(c=>c.id));
 assert.deepEqual(selected.map(d=>d.change),[title,cost,margin].map(d=>d.change));
 assert.throws(()=>Meeting.propose(meetingTargets,notes.replace('from 4 to 7','from 5 to 7')),/Entire batch held/);
 for(const n of [2,3]){
  const pairNotes='- Slide 1: Set title to "Updated sales".\nSlide 2: Change Feb from 4 to 7.';
  const pair=Meeting.propose(meetingTargets.slice(0,2),pairNotes);
  const staged=n===2?Meeting.stageSelection(meetingTargets.slice(0,2),pairNotes,pair,pair.candidates.map(c=>c.id)):selected;
  const started=performance.now();
  const result=await Batch.reviseBatch(file,staged,{JSZip:Zip}),elapsed=performance.now()-started,bytes=new Uint8Array(await result.file.arrayBuffer()),after=asFile(bytes),expected=[plans[0].identity.slidePart,plans[1].identity.chartPart,plans[1].identity.workbookPart,...(n===3?[plans[2].identity.chartPart,plans[2].identity.workbookPart]:[])];
  assert.deepEqual(result.changedParts,expected);assert.equal(result.reports.length,n);await bytesIdenticalExcept(original,bytes,expected);assert.equal((await Revision.preview(after,1)).title.text,'Updated sales');assert.deepEqual((await Revision.preview(after,1)).series[0].values,[20,8,null]);assert.deepEqual((await Revision.preview(after,2)).series[0].values,[10,7,0]);assert.deepEqual((await Revision.preview(after,3)).series[0].values,n===3?[9,2,0]:[6,2,0]);
  const old=await zip(original),next=await zip(bytes);for(const i of [1,...(n===3?[2]:[])]){const path=plans[i].identity.workbookPart;await bytesIdenticalExcept(await read(old,path),await read(next,path),['xl/worksheets/sheet1.xml'])}
  assert.deepEqual(Buffer.from(new Uint8Array(await file.arrayBuffer())),saved);
  console.log('Verified '+n+' independent targets, exact changed-part union and original unchanged; engine '+Math.round(elapsed)+' ms, '+original.length+' source bytes.');
 }
 const stale={...cost,change:{...cost.change,edits:[{...cost.change.edits[0],expected:99}]}};
 const staleThird={...margin,change:{...margin.change,edits:[{...margin.change.edits[0],expected:99}]}};
 const badPrecision={...cost,change:{...cost.change,edits:[{...cost.change.edits[0],value:.12345678912345678}]}};
 const wrongHash={...cost,identity:{...cost.identity,sha256:'0'.repeat(64)}};
 const wrongFrame={...cost,identity:{...cost.identity,frameId:'999'}};
 for(const [drafts,re] of [[[title],/two or three/],[[title,cost,margin,hidden],/two or three/],[[title,title],/distinct/],[[title,hidden],/Hidden/],[[title,stale],/matching the preview/],[[title,cost,staleThird],/matching the preview/],[[title,badPrecision],/15 significant/],[[title,wrongHash],/same original/],[[title,wrongFrame],/identity changed/],[[title,{...cost,identity:{...cost.identity,slideNumber:5}}],/not supported/]]){
  let output;await assert.rejects(async()=>{output=await Batch.reviseBatch(file,drafts,{JSZip:Zip})},re);assert.equal(output,undefined);assert.deepEqual(Buffer.from(new Uint8Array(await file.arrayBuffer())),saved);
 }
 // Retarget hidden chart workbook relationship to the selected second workbook.
 const shared=await mutate(original,async z=>{const parts=plans[3].identity.chartPart.split('/'),leaf=parts.pop(),rel=[...parts,'_rels',leaf+'.rels'].join('/'),xml=await z.file(rel).async('string');z.file(rel,xml.replace(/(?:\.\.\/embeddings\/|\/ppt\/embeddings\/)[^" ]+\.xlsx/,'../embeddings/'+plans[1].identity.workbookPart.split('/').pop()))});
 const sf=asFile(shared),sp1=await Revision.preview(sf,1),sp2=await Revision.preview(sf,2);await assert.rejects(()=>Batch.reviseBatch(sf,[{...title,identity:sp1.identity},{...cost,identity:sp2.identity}],{JSZip:Zip}),/independently verified|shared/);
 const duplicate=await mutate(original,async z=>z.file('PPT/slides/slide1.xml','ambiguous'));await assert.rejects(()=>Batch.reviseBatch(asFile(duplicate),[title,cost],{JSZip:Zip}),/Ambiguous/);
 await assert.rejects(()=>Batch.reviseBatch(asFile(new Uint8Array(24)),[title,cost],{JSZip:Zip}),/Office archive|standard PPTX archive/);
 console.log('Atomic native batch: invalid later draft, hidden/unsupported, stale hash/frame/value, precision and shared workbook refused; no partial output.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
