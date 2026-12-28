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
 g.defineSlideMaster({title:'BODY',objects:[{placeholder:{options:{name:'rightBody',type:'body',x:6.6,y:1,w:5.8,h:2},text:'Right'}},{placeholder:{options:{name:'leftBody',type:'body',x:.4,y:1,w:5.8,h:2},text:'Left'}},{placeholder:{options:{name:'mainTitle',type:'title',x:.4,y:.15,w:12,h:.5},text:'Title'}}]});
 const slide=g.addSlide({masterName:'BODY'});slide.addText('Right narrative',{placeholder:'rightBody',color:'3366AA',bold:true});slide.addText('Left résumé',{placeholder:'leftBody',italic:true});slide.addText('Quarterly updates',{placeholder:'mainTitle'});slide.addText('Ordinary text box',{x:.4,y:3,w:10,h:.5});slide.addImage({data:'data:image/png;base64,'+png,x:1,y:4,w:1,h:1});slide.addNotes('Preserve speaker notes');
 const hidden=g.addSlide();hidden.addText('Hidden artwork',{x:.4,y:.2,w:10,h:.5});
 const chart=g.addSlide({masterName:'BODY'});chart.addText('Chart body',{placeholder:'rightBody'});chart.addChart('bar',[{name:'Revenue',labels:['A','B'],values:[2,3]}],{x:1,y:1,w:6,h:4});
 g.defineSlideMaster({title:'SINGLE',objects:[{placeholder:{options:{name:'onlyBody',type:'body',x:.4,y:1,w:5.8,h:2},text:'Body'}}]});const single=g.addSlide({masterName:'SINGLE'});single.addText('Single body',{placeholder:'onlyBody'});
 const generated=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),original=await mutate(generated,async z=>{const path='ppt/slides/slide2.xml',xml=await z.file(path).async('string');z.file(path,xml.replace('<p:sld ','<p:sld show="0" '))}),snapshot=Buffer.from(original),file=asFile(original);
 const catalog=await Revision.listSlideBodies(file,1);assert.equal(catalog.bodies.length,2);assert(catalog.bodies.every(b=>b.supported),JSON.stringify(catalog.bodies));const [right,left]=catalog.bodies;
 assert(right.placement.x>left.placement.x);assert.notEqual(right.shapeId,left.shapeId);assert.equal(left.text,'Left résumé');
 const plan=await Revision.previewSlideBody(file,left.identity);assert.equal(plan.body.paragraphIndex,0);assert.equal(plan.body.text,'Left résumé');assert.equal(plan.identity.slidePart,'ppt/slides/slide1.xml');assert.equal(plan.series.length,0);
 assert((await Import.inspect(file)).slides[0].error);await assert.rejects(()=>Revision.preview(file,1),/not supported/);
 assert.equal((await Revision.previewSlideTitle(file,1)).title.text,'Quarterly updates');
 await assert.rejects(()=>Revision.listSlideBodies(file,2),/explicit native body/);await assert.rejects(()=>Revision.listSlideBodies(file,3),/chart-free/);const one=await Revision.listSlideBodies(file,4);assert.equal(one.bodies.length,1);assert(one.bodies[0].supported);
 const proposal=value=>({identity:plan.identity,change:{kind:'body',target:plan.body,value}});
 const next='Updated body & <growth> — 日本語 😀',revision=await Revision.reviseSlideBody(file,proposal(next),{JSZip:Zip}),bytes=new Uint8Array(await revision.file.arrayBuffer());
 assert.deepEqual(revision.changedParts,[plan.identity.slidePart]);assert.deepEqual(revision.changedWorkbookParts,[]);await bytesIdenticalExcept(original,bytes,revision.changedParts);
 const beforeXml=await (await zip(original)).file(plan.identity.slidePart).async('string'),afterXml=await (await zip(bytes)).file(plan.identity.slidePart).async('string');assert.equal(afterXml,beforeXml.replace('<a:t>Left résumé</a:t>','<a:t>Updated body &amp; &lt;growth&gt; — 日本語 😀</a:t>'));
 for(const show of ['0','false','invalid']){const copy=await mutate(original,async z=>z.file(plan.identity.slidePart,beforeXml.replace('<p:sld ','<p:sld show="'+show+'" '))),f=asFile(copy),catalog=await Revision.listSlideBodies(f,1);assert.equal(catalog.hidden,true);const p=await Revision.previewSlideBody(f,catalog.bodies[1].identity);assert.equal(p.hidden,true);await assert.rejects(()=>Revision.reviseSlideBody(f,{identity:p.identity,change:{kind:'body',target:p.body,value:'Blocked change'}},{JSZip:Zip}),/Hidden or invalid-visibility/)}
 const after=await Revision.listSlideBodies(asFile(bytes),1);assert.equal(after.bodies[0].text,'Right narrative');assert.equal(after.bodies[1].text,next);assert.deepEqual(after.bodies[1].placement,left.placement);assert.deepEqual(Buffer.from(original),snapshot);
 await assert.rejects(()=>Revision.reviseSlideBody(asFile(bytes),proposal('Stale'),{JSZip:Zip}),/identity changed/);
 for(const [key,value] of [['shapeId',right.shapeId],['slideRelId','rId999'],['paragraphIndex',1],['placeholderType','title'],['slidePart','ppt/slides/slide2.xml']])await assert.rejects(()=>Revision.reviseSlideBody(file,{...proposal('Forged'),identity:{...plan.identity,[key]:value}},{JSZip:Zip}),/identity changed|stale/);
 for(const value of ['Left résumé','', 'a'.repeat(251),'Ordinary text box','Right narrative','bad\nline',String.fromCharCode(0xd800)])await assert.rejects(()=>Revision.reviseSlideBody(file,proposal(value),{JSZip:Zip}),/stale|duplicated|missing or ambiguous/);
 await assert.rejects(()=>Revision.revise(file,proposal('Wrong route'),{JSZip:Zip}),/title or series-value/);
 const rightX='x="'+Math.round(6.6*914400)+'"',leftX='x="'+Math.round(.4*914400)+'"';
 const reusedPlaceholder=await mutate(original,async z=>z.file(plan.identity.slidePart,beforeXml.replace('idx="101"','idx="100"')));await assert.rejects(()=>Revision.listSlideBodies(asFile(reusedPlaceholder),1),/distinct explicit placeholder indexes/);
 // Exact integer EMU edge contact is allowed, but any positive-area
 // overlap is refused even if the normalized delta clears 3%.
 const touching=await mutate(original,async z=>z.file(plan.identity.slidePart,beforeXml.replace(rightX,'x="'+Math.round((.4+5.8)*914400)+'"')));assert((await Revision.listSlideBodies(asFile(touching),1)).bodies.every(b=>b.supported));
 const variants=[
  [xml=>xml.replace(rightX,leftX),/placement/],
  [xml=>xml.replace(rightX,'x="'+Math.round(1.05*914400)+'"'),/non-overlapping/],
  [xml=>xml.replace(rightX,'x="'+(Math.round((.4+5.8)*914400)-1)+'"'),/non-overlapping/],
  [xml=>xml.replace(rightX,''),/placement/],
  [xml=>xml.replace('<a:t>Left résumé</a:t>','<a:t>Right narrative</a:t>'),/duplicated/],
  [xml=>xml.replace('<a:t>Left résumé</a:t>','<a:t>Left</a:t></a:r><a:r><a:t> résumé</a:t>'),/native body/i],
  [xml=>xml.replace('<a:t>Left résumé</a:t>','<a:t>'+('a'.repeat(251))+'</a:t>'),/bounded text/],
  [xml=>xml.replaceAll('<a:buNone/>','<a:buChar char="·"/>'),/buNone/],
  [xml=>xml.replaceAll('<a:buNone/>',''),/buNone/],
 ];
 for(const [transform,why] of variants){const broken=await mutate(original,async z=>{const x=transform(beforeXml);assert.notEqual(x,beforeXml);z.file(plan.identity.slidePart,x)});const report=await Revision.listSlideBodies(asFile(broken),1),candidate=report.bodies[1];assert(!candidate.supported);assert.match(candidate.reason,why);await assert.rejects(async()=>Revision.previewSlideBody(asFile(broken),{...left.identity,sha256:report.sha256}),why)}
 // Synthetic stock Office Title and Content structure. The real Mac
 // authored p:ph idx=1 had no type. Reproduce native relationships and the
 // absent type, but don't imply this fixture was authored by PowerPoint.
 const stock=await mutate(original,async z=>{
  const relPath='ppt/slides/_rels/slide1.xml.rels',rels=await z.file(relPath).async('string');
  const lm=rels.match(/<Relationship\b[^>]*Type="[^"]+\/slideLayout"[^>]*Target="\.\.\/slideLayouts\/([^"]+)"/);assert(lm,rels);
  const lp='ppt/slideLayouts/'+lm[1],layout=await z.file(lp).async('string');
  const lr='ppt/slideLayouts/_rels/'+lm[1]+'.rels',lrels=await z.file(lr).async('string');
  const mm=lrels.match(/<Relationship\b[^>]*Type="[^"]+\/slideMaster"[^>]*Target="\.\.\/slideMasters\/([^"]+)"/);assert(mm,lrels);
  // PptxGenJS generates explicit idx values 100 and 101. Convert the left
  // body to stock object slot 1; remove the other body from slide/layout.
  const makeStock=xml=>xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g,shape=>{
   if(/<p:ph\b[^>]*idx="100"/.test(shape))return '';
   if(/<p:ph\b[^>]*idx="101"/.test(shape))return shape.replace(/<p:ph\b[^>]*\/>/,'<p:ph idx="1"/>');
   if(/<p:ph\b[^>]*type="title"/.test(shape))return shape.replace(/<p:ph\b[^>]*\/>/,'<p:ph type="title"/>');
   return shape;
  });
  z.file('ppt/slides/slide1.xml',makeStock(beforeXml));
  z.file(lp,makeStock(layout).replace(/<p:sldLayout\b([^>]*)>/,(_,attrs)=>'<p:sldLayout'+attrs.replace(/\s+type="[^"]*"/,'')+' type="obj">'));
 });
 const stockFile=asFile(stock),stockCatalog=await Revision.listSlideBodies(stockFile,1);
 assert.equal(stockCatalog.bodies.length,1);assert(stockCatalog.bodies[0].supported,JSON.stringify(stockCatalog.bodies));
 const stockPlan=await Revision.previewSlideBody(stockFile,stockCatalog.bodies[0].identity);
 assert.equal(stockPlan.identity.placeholderType,'obj');assert.equal(stockPlan.identity.rawPlaceholderType,null);assert.equal(stockPlan.identity.placeholderIdx,'1');assert.equal(stockPlan.body.text,'Left résumé');
 const stockChange=value=>({identity:stockPlan.identity,change:{kind:'body',target:stockPlan.body,value}});
 const stockRev=await Revision.reviseSlideBody(stockFile,stockChange('Updated content & safety'),{JSZip:Zip}),stockBytes=new Uint8Array(await stockRev.file.arrayBuffer());
 assert.deepEqual(stockRev.changedParts,['ppt/slides/slide1.xml']);await bytesIdenticalExcept(stock,stockBytes,stockRev.changedParts);
 assert.equal((await Revision.listSlideBodies(asFile(stockBytes),1)).bodies[0].text,'Updated content & safety');
 await assert.rejects(()=>Revision.reviseSlideBody(asFile(stockBytes),stockChange('Stale'),{JSZip:Zip}),/identity changed/);
 for(const key of ['placeholderIdx','layoutPart','layoutShapeId','masterPart','rawPlaceholderType'])await assert.rejects(()=>Revision.reviseSlideBody(stockFile,{...stockChange('Forged'),identity:{...stockPlan.identity,[key]:'forged'}},{JSZip:Zip}),/identity changed/);
 const stockSlide='ppt/slides/slide1.xml',stockLayout=stockPlan.identity.layoutPart,stockLayoutRels=stockLayout.replace('/slideLayouts/','/slideLayouts/_rels/')+'.rels',stockSlideRels='ppt/slides/_rels/slide1.xml.rels';
 // Same generic object type explicitly specified is equivalent, but
 // preserve the raw attribute in the sealed preview identity. Geometry
 // need not be fabricated for this sole semantic content target.
 const explicitObject=await mutate(stock,async z=>{const xml=await z.file(stockSlide).async('string');z.file(stockSlide,xml.replace('<p:ph idx="1"/>','<p:ph type="obj" idx="1"/>'))});
 const objectCatalog=await Revision.listSlideBodies(asFile(explicitObject),1);assert(objectCatalog.bodies[0].supported);assert.equal(objectCatalog.bodies[0].identity.rawPlaceholderType,'obj');
 const noPosition=await mutate(stock,async z=>{const xml=await z.file(stockSlide).async('string');z.file(stockSlide,xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g,shape=>shape.includes('<p:ph idx="1"/>')?shape.replace(/<a:xfrm\b[^>]*>[\s\S]*?<\/a:xfrm>/,''):shape))});
 const noPositionCatalog=await Revision.listSlideBodies(asFile(noPosition),1);assert(noPositionCatalog.bodies[0].supported);assert.equal(noPositionCatalog.bodies[0].placement,null);
 const rejects=[
  [stockSlide,xml=>xml.replace('<p:ph idx="1"/>','<p:ph idx="4294967295"/>')],
  [stockSlide,xml=>xml.replace('<p:ph idx="1"/>','<p:ph idx="0"/>')],
  [stockSlide,xml=>xml.replace('<p:ph idx="1"/>','<p:ph idx="01"/>')],
  [stockSlide,xml=>xml.replace(/<p:sld\b/,'<p:sld show="0"')],
  [stockSlide,xml=>xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g,shape=>shape.includes('<p:ph idx="1"/>')?'<p:grpSp>'+shape+'</p:grpSp>':shape)],
  [stockSlide,xml=>xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g,shape=>shape.includes('<p:ph idx="1"/>')?shape+shape.replace('idx="1"','idx="2"'):shape)],
  [stockSlide,xml=>xml.replace('<p:ph idx="1"/>','<p:ph idx="2"/>')],
  [stockSlide,xml=>xml.replace('<p:ph idx="1"/>','<p:ph idx="1" hasCustomPrompt="1"/>')],
  [stockSlide,xml=>xml.replace('<p:ph idx="1"/>','<p:ph type="pic" idx="1"/>')],
  [stockSlide,xml=>xml.replace('<a:t>Left résumé</a:t>','<a:t>Ordinary text box</a:t>')],
  [stockSlide,xml=>xml.replace('<a:t>Left résumé</a:t>','<a:t>Left</a:t></a:r><a:r><a:t> résumé</a:t>')],
  [stockSlide,xml=>xml.replaceAll('<a:buNone/>','<a:buChar char="·"/>')],
  [stockSlide,xml=>xml.replaceAll('<a:buNone/>','')],
  [stockSlide,xml=>xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g,shape=>shape.includes('<p:ph idx="1"/>')?shape.replace(/<p:cNvPr\b/,'<p:cNvPr hidden="1"'):shape)],
  [stockLayout,xml=>xml.replace('<p:ph idx="1"/>','<p:ph type="ftr" idx="1"/>')],
  [stockLayout,xml=>xml.replace('<p:ph idx="1"/>','<p:ph idx="2"/>')],
  [stockLayout,xml=>xml.replace(/<p:sp(?:\s[^>]*)?>[\s\S]*?<\/p:sp>/g,shape=>shape.includes('<p:ph idx="1"/>')?shape+shape:shape)],
  [stockLayout,xml=>xml.replace('type="obj"','type="twoObj"')],
  [stockSlideRels,xml=>xml.replace(/(Type="[^"]+\/slideLayout")/,'$1 TargetMode="External"')],
  [stockSlideRels,xml=>xml.replace('/relationships/slideLayout','/fake/slideLayout')],
  [stockSlideRels,xml=>xml.replace(/(<Relationship\b[^>]*Type="[^"]+\/slideLayout"[^>]*\/>)/,'$1$1')],
  [stockSlideRels,xml=>xml.replace('http://schemas.openxmlformats.org/package/2006/relationships','urn:spoof')],
  [stockLayoutRels,xml=>xml.replace(/(Type="[^"]+\/slideMaster")/,'$1 TargetMode="External"')],
  [stockLayoutRels,xml=>xml.replace('/relationships/slideMaster','/fake/slideMaster')],
  ['[Content_Types].xml',xml=>xml.replaceAll('presentationml.slideLayout+xml','presentationml.slide+xml')],
  [stockPlan.identity.masterPart,xml=>xml.replace(/<p:sldLayoutIdLst>[\s\S]*?<\/p:sldLayoutIdLst>/,'<p:sldLayoutIdLst/>')],
 ];
 for(const [part,transform] of rejects){
  const broken=await mutate(stock,async z=>{const xml=await z.file(part).async('string'),next=transform(xml);assert.notEqual(next,xml,part);z.file(part,next)});
  try{const report=await Revision.listSlideBodies(asFile(broken),1);assert(!report.bodies.some(b=>b.supported),part+' unexpectedly supported')}catch(error){if(error.code==='ERR_ASSERTION')throw error;}
 }
 console.log('Experimental stock content: exact layout/master relationship and index proof, only target slide part changed; refusal and stale identity tested.');
 console.log('Native chart-free nonbullet single-run body revision passed: actual semantic placeholders, reverse visual/document order, exact selected lexical text, package/format preservation, stale/forged/placement/duplicate/complex/bullet guards.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
