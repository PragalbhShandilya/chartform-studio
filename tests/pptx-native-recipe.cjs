// Pure local source recipe regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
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
const Import=require('../pptx-import.js'),Revision=require('../pptx-revise.js');
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout});c.window=c;c.navigator={userAgent:''};c.document={createElement(){return {remove(){}}},head:{append(){}}};try{vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),c)}catch(e){console.error(e.message);process.exit(1)}const Zip=c.JSZip;
const asFile=(bytes,name='synthetic.pptx')=>new File([bytes],name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
const zip=async bytes=>Zip.loadAsync(bytes),names=z=>Object.keys(z.files).sort(),read=(z,n)=>z.file(n).async('uint8array');
async function bytesIdenticalExcept(a,b,changed){const x=await zip(a),y=await zip(b);assert.deepEqual(names(x),names(y));for(const n of names(x)){if(x.files[n].dir)continue;if(changed.includes(n))assert.notDeepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' should change');else assert.deepEqual(Buffer.from(await read(x,n)),Buffer.from(await read(y,n)),n+' must stay byte-identical')}}
async function mutate(bytes,fn){const z=await zip(bytes);await fn(z);return z.generateAsync({type:'uint8array',compression:'DEFLATE'})}
const Workbook=require('../pptx-native-workbook.js');
const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const stringCell=(address,value)=>'<c r="'+address+'" t="inlineStr"><is><t>'+esc(value)+'</t></is></c>';
const numberCell=(address,value,style='')=>'<c r="'+address+'"'+style+'><v>'+value+'</v></c>';
const row=(n,cells)=>'<row r="'+n+'">'+cells.join('')+'</row>';
const worksheet=(rows,dimension='A1:B4',extra='')=>'<worksheet xmlns="'+S+'"><dimension ref="'+dimension+'"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData>'+rows.join('')+'</sheetData>'+extra+'</worksheet>';
const baselineRows=[row(1,['<c r="A1" t="s"><v>0</v></c>','<c r="B1" t="s"><v>1</v></c>']),row(2,[stringCell('A2','Mar'),numberCell('B2','0')]),row(3,['<c r="A3" t="s"><v>2</v></c>',numberCell('B3','7.0e0')]),row(4,[stringCell('A4','Jan'),numberCell('B4','20')])];
async function makeWorkbook(){
 const z=new Zip();
 const types={ '/xl/workbook.xml':CT+'sheet.main+xml','/xl/worksheets/sheet1.xml':CT+'worksheet+xml','/xl/worksheets/sheet2.xml':CT+'worksheet+xml','/xl/styles.xml':CT+'styles+xml','/xl/sharedStrings.xml':CT+'sharedStrings+xml'};
 z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(types).map(([n,t])=>'<Override PartName="'+n+'" ContentType="'+t+'"/>').join('')+'</Types>');
 z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><workbookPr date1904="0"/><sheets><sheet name="Monthly data" sheetId="1" r:id="rId1"/><sheet name="Hidden control" sheetId="2" state="hidden" r:id="rId2"/></sheets><calcPr calcId="191029"/></workbook>');
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId3" Type="'+R+'/styles" Target="styles.xml"/><Relationship Id="rId4" Type="'+R+'/sharedStrings" Target="sharedStrings.xml"/></Relationships>');
 z.file('xl/styles.xml','<styleSheet xmlns="'+S+'"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 z.file('xl/sharedStrings.xml','<sst xmlns="'+S+'" count="3" uniqueCount="3"><si><t>Region</t></si><si><t>Actual USDm</t></si><si><t>Feb</t></si></sst>');
 z.file('xl/worksheets/sheet1.xml',worksheet(baselineRows));
 // A nonselected hidden worksheet is deliberately never read; it cannot
 // be selected even if its contents appear otherwise valid.
 z.file('xl/worksheets/sheet2.xml','<notAWorksheet/>');
 return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
const asXlsx=bytes=>new File([bytes],'input.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
async function editXlsx(bytes,part,transform){return mutate(bytes,async z=>{const old=await z.file(part).async('string'),next=transform(old);assert.notEqual(next,old);z.file(part,next)})}

const Recipe=require('../pptx-native-recipe.js');
async function makePlan(values){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';const slide=g.addSlide();slide.addText('Monthly actual',{x:.5,y:.25,w:8,h:.4});slide.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.5,y:1,w:10,h:5,barDir:'col',valAxisMinVal:0,valAxisMaxVal:100});const deck=asFile(new Uint8Array(await g.write({outputType:'uint8array',compression:true})));return {deck,plan:await Revision.preview(deck,1)};
}
async function main(){
 const {deck,plan}=await makePlan([20,8,0]),series=plan.series[0],before=Buffer.from(await deck.arrayBuffer());
 const mapping={seriesId:series.id,seriesName:series.name,formula:series.formula,sourceKey:'Region',sourceMetric:'Actual USDm',chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2026',sourcePeriod:'2026'};
 const confirmed={confirmed:true,chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2027',sourcePeriod:'2027'};
 const csv='Region,Actual USDm\nMar,0\nFeb,7\nJan,20',recipe=Recipe.create('csv',mapping),json=Recipe.serialize(recipe);
 assert.deepEqual(Object.keys(recipe),['kind','version','format','seriesName','sourceKey','sourceMetric','chartUnit','sourceUnit','chartPeriod','sourcePeriod']);
 assert(!json.includes('seriesId')&&!json.includes('formula')&&!json.includes('filename')&&!json.includes('sourceSHA256')&&!json.includes('approval')&&!json.includes('Jan')&&!json.includes('Feb'));
 assert.deepEqual(Recipe.parse(json),recipe);
 assert.deepEqual(await Recipe.readFile(new File([json],'refresh.json')),recipe);
 for(const bad of [
  json.replace('"version": 1','"version": 1.0'),json.replace('"version": 1','"version": 2'),
  json.replace('"version": 1','"version": 1,"version":1'),
  json.replace('"version": 1','"version": 1,"ver\\u0073ion":1'),
  json.replace('"version": 1','"version": 1,"__proto__":"x"'),
  json.replace('"version": 1','"version": 1,"constructor":"x"'),
  json.replace('"version": 1','"version": 1,"worksheetName":"Sheet1"'),
  json.replace('"version": 1','"version": 1,"sourceRows":["Jan"]'),
  json.replace('"version": 1','"version": 1,"sourceSHA256":"aaa"'),
  json.replace('"version": 1','"version": 1,"sourcePath":"/private/session"'),
  json.replace('"Revenue"','"Revenue\\u200b"'),
  json.replace('"Revenue"','"Revenue\\u200f"'),
  json.replace('"Revenue"','"Revenue\\ufeff"'),
  json.replace('"Region"','"Actual USDm"'),
  json.replace('"Region"','"actual usdm"'),
  json.replace('"USD millions"','"USD"'),
  json.replace('"Revenue"','{"s":"Revenue"}'),
  json.replace('"Revenue"','["Revenue"]'),
  json.replace('"Revenue"','null'),
  json.replace('"Revenue"','"Revenue\\q"'),
  json.replace('"Revenue"','"Revenue')+' {}',
  json.trimEnd().slice(0,-1)+',}',
  json+'x',
  ' '.repeat(8193)+json,
 ])assert.throws(()=>Recipe.parse(bad));
 await assert.rejects(()=>Recipe.readFile(new File([Uint8Array.of(0xc3,0x28)],'invalid.json')),/UTF-8/);
 await assert.rejects(()=>Recipe.readFile(new File([json],'wrong.txt')),/JSON/);
 await assert.rejects(()=>Recipe.readFile(new File([' '.repeat(8193)],'oversize.json')),/8 KiB/);
 await assert.rejects(()=>Recipe.preview(plan,csv,recipe,{...confirmed,confirmed:false}),/Freshly confirm/);
 await assert.rejects(()=>Recipe.preview(plan,csv,recipe,{...confirmed,sourcePeriod:'2028'}),/match exactly/);
 await assert.rejects(()=>Recipe.preview(plan,csv,recipe,{...confirmed,sourceUnit:'USD'}),/match exactly/);
 const p=await Recipe.preview(plan,csv,recipe,confirmed);assert.equal(p.mapping.chartPeriod,'2027');assert.deepEqual(p.proposal.summary,{matched:3,changed:1,unchanged:2});assert.equal(p.proposal.candidates[0].checked,false);assert.equal(p.proposal.candidates[0].before,8);assert.equal(p.proposal.candidates[0].after,7);assert(!Object.hasOwn(p,'change'));
 const newDeck=await makePlan([20,11,0]),newSource='Region,Actual USDm\nJan,20\nFeb,9\nMar,0',newProposal=await Recipe.preview(newDeck.plan,newSource,recipe,confirmed);assert.notEqual(newProposal.proposal.identity.sha256,p.proposal.identity.sha256);assert.notEqual(newProposal.proposal.sourceSHA256,p.proposal.sourceSHA256);assert.equal(newProposal.proposal.candidates[0].checked,false);assert.equal(newProposal.proposal.candidates[0].before,11);assert.equal(newProposal.proposal.candidates[0].after,9);
 await assert.rejects(()=>SourceForTest.stageSelection(newDeck.plan,newSource,newProposal.mapping,p.proposal,['row-1']),/changed/);
 for(const bad of ['Region,Wrong\nJan,20\nFeb,7\nMar,0','Region,Actual USDm,actual usdm\nJan,20,20\nFeb,7,8\nMar,0,0','Region,Actual USDm\nJan,20\nFeb,7','Region,Actual USDm\nJan,20\nFeb,7\nMar,0\nApr,1'])await assert.rejects(()=>Recipe.preview(plan,bad,recipe,confirmed));
 await assert.rejects(()=>Recipe.preview({...plan,series:[{...series,name:'Renamed'},plan.series[1]]},csv,recipe,confirmed),/series name/);
 await assert.rejects(()=>Recipe.preview({...plan,series:[series,{...plan.series[1],name:'revenue'}]},csv,recipe,confirmed),/ambiguous/);
 const raw=await makeWorkbook(),source=asXlsx(raw),selection=(await Workbook.inspect(source)).sheets[0],xlsxRecipe=Recipe.create('xlsx',mapping,selection),xlsxJSON=Recipe.serialize(xlsxRecipe);
 assert.deepEqual(Recipe.parse(xlsxJSON),xlsxRecipe);assert.equal(xlsxRecipe.worksheetName,'Monthly data');assert(!xlsxJSON.includes('xl/worksheets')&&!xlsxJSON.includes('relationshipId')&&!xlsxJSON.includes('sourceSHA256'));
 const xp=await Recipe.preview(plan,source,xlsxRecipe,confirmed,selection);assert.equal(xp.proposal.format,'xlsx');assert.equal(xp.proposal.sourceProposal.candidates[0].checked,false);
 await assert.rejects(()=>Recipe.preview(plan,source,xlsxRecipe,confirmed,null),/Explicitly select/);
 await assert.rejects(()=>Recipe.preview(plan,source,xlsxRecipe,confirmed,{...selection,sheetId:'2'}),/visible worksheet/);
 await assert.rejects(()=>Recipe.preview(plan,source,xlsxRecipe,confirmed,{...selection,name:'wrong'}),/exact current/);
 await assert.rejects(()=>Recipe.preview(plan,source,recipe,confirmed,selection),/fresh CSV/);
 const raw2=await editXlsx(raw,'xl/worksheets/sheet1.xml',s=>s.replace('7.0e0','9.0e0')),source2=asXlsx(raw2),selection2=(await Workbook.inspect(source2)).sheets[0];
 await assert.rejects(()=>Recipe.preview(plan,source2,xlsxRecipe,confirmed,selection),/source or selection changed/);
 const xp2=await Recipe.preview(plan,source2,xlsxRecipe,confirmed,selection2);assert.equal(xp2.proposal.sourceProposal.candidates[0].after,9);assert.equal(xp2.proposal.sourceProposal.candidates[0].checked,false);assert.notEqual(xp2.proposal.sourceSHA256,xp.proposal.sourceSHA256);
 await assert.rejects(()=>Workbook.stageSelection(plan,source2,selection2,xp2.mapping,xp.proposal,['row-1']),/proposal changed/);
 assert.deepEqual(Buffer.from(await deck.arrayBuffer()),before);assert.deepEqual(Buffer.from(await source.arrayBuffer()),Buffer.from(raw));assert.deepEqual(Buffer.from(await source2.arrayBuffer()),Buffer.from(raw2));
 console.log('Local binding recipe: schema, encoded duplicate keys, current exact chart/worksheet/columns, fresh unit/period, immutable sources and unchecked fresh proposals passed.');
}
const SourceForTest=require('../pptx-native-source.js');
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>delete global.DOMParser);
