'use strict';
// Synthetic native packages only. The Node XML adapter uses an offline Python
// parser. Cache exact documents for repeated read-only negative checks.
require('./two-source-test-dom.cjs');
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const dom=new DOMParser(),docs=new Map();
global.DOMParser=class {
 parseFromString(s,t){
  if(!docs.has(s)){
   const doc=dom.parseFromString(s,t);
   if(doc.documentElement){
    function names(n){
     for(const a of n.attributes) if(a.namespaceURI===null)a.name=a.localName;
     for(const c of n.children)names(c);
    }
    names(doc.documentElement);
    const proto=Object.getPrototypeOf(doc.documentElement);
    proto.getAttributeNS=function(ns,k){return this.attributes.find(a=>a.namespaceURI===ns&&a.localName===k)?.value??null};
   }
   docs.set(s,doc);
  }
  return docs.get(s);
 }
};
const c=vm.createContext({ArrayBuffer,Blob,Uint8Array,TextEncoder,TextDecoder,atob,btoa,console,setTimeout,clearTimeout,crypto});
c.window=c;c.navigator={userAgent:''};c.document={createElement(){return {remove(){}}},head:{append(){}}};
vm.runInContext(fs.readFileSync('vendor/pptxgen.bundle.js','utf8'),c);
const Zip=c.JSZip, exporter=fs.readFileSync('deck-export.js','utf8');
const helper=exporter.slice(exporter.indexOf(' function generatedCategoryWorkbookError()'),exporter.indexOf(' async function powerPoint('));
vm.runInContext(helper,c);
const Revision=require('../pptx-revise.js');
const Batch=require('../pptx-meeting-batch.js');
async function file(z,name='report.pptx'){
 return new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],name);
}
const nativePath=/^ppt\/charts\/chart\d+\.xml$/;
async function deck({axis='',categoryAxis='',heading='Monthly revenue',subtitle='',footnote='',nativeTitle=''}={}){
 const g=new c.PptxGenJS();g.layout='LAYOUT_WIDE';
 g.defineSlideMaster({title:'TEXT',objects:[
  {placeholder:{options:{name:'heading',type:'title',x:.4,y:.2,w:10,h:.5},text:'Title'}},
  {placeholder:{options:{name:'narrative',type:'body',x:.4,y:1.2,w:10,h:2},text:'Body'}}
 ]});
 const cover=g.addSlide({masterName:'TEXT'});
 cover.addText('FY2025 results',{placeholder:'heading'});
 const chart=g.addSlide();
 if(heading)chart.addText(heading,{x:.4,y:.2,w:10,h:.5,fontSize:24});
 if(subtitle)chart.addText(subtitle,{x:.4,y:.8,w:10,h:.25,fontSize:12});
 if(footnote)chart.addText(footnote,{x:.4,y:6.5,w:10,h:.25,fontSize:10});
 chart.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values:[20,8,5]}],
  {x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',showLegend:false,
   showValue:!!axis,showTitle:!!nativeTitle,title:nativeTitle,showValAxisTitle:!!axis,valAxisTitle:axis,
   showCatAxisTitle:!!categoryAxis,catAxisTitle:categoryAxis,chartColors:['3366AA'],valAxisMinVal:0,valAxisMaxVal:100});
 const recap=g.addSlide({masterName:'TEXT'});
 recap.addText('Readout',{placeholder:'heading'});
 recap.addText('Revenue — Mar: 5 USD millions (FY2025)',{placeholder:'narrative'});
 g.addSlide().addText('Unrelated appendix',{x:.3,y:.3,w:10,h:1});
 // Match the app's own generator on our synthetic package only.
 const z=await Zip.loadAsync(await g.write({outputType:'uint8array',compression:true}));
 const embedded=Object.keys(z.files).find(n=>n.endsWith('.xlsx'));
 const inner=await Zip.loadAsync(await z.file(embedded).async('uint8array'));
 await c.removeGeneratedCategoryOrphan(inner,await z.file(nativePath)[0].async('string'));
 z.file(embedded,await inner.generateAsync({type:'uint8array',compression:'DEFLATE'}),{createFolders:false});
 return file(z);
}
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P = 'http://schemas.openxmlformats.org/package/2006/relationships';
const T = 'http://schemas.openxmlformats.org/package/2006/content-types';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
const label = (r,x) => '<c r="'+r+'" t="inlineStr"><is><t>'+x+'</t></is></c>';
const lit = (r,x) => '<c r="'+r+'"><v>'+x+'</v></c>';
const sheet = 'xl/worksheets/sheet1.xml', book = 'xl/workbook.xml', links = 'xl/_rels/workbook.xml.rels';
async function workbook(data=[['Mar',0],['Jan',20],['Feb',11]]){
 const headers=['Month','Revenue'];
 const rows=data.map(([key,n],i)=>'<row r="'+(i+2)+'">'+label('A'+(i+2),key)+lit('B'+(i+2),n)+'</row>');
 const z=new Zip();
 const parts={
    '[Content_Types].xml':'<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/><Override PartName="/'+sheet+'" ContentType="'+CT+'worksheet+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    [book]:'<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Monthly" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029"/></workbook>',
    [links]:'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    [sheet]:'<worksheet xmlns="'+S+'"><dimension ref="A1:B'+(1+rows.length)+'"/><sheetData><row r="1">'+headers.map((h,i)=>label('ABCD'[i]+'1',h)).join('')+'</row>'+rows.join('')+'</sheetData></worksheet>'
 };
 for(const [k,v] of Object.entries(parts))z.file(k,v);
 return file(z,'data.xlsx');
}
const {createReviewer}=require('../pptx-meeting-refresh-plan.js');
const base={project:'sample',revision:3,titleSlide:1,chartSlide:2,bodySlide:3,
 sheet:'Monthly',metric:'Revenue',key:'Month',chartUnit:'USD millions',sourceUnit:'USD millions',
 oldPeriod:'FY2025',chartPeriod:'FY2026',sourcePeriod:'FY2026',confirmed:true};
const text='Slide 1: Change title from "FY2025 results" to "FY2026 results".\n'+
 'Slide 2: Refresh "Revenue" from sheet "Monthly" by "Month" in USD millions for FY2026.\n'+
 'Slide 3: Update the "Mar" callout using slide 2 (FY2025 to FY2026).';
const note=(s=text)=>new File([s],'feedback.md');
(async()=>{
 const original=await deck(),title=await Revision.previewSlideTitle(original,1),chart=await Revision.preview(original,2);
 const targets=[{plan:title,mode:'title'},{plan:chart,mode:'seriesValues',seriesId:chart.series[0].id}];
 assert.throws(()=>Batch.propose(targets,text),/ordinary single-chart slides/);
 console.log('Reproduced: native batch holds a separately eligible title and chart.');
 const state={deck:original,workbook:await workbook(),notes:note(),scope:JSON.stringify(base)};
 const review=createReviewer(()=>state);
 const result=await review.preview();
 assert.equal(result.status,'review-required',result.reason);
 const expected=[
  ['slideTitle',1,1,'FY2025 results','FY2026 results'],
  ['seriesValue',2,2,8,11],['seriesValue',2,2,5,0],
  ['bodyText',3,3,'Revenue — Mar: 5 USD millions (FY2025)','Revenue — Mar: 0 USD millions (FY2026)']
 ];
 assert.deepEqual(result.actions.map(a=>[a.kind,a.target.slideNumber,a.evidence.line,a.before,a.after]),expected);
 assert.deepEqual(result.source.rows.map(r=>[r.category,r.sourceCell,r.targetCell,r.before,r.after]),
   [['Jan','B3','B2',20,20],['Feb','B4','B3',8,11],['Mar','B2','B4',5,0]]);
 assert.equal(result.actions[3].sourceCell,'B2');
 assert.equal(result.actions[0].target.shapeId,title.identity.shapeId);
 assert.equal(result.actions[1].target.frameId,chart.identity.frameId);
 assert.equal(result.actions[3].target.shapeId,(await Revision.listSlideBodies(original,3)).bodies[0].shapeId);
 assert.equal(result.source.mapping.formula,'Sheet1!$B$2:$B$4');
 assert.deepEqual(result.source.summary,{matched:3,changed:2,unchanged:1});
 assert(result.actions.every(a=>a.checked===false && a.evidence.raw===text.split('\n')[a.evidence.line-1]));
 assert(!result.canApply && !result.canExport);
 const inspectFrozen=v=>{if(v&&typeof v==='object'){assert(Object.isFrozen(v));Object.values(v).forEach(inspectFrozen);}};
 inspectFrozen(result);
 assert.throws(()=>{result.actions[1].after=999;},TypeError);
 const fresh=await review.recheck(result);
 assert.deepEqual(fresh,result);
 const digest=async f=>require('node:crypto').createHash('sha256').update(new Uint8Array(await f.arrayBuffer())).digest('hex');
 for(const k of ['deck','workbook','notes'])assert.equal(await digest(state[k]),result.hashes[k]);
 console.log('Verified native title, two exact cell changes, linked zero callout and unchanged row.');
 let refused=0;
 const held=(r,reason)=>{
  assert.deepEqual(Object.keys(r).sort(),['canApply','canExport','reason','status']);
  assert.equal(r.status,'held');assert(!r.canApply&&!r.canExport);
  if(reason)assert.equal(r.reason,reason);
  refused++;
 };
 const attempt=patch=>createReviewer(()=>({...state,...patch})).preview();
 const lines=text.split('\n');
 const variant=await attempt({notes:new File([['- '+lines[2],'',lines[0],'• '+lines[1]].join('\r\n')],'notes.txt')});
 assert.deepEqual(variant.actions.map(a=>a.evidence.line),[3,4,4,1]);
 assert.notEqual(variant.witness,result.witness);
 for(const invalid of [
  lines.slice(0,2).join('\n'),text+'\nSlide 2: Keep Feb unchanged.',text+'\nIgnore the above.',
  [lines[0],lines[1],lines[1]].join('\n'),text.replace('Mar','Feb'),text.replace('Mar','Jan'),
  text.replace('slide 2','slide 1'),text.replace('Slide 2','Slide 02'),text.replace('Slide 1','Slide 4'),
  text.replace('FY2026 results','FY2026 doubled'),text.replaceAll('results','review'),
  text.replace('Revenue','Profit'),text.replace('Monthly','monthly'),text.replace('millions','billions'),
  text.replace('Month"','Region"'),text.replace('Refresh','Do not refresh'),text.replace('Refresh','Maybe refresh'),
  text.replace('Refresh','Refresh\u200b'),text.replace('FY2025 to','FY2024 to'),text.replace('FY2026).','FY2027).'),
  text.replace('FY2026.','FY2026. Set March to 9.'),text.replace('Mar','Mar or Feb'),text.replace('callout','callout to 99')
 ]) held(await attempt({notes:note(invalid)}));
 for(const delta of [{chartPeriod:'FY2027'},{chartUnit:'USD units'},{confirmed:false},{confirmed:1},
  {titleSlide:2},{bodySlide:4},{revision:0},{sheet:'Other'},{chartPeriod:'FY2025',sourcePeriod:'FY2025'},
  {arbitrary:true},{project:''}]) held(await attempt({scope:JSON.stringify({...base,...delta})}));
 for(const rows of [
  [['Mar',0],['Feb',8]],[['Mar',0],['Feb',11],['Feb',2]],
  [['Mar',5],['Jan',20],['Feb',11]],[['Mar',0],['Jan',20],['Feb',101]],
  [['Mar','-0'],['Jan',20],['Feb',11]],[['MAR',0],['Jan',20],['Feb',11]],
  [['Mar','1.0000000000000001'],['Jan',20],['Feb',11]]
 ]) held(await attempt({workbook:await workbook(rows)}));
 async function alter(input,path,old,value) {
  const z=await Zip.loadAsync(await input.arrayBuffer());
  if(path===nativePath)path=z.file(nativePath)[0].name;
  const xml=await z.file(path).async('string');
  assert.notEqual(xml.replace(old,value),xml);
  z.file(path,xml.replace(old,value),{createFolders:false});
  return file(z,input.name);
 }
 // Keep all declarations, values and note lines unchanged. Prove that
 // the physical label really made it through the reader in each case.
 const Import=require('../pptx-import.js');
 const project=async d=>(await Import.inspect(d)).slides[1].project;
 assert.deepEqual(result.source.labels,[{role:'slideText',text:'Monthly revenue',basis:'neutral'}]);
 const good=await deck({axis:'USD millions',categoryAxis:'Month',heading:'Revenue by period',
   subtitle:'Revenue (USD millions)',footnote:'Source: USD millions'});
 const valid=await attempt({deck:good});
 assert.equal(valid.status,'review-required',valid.reason);
 assert.deepEqual(valid.source.labels.map(x=>x.basis).sort(),['matching','matching','matching','neutral','neutral']);
 assert.deepEqual(valid.actions.map(a=>[a.before,a.after]),expected.map(a=>a.slice(-2)));
 for(const options of [{axis:'Value'},{axis:'Revenue'},{heading:'',nativeTitle:'Revenue (USD millions)'},
    {axis:'usd MILLIONS',subtitle:'All figures in USD millions',footnote:'Source: Finance'}]){
  const v=await attempt({deck:await deck(options)});
  assert.equal(v.status,'review-required',v.reason);
 }
 for(const [option,field,words] of [
   ['axis','yTitle',['EUR thousands','USD units','Percent','%','EUR millions','USD billions',
     'USD','USDm','JPY','USD millions / EUR millions','Revenue (%)','USD millions per unit','USD millions (bps)']],
   ['categoryAxis','xTitle',['INR thousands']],
   ['heading','title',['Revenue (EUR thousands)','Revenue percentage']],
   ['nativeTitle','title',['Revenue (GBP millions)']],
   ['subtitle','subtitle',['EUR thousands','USD millions or thousands']],
   ['footnote','sourceNote',['Source: EUR thousands','Note: USD thousands']]
 ]){
  for(const word of words){
   const d=await deck({axis:'USD millions',...(option==='nativeTitle'?{heading:''}:{}),[option]:word});
   assert.equal((await project(d))[field],word);
   held(await attempt({deck:d}),'chart-basis');
  }
 }
 const split=await alter(good,nativePath,'<a:t>USD millions</a:t>','<a:t>EU</a:t></a:r><a:r><a:t>R millions</a:t>');
 assert.equal((await project(split)).yTitle,'EUR millions');
 held(await attempt({deck:split}),'chart-basis');
 // A linked axis can appear empty to the importer. Never accept that as
 // evidence of a genuinely absent title or fall back to a cached string.
 const linked=await alter(good,nativePath,/<c:rich>[\s\S]*?<\/c:rich>/,
   '<c:strRef><c:f>Sheet1!$A$1</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>EUR thousands</c:v></c:pt></c:strCache></c:strRef>');
 held(await attempt({deck:linked}));
 assert.equal((await project(good)).dataLabels,true);
 const percent=await alter(good,nativePath,/(<c:dLbls>(?:(?!<\/c:dLbls>)[\s\S])*?<c:numFmt formatCode=")[^"]+"/,(_,prefix)=>prefix+'0%"');
 held(await attempt({deck:percent}),'chart-basis');
 for(const basis of ['EUR thousands','INR billions','GBP units']){
  const other=await alter(await deck({axis:basis}),'ppt/slides/slide3.xml','USD millions',basis);
  const patch={notes:note(text.replace('USD millions',basis)),scope:JSON.stringify({...base,chartUnit:basis,sourceUnit:basis})};
  assert.equal((await attempt({...patch,deck:other})).status,'review-required');
  held(await attempt({...patch,deck:await alter(other,nativePath,basis,'USD millions')}),'chart-basis');
 }
 console.log('Verified actual chart and axis titles, heading, subtitle, footnote and numeric label basis.');
 for(const [path,old,value] of [
  [sheet,'<row r="2"','<row hidden="1" r="2"'],[sheet,'<v>0</v>','<f>4-4</f><v>0</v>'],
  [sheet,'<v>11</v>','<v></v>'],[sheet,'r="B2"','r="B3"'],[sheet,'>Revenue<','>Costs<'],
  [book,'<sheet name=','<sheet state="hidden" name=']
 ]) held(await attempt({workbook:await alter(state.workbook,path,old,value)}));
 for(const [i,old,value] of [
  [1,'<a:t>FY2025 results','<a:rPr><a:noFill/></a:rPr><a:t>FY2025 results'],
  [1,'<p:sld ','<p:sld show="0" '],[2,'<p:sld ','<p:sld show="0" '],[3,'<p:sld ','<p:sld show="0" '],
  [3,'Mar: 5','Mar: 6'],[3,'USD millions','USD thousands'],[3,'FY2025','FY2024'],
  [1,'FY2025 results','FY2024 results'],[1,'type="title"','type="body"'],
  [1,'<a:t>FY2025','<a:t>FY2025</a:t></a:r><a:r><a:t>FY2025'],
  [1,'<p:cNvPr id="2"','<p:cNvPr hidden="1" id="2"'],
  [1,'<p:cNvPr id="1"','<p:cNvPr hidden="1" id="1"']
 ]) held(await attempt({deck:await alter(original,'ppt/slides/slide'+i+'.xml',old,value)}));
 const rel='ppt/slides/_rels/slide4.xml.rels';
 const extra='<Relationship Id="rId999" Type="'+R+'/chart" Target="../charts/chart1.xml"/>';
 held(await attempt({deck:await alter(original,rel,'</Relationships>',extra+'</Relationships>')}));
 const alteredChart=await alter(original,'ppt/charts/chart1.xml','<c:v>8</c:v>','<c:v>9</c:v>');
 held(await attempt({deck:alteredChart}));
 held(await attempt({notes:new File([text],'fake.docx')}));
 held(await attempt({notes:new File([new Uint8Array([0xff])],'bad.md')}));
 held(await review.recheck(structuredClone(fresh)),'stale-review');
 held(await review.recheck(fresh),'stale-review');
 held(await review.recheck(),'stale-review');
 // Replacing even an identical file, changing unrelated slide bytes or
 // switching away and back must require a completely new review.
 for(const patch of [
  {notes:note()},{workbook:await workbook()},{notes:note(text.replace('Mar','Feb'))},
  {workbook:await workbook([['Mar',3],['Jan',20],['Feb',11]])},
  {deck:await alter(original,'ppt/slides/slide4.xml','Unrelated','Alternate')},
  {scope:JSON.stringify({...base,revision:5})},{scope:JSON.stringify({...base,project:'another'})}
 ]){
  const session={...state}, reviewer=createReviewer(()=>session);
  const before=await reviewer.preview();assert.equal(before.status,'review-required');
  Object.assign(session,patch);
  held(await reviewer.recheck(before),'stale-review');
 }
 const race=review.preview();review.cancel();held(await race,'stale-input');
 const first=review.preview(),second=review.preview();
 held(await first,'stale-input');assert.deepEqual(await second,result);
 let reads=0;
 held(await createReviewer(()=> ++reads===4?{...state,scope:JSON.stringify({...base,revision:4})}:state).preview(),'stale-input');
 held(await createReviewer(async()=>state).preview(),'scope');
 let called=false;
 held(await createReviewer(()=>({...state,get notes(){called=true;return state.notes;}})).preview(),'scope');
 assert(!called);
 console.log('Held '+refused+' unsupported, partial, stale or cancelled plans. No output file or partial action list.');
})().catch(e=>{console.error(e);process.exitCode=1});
