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
async function main(){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';
 g.defineSlideMaster({title:'TITLE',objects:[{placeholder:{options:{name:'mainTitle',type:'title',x:.4,y:.15,w:12,h:.5},text:'Title'}}]});
 const slide=g.addSlide({masterName:'TITLE'});slide.addText('Quarterly résumé',{placeholder:'mainTitle'});slide.addText('Other body',{x:.4,y:1,w:10,h:.5});slide.addImage({data:'data:image/png;base64,'+png,x:1,y:2,w:1,h:1});slide.addShape('rect',{x:3,y:2,w:3,h:2,fill:{color:'ABCDEF'}});slide.addNotes('Preserve these notes');
 const hidden=g.addSlide();hidden.addText('Hidden artwork',{x:.4,y:.2,w:10,h:.5});
 const chart=g.addSlide({masterName:'TITLE'});chart.addText('Chart title',{placeholder:'mainTitle'});chart.addChart('bar',[{name:'Revenue',labels:['A','B'],values:[2,3]}],{x:1,y:1,w:6,h:4});
 const generated=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),original=await mutate(generated,async z=>{const path='ppt/slides/slide2.xml',xml=await z.file(path).async('string');z.file(path,xml.replace('<p:sld ','<p:sld show="0" '))}),snapshot=Buffer.from(original),file=asFile(original);
 const plan=await Revision.previewSlideTitle(file,1);assert.equal(plan.title.text,'Quarterly résumé');assert.equal(plan.identity.placeholderType,'title');assert.equal(plan.identity.slidePart,'ppt/slides/slide1.xml');assert.equal(plan.series.length,0);
 assert((await Import.inspect(file)).slides[0].error);await assert.rejects(()=>Revision.preview(file,1),/not supported/);
 await assert.rejects(()=>Revision.previewSlideTitle(file,2),/explicit native title/);await assert.rejects(()=>Revision.previewSlideTitle(file,3),/chart-free/);
 const proposal=value=>({identity:plan.identity,change:{kind:'title',target:plan.title,value}});
 const next='Revenue & <growth> — Q4 日本語 😀',revision=await Revision.reviseSlideTitle(file,proposal(next),{JSZip:Zip}),bytes=new Uint8Array(await revision.file.arrayBuffer());
 assert.deepEqual(revision.changedParts,[plan.identity.slidePart]);assert.deepEqual(revision.changedWorkbookParts,[]);await bytesIdenticalExcept(original,bytes,revision.changedParts);
 const beforeXml=await (await zip(original)).file(plan.identity.slidePart).async('string'),afterXml=await (await zip(bytes)).file(plan.identity.slidePart).async('string');assert.equal(afterXml,beforeXml.replace('<a:t>Quarterly résumé</a:t>','<a:t>Revenue &amp; &lt;growth&gt; — Q4 日本語 😀</a:t>'));
 for(const show of ['0','false','invalid']){const copy=await mutate(original,async z=>z.file(plan.identity.slidePart,beforeXml.replace('<p:sld ','<p:sld show="'+show+'" '))),f=asFile(copy),p=await Revision.previewSlideTitle(f,1);assert.equal(p.hidden,true);await assert.rejects(()=>Revision.reviseSlideTitle(f,{identity:p.identity,change:{kind:'title',target:p.title,value:'Blocked change'}},{JSZip:Zip}),/Hidden or invalid-visibility/)}
 assert.equal((await Revision.previewSlideTitle(asFile(bytes),1)).title.text,next);assert.deepEqual(Buffer.from(original),snapshot);
 await assert.rejects(()=>Revision.reviseSlideTitle(asFile(bytes),proposal('Stale'),{JSZip:Zip}),/stale/);
 for(const [key,value] of [['shapeId','3'],['slideRelId','rId999'],['placeholderType','ctrTitle'],['slidePart','ppt/slides/slide2.xml']])await assert.rejects(()=>Revision.reviseSlideTitle(file,{...proposal('Forged'),identity:{...plan.identity,[key]:value}},{JSZip:Zip}),/stale/);
 for(const value of ['Quarterly résumé','', 'a'.repeat(151),'Other body','bad\nline',String.fromCharCode(0xd800)])await assert.rejects(()=>Revision.reviseSlideTitle(file,proposal(value),{JSZip:Zip}),/stale|duplicated/);
 // Old chart revision route deliberately cannot accept a standalone identity.
 await assert.rejects(()=>Revision.revise(file,proposal('Wrong route'),{JSZip:Zip}),/not supported/);
 const variants=[
  [xml=>xml.replace('type="title"','type="body"'),/explicit native title/],
  [xml=>xml.replace('<p:nvPr></p:nvPr>','<p:nvPr><p:ph type="title"/></p:nvPr>'),/explicit native title/],
  [xml=>xml.replace('<a:t>Other body</a:t>','<a:t>Quarterly résumé</a:t>'),/duplicated/],
  [xml=>xml.replace('<a:t>Quarterly résumé</a:t>','<a:t>Quarterly</a:t></a:r><a:r><a:t> résumé</a:t>'),/ambiguous native title|complex native title/i],
  [xml=>xml.replace('<a:t>Quarterly résumé</a:t>','<a:t>'+('a'.repeat(151))+'</a:t>'),/bounded text/],
  [xml=>xml.replace('id="3" name="Text 1"','id="2" name="Text 1"'),/identity is ambiguous/],
 ];
 for(const [transform,why] of variants){const broken=await mutate(original,async z=>{const x=transform(beforeXml);assert.notEqual(x,beforeXml);z.file(plan.identity.slidePart,x)});await assert.rejects(()=>Revision.previewSlideTitle(asFile(broken),1),why)}
 // Explicit centered-title type also supported, no visual guessing.
 const centered=await mutate(original,async z=>z.file(plan.identity.slidePart,beforeXml.replace('type="title"','type="ctrTitle"')));assert.equal((await Revision.previewSlideTitle(asFile(centered),1)).identity.placeholderType,'ctrTitle');
 console.log('Semantic native chart-free title-only revision passed: explicit placeholder, exact lexical title, UTF-8/escaping, chart/missing/duplicate/complex/stale/forged rejected, unchanged artwork/notes/hidden slide/package and original.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
