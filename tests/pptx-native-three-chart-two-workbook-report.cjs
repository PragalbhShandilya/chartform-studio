// Pure in-memory OOXML patch regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const xmlCache=new Map();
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
global.DOMParser=class{parseFromString(xml){let data=xmlCache.get(xml);if(!data){const result=spawnSync('python3',['-B','-c',script],{input:xml,encoding:'utf8',maxBuffer:16*1024*1024});if(result.error)throw result.error;data=JSON.parse(result.stdout);xmlCache.set(xml,data);}if(data.error)return {getElementsByTagName:()=>[{}],getElementsByTagNameNS:()=>[{}]};const root=new Node(data);return {documentElement:root,getElementsByTagName:name=>[...(root.localName===name?[root]:[]),...root.getElementsByTagName(name)],getElementsByTagNameNS:(ns,name)=>[...(root.localName===name&&(ns==='*'||root.namespaceURI===ns)?[root]:[]),...root.getElementsByTagNameNS(ns,name)]}}};
const Import=require('../pptx-import.js'),Revision=require('../pptx-revise.js');
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout});c.window=c;c.navigator={userAgent:''};c.document={createElement(){return {remove(){}}},head:{append(){}}};try{vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),c)}catch(e){console.error(e.message);process.exit(1)}const Zip=c.JSZip;
const asFile=(bytes,name='synthetic.pptx')=>new File([bytes],name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
const zip=async bytes=>Zip.loadAsync(bytes),names=z=>Object.keys(z.files).sort(),read=(z,n)=>z.file(n).async('uint8array');
async function bytesIdenticalExcept(a,b,changed){const x=await zip(a),y=await zip(b);assert.deepEqual(names(x),names(y));for(const n of names(x)){if(x.files[n].dir)continue;if(changed.includes(n))assert.notDeepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' should change');else assert.deepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' must stay byte-identical')}}
async function mutate(bytes,fn){const z=await zip(bytes);await fn(z);return z.generateAsync({type:'uint8array',compression:'DEFLATE'})}
const Engine=require('../pptx-native-three-chart-two-workbook-report.js'),W=require('../pptx-native-workbook.js'),Old=require('../pptx-native-two-workbook-report.js'),{createHash}=require('node:crypto');
const clone=structuredClone,sha=b=>createHash('sha256').update(b).digest('hex'),xlsx=(bytes,name)=>new File([bytes],name,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),bytes=async f=>new Uint8Array(await f.arrayBuffer());
const escape=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
async function source(data,name){
 const z=await Zip.loadAsync(Buffer.from(fs.readFileSync('tests/fixtures/mixed-report-source.xlsx.b64','utf8'),'base64'));
 const xml='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+data.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,i)=>{const ref=String.fromCharCode(65+i)+(r+1);return typeof v==='string'?'<c r="'+ref+'" t="inlineStr"><is><t>'+escape(v)+'</t></is></c>':'<c r="'+ref+'"><v>'+v+'</v></c>'}).join('')+'</row>').join('')+'</sheetData></worksheet>';
 z.file('xl/worksheets/sheet1.xml',xml);return xlsx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}),name);
}
let passed=0;const pass=label=>{passed++;console.log('PASS',label)},held=async(label,fn,pattern)=>{await assert.rejects(fn,pattern);pass(label)};
async function main(){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';
 const chart=(title,name,values,{hidden=false,two=false}={})=>{const slide=g.addSlide();if(hidden)slide.hidden=true;slide.addText(title,{x:.4,y:.2,w:10,h:.5,fontSize:24});slide.addChart('bar',[{name,labels:['Jan','Feb','Mar'],values},...(two?[{name:'Second',labels:['Jan','Feb','Mar'],values:[7,8,9]}]:[])],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA']});};
 chart('Revenue','Revenue',[20,8,4]);chart('Cost','Cost',[10,4,15]);chart('Orders','Orders',[1,2,5]);chart('Hidden sibling','Hidden',[1,2,3],{hidden:true});chart('Multiseries sibling','Control',[1,2,3],{two:true});
 const art=g.addSlide();art.addText('Synthetic artwork',{x:.4,y:.2,w:10,h:.5});art.addImage({data:'data:image/png;base64,'+png,x:1,y:2,w:1,h:1});
 const originalBytes=new Uint8Array(await g.write({outputType:'uint8array',compression:true})),pptx=asFile(originalBytes),a=await source([['Revenue','Category','Cost','Unrelated'],[4,'Mar',15,'SYNTHETIC_PRIVATE_A'],[21,'Jan',11,'SYNTHETIC_PRIVATE_A'],[0,'Feb',-2.5,'SYNTHETIC_PRIVATE_A']],'A.xlsx'),b=await source([['Category','Orders','Unrelated'],['Mar',5,'SYNTHETIC_PRIVATE_B'],['Feb',-1.25,'SYNTHETIC_PRIVATE_B'],['Jan',0,'SYNTHETIC_PRIVATE_B']],'B.xlsx');
 const files=[a,b],inputHashes=await Promise.all([pptx,...files].map(async f=>sha(await bytes(f)))),plans=await Promise.all([1,2,3,4,5].map(i=>Revision.preview(pptx,i))),selections=await Promise.all(files.map(async f=>(await W.inspect(f)).sheets[0]));
 const target=(plan,sourceIndex,metric=plan.series[0].name,selection=selections[sourceIndex])=>{const s=plan.series[0];return {identity:plan.identity,selection,mapping:{seriesId:s.id,seriesName:s.name,formula:s.formula,sourceKey:'Category',sourceMetric:metric,chartUnit:sourceIndex?'Count':'USD',sourceUnit:sourceIndex?'Count':'USD',chartPeriod:'FY2027',sourcePeriod:'FY2027'},declarationsConfirmed:true,sourceIndex,chartScale:1,sourceScale:1}};
 const targets=[target(plans[0],0),target(plans[1],0),target(plans[2],1)],opts={current:()=>true},preview=(t=targets,f=files,p=pptx,o=opts)=>Engine.preview(p,f,t,o),stage=(r,ids=r.candidates.map(e=>e.id),t=targets,f=files,p=pptx,o=opts)=>Engine.stageSelection(p,f,t,r,ids,o),revise=(r,s,t=targets,f=files,p=pptx,o={...opts,approveAll:true,JSZip:Zip})=>Engine.revise(p,f,t,r,s,o);
 let r=await preview();assert.equal(r.kind,'nativeThreeChartTwoWorkbookReport');assert.deepEqual(r.sourceSHA256s,inputHashes.slice(1));assert.equal(r.originalSHA256,inputHashes[0]);assert.deepEqual(r.targets.map(t=>t.sourceIndex),[0,0,1]);assert.deepEqual(r.targets.map(t=>t.summary),[{matched:3,changed:2,unchanged:1},{matched:3,changed:2,unchanged:1},{matched:3,changed:2,unchanged:1}]);
 assert.deepEqual(r.targets.map(t=>t.cohort.map(x=>[x.category,x.keyCell,x.metricCell,x.after,x.changed])),[[['Jan','B3','A3',21,true],['Feb','B4','A4',0,true],['Mar','B2','A2',4,false]],[['Jan','B3','C3',11,true],['Feb','B4','C4',-2.5,true],['Mar','B2','C2',15,false]],[['Jan','A4','B4',0,true],['Feb','A3','B3',-1.25,true],['Mar','A2','B2',5,false]]]);
 assert(r.candidates.every(q=>q.checked===false));assert.equal(new Set(r.candidates.map(x=>x.id)).size,6);assert(!/SYNTHETIC_PRIVATE/.test(JSON.stringify(r)));assert(r.targets.every(t=>t.projectionSHA256!==r.sourceSHA256s[t.sourceIndex]));pass('complete exact physical cohort/reordered rows, signed zero fractions, no unrelated fields');
 let s=await stage(r);assert.deepEqual(s.selectedIds,r.candidates.map(x=>x.id));let out=await revise(r,s);assert.equal(out.reports.length,3);assert.deepEqual(out.changedParts,targets.flatMap(t=>[t.identity.chartPart,t.identity.workbookPart]));const finalBytes=await bytes(out.file);assert.equal(sha(finalBytes),out.sha256);await bytesIdenticalExcept(originalBytes,finalBytes,out.changedParts);
 const final=asFile(finalBytes,'new.pptx'),z0=await zip(originalBytes),z1=await zip(finalBytes);
 for(let i=0;i<3;i++){const actual=await Revision.preview(final,i+1),expected=r.targets[i].cohort.map(v=>v.after),part=targets[i].identity.workbookPart,proof=out.reports[i];assert.deepEqual(actual.series[0].values,expected);assert(actual.series[0].sourceErrors.every(v=>v===null));assert.equal(proof.sourceIndex,targets[i].sourceIndex);assert.equal(proof.sourceSHA256,inputHashes[targets[i].sourceIndex+1]);assert.equal(proof.changedWorkbookParts.length,1);await bytesIdenticalExcept(await read(z0,part),await read(z1,part),proof.changedWorkbookParts);}
 assert.deepEqual(await Promise.all([pptx,...files].map(async f=>sha(await bytes(f)))),inputHashes);pass('one actual native package, 6 outer/3 inner changed only, sibling/input byte exact');
 await held('stage replay after successful proof',()=>stage(r));await held('copy receipt replay',()=>revise(r,s));
 // Alternate explicit physical target order remains independent of source array order.
 const reordered=[targets[2],targets[0],targets[1]];r=await preview(reordered);assert.deepEqual(r.targets.map(x=>x.sourceIndex),[1,0,0]);pass('explicit reordered target slots');
 for(const [label,mutate] of [
 ['only two targets',t=>t.pop()],['four targets',t=>t.push(clone(t[2]))],['three A targets',t=>t[2].sourceIndex=0],['only one A target',t=>t[1].sourceIndex=1],['duplicate physical slide',t=>t[1]=clone(t[0])],['overlapping native chart part',t=>t[1].identity.chartPart=t[0].identity.chartPart],['overlapping workbook part',t=>t[1].identity.workbookPart=t[0].identity.workbookPart],['wrong declaration scale',t=>t[0].sourceScale=1000],['wrong declaration unit',t=>t[1].mapping.sourceUnit='EUR'],['wrong declaration period',t=>t[2].mapping.sourcePeriod='FY2026'],['unchecked declaration',t=>t[1].declarationsConfirmed=false],['extra target field',t=>t[1].extra=true],['wrong source slot digest',t=>t[1].selection=selections[1]],['unrelated source header',t=>t[0].mapping.sourceMetric='Unrelated'],['wrong series literal',t=>t[1].mapping.seriesName='Not Cost'],['hidden actual slide',t=>t[0]=target(plans[3],0,'Revenue')],['multi-series actual slide',t=>t[0]=target(plans[4],0,'Revenue')]
 ]){const t=clone(targets);mutate(t);await held(label,()=>preview(t));}
 await held('no explicit live owner',()=>preview(targets,files,pptx,{}));
 await held('same raw file bytes under renamed source',async()=>preview(targets,[a,xlsx(await bytes(a),'B.xlsx')]));
 await held('same selected file twice',()=>preview(targets,[a,a]));
 await held('new File with same bytes invalidates live review',async()=>{const v=await preview(),f=[xlsx(await bytes(a),'A.xlsx'),b];return stage(v,v.candidates.map(x=>x.id),targets,f)});
 await held('new preview supersedes former live review',async()=>{const v=await preview();await preview();return stage(v)});
 await held('new preview supersedes previously staged copy',async()=>{const v=await preview(),d=await stage(v);await preview();return revise(v,d)});
 await held('foreign cloned preview has no authority',async()=>{const v=await preview();return stage(clone(v))});
 await held('partial approval',async()=>{const v=await preview();return stage(v,v.candidates.slice(0,-1).map(x=>x.id))});
 await held('duplicate cell approval',async()=>{const v=await preview(),ids=v.candidates.map(x=>x.id);ids[1]=ids[0];return stage(v,ids)});
 await held('changed current mapping after review',async()=>{const v=await preview(),t=clone(targets);t[1].chartScale=t[1].sourceScale=1000;return stage(v,v.candidates.map(x=>x.id),t)});
 await held('no whole-copy approval',async()=>{const v=await preview(),draft=await stage(v);return revise(v,draft,targets,files,pptx,{...opts,approveAll:false,JSZip:Zip})});
 await held('foreign forged stage has no authority',async()=>{const v=await preview(),draft=await stage(v);return revise(v,clone(draft))});
 let live=true,calls=0;const owner={current:()=>live};const pending=await preview(targets,files,pptx,owner),draft=await stage(pending,pending.candidates.map(v=>v.id),targets,files,pptx,owner);
 const faultZip={loadAsync:async v=>{const z=await Zip.loadAsync(v);calls++;live=false;return z}};
 await held('late owner withdrawal during native ZIP copy',()=>revise(pending,draft,targets,files,pptx,{...owner,approveAll:true,JSZip:faultZip}));assert(calls>0);
 const noop=await source([['Revenue','Category','Cost'],[4,'Mar',15],[20,'Jan',11],[8,'Feb',-2.5]],'A.xlsx'),badTargets=clone(targets),ns=(await W.inspect(noop)).sheets[0];badTargets[0].selection=ns;badTargets[1].selection=ns;await held('one no-op target holds all three',()=>preview(badTargets,[noop,b]));
 const duplicate=await source([['Revenue','Category','Cost'],[4,'Jan',15],[21,'Jan',11],[0,'Feb',-2.5]],'A.xlsx'),dupTargets=clone(targets),ds=(await W.inspect(duplicate)).sheets[0];dupTargets[0].selection=ds;dupTargets[1].selection=ds;await held('duplicate source row holds whole report',()=>preview(dupTargets,[duplicate,b]));
 // Real malformed native source packages, not fabricated proposal flags.
 const changedSource=async(original,part,edit)=>xlsx(await mutate(await bytes(original),async z=>{const previous=await z.file(part).async('string'),next=edit(previous);assert.notEqual(next,previous);z.file(part,next)}),original.name);
 for(const [label,part,edit] of [
  ['actual formula source cache held','xl/worksheets/sheet1.xml',xml=>xml.replace('<v>21</v>','<f>1+20</f><v>21</v>')],
  ['actual hidden worksheet held','xl/workbook.xml',xml=>xml.replace(/<sheet (?=[^>]*sheetId)/,'<sheet state="hidden" ')],
  ['actual missing metric cell held','xl/worksheets/sheet1.xml',xml=>xml.replace('<c r="C4"><v>-2.5</v></c>','')]
 ]){const bad=await changedSource(a,part,edit),sel=(await W.inspect(bad)).sheets[0],t=clone(targets);t[0].selection=sel;t[1].selection=sel;await held(label,()=>preview(t,[bad,b]));}
 const noB=await source([['Category','Orders'],['Mar',5],['Feb',2],['Jan',1]],'B.xlsx'),nt=clone(targets);nt[2].selection=(await W.inspect(noB)).sheets[0];await held('actual third target no-op holds all',()=>preview(nt,[a,noB]));
 const corrupt=await mutate(originalBytes,async z=>{const part='ppt/slides/_rels/slide2.xml.rels',xml=await z.file(part).async('string'),next=xml.replace(/charts\/chart2\.xml/,'charts/chart1.xml');assert.notEqual(next,xml);z.file(part,next)}),aliased=asFile(corrupt,'alias.pptx');await held('actual shared native chart package held',async()=>{const pp=await Promise.all([1,2,3].map(i=>Revision.preview(aliased,i)));return preview(pp.map((plan,i)=>target(plan,i===2?1:0)),files,aliased)});
 await held('injected actual native output failure exposes no bytes',async()=>{const v=await preview(),d=await stage(v);return revise(v,d,targets,files,pptx,{...opts,approveAll:true,JSZip:{loadAsync:async()=>{throw Error('intentional write fault')}}})});
 const legacy=targets.slice(1).map(({sourceIndex,chartScale,sourceScale,...target})=>target),old=await Old.preview(pptx,files,legacy);assert.equal(old.targets.length,2);assert.equal(old.kind,'nativeTwoWorkbookReport');pass('legacy two-workbook default API remains independent');
 console.log(passed+' actual synthetic native three-chart/two-workbook checks passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
