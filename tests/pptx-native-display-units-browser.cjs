// Local synthetic P0: axis display units must never imply stored value conversion.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const c=await browser.newContext(),p=await c.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof PptxNativeWorkbook==='object');await p.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});await p.addScriptTag({url:base+'/pptx-native-two-series-recipe.js'});
 const proof=await p.evaluate(async()=>{
  const api=PptxNativeTwoSeriesXlsx,Recipe=PptxNativeTwoSeriesRecipe,Rv=PptxRevision,W=PptxNativeWorkbook,ok=(x,msg)=>{if(!x)throw Error(msg)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const pptx=b=>new File([b],'synthetic-report.pptx'),xlsx=b=>new File([b],'synthetic-values.xlsx'),types='application/vnd.openxmlformats-officedocument.spreadsheetml.',S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types';
  async function sourceFile({rows=[['Month','Actual source','Plan source','Other'],['Mar','0','50','1'],['Jan','21','31','2'],['Feb','7.0e0','39','3']],formatted=false,formula=false,hiddenChange=false}={}){
   const z=new JSZip(),overrides={'/xl/workbook.xml':types+'sheet.main+xml','/xl/worksheets/sheet1.xml':types+'worksheet+xml','/xl/worksheets/sheet2.xml':types+'worksheet+xml',...(formatted?{'/xl/styles.xml':types+'styles+xml'}:{})};
   z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(overrides).map(([n,t])=>'<Override PartName="'+n+'" ContentType="'+t+'"/>').join('')+'</Types>');
   z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
   z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Monthly values" sheetId="1" r:id="rId1"/><sheet name="Hidden source" sheetId="2" r:id="rId2" state="hidden"/></sheets></workbook>');
   z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="worksheets/sheet2.xml"/>'+(formatted?'<Relationship Id="rId3" Type="'+R+'/styles" Target="styles.xml"/>':'')+'</Relationships>');
   if(formatted)z.file('xl/styles.xml','<styleSheet xmlns="'+S+'"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
   z.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+S+'"><dimension ref="A1:D'+rows.length+'"/><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const addr=String.fromCharCode(65+j)+(i+1);return i===0||j===0?'<c r="'+addr+'" t="inlineStr"><is><t>'+v+'</t></is></c>':'<c r="'+addr+'"'+(formatted&&addr==='B4'?' s="1"':'')+'>'+(formula&&addr==='C4'?'<f>40-1</f>':'')+'<v>'+v+'</v></c>'}).join('')+'</row>').join('')+'</sheetData></worksheet>');
   z.file('xl/worksheets/sheet2.xml','<unselected>'+(hiddenChange?'OTHER SECRET':'HIDDEN SECRET')+'</unselected>');return xlsx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}));
  }

 async function makeDeck({scaled=false,multi=false,circular=false}={}){
  const g=new PptxGenJS();g.layout='LAYOUT_WIDE';
  for(let i=0;i<2;i++){const slide=g.addSlide();const opts={x:.5,y:1,w:6,h:4,barDir:'col',barGrouping:'clustered',showTitle:true,title:'Performance '+i};slide.addChart(circular?'pie':'bar',[{name:'Actual',labels:['Jan','Feb','Mar'],values:[scaled?18000000:18,8,0]},...(!circular?[{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}]:[])],opts);if(multi)slide.addChart('bar',[{name:'Control',labels:['Jan','Feb','Mar'],values:[1,2,3]}],{...opts,x:7,title:'Control '+i});}
  return pptx(await g.write({outputType:'uint8array',compression:true}));
 }
 const mutate=async(file,tag,circular=false,part=null)=>{const z=await JSZip.loadAsync(await file.arrayBuffer());part=part||Object.keys(z.files).find(n=>/^ppt\/charts\/chart\d+\.xml$/.test(n));const before=await z.file(part).async('string'),closing=circular?'</c:plotArea>':'</c:valAx>';ok(before.includes(closing),'fixture axis missing');z.file(part,before.replace(closing,tag+closing));return pptx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}))};
 const error=/display units scale stored values/,refused=[];
 async function bad(name,fn,rx=error){try{await fn()}catch(e){ok(rx.test(e.message),name+': '+e.message);refused.push(name);return;}throw Error(name+' unexpectedly passed')}
 const normal=await makeDeck(),raw=await makeDeck({scaled:true}),rawDigest=await hash(raw),rawPlan=await Rv.preview(raw,1),normalPlan=await Rv.preview(normal,1);
 ok(rawPlan.series[0].values[0]===18000000&&normalPlan.series[0].values[0]===18,'exact stored values');
 const source=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],['Mar','0','50','1'],['Jan','20','31','2'],['Feb','7','39','3']]}),sourceDigest=await hash(source),selection=(await W.inspect(source)).sheets[0];
 const mappingFor=(plan,i=0)=>({seriesId:plan.series[i].id,seriesName:plan.series[i].name,formula:plan.series[i].formula,sourceKey:'Month',sourceMetric:i?'Plan source':'Actual source',chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2027-01',sourcePeriod:'2027-01'});
 const normalPreview=await W.preview(normalPlan,source,selection,mappingFor(normalPlan));
 ok(normalPreview.sourceProposal.candidates.some(c=>c.before===18&&c.after===20),'normal source 18 ->20');
 const staged=await W.stageSelection(normalPlan,source,selection,mappingFor(normalPlan),normalPreview,normalPreview.sourceProposal.candidates.map(c=>c.id)),output=await Rv.revise(normal,staged,{JSZip}),outputFile=pptx(output.file);
 ok((await Rv.preview(outputFile,1)).series[0].values[0]===20,'normal native output exact');
 const z1=await JSZip.loadAsync(await normal.arrayBuffer()),z2=await JSZip.loadAsync(await output.file.arrayBuffer()),changed=[];
 for(const n of Object.keys(z1.files)){if(z1.files[n].dir)continue;const a=await z1.file(n).async('uint8array'),b=await z2.file(n).async('uint8array');if(a.length!==b.length||!a.every((v,i)=>v===b[i]))changed.push(n)}
 ok(eq(changed.sort(),[normalPlan.identity.chartPart,normalPlan.identity.workbookPart].sort()),'normal unchanged parts exact');
 const rawFrame=(await Rv.listChartFrames(raw,1)).frames[0],rawSecond=await Rv.preview(raw,2),rawTarget={identity:rawPlan.identity,frameIdentity:rawFrame.identity,geometry:rawFrame.geometry,selection,mappings:[mappingFor(rawPlan,0),mappingFor(rawPlan,1)]};
 // The formerly unsafe unscaled interpretation accepts matching declarations
 // and proposes 18,000,000 -> 20 before the explicit units guard is applied.
 const unscaledProposal=await W.preview(rawPlan,source,selection,mappingFor(rawPlan));ok(unscaledProposal.sourceProposal.candidates.some(c=>c.before===18000000&&c.after===20),'P0 control exact proposal');
 const review=await api.preview(raw,source,rawTarget),recipe=await Recipe.create(raw,source,rawTarget,review);
 const variants=['<c:dispUnits><c:builtInUnit val="millions"/></c:dispUnits>','<c:dispUnits><c:custUnit val="1000000"/></c:dispUnits>','<c:dispUnits><c:custUnit val="1"/></c:dispUnits>','<c:dispUnits/>','<c:dispUnits><c:builtInUnit val="unknown"/></c:dispUnits>','<fake:dispUnits xmlns:fake="urn:invalid"/>','<c:dispUnits><c:builtInUnit val="millions"/></c:dispUnits><c:dispUnits/>'];
 for(const [i,tag] of variants.entries()){
  const scaled=await mutate(raw,tag),sha=await hash(scaled),inspection=await PptxImport.inspect(scaled),frame=(await Rv.listChartFrames(scaled,1)).frames[0];
  ok(error.test(inspection.slides[0].error)&&!!inspection.slides[1].project,'inspect exact refusal/control');ok(!frame.supported&&!frame.identity&&error.test(frame.reason),'frame ineligible');
  await bad('direct preview '+i,()=>Rv.preview(scaled,1));await bad('explicit frame '+i,()=>Rv.previewFrame(scaled,{...rawFrame.identity,sha256:sha}));
  if(i===0){
   const current={...rawTarget,identity:{...rawTarget.identity,sha256:sha},frameIdentity:{...rawTarget.frameIdentity,sha256:sha}};
   // A forged fresh hash cannot make an unsupported frame eligible.
   await bad('two-series XLSX',()=>api.preview(scaled,source,current),/display units|supported|verified|eligible|identity/);
   const scope={identity:current.identity,frameIdentity:current.frameIdentity,geometry:current.geometry,selection,series:current.mappings.map(({seriesId,seriesName,formula})=>({seriesId,seriesName,formula}))};
   await bad('two-series recipe',()=>Recipe.suggest(scaled,source,scope,recipe),/display units|supported|verified|eligible|identity/);
   await bad('XLSX atomic batch',()=>PptxNativeXlsxBatch.preview(scaled,source,[{identity:{...rawSecond.identity,sha256:sha},selection,mapping:mappingFor(rawSecond)},{identity:current.identity,selection,mapping:current.mappings[0]}]));
   const direct={identity:current.identity,change:{kind:'seriesValues',seriesId:rawPlan.series[0].id,seriesName:rawPlan.series[0].name,formula:rawPlan.series[0].formula,edits:[{rowIndex:0,expected:18000000,value:20}]}};
   await bad('direct stale approval',()=>Rv.revise(scaled,direct,{JSZip}));
   await bad('atomic stale approval',()=>PptxNativeBatch.reviseBatch(scaled,[{...direct,identity:{...rawSecond.identity,sha256:sha}},direct],{JSZip}));
   window.scaledFixture=[...new Uint8Array(await scaled.arrayBuffer())];window.normalFixture=[...new Uint8Array(await normal.arrayBuffer())];
  }
  ok(await hash(scaled)===sha,'scaled original immutable');
 }
 const multipleRaw=await makeDeck({scaled:true,multi:true}),multiple=await mutate(multipleRaw,variants[0]),frames=(await Rv.listChartFrames(multiple,1)).frames;
 ok(frames.length===2&&!frames[0].supported&&frames[1].supported&&error.test(frames[0].reason),'multi-frame scaled held, sibling eligible');const dash=await PptxNativeFrameXlsxBatch.listTargets(multiple,1);ok(!dash.frames[0].eligible&&dash.frames[1].eligible,'same-slide batch scaled held');
 const circularRaw=await makeDeck({circular:true}),circular=await mutate(circularRaw,variants[0],true),cframe=(await Rv.listChartFrames(circular,1)).frames[0];
 ok(!cframe.supported&&error.test(cframe.reason),'malformed circular chart scaling refused');
 ok(await hash(raw)===rawDigest&&await hash(source)===sourceDigest,'original/source immutable');
 return {refused,changed,scaledFixture:window.scaledFixture,normalFixture:window.normalFixture};
 });
 await p.goto(base+'/?revise=pptx#studio');await p.waitForSelector('#pptxRevision[open]');
 const d=p.locator('#pptxRevision');await d.locator('[data-original-file]').setInputFiles({name:'scaled.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:Buffer.from(proof.scaledFixture)});
 await p.waitForFunction(()=>document.querySelector('[data-coverage-list]').textContent.includes('Chart display units scale stored values'));
 assert.match(await d.locator('[data-coverage-list]').textContent(),/Slide 1 · Kept unchanged: Chart display units scale stored values/);
 assert.equal(await d.locator('[data-slide] option[value="1"]').count(),0);
 assert.equal(await d.locator('[data-slide] option[value="2"]').count(),1);
 assert.equal(await d.locator('[data-download]').isDisabled(),true);
 await d.locator('[data-original-file]').setInputFiles({name:'normal.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:Buffer.from(proof.normalFixture)});
 await p.waitForFunction(()=>document.querySelector('[data-slide] option[value="1"]'));
 assert.equal(await d.locator('[data-download]').isDisabled(),true);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS native display units P0',JSON.stringify({refused:proof.refused,changed:proof.changed}));
 }finally{server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));if(browser?.isConnected())await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
