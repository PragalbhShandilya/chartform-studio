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
 const slide=g.addSlide();slide.addText('Quarterly data',{x:.4,y:.15,w:12,h:.5,fontSize:24});
 const chartOptions={y:1.2,w:5.8,h:4.6,showTitle:true,title:'Quarterly data',barDir:'col',barGrouping:'clustered',valAxisMinVal:0,valAxisMaxVal:100};
 for(const [x,values] of [[6.6,[20,0,null]],[.4,[90,80,70]]])slide.addChart('bar',[{name:'Revenue',labels:['Q1','Q2','Q3'],values}],{...chartOptions,x});
 const sibling=g.addSlide();sibling.addText('Unrelated artwork',{x:.4,y:.2,w:10,h:.5});sibling.addImage({data:'data:image/png;base64,'+png,x:1,y:2,w:1,h:1});
 const generated=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),initialCatalog=await Revision.listChartFrames(asFile(generated),1);
 // Deliberately make both chart/shape names identical, while document
 // order is right-then-left on the actual slide.
 const original=await mutate(generated,async z=>{let xml=await z.file(initialCatalog.frames[0].identity.slidePart).async('string');for(const frame of initialCatalog.frames){const needle='name="'+frame.frameName+'"';assert(xml.includes(needle));xml=xml.replace(needle,'name="Identical frame"');}z.file(initialCatalog.frames[0].identity.slidePart,xml)}),snapshot=Buffer.from(original),file=asFile(original);
 const report=await Import.inspect(file);assert.match(report.slides[0].error,/exactly one/);assert.equal(report.slides[0].nativeFrameCount,2);assert.equal(report.slides[1].nativeFrameCount,0);
 await assert.rejects(()=>Revision.preview(file,1),/not supported/);
 const catalog=await Revision.listChartFrames(file,1);assert.equal(catalog.frames.length,2);assert(catalog.frames.every(f=>f.supported));
 const [a,b]=catalog.frames;assert.equal(a.chartTitle,b.chartTitle);assert.equal(a.frameName,b.frameName);assert.deepEqual(a.series,b.series);
 assert.equal(a.geometry.x,Math.round(6.6*914400));assert.equal(b.geometry.x,Math.round(.4*914400));assert.equal(a.geometry.w,Math.round(5.8*914400));assert.equal(a.geometry.h,Math.round(4.6*914400));assert.equal(a.placement.x,a.geometry.x/a.geometry.slideWidth);assert.equal(a.placement.width,a.geometry.w/a.geometry.slideWidth);assert.ok(a.placement.x>b.placement.x,'Right frame first in document order');
 assert.notEqual(a.identity.frameId,b.identity.frameId);assert.notEqual(a.identity.chartRelId,b.identity.chartRelId);assert.notEqual(a.identity.chartPart,b.identity.chartPart);assert.notEqual(a.identity.workbookPart,b.identity.workbookPart);
 const pa=await Revision.previewFrame(file,a.identity),pb=await Revision.previewFrame(file,b.identity);
 assert.deepEqual(pa.series[0].values,[20,0,null]);assert.deepEqual(pb.series[0].values,[90,80,70]);
 assert.equal(pa.title.kind,'chart');assert.equal(pa.coverage[0].selectedFrameId,a.identity.frameId);
 assert.throws(()=>Revision.stageNotes(pa,'Slide 1: Series "Revenue", Category "Q1", Value: 1'),/do not identify native chart frames/);
 await assert.rejects(()=>Revision.previewFrame(file,{...a.identity,frameId:b.identity.frameId}),/identity changed/);
 await assert.rejects(()=>Revision.previewFrame(file,{...a.identity,chartRelId:b.identity.chartRelId}),/identity changed/);
 const proposal={identity:a.identity,change:{kind:'seriesValues',seriesId:pa.series[0].id,seriesName:pa.series[0].name,formula:pa.series[0].formula,edits:[{rowIndex:0,expected:20,value:0},{rowIndex:1,expected:0,value:15}]}};
 const updated=await Revision.revise(file,proposal,{JSZip:Zip}),bytes=new Uint8Array(await updated.file.arrayBuffer());assert.deepEqual(updated.changedParts,[a.identity.chartPart,a.identity.workbookPart]);await bytesIdenticalExcept(original,bytes,updated.changedParts);
 const nx=await Revision.listChartFrames(asFile(bytes),1),a2=await Revision.previewFrame(asFile(bytes),nx.frames[0].identity),b2=await Revision.previewFrame(asFile(bytes),nx.frames[1].identity);
 assert.deepEqual(a2.series[0].values,[0,15,null]);assert.deepEqual(b2.series[0].values,pb.series[0].values);assert.equal(b2.title.text,pb.title.text);
 await bytesIdenticalExcept(await read(await zip(original),a.identity.workbookPart),await read(await zip(bytes),a.identity.workbookPart),updated.changedWorkbookParts);
 await assert.rejects(()=>Revision.revise(asFile(bytes),proposal,{JSZip:Zip}),/identity changed/);
 const renamed=await Revision.revise(file,{identity:b.identity,change:{kind:'title',target:pb.title,value:'Second chart updated'}},{JSZip:Zip}),nameBytes=new Uint8Array(await renamed.file.arrayBuffer());
 assert.deepEqual(renamed.changedParts,[b.identity.chartPart]);await bytesIdenticalExcept(original,nameBytes,renamed.changedParts);
 const titles=await Revision.listChartFrames(asFile(nameBytes),1);assert.equal(titles.frames[0].chartTitle,'Quarterly data');assert.equal(titles.frames[1].chartTitle,'Second chart updated');
 await assert.rejects(()=>Revision.revise(file,{identity:b.identity,change:{kind:'title',target:{kind:'slide',shapeId:'2',text:'Quarterly data',supported:true},value:'Wrong target'}},{JSZip:Zip}),/ambiguous/);
 const relPath=part=>{const pieces=part.split('/'),leaf=pieces.pop();return [...pieces,'_rels',leaf+'.rels'].join('/')};
 const hash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
 // If the identical human-visible frames lose reliable placement, both
 // catalog and a forged direct selector must refuse the ambiguous target.
 const xAttr='x="'+a.geometry.x+'"',yAttr='y="'+a.geometry.y+'"';
 const positionMutation=async transform=>mutate(original,async z=>{const path=a.identity.slidePart,xml=await z.file(path).async('string');assert(xml.includes(xAttr));z.file(path,transform(xml))});
 const missing=await positionMutation(xml=>xml.replace(xAttr,''));
 const missingCatalog=await Revision.listChartFrames(asFile(missing),1);assert.equal(missingCatalog.frames[0].placement,null);assert(missingCatalog.frames.every(f=>!f.supported&&/Indistinguishable/.test(f.reason)));
 await assert.rejects(async()=>Revision.previewFrame(asFile(missing),{...a.identity,sha256:await hash(missing)}),/Indistinguishable/);
 const coincident=await positionMutation(xml=>xml.replace(xAttr,'x="'+b.geometry.x+'"'));
 const coincidentCatalog=await Revision.listChartFrames(asFile(coincident),1);assert(coincidentCatalog.frames.every(f=>!f.supported&&/Indistinguishable/.test(f.reason)));assert.deepEqual(coincidentCatalog.frames[0].placement,coincidentCatalog.frames[1].placement);
 const offslide=await positionMutation(xml=>xml.replace(xAttr,'x="'+a.geometry.slideWidth+'"'));
 const offCatalog=await Revision.listChartFrames(asFile(offslide),1);assert.equal(offCatalog.frames[0].placement,null);assert(offCatalog.frames.every(f=>!f.supported));
 const changeRel=async (part,from,to)=>mutate(original,async z=>{const rel=relPath(part),xml=await z.file(rel).async('string'),a=from.split('/').pop(),b=to.split('/').pop();assert(xml.includes(a));z.file(rel,xml.replace(a,b));});
 const sharedBook=await changeRel(b.identity.chartPart,b.identity.workbookPart,a.identity.workbookPart),bookCatalog=await Revision.listChartFrames(asFile(sharedBook),1);assert(bookCatalog.frames.every(f=>!f.supported&&/shared/.test(f.reason)));
 await assert.rejects(async()=>Revision.previewFrame(asFile(sharedBook),{...a.identity,sha256:await hash(sharedBook)}),/workbook is shared/);
 const sharedChart=await changeRel(a.identity.slidePart,b.identity.chartPart,a.identity.chartPart),chartCatalog=await Revision.listChartFrames(asFile(sharedChart),1);assert(chartCatalog.frames.every(f=>!f.supported&&/shared/.test(f.reason)));
 const reusedId=await mutate(original,async z=>{const xml=await z.file(a.identity.slidePart).async('string'),from='r:id="'+b.identity.chartRelId+'"',to='r:id="'+a.identity.chartRelId+'"';assert(xml.includes(from));z.file(a.identity.slidePart,xml.replace(from,to));});
 const idCatalog=await Revision.listChartFrames(asFile(reusedId),1);assert(idCatalog.frames.every(f=>!f.supported&&/ambiguous/.test(f.reason)));
 // Supported circular frames are opt-in original-deck revisions only.
 const mixed=new c.PptxGenJS();mixed.layout='LAYOUT_WIDE';const mixedSlide=mixed.addSlide();
 mixedSlide.addChart('bar',[{name:'Revenue',labels:['Q1','Q2'],values:[2,3]}],{...chartOptions,x:.4});
 mixedSlide.addChart('doughnut',[{name:'Other',labels:['A','B'],values:[4,6]}],{x:6.6,y:1.2,w:5.8,h:4.6,showTitle:true,title:'Circular sibling',showPercent:true});
 const mixedBytes=new Uint8Array(await mixed.write({outputType:'uint8array',compression:true})),mixedFile=asFile(mixedBytes),mixedCatalog=await Revision.listChartFrames(mixedFile,1);
 assert(mixedCatalog.frames.every(f=>f.supported),JSON.stringify(mixedCatalog.frames));assert.ok(mixedCatalog.frames[1].placement);assert.equal(mixedCatalog.frames[1].chartType,'donut');
 const mixedPlan=await Revision.previewFrame(mixedFile,mixedCatalog.frames[0].identity),selected=mixedPlan.series[0];
 const mixedResult=await Revision.revise(mixedFile,{identity:mixedPlan.identity,change:{kind:'seriesValues',seriesId:selected.id,seriesName:selected.name,formula:selected.formula,edits:[{rowIndex:0,expected:2,value:1}]}},{JSZip:Zip});
 const changedMixed=new Uint8Array(await mixedResult.file.arrayBuffer());
 await bytesIdenticalExcept(mixedBytes,changedMixed,mixedResult.changedParts);
 assert.equal((await Revision.listChartFrames(asFile(changedMixed),1)).frames[1].supported,true);
 const circularPlan=await Revision.previewFrame(mixedFile,mixedCatalog.frames[1].identity),cs=circularPlan.series[0],cp=edits=>({identity:circularPlan.identity,change:{kind:'seriesValues',seriesId:cs.id,seriesName:cs.name,formula:cs.formula,edits}});
 assert.equal(circularPlan.valueConstraint,'nonnegative-positive-total');
 await assert.rejects(()=>Revision.revise(mixedFile,cp([{rowIndex:0,expected:4,value:-1}]),{JSZip:Zip}),/nonnegative/);
 await assert.rejects(()=>Revision.revise(mixedFile,cp([{rowIndex:0,expected:4,value:0},{rowIndex:1,expected:6,value:0}]),{JSZip:Zip}),/positive total/);
 const edit=await Revision.revise(mixedFile,cp([{rowIndex:0,expected:4,value:0}]),{JSZip:Zip}),cbytes=new Uint8Array(await edit.file.arrayBuffer());
 await bytesIdenticalExcept(mixedBytes,cbytes,edit.changedParts);
 const circularXml=await (await zip(mixedBytes)).file(circularPlan.identity.chartPart).async('string'),afterXml=await (await zip(cbytes)).file(circularPlan.identity.chartPart).async('string');
 // Native percentage label configuration is unchanged. Only the selected
 // cached numeric point is replaced; native dynamic label flags remain unchanged.
 assert.match(circularXml,/<c:showPercent[^>]*val="1"/);
 assert.equal(afterXml,circularXml.replace(/(<c:numCache>[\s\S]*?<c:pt idx="0"><c:v>)4(<\/c:v>)/,(_,a,b)=>a+'0'+b));
 const alteredCache=await mutate(mixedBytes,async z=>{const path=circularPlan.identity.chartPart;z.file(path,circularXml.replace(/(<c:numCache>[\s\S]*?<c:pt idx="1"><c:v>)6(<\/c:v>)/,(_,a,b)=>a+'6.00000000000000001'+b))});
 const ac=await Revision.listChartFrames(asFile(alteredCache),1);assert(ac.frames[1].supported);
 const ap=await Revision.previewFrame(asFile(alteredCache),ac.frames[1].identity);assert(ap.series[0].sourceErrors.every(Boolean));
 await assert.rejects(()=>Revision.revise(asFile(alteredCache),{...cp([{rowIndex:0,expected:4,value:1}]),identity:ap.identity},{JSZip:Zip}),/every existing value/);
 const customLabels=await mutate(mixedBytes,async z=>{z.file(circularPlan.identity.chartPart,circularXml.replace('<c:dLbl>','<c:dLbl><c:tx><c:rich><a:p><a:r><a:t>static</a:t></a:r></a:p></c:rich></c:tx>'))});
 assert(!(await Revision.listChartFrames(asFile(customLabels),1)).frames[1].supported);
 // A second same-parent label collection can conceal static text from a
 // first-child parser. Both duplicate and unexpected label structures fail.
 for(const hidden of [
  '<c:dLbls><c:dLbl><c:idx val="0"/><c:tx><c:rich><a:p><a:r><a:t>25%</a:t></a:r></a:p></c:rich></c:tx></c:dLbl></c:dLbls>',
  '<c:dLbls><c:showPercent val="1"/></c:dLbls>',
  '<c:unexpected/>'
 ]){const duplicate=await mutate(mixedBytes,async z=>{z.file(circularPlan.identity.chartPart,circularXml.replace('</c:dLbls>','</c:dLbls>'+hidden))});const found=await Revision.listChartFrames(asFile(duplicate),1);assert(!found.frames[1].supported,JSON.stringify(found.frames));await assert.rejects(async()=>Revision.revise(asFile(duplicate),{...cp([{rowIndex:0,expected:4,value:1}]),identity:{...circularPlan.identity,sha256:await hash(duplicate)}},{JSZip:Zip}),/circular chart structure|labels/)}

 const ccat=await Revision.listChartFrames(asFile(cbytes),1);assert.deepEqual((await Revision.previewFrame(asFile(cbytes),ccat.frames[1].identity)).series[0].values,[0,6]);
 await bytesIdenticalExcept(await read(await zip(mixedBytes),circularPlan.identity.workbookPart),await read(await zip(cbytes),circularPlan.identity.workbookPart),edit.changedWorkbookParts);
 const bad3d=await mutate(mixedBytes,async z=>{const path=circularPlan.identity.chartPart,xml=await z.file(path).async('string');z.file(path,xml.replaceAll('doughnutChart','pie3DChart'))});
 const unsupported=await Revision.listChartFrames(asFile(bad3d),1);assert(!unsupported.frames[1].supported);assert(unsupported.frames[0].supported);
 const pieGen=new c.PptxGenJS();pieGen.addSlide().addChart('pie',[{name:'Share',labels:['A','B'],values:[2,3]}],{showTitle:true,title:'Pie',x:1,y:1,w:7,h:4});
 const pieBytes=new Uint8Array(await pieGen.write({outputType:'uint8array',compression:true})),pieFile=asFile(pieBytes),pieCatalog=await Revision.listChartFrames(pieFile,1);
 assert(pieCatalog.frames[0].supported,JSON.stringify(pieCatalog.frames));assert.match((await Import.inspect(pieFile)).slides[0].error,/Unsupported chart type/);
 const piePlan=await Revision.previewFrame(pieFile,pieCatalog.frames[0].identity),ps=piePlan.series[0];
 const pieResult=await Revision.revise(pieFile,{identity:piePlan.identity,change:{kind:'seriesValues',seriesId:ps.id,seriesName:ps.name,formula:ps.formula,edits:[{rowIndex:0,expected:2,value:1.25}]}},{JSZip:Zip});await bytesIdenticalExcept(pieBytes,new Uint8Array(await pieResult.file.arrayBuffer()),pieResult.changedParts);
 const renamePie=await Revision.revise(pieFile,{identity:piePlan.identity,change:{kind:'title',target:piePlan.title,value:'Pie updated'}},{JSZip:Zip});await bytesIdenticalExcept(pieBytes,new Uint8Array(await renamePie.file.arrayBuffer()),renamePie.changedParts);
 for(const vals of [[-1,2],[0,0],[null,2]]){const g=new c.PptxGenJS();g.addSlide().addChart('pie',[{name:'Share',labels:['A','B'],values:vals}],{x:1,y:1,w:7,h:4});const file=asFile(await g.write({outputType:'uint8array'}));assert(!(await Revision.listChartFrames(file,1)).frames[0].supported)}
 assert.deepEqual(Buffer.from(original),snapshot);
 console.log('Explicit native frame selection passed: same-slide identical names, precise frame/relationship identities, chart-only title and one-series values, sibling ZIP bytes and workbook preserved, stale/shared/ambiguous rejected.');
}
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
