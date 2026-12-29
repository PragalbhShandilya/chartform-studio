// Inspect the files written by the exporter, including slide artwork, compatibility images and page dimensions.
const assert = require('node:assert/strict'),{spawnSync}=require('node:child_process');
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
class Node{constructor(data){Object.assign(this,split(data.tag));this.tagName=this.localName;this.namespaces=data.namespaces;this.attributes=Object.entries(data.attributes).map(([name,value])=>({...split(name),value}));this.children=data.children.map(child=>new Node(child));this._text=data.text;this._tail=data.tail;for(const c of this.children)c.parentElement=this}lookupNamespaceURI(prefix){return this.namespaces[prefix]??null}getAttribute(key){return this.attributes.find(a=>a.namespaceURI===null&&a.localName===key)?.value??null}get textContent(){return this._text+this.children.map(c=>c.textContent+c._tail).join('')}getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.localName===name&&(ns==='*'||c.namespaceURI===ns)?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}getElementsByTagName(name){return this.getElementsByTagNameNS('*',name)}}
global.DOMParser=class{parseFromString(xml){const result=spawnSync('python3',['-c',script],{input:xml,encoding:'utf8',maxBuffer:16*1024*1024});if(result.error)throw result.error;const data=JSON.parse(result.stdout);if(data.error)return {getElementsByTagName:()=>[{}],getElementsByTagNameNS:()=>[{}]};const root=new Node(data);return {documentElement:root,getElementsByTagName:name=>[...(root.localName===name?[root]:[]),...root.getElementsByTagName(name)],getElementsByTagNameNS:(ns,name)=>[...(root.localName===name&&(ns==='*'||root.namespaceURI===ns)?[root]:[]),...root.getElementsByTagNameNS(ns,name)]}}};

const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createContext, runInContext} = require('node:vm');

const root = join(__dirname, '..');
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4r8TwHwAFZgIhV6ypwQAAAABJRU5ErkJggg==';
const fallbackImages = [];
const loaded = [];
const context = createContext({ArrayBuffer, Blob, Uint8Array, TextEncoder, TextDecoder, URL, atob, btoa, console, setTimeout, clearTimeout,crypto:require("node:crypto").webcrypto,MetricFormulas:require('../metric-formulas.js'),InfographicStudio:require('../infographics.js')});
context.window = context;context.File=File;context.PptxGeneratedPercentInspect=require('../pptx-generated-percent-inspect.js');
context.navigator = {userAgent: ''};
context.Image = class {
 set src(value) {
  fallbackImages.push(Buffer.from(value.split(',')[1], 'base64').toString());
  this.width = 1;
  this.height = 1;
  queueMicrotask(() => this.onload());
 }
};
context.document = {
 currentScript: {dataset: {pptxSrc: 'vendor/pptxgen.bundle.js', pdfSrc: 'vendor/jspdf.umd.min.js'}},
 createElement(tag) {
  if (tag.toLowerCase() === 'canvas') return {getContext: () => ({drawImage() {}}), toDataURL: () => 'data:image/png;base64,' + png};
  return {remove() {}};
 },
 head: {
  append(script) {
   loaded.push(script.src);
   queueMicrotask(() => {
    runInContext(readFileSync(join(root, script.src), 'utf8'), context, {filename: script.src});
    script.onload();
   });
  },
 },
};
// Match production script order so point/series colours use the real resolver.
runInContext(readFileSync(join(root, 'category-layout.js'), 'utf8'), context, {filename: 'category-layout.js'});
runInContext(readFileSync(join(root, 'deck-export.js'), 'utf8'), context, {filename: 'deck-export.js'});

// Use several slides so sequence and media references can be checked separately.
const slides = [
 {name: 'Revenue & costs', width: 820, height: 480, background: '#000000', svg: '<svg width="820" height="480" viewBox="0 0 820 480"><text>Revenue €</text></svg>'},
 {name: 'Notes', hidden: true, width: 820, height: 1120, background: '#012345', svg: '<svg width="820" height="1120" viewBox="0 0 820 1120"><text>Notes</text></svg>'},
];

async function main(){
 const exporter=context.ChartformDeckExport,inspect=context.PptxGeneratedPercentInspect.inspect,R=require('../pptx-revise.js'),W=require('../pptx-native-workbook.js');
 const d=process.env.PERCENT_FIXTURE_DIR||require('node:path').join(require('node:os').tmpdir(),'chartform-generated-percent-fixtures');const fs=require('node:fs');fs.mkdirSync(d,{recursive:true});
 const model={type:'bar',title:'Operating margin',headers:['Month','Actual margin'],rows:[['Jan',.185],['Feb',-.0525],['Mar',0]],background:'#111111',color:'#3366aa',dataLabels:false,valueMin:-1,valueMax:3,yTitle:'Margin (%)',decimals:2};
 const slide={...slides[0],project:model},request=f=>runInContext('('+JSON.stringify({storage:'fraction',dimension:'ratio',format:f,metric:model.headers[1],confirm:true})+')',context);
 let raw=await exporter.powerPoint([slide],'Synthetic percent baseline'),baseline=await context.JSZip.loadAsync(await raw.arrayBuffer()),ordinary=await baseline.file('ppt/charts/chart1.xml').async('string');assert(ordinary.includes('<c:formatCode>General</c:formatCode>'));
 await assert.rejects(()=>inspect(new File([raw],'ordinary.pptx')),/percent|format|raw|category|axis|chart/i);
 const generated=[];for(const [f,m] of [['0.00%',model],['0%',{...model,title:'Margin variant',headers:['Quarter','Actual margin'],rows:[['Q1',.12],['Q2',1.2],['Q3',-.2],['Q4',0],['Q5',.375]],background:'#F5F6FF',color:'#993333',valueMin:-.5,valueMax:2}]]){
  const sl=runInContext('('+JSON.stringify({...slide,project:m})+')',context),file=await exporter.powerPointPercentFraction(sl,'Explicit percentage fraction',request(f)),p=await inspect(file);assert.deepEqual(p.rows,m.rows);assert.deepEqual(p.headers,m.headers);assert.equal(p.format,f);assert.equal(p.numberFormatId,f==='0%'?9:10);assert.deepEqual(p.axis,{min:m.valueMin,max:m.valueMax});assert.deepEqual(p.cacheRaw,m.rows.map(r=>String(r[1])));assert.deepEqual(p.embeddedRaw,p.cacheRaw);
  await assert.rejects(()=>R.preview(file,1),/percent|format|units/i);fs.writeFileSync(require('node:path').join(d,'actual-generated-percent-'+p.numberFormatId+'.pptx'),Buffer.from(await file.arrayBuffer()));generated.push({file,p,m});console.log('ACTUAL generated-only percent producer',f,p.rows,p.outputSHA256);
 }

 const refusals=[],refuse=async(k,call,re)=>{await assert.rejects(call,re);refusals.push(k)},asSlide=(m,extra={})=>runInContext('('+JSON.stringify({...slide,...extra,project:m})+')',context),req=(x={})=>runInContext('('+JSON.stringify({storage:'fraction',dimension:'ratio',format:'0.00%',metric:'Actual margin',confirm:true,...x})+')',context);
 for(const [name,m,r,e] of [
 ['points representation',model,{storage:'points'}],['currency unit',model,{dimension:'USD'}],['unconfirmed fraction',model,{confirm:false}],['unknown display code',model,{format:'0.0%'}],['wrong metric',model,{metric:'Different'}],
 ['blank', {...model,rows:[['Jan',null],['Feb',.2]]}],['duplicate key',{...model,rows:[['Jan',0],['jan',.2]]}],['out of bounds',{...model,rows:[['Jan',18.5],['Feb',.2]]}],['multiple series',{...model,headers:['Month','Actual margin','Plan'],rows:[['Jan',.2,.3]]}],['visible labels',{...model,dataLabels:true}],['hidden axis',{...model,showYAxis:false}],['unverified line',{...model,type:'line'}],['normalized chart',{...model,type:'normalized'}],['custom overlay',{...model,overlays:[{type:'text'}]}],['hidden slide',model,{}, {hidden:true}],
 ])await refuse(name,()=>exporter.powerPointPercentFraction(asSlide(m,e),'Explicit fraction',req(r)),/explicit fraction/i);
 context.getterCount=0;const getter=runInContext("(()=>{let o={storage:'fraction',dimension:'ratio',format:'0%',metric:'Actual margin'};Object.defineProperty(o,'confirm',{enumerable:true,get(){getterCount++;return true}});return o})()",context);await refuse('consent getter',()=>exporter.powerPointPercentFraction(asSlide(model),'Explicit fraction',getter),/explicit fraction/i);assert.equal(context.getterCount,0);
 const ls=asSlide(model),lr=req(),late=exporter.powerPointPercentFraction(ls,'Explicit fraction',lr);lr.confirm=false;await refuse('withdrawn consent',()=>late,/explicit fraction/i);
 const ss=asSlide(model),rr=req(),changed=exporter.powerPointPercentFraction(ss,'Explicit fraction',rr);ss.project.rows[0][1]=.2;await refuse('stale source rows',()=>changed,/explicit fraction/i);
 const sr=asSlide(model),rref=req(),swapped=exporter.powerPointPercentFraction(sr,'Explicit fraction',rref);sr.project=runInContext('('+JSON.stringify(model)+')',context);await refuse('equivalent project reference drift',()=>swapped,/explicit fraction/i);
 const {file:first,p:firstProof}=generated[0],rawFirst=new Uint8Array(await first.arrayBuffer()),outer=await context.JSZip.loadAsync(rawFirst),chartName=Object.keys(outer.files).find(n=>/^ppt[/]charts[/]chart[0-9]+[.]xml$/.test(n)),bookName=Object.keys(outer.files).find(n=>/^ppt[/]embeddings[/]Microsoft_Excel_Worksheet[0-9]+[.]xlsx$/.test(n)),sh='xl/worksheets/sheet1.xml',st='xl/styles.xml',chartRel=chartName.replace('/charts/','/charts/_rels/')+'.rels';
 async function outerMut(part,transform){const z=await context.JSZip.loadAsync(rawFirst),v=await z.file(part).async('string'),next=transform(v);assert.notEqual(v,next);z.file(part,next,{createFolders:false});return new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],'changed.pptx')}
 async function innerMut(part,transform){const z=await context.JSZip.loadAsync(rawFirst),b=await context.JSZip.loadAsync(await z.file(bookName).async('uint8array')),v=await b.file(part).async('string'),next=transform(v);assert.notEqual(v,next);b.file(part,next,{createFolders:false});z.file(bookName,await b.generateAsync({type:'uint8array',compression:'DEFLATE'}),{createFolders:false});return new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],'changed.pptx')}
 for(const [name,part,edit] of [
  ['linked target axis',chartName,x=>x.replace('formatCode="0.00%" sourceLinked="0"','formatCode="0.00%" sourceLinked="1"')],
  ['plain target cache',chartName,x=>x.replace('<c:formatCode>0.00%</c:formatCode>','<c:formatCode>General</c:formatCode>')],
  ['chart raw mismatch',chartName,x=>x.replace('<c:v>0.185</c:v>','<c:v>0.18</c:v>')],
  ['chart unknown nested tag',chartName,x=>x.replace('<c:layout/>','<c:layout><c:extLst/></c:layout>')],
  ['chart non-whitespace container text',chartName,x=>x.replace('<c:barChart>','<c:barChart>unexpected')],
  ['chart hidden format payload',chartName,x=>x.replace('<c:layout/>','<c:layout><c:numFmt formatCode="0%" sourceLinked="1"/></c:layout>')],
  ['wrong axis pairing',chartName,x=>x.replace('<c:crossAx val="2094734554"/>','<c:crossAx val="999"/>')],
  ['duplicate declared value axis',chartName,x=>x.replace('</c:plotArea>','<c:valAx/></c:plotArea>')],
  ['third native axis',chartName,x=>x.replace('</c:barChart>','<c:axId val="2094734556"/></c:barChart>')],
  ['series formula wrong',chartName,x=>x.replace('Sheet1!$B$2:$B$4','Sheet1!$B$3:$B$5')],
  ['external embedding',chartRel,x=>x.replace('Target="../embeddings/','TargetMode="External" Target="https://example.invalid/')],
  ['bad layout dependency','ppt/slideLayouts/slideLayout1.xml',x=>x.replace('</p:sldLayout>','</p:broken>')],
  ['bad chart ownership','ppt/slides/_rels/slide1.xml.rels',x=>x.replace('/relationships/chart','/relationships/image')],
  ['extra frame structure','ppt/slides/slide1.xml',x=>x.replace('</p:graphicFrame>','<p:extLst/></p:graphicFrame>')],
  ['off-slide geometry','ppt/slides/slide1.xml',x=>x.replace(/<p:xfrm><a:off x="[0-9]+"/,'<p:xfrm><a:off x="30000000"')],
 ]){const f=await outerMut(part,edit);await refuse(name,()=>inspect(f),/generated|native|axis|axes|chart|cache|target|format|geometry|series|worksheet|range/i)}
 for(const [name,part,edit] of [
  ['target wrong XF',st,x=>x.replace('numFmtId="10"','numFmtId="9"')],
  ['target inherited XF',st,x=>x.replace('applyNumberFormat="1"','applyNumberFormat="0"')],
  ['target cached formula',sh,x=>x.replace('<v>0.185</v>','<f>1/2</f><v>0.185</v>')],
  ['target missing raw',sh,x=>x.replace('<v>0.185</v>','<v></v>')],
  ['target equivalent different lexical raw',sh,x=>x.replace('<v>0.185</v>','<v>0.1850</v>')],
  ['target wrong raw',sh,x=>x.replace('<v>0.185</v>','<v>0.18</v>')],
  ['target General cell',sh,x=>x.replace('r="B2" s="1"','r="B2"')],
 ]){const f=await innerMut(part,edit);await refuse(name,()=>inspect(f),/generated|formula|raw|format|numeric|finite|percentage/i)}
 // Separate pure actual generated refresh feasibility, not a new exposed
 // revision API. Explicit synthetic values-only source has reordered keys.
 const sourceBook=new context.JSZip(),S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',Rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PKG='http://schemas.openxmlformats.org/package/2006/relationships',ct='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 sourceBook.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+[['xl/workbook.xml','sheet.main+xml'],['xl/worksheets/sheet1.xml','worksheet+xml'],['xl/styles.xml','styles+xml']].map(([n,v])=>'<Override PartName="/'+n+'" ContentType="'+ct+v+'"/>').join('')+'</Types>');
 sourceBook.file('_rels/.rels','<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+Rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');sourceBook.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+Rel+'"><sheets><sheet name="Source" sheetId="1" r:id="rId1"/></sheets><calcPr fullPrecision="1"/></workbook>');sourceBook.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+Rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+Rel+'/styles" Target="styles.xml"/></Relationships>');
 sourceBook.file(st,'<styleSheet xmlns="'+S+'"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 const sourceRows=[['Month','New margin'],['Mar','-0.1'],['Jan','0.12'],['Feb','0']],cell=(r,c,v)=>r===1||c==='A'?'<c r="'+c+r+'" t="inlineStr"><is><t>'+v+'</t></is></c>':'<c r="'+c+r+'" s="1"><v>'+v+'</v></c>';sourceBook.file(sh,'<worksheet xmlns="'+S+'"><dimension ref="A1:B4"/><sheetData>'+sourceRows.map((r,i)=>'<row r="'+(i+1)+'">'+cell(i+1,'A',r[0])+cell(i+1,'B',r[1])+'</row>').join('')+'</sheetData></worksheet>');
 const sourceBytes=await sourceBook.generateAsync({type:'uint8array',compression:'DEFLATE'}),src=new File([sourceBytes],'synthetic.xlsx'),catalog=await W.inspectPercentFraction(src),evidence=await W.readSelectedPercentFractionEvidence(src,catalog.sheets[0],'New margin');assert.equal(evidence.formatEvidence.length,3);
 const map=new Map(evidence.rows.map(r=>[r[0],R.parseNumericEdit(r[1])])),next=firstProof.rows.map(r=>map.get(r[0]));assert.deepEqual(next,[.12,0,-.1]);
 const updated=await context.JSZip.loadAsync(rawFirst),ib=await context.JSZip.loadAsync(await updated.file(bookName).async('uint8array')),oldChart=await updated.file(chartName).async('string'),oldSheet=await ib.file(sh).async('string');
 const nextChart=oldChart.replace(/<c:numCache>[\s\S]*?<[\/]c:numCache>/,part=>part.replace(/(<c:pt idx="([0-2])"><c:v>)[^<]+(<\/c:v><\/c:pt>)/g,(_,l,i,r)=>l+next[Number(i)]+r)),nextSheet=oldSheet.replace(/(<c r="B([234])" s="1"><v>)[^<]+(<\/v><\/c>)/g,(_,l,i,r)=>l+next[Number(i)-2]+r);
 updated.file(chartName,nextChart,{createFolders:false});ib.file(sh,nextSheet,{createFolders:false});updated.file(bookName,await ib.generateAsync({type:'uint8array',compression:'DEFLATE'}),{createFolders:false});const refreshed=new File([await updated.generateAsync({type:'uint8array',compression:'DEFLATE'})],'synthetic-refreshed.pptx'),newProof=await inspect(refreshed);
 assert.deepEqual(newProof.rows,[['Jan',.12],['Feb',0],['Mar',-.1]]);assert.deepEqual(newProof.axis,firstProof.axis);assert.deepEqual(newProof.geometry,firstProof.geometry);assert.equal(newProof.styleSHA256,firstProof.styleSHA256);
 const unchanged=async(a,b,omit)=>{assert.deepEqual(Object.keys(a.files).sort(),Object.keys(b.files).sort());let count=0;for(const n of Object.keys(a.files)){if(omit.includes(n))continue;if(!a.files[n].dir)assert.deepEqual(Buffer.from(await a.file(n).async('uint8array')),Buffer.from(await b.file(n).async('uint8array')),n);count++}return count};
 const actual=await context.JSZip.loadAsync(await refreshed.arrayBuffer()),oldBook=await context.JSZip.loadAsync(await outer.file(bookName).async('uint8array')),newBook=await context.JSZip.loadAsync(await actual.file(bookName).async('uint8array')),oc=await unchanged(outer,actual,[chartName,bookName]),ic=await unchanged(oldBook,newBook,[sh]);assert.deepEqual(Buffer.from(await first.arrayBuffer()),Buffer.from(rawFirst));assert.deepEqual(Buffer.from(await src.arrayBuffer()),Buffer.from(sourceBytes));
 fs.writeFileSync(require('node:path').join(d,'actual-generated-percent-refresh-proof.pptx'),Buffer.from(await refreshed.arrayBuffer()));
 console.log('ACTUAL producer-origin pure refresh feasibility, raw',newProof.rows,'untouched outer/inner',oc,ic,'not exposed revision API; refusals',refusals.length,JSON.stringify(refusals));

}
main().catch(e=>{console.error(e);process.exitCode=1});
