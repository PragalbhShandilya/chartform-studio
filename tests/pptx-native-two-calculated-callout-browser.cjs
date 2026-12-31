// Pure adapter exercised with independently authored synthetic native packages
// in a real local browser DOM; no app mutation, provider or external request.
'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright'),root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});const ctx=await browser.newContext(),p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof PptxRevision==='object');for(const f of ['vendor/pptxgen.bundle.js','pptx-native-mixed.js','pptx-native-calculated-callout.js','pptx-native-two-calculated-callout.js'])await p.addScriptTag({url:base+'/'+f});
 const exporter=await fs.readFile(path.join(root,'deck-export.js'),'utf8'),start=exporter.indexOf(' function generatedCategoryWorkbookError()'),bound=exporter.indexOf(' function holdExecutiveSummary(',start),end=bound===-1?exporter.indexOf(' async function powerPoint(',start):bound,helper=exporter.slice(start,end);
 assert.equal(createHash('sha256').update(helper).digest('hex'),'555ee0fdbea98d21fb5e28ec7b77d0e45f86e102ea28bd8f4dea80559d69ae32');await p.addScriptTag({content:'(function(){'+helper+'window.fixtureConform=removeGeneratedCategoryOrphan;})();'});
 const result=await p.evaluate(async()=>{
 const api=ChartformNativeTwoCalculatedCallout,Rv=PptxRevision,Mixed=PptxNativeMixed.withSameSlide,Calc=ChartformCalculatedWorksheetReview,eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ok=(v,m)=>{if(!v)throw Error(m)},hash=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(v=>v.toString(16).padStart(2,'0')).join(''),pptx=b=>new File([b],'synthetic.pptx'),yes=()=>true;
 async function deck({bodyText='Profit — Jan: 40 USD × 1 (FY2026)',hidden=false,overlap=false,third=false,chartType='bar',barDir='col',seriesName='Profit',values=[40,1,-10],categories=['Jan','Feb','Mar'],secondValues=[15,0,-2],secondName='Margin',secondDir='col',secondHidden=false}={}){
  const g=new PptxGenJS();g.layout='LAYOUT_WIDE';g.defineSlideMaster({title:'BODY',objects:[{placeholder:{options:{name:'narrative',type:'body',x:.4,y:overlap?4:6.2,w:10,h:.6},text:'Narrative'}},{placeholder:{options:{name:'heading',type:'title',x:.4,y:.2,w:11,h:.5},text:'Heading'}}]});
  const s=g.addSlide({masterName:'BODY'});s.hidden=hidden;s.addText('Original title',{placeholder:'heading'});s.addText(bodyText,{placeholder:'narrative',italic:true,color:'226655'});s.addText('Same-slide control unchanged',{x:.4,y:6.9,w:10,h:.3,color:'998877'});s.addChart(chartType,[{name:seriesName,labels:categories,values},...(third?[{name:'Control',labels:categories,values:[1,2,3]}]:[])],{x:.4,y:1.1,w:12,h:4.8,barDir,barGrouping:'clustered',showTitle:true,title:'Profit',valAxisMinVal:-100,valAxisMaxVal:100,chartColors:third?['3366AA','449988']:['3366AA']});s.addNotes('Chart notes untouched');
  const s2=g.addSlide();s2.hidden=secondHidden;s2.addChart('bar',[{name:secondName,labels:categories,values:secondValues}],{x:.4,y:1.1,w:12,h:4.8,barDir:secondDir,barGrouping:'clustered',showTitle:true,title:'Margin',valAxisMinVal:-100,valAxisMaxVal:100,chartColors:['446688']});s2.addNotes('Second chart notes unchanged');const h=g.addSlide();h.hidden=true;h.addChart('bar',[{name:'Hidden series',labels:['Jan','Feb','Mar'],values:[7,8,9]}],{x:1,y:1,w:6,h:4,barDir:'col',barGrouping:'clustered'});h.addNotes('Hidden notes untouched');const other=g.addSlide();other.addText('Unrelated control',{x:1,y:1,w:4,h:.5});other.addImage({data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=',x:2,y:2,w:1,h:1});
  const z=await JSZip.loadAsync(await g.write({outputType:'uint8array',compression:true}));for(const chartName of Object.keys(z.files).filter(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n))){const cp=await z.file(chartName).async('string'),rId=cp.match(/<c:externalData r:id="([^"]+)"/)?.[1],relName=chartName.replace('/charts/','/charts/_rels/')+'.rels',relXml=await z.file(relName).async('string'),doc=new DOMParser().parseFromString(relXml,'application/xml'),link=Array.from(doc.documentElement.children).find(n=>n.getAttribute('Id')===rId),bookName=PptxImport.safePart(chartName,link.getAttribute('Target')),book=await JSZip.loadAsync(await z.file(bookName).async('uint8array'));await fixtureConform(book,cp);z.file(bookName,await book.generateAsync({type:'uint8array',compression:'DEFLATE'}),{createFolders:false})}
  return pptx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}))
 }
 const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.',headers=['Month','Revenue','Cost','Profit'];
 const normal=[['Jan',110,60,50],['Feb',5,5,0],['Mar',-8,5,-13]];
 async function source({rows=normal,period='FY2027',unit='USD',scale=1,operation='subtract',mut=x=>x,fields=headers}={}){
  const z=new JSZip();z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+CT+'worksheet+xml"/></Types>');z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Monthly" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029"/></workbook>');z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  const lab=(n,v)=>'<c r="'+n+'" t="inlineStr"><is><t>'+v+'</t></is></c>',lit=(n,v)=>'<c r="'+n+'"><v>'+v+'</v></c>',rowsXml=rows.map(([a,b,c,d],i)=>{const n=i+2,f={subtract:'B'+n+'-C'+n,add:'B'+n+'+C'+n,sum:'SUM(B'+n+':C'+n+')'}[operation];return '<row r="'+n+'">'+lab('A'+n,a)+lit('B'+n,b)+lit('C'+n,c)+'<c r="D'+n+'" t="n"><f>'+f+'</f><v>'+d+'</v></c></row>'}).join('');
  z.file('xl/worksheets/sheet1.xml',mut('<worksheet xmlns="'+S+'"><dimension ref="A1:D'+(rows.length+1)+'"/><sheetData><row r="1">'+fields.map((h,i)=>lab('ABCD'[i]+'1',h)).join('')+'</row>'+rowsXml+'</sheetData></worksheet>'));
  const f=new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],'synthetic.xlsx'),{selection}=await Calc.inspectReview(f);
  return {f,raw:JSON.stringify({selection,headers:fields,fields:fields.slice(1).map(column=>({column,unit,scale,period})),operation,rowCount:rows.length})}
 }
 async function target(file,overrides={}){
  const frame=(await Rv.listChartFrames(file,1)).frames[0],plan=await Rv.previewFrame(file,frame.identity),s=plan.series[0],body=(await Mixed.discoverTargets(file,[1])).bodies.find(k=>k.slideNumber===1)?.targets[0];
  if(!body){let chart;try{chart=await Mixed.chartSeries(file,frame.identity,frame.geometry)}catch(e){chart=e.message};let bodyList;try{bodyList=await Rv.chartBody.list(file,1,{identity:frame.identity,geometry:frame.geometry})}catch(e){bodyList=e.message};throw Error('Synthetic target body not discovered '+JSON.stringify({frame,chart,bodyList,find:await Mixed.discoverTargets(file,[1])}));}
  return {chart:{identity:Object.fromEntries(Object.entries(frame.identity).filter(([k])=>k!=='chartRelId')),frameIdentity:frame.identity,geometry:frame.geometry,seriesId:s.id,seriesName:s.name,formula:s.formula},body:Object.fromEntries(['identity','placement','target'].map(k=>[k,body[k]])),chartUnit:'USD',chartScale:1,chartPeriod:'FY2027',oldPeriod:'FY2026',category:'Jan',confirmBasis:true,...overrides}
 }
 async function exactParts(a,b,changed){const names=Object.keys(a.files).sort(),actual=[];ok(eq(names,Object.keys(b.files).sort()),'Part names changed');for(const n of names){if(a.files[n].dir)continue;if(await a.file(n).async('base64')!==await b.file(n).async('base64'))actual.push(n)}ok(eq(actual.sort(),changed.slice().sort()),'Unexpected parts '+actual)}

 async function ordinary(file,num=2,overrides={}){
  const p=await Rv.preview(file,num),s=p.series[0];return {identity:p.identity,seriesId:s.id,seriesName:s.name,formula:s.formula,chartUnit:'EUR',chartScale:1000,chartPeriod:'FY2027',confirmBasis:true,...overrides}
 }
 const secondRows=[['Jan',6,9,15],['Feb',-.25,.5,.25],['Mar',-2,-3,-5]],secondSource=()=>source({rows:secondRows,unit:'EUR',scale:1000,operation:'add',fields:['Month','InputA','InputB','Margin']});
 const original=await deck(),src=await source(),src2=await secondSource(),one=await target(original),two=await ordinary(original),t={callout:one,ordinary:two},files=[src.f,src2.f],raws=[src.raw,src2.raw],run=(o=original,s=files,r=raws,b=t,current=yes)=>api.review(o,s,r,b,current,{JSZip}),options=(r,current=yes)=>({approved:true,approveUnchangedText:true,selectedIds:r.candidates.map(c=>c.id),current}),originalHash=await hash(original),sourceHashes=await Promise.all(files.map(hash));
 const r=await run();ok(r.status==='review-required',JSON.stringify(r));
 ok(eq(r.targets.map(x=>x.source.sourceSHA256),sourceHashes)&&r.candidates.every(c=>!c.checked),'Wrong source or review state');
 ok(eq(r.candidates.map(c=>[c.target,c.kind,c.sourceCell,c.before,c.after]),[['callout','seriesValue','D2',40,50],['callout','seriesValue','D3',1,0],['callout','seriesValue','D4',-10,-13],['callout','bodyText','D2','Profit — Jan: 40 USD × 1 (FY2026)','Profit — Jan: 50 USD × 1 (FY2027)'],['ordinary','seriesValue','D3',0,.25],['ordinary','seriesValue','D4',-2,-5]]),'Wrong exact D or body proposal '+JSON.stringify(r));
 ok(!/Revenue|Cost|InputA|InputB|B2-C2|precedents|synthetic.xlsx/.test(JSON.stringify(r)),'Precedent or source filename leak');
 const out=await api.revise(r,options(r),{JSZip});ok(out.status==='revised',JSON.stringify(out));
 const parts=[one.chart.identity.chartPart,one.chart.identity.workbookPart,one.body.identity.slidePart,two.identity.chartPart,two.identity.workbookPart];ok(eq(out.changedParts,parts)&&out.reports.length===2&&await hash(out.file)===out.sha256,'Output identity');
 const a=await JSZip.loadAsync(await original.arrayBuffer()),b=await JSZip.loadAsync(await out.file.arrayBuffer());await exactParts(a,b,parts);
 for(const [i,bookPart] of [parts[1],parts[4]].entries()){
  const ab=await JSZip.loadAsync(await a.file(bookPart).async('uint8array')),bb=await JSZip.loadAsync(await b.file(bookPart).async('uint8array'));await exactParts(ab,bb,out.reports[i].changedWorkbookParts);const xml=await bb.file(out.reports[i].changedWorkbookParts[0]).async('string');ok(!/Revenue|Cost|InputA|InputB|B2-C2|<f(?:>|\\s)/.test(xml),'Precedents/formulas imported')
 }
 const oldSlide=await a.file(parts[2]).async('string'),newSlide=await b.file(parts[2]).async('string');ok(newSlide===oldSlide.replace('Profit — Jan: 40 USD × 1 (FY2026)','Profit — Jan: 50 USD × 1 (FY2027)'),'Body lexical scope');
 const f=pptx(out.file),fi={...one.chart.frameIdentity,sha256:out.sha256},p=await Rv.previewFrame(f,fi),q=await Rv.preview(f,2),body=await Rv.chartBody.preview(f,{...one.body.identity,sha256:out.sha256},{identity:fi,geometry:one.chart.geometry});ok(eq(p.series[0].values,[50,0,-13])&&eq(q.series[0].values,[15,.25,-5])&&p.series[0].sourceErrors.every(x=>x===null)&&q.series[0].sourceErrors.every(x=>x===null)&&body.body.text==='Profit — Jan: 50 USD × 1 (FY2027)'&&eq(body.placement,one.body.placement),'Actual native cache/body geometry');
 const negatives=[];function held(n,x){ok(x.status==='held'&&eq(Object.keys(x).sort(),['canApply','reason','status']),n+' '+JSON.stringify(x));negatives.push(n)}
 held('receipt replay',await api.revise(r,options(r),{JSZip}));
 held('same object source',await run(original,[src.f,src.f],[src.raw,src.raw]));held('same bytes distinct source file',await run(original,[src.f,new File([src.f],'renamed.xlsx')],[src.raw,src.raw]));
 held('source reversal',await run(original,files.slice().reverse(),raws.slice().reverse()));
 held('same target',await run(original,files,raws,{callout:one,ordinary:{...two,identity:one.chart.identity}}));
 for(const [name,mut] of [
  ['shared workbook',x=>x.ordinary.identity.workbookPart=x.callout.chart.identity.workbookPart],
  ['shared chart',x=>x.ordinary.identity.chartPart=x.callout.chart.identity.chartPart],
  ['shared body slide',x=>x.ordinary.identity.slidePart=x.callout.body.identity.slidePart],
  ['wrong old period',x=>x.callout.oldPeriod='FY2025'],
  ['wrong callout category',x=>x.callout.category='Feb'],
  ['wrong chart period',x=>x.ordinary.chartPeriod='FY2026'],
  ['wrong scale',x=>x.ordinary.chartScale=1],
  ['wrong unit',x=>x.ordinary.chartUnit='USD'],
  ['wrong original SHA',x=>x.ordinary.identity.sha256='0'.repeat(64)],
  ['wrong body geometry',x=>x.callout.body.placement.y-=.01],
  ['extra input',x=>x.extra=true]
 ]){const x=structuredClone(t);mut(x);held(name,await run(original,files,raws,x))}
 // Real package aliases, not merely forged input identities. Rebind only
 // the original digest so both child discovery paths inspect actual bytes.
 async function actualAlias(name,edit){const z=await JSZip.loadAsync(await original.arrayBuffer());await edit(z);const bad=pptx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'})),b=structuredClone(t),h=await hash(bad);b.callout.chart.identity.sha256=b.callout.chart.frameIdentity.sha256=b.callout.body.identity.sha256=b.ordinary.identity.sha256=h;held(name,await run(bad,files,raws,b))}
 await actualAlias('actual hidden chart shares first chart relationship',async z=>{const rel='ppt/slides/_rels/slide3.xml.rels',s=await z.file(rel).async('string'),x=s.replace('/ppt/charts/chart3.xml','/ppt/charts/chart1.xml');ok(x!==s,'fixture relationship unchanged');z.file(rel,x,{createFolders:false})});
 await actualAlias('actual hidden chart shares second workbook',async z=>{const rel='ppt/charts/_rels/chart3.xml.rels',s=await z.file(rel).async('string'),x=s.replace('Microsoft_Excel_Worksheet3.xlsx','Microsoft_Excel_Worksheet2.xlsx');ok(x!==s,'fixture workbook relationship unchanged');z.file(rel,x,{createFolders:false})});
 await actualAlias('actual case-aliased chart part',async z=>z.file('ppt/charts/Chart1.xml',await z.file('ppt/charts/chart1.xml').async('uint8array'),{createFolders:false}));
 const nochange=await source({rows:[['Jan',6,9,15],['Feb',1,-1,0],['Mar',-1,-1,-2]],unit:'EUR',scale:1000,operation:'add',fields:['Month','InputA','InputB','Margin']});
 held('ordinary no-op',await run(original,[src.f,nochange.f],[src.raw,nochange.raw]));
 const anchorNo=await source({rows:[['Jan',100,60,40],...normal.slice(1)]});held('unchanged selected anchor',await run(original,[anchorNo.f,src2.f],[anchorNo.raw,src2.raw]));
 const mismatch=await source({rows:[['Jan',6,9,14],...secondRows.slice(1)],unit:'EUR',scale:1000,operation:'add',fields:['Month','InputA','InputB','Margin']});held('invalid second cache',await run(original,[src.f,mismatch.f],[src.raw,mismatch.raw]));
 const wrongOrder=await source({rows:secondRows.slice().reverse(),unit:'EUR',scale:1000,operation:'add',fields:['Month','InputA','InputB','Margin']});held('ordinary row reorder',await run(original,[src.f,wrongOrder.f],[src.raw,wrongOrder.raw]));
 let x=await run();held('partial approval',await api.revise(x,{...options(x),selectedIds:x.candidates.slice(0,-1).map(c=>c.id)},{JSZip}));held('partial receipt consumed',await api.revise(x,options(x),{JSZip}));
 x=await run();held('missing unchanged text approval',await api.revise(x,{...options(x),approveUnchangedText:false},{JSZip}));
 x=await run();held('missing whole approval',await api.revise(x,{...options(x),approved:false},{JSZip}));
 x=await run();const newer=await run();held('new review replaces old',await api.revise(x,options(x),{JSZip}));held('forged cloned receipt',await api.revise(structuredClone(newer),options(newer),{JSZip}));
 let active=true;const owner=()=>active;x=await run(original,files,raws,t,owner);active=false;held('late scope withdrawal',await api.revise(x,options(x,owner),{JSZip}));
 // Retire a final approval while asynchronous package work is underway.
 x=await run();const mutableOptions=options(x),revPending=api.revise(x,mutableOptions,{JSZip});mutableOptions.selectedIds=mutableOptions.selectedIds.slice();held('late approval array replacement',await revPending);
 const mutable=structuredClone(t);x=await run(original,files,raws,mutable);mutable.ordinary={...mutable.ordinary};held('content-identical binding replacement',await api.revise(x,options(x),{JSZip}));
 const mf=files.slice();x=await run(original,mf,raws,t);mf[1]=new File([src2.f],'synthetic.xlsx');held('same-byte source replacement',await api.revise(x,options(x),{JSZip}));
 const pending=run();const pending2=run();held('concurrent old review',await pending);ok((await pending2).status==='review-required','fresh concurrent review failed');
 ok(await hash(original)===originalHash&&eq(await Promise.all(files.map(hash)),sourceHashes),'Original/source mutated');
 return {negative:negatives,changedParts:out.changedParts,verifiedUnchangedParts:out.verifiedUnchangedParts,reports:out.reports}
 });assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS native two calculated D sources + one same-slide body, exact atomic union, '+result.negative.length+' holds',JSON.stringify(result));
 }finally{await browser?.close();await new Promise(r=>server?server.close(r):r())}})().catch(e=>{console.error(e);process.exitCode=1});
