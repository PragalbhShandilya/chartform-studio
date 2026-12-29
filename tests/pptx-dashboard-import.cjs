// Pure in-memory dashboard OOXML import regression. Python stdlib provides a test-only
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
const Dashboard=require('../pptx-dashboard-import.js'),{createHash}=require('node:crypto');
const sha=bytes=>createHash('sha256').update(Buffer.from(bytes)).digest('hex');
async function main(){
 const pptx=new c.PptxGenJS();pptx.layout='LAYOUT_WIDE';
 const slide=pptx.addSlide();slide.addText('Management dashboard',{x:.4,y:.15,w:12,h:.5,fontSize:24});slide.addText('Source: Synthetic local workbook',{x:.4,y:6.7,w:12,h:.3,fontSize:10});
 // Right chart first in document order; selected by original physical position.
 // Both charts intentionally share a displayed title and series label but
 // their category grids, numeric observations and embedded workbooks differ.
 slide.addChart('line',[{name:'Revenue',labels:['South','East','West'],values:[20,0,null]}],{x:6.6,y:1.2,w:5.8,h:4.6,showTitle:true,title:'Revenue',showValAxisTitle:true,valAxisTitle:'USD millions',showCatAxisTitle:true,catAxisTitle:'Region'});
 slide.addChart('bar',[{name:'Revenue',labels:['Q1','Q2','Q3'],values:[90,-8,70]},{name:'Plan',labels:['Q1','Q2','Q3'],values:[100,0,null]}],{x:.4,y:1.2,w:5.8,h:4.6,showTitle:true,title:'Revenue',showValAxisTitle:true,valAxisTitle:'USD millions',showCatAxisTitle:true,catAxisTitle:'Quarter',barDir:'col',barGrouping:'clustered',valAxisMinVal:-20,valAxisMaxVal:120});
 const s=pptx.addSlide();s.addText('Independent single chart',{x:.4,y:.15,w:12,h:.5,fontSize:24});s.addChart('bar',[{name:'Series',labels:['A','B'],values:[1,2]}],{x:1,y:1,w:10,h:5,showTitle:true,title:'Independent single chart',barDir:'col',barGrouping:'clustered'});
 const original=new Uint8Array(await pptx.write({outputType:'uint8array',compression:true})),snapshot=Buffer.from(original),f=asFile(original);
 const legacy=await Import.inspect(f);assert.match(legacy.slides[0].error,/exactly one/);assert.deepEqual(legacy.slides[1].project.rows,[['A',1],['B',2]]);
 const preview=await Dashboard.inspect(f,1);assert.equal(preview.sha256,sha(original));assert.equal(preview.title,'Management dashboard');assert.equal(preview.sourceNote,'Source: Synthetic local workbook');assert.equal(preview.panels.length,2);assert.equal(preview.panels[0].title,preview.panels[1].title);assert.equal(preview.panels[0].headers[1],preview.panels[1].headers[1]);assert.ok(preview.panels[0].geometry.x<preview.panels[1].geometry.x);assert.notEqual(preview.panels[0].frameId,preview.panels[1].frameId);assert.notEqual(preview.panels[0].workbookPart,preview.panels[1].workbookPart);
 assert.equal(preview.panels[0].xTitle,'Quarter');assert.equal(preview.panels[0].yTitle,'USD millions');assert.equal(preview.panels[1].xTitle,'Region');assert.equal(preview.panels[1].yTitle,'USD millions');assert.deepEqual(preview.panels[0].rows,[['Q1',90,100],['Q2',-8,0],['Q3',70,null]]);assert.deepEqual(preview.panels[1].rows,[['South',20],['East',0],['West',null]]);
 assert.throws(()=>{(function(){'use strict';preview.panels[0].rows[0][1]=999})()},/read only|readonly|Cannot assign/);
 const ids=preview.panels.map(p=>p.frameId);const sparse=Array(2);sparse[1]=ids[1];const accessor=[...ids];Object.defineProperty(accessor,0,{enumerable:true,get:()=>ids[0]});const extra=[...ids];extra.extra=true;
 for(const [file,review,choice,whole] of [[f,preview,[ids[0]],true],[f,preview,[ids[0],ids[0]],true],[f,preview,ids,false],[f,structuredClone(preview),ids,true],[asFile(original),preview,ids,true],[f,preview,[ids[1],ids[0]],true],[f,preview,sparse,true],[f,preview,accessor,true],[f,preview,extra,true]])await assert.rejects(()=>Dashboard.confirm(file,review,choice,whole),/Review both/);
 // One explicit whole-slide confirmation only; no editing or saving here.
 const project=await Dashboard.confirm(f,preview,ids,true);await assert.rejects(()=>Dashboard.confirm(f,preview,ids,true),/Review both/);
 const charts=project.infographic.blocks.filter(b=>b.kind==='chart');assert.equal(charts.length,2);assert.equal(charts[0].localTable,undefined);assert.deepEqual(project.rows,preview.panels[0].rows);assert.deepEqual(charts[1].localTable.rows,preview.panels[1].rows);assert.notEqual(charts[0].id,charts[1].id);assert.equal(charts[0].chartOptions.fullFrame,true);assert.equal(charts[1].chartOptions.fullFrame,true);assert.deepEqual(charts[0].chartSeries,[1,2]);assert.deepEqual(charts[1].chartSeries,[1]);assert.deepEqual(project.infographic.blocks.at(-1).body,preview.sourceNote);assert.equal(sha(await f.arrayBuffer()),sha(original));assert.deepEqual(Buffer.from(original),snapshot);
 // The pure proof produces independent datasets; full edit/reopen/export
 // will be tested through the real Studio adapter when UI lands.
 const restored=JSON.parse(JSON.stringify(project));restored.rows[0][1]=42;assert.deepEqual(restored.infographic.blocks.filter(b=>b.kind==='chart')[1].localTable.rows,preview.panels[1].rows);assert.deepEqual(project.rows,preview.panels[0].rows);
 // Execute the actual native exporter and its ZIP writer in the existing
 // deterministic harness, then independently reopen each native cache/workbook.
 const {context:exportContext}=require('./compact-panel-export-harness.cjs'),Info=require('../infographics.js');
 const exportProject={...restored,infographic:Info.normalize(restored.infographic)};
 const exportBefore=JSON.stringify(exportProject),fidelity=exportContext.ChartformDeckExport.exportReview([{project:exportProject}]);assert.equal(fidelity.nativeCharts,2,JSON.stringify(fidelity));
 const output=await exportContext.ChartformDeckExport.powerPoint([{name:exportProject.title,project:exportProject,background:exportProject.background,width:820,height:480,svg:'<svg xmlns="http://www.w3.org/2000/svg" width="820" height="480"></svg>'}],exportProject.title);
 assert.equal(JSON.stringify(exportProject),exportBefore);const outBytes=new Uint8Array(await output.arrayBuffer()),outZip=Import.archive(outBytes),outFrames=await Revision.listChartFrames(asFile(outBytes),1);assert.equal(outFrames.frames.length,2);assert.ok(outFrames.frames.every(f=>f.supported&&f.identity),JSON.stringify(outFrames.frames));
 const outData=await Promise.all(outFrames.frames.map(async f=>{const result=await Import.chartProject(outZip,f.identity.chartPart,{remaining:24*1024*1024});return {rows:result.project.rows,headers:result.project.headers,workbook:f.identity.workbookPart}}));
 assert.notEqual(outData[0].workbook,outData[1].workbook);assert.deepEqual(outData[0].rows,[['Q1',42,100],['Q2',-8,0],['Q3',70,null]]);assert.deepEqual(outData[1].rows,preview.panels[1].rows);assert.deepEqual(outData[0].headers.slice(1),preview.panels[0].headers.slice(1));assert.deepEqual(outData[1].headers.slice(1),preview.panels[1].headers.slice(1));
 const chartPart=preview.panels[0].chartPart,workbookPart=preview.panels[0].workbookPart;
 const slidePart='ppt/slides/slide1.xml',rels='ppt/slides/_rels/slide1.xml.rels',chart2=preview.panels[1].chartPart;
 const changeSlide=fn=>mutate(original,async z=>z.file(slidePart,fn(await z.file(slidePart).async('string'))));
 const changeChart=fn=>mutate(original,async z=>z.file(chartPart,fn(await z.file(chartPart).async('string'))));
 const changeWorkbook=fn=>mutate(original,async z=>{const b=await zip(await read(z,workbookPart));const sheet=Object.keys(b.files).find(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n));let text=await b.file(sheet).async('string');const next=fn(text);assert.notEqual(next,text);b.file(sheet,next);z.file(workbookPart,await b.generateAsync({type:'uint8array',compression:'DEFLATE'}))});
 const expectHold=async(bytes,pattern)=>assert.rejects(()=>Dashboard.inspect(asFile(bytes),1),pattern);
 await assert.rejects(()=>Dashboard.inspect(f,2),/exactly two/);
 await expectHold(await changeSlide(x=>x.replace('<p:sld xmlns','<p:sld show="0" xmlns')),/visible/);
 await expectHold(await changeSlide(x=>x.replace(/(<p:graphicFrame>[\s\S]*?<p:cNvPr )/,'$1hidden="1" ')),/hidden/i);
 await expectHold(await changeSlide(x=>{const fs=[...x.matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)];assert.equal(fs.length,2);const a=fs[0][0],b=fs[1][0],off=a.match(/<a:off [^>]+\/>/)[0],newB=b.replace(/<a:off [^>]+\/>/,off);return x.replace(b,newB)}),/overlap/);
 await expectHold(await changeSlide(x=>{const fs=[...x.matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)];const a=fs[0][0],b=fs[1][0],id=a.match(/<p:cNvPr id="(\d+)"/)[1];return x.replace(b,b.replace(/<p:cNvPr id="\d+"/,'<p:cNvPr id="'+id+'"'))}),/identities/);
 await expectHold(await changeSlide(x=>x.replace(/(<p:graphicFrame>[\s\S]*?<a:off x=")\d+/, '$1'+'999999999')),/geometrically/);
 await expectHold(await changeChart(x=>{const title=x.match(/<c:title>[\s\S]*?<\/c:title>/)[0],dynamic=title.replace(/<a:r>([\s\S]*?)<\/a:r>/,'<a:fld id="{00000000-0000-0000-0000-000000000001}" type="slidenum">$1</a:fld>');assert.notEqual(title,dynamic);return x.replace(title,dynamic)}),/static text run|dynamic or linked/i);
 await expectHold(await changeChart(x=>{const title=x.match(/<c:title>[\s\S]*?<\/c:title>/)[0],dynamic=title.replace(/<c:tx>[\s\S]*?<\/c:tx>/,'<c:tx><c:strRef><c:f>Sheet1!$B$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>Revenue</c:v></c:pt></c:strCache></c:strRef></c:tx>');assert.notEqual(title,dynamic);return x.replace(title,dynamic)}),/linked or formula|both independent|static text/i);
 await expectHold(await changeChart(x=>{const axis=x.match(/<c:valAx>[\s\S]*?<\/c:valAx>/)[0],title=axis.match(/<c:title>[\s\S]*?<\/c:title>/)[0],dynamic=title.replace(/<a:r>([\s\S]*?)<\/a:r>/,'<a:fld id="{00000000-0000-0000-0000-000000000002}" type="slidenum">$1</a:fld>');assert.notEqual(title,dynamic);return x.replace(axis,axis.replace(title,dynamic))}),/static text run|dynamic or linked/i);
 await expectHold(await changeChart(x=>{const title=x.match(/<c:title>[\s\S]*?<\/c:title>/)[0],dynamic=title.replace('</a:rPr>','<a:hlinkClick r:id="rId123"/></a:rPr>');assert.notEqual(title,dynamic);return x.replace(title,dynamic)}),/dynamic or linked/i);
 await expectHold(await changeChart(x=>{const dynamic=x.replace('</c:barChart>','<c:dLbls><c:tx><c:rich><a:p><a:r><a:t>Hidden dynamic display</a:t></a:r></a:p></c:rich></c:tx></c:dLbls></c:barChart>');assert.notEqual(x,dynamic);return dynamic}),/dynamic or custom/i);
 await expectHold(await changeChart(x=>{assert.match(x,/<c:v>90<\/c:v>/);return x.replace('<c:v>90</c:v>','<c:v>91</c:v>')}),/both independent/i);
 await expectHold(await changeChart(x=>{assert.match(x,/<c:v>90<\/c:v>/);return x.replace('<c:v>90</c:v>','<c:v>90.00000000000000001</c:v>')}),/exact finite/);
 await expectHold(await changeWorkbook(x=>x.replace(/(<c r="B2"[^>]*>)/,'$1<f>45+45</f>')),/both independent/i);
 await expectHold(await changeWorkbook(x=>x.replace('<row r="2"','<row hidden="1" r="2"')),/hidden or ambiguous workbook row/i);
 await expectHold(await changeWorkbook(x=>x.replace('<sheetData>','<cols><col min="2" max="2" hidden="1"/></cols><sheetData>')),/hidden or ambiguous workbook row/i);
 await expectHold(await changeWorkbook(x=>x.replace('</sheetData>','</sheetData><autoFilter ref="A1:C4"/>')),/filtered.*worksheet/i);
 await expectHold(await mutate(original,async z=>{const w=await zip(await read(z,workbookPart)),part='xl/workbook.xml',x=await w.file(part).async('string'),changed=x.replace(/<sheet name="([^"]+)"/,'<sheet state="hidden" name="$1"');assert.notEqual(changed,x);w.file(part,changed);z.file(workbookPart,await w.generateAsync({type:'uint8array',compression:'DEFLATE'}))}),/hidden or ambiguous referenced workbook worksheet/i);

 await expectHold(await mutate(original,async z=>{let x=await z.file(rels).async('string');const target=chartPart.split('/').at(-1),other=chart2.split('/').at(-1);assert.ok(x.includes(other));x=x.replace(other,target);z.file(rels,x)}),/both independent|shared/i);
 await expectHold(await changeSlide(x=>{const frame=x.match(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/)[0];return x.replace(frame,'<p:grpSp>'+frame+'</p:grpSp>')}),/two top-level/);
 await expectHold(await mutate(original,async z=>{const link=chartPart.replace('/charts/','/charts/_rels/')+'.rels';let x=await z.file(link).async('string');const a=workbookPart.split('/').at(-1),b=preview.panels[1].workbookPart.split('/').at(-1);assert.ok(x.includes(a));x=x.replace(a,b);z.file(link,x)}),/both independent|shared/i);
 await expectHold(await changeSlide(x=>x.replace('Management dashboard','{{title}}')),/complex text/);
 // Confirm again against a stale, modified same-object read, and a stale
 // approval array mutated by an asynchronously intercepted file read.
 const stale=asFile(original),fresh=await Dashboard.inspect(stale,1);
 const originalReader=stale.arrayBuffer.bind(stale);stale.arrayBuffer=async()=>{const data=await originalReader();const c=new Uint8Array(data);c[10]^=1;return data};await assert.rejects(()=>Dashboard.confirm(stale,fresh,fresh.panels.map(p=>p.frameId),true),/changed/);
 const pendingFile=asFile(original),pendingReview=await Dashboard.inspect(pendingFile,1),approvals=pendingReview.panels.map(p=>p.frameId),old= pendingFile.arrayBuffer.bind(pendingFile);pendingFile.arrayBuffer=async()=>{approvals[1]=approvals[0];return old()};await assert.rejects(()=>Dashboard.confirm(pendingFile,pendingReview,approvals,true),/changed/);
 console.log('PASS dashboard core: native independently verified two-frame import, distinct grids, raw zero/blank/signed values, exact original bytes, one-shot approvals, single-chart legacy and unsupported packages held');
}
main().catch(err=>{console.error(err);process.exitCode=1});
