// Pure two-series recipe, synthetic source fixtures, no UI/persistence.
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
  async function deck({type='bar',hidden=false,multi=false,blank=false,seriesCount=3,axis=false}={}){
   const g=new PptxGenJS();g.layout='LAYOUT_WIDE';const s=g.addSlide();s.hidden=hidden;s.addText('Monthly performance',{x:.4,y:.2,w:12,h:.5,fontSize:22});s.addText('Source: Synthetic report',{x:.4,y:6.8,w:8,h:.3});s.addNotes('Synthetic note untouched');const options={x:.4,y:1.1,w:12,h:5.2,showTitle:true,title:'Monthly performance',barDir:'col',barGrouping:'clustered',valAxisMinVal:0,valAxisMaxVal:100,chartColors:['3366AA','449988','CC8844'],showValue:true};
   const series=[{name:'Actual',labels:['Jan','Feb','Mar'],values:[20,blank?null:8,0]},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]},{name:'Control',labels:['Jan','Feb','Mar'],values:[1,2,3]}].slice(0,seriesCount);s.addChart(type,series,options);if(multi)s.addChart('bar',[{name:'Other',labels:['Jan','Feb','Mar'],values:[5,6,7]}],{x:7,y:1,w:5,h:4});
   const control=g.addSlide();control.hidden=true;control.addChart('bar',[{name:'Hidden',labels:['Jan','Feb','Mar'],values:[7,8,9]}],{x:1,y:1,w:6,h:4,barDir:'col',barGrouping:'clustered'});
   const art=g.addSlide();art.addText('Untouched artwork',{x:1,y:1,w:4,h:1});art.addImage({data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=',x:2,y:2,w:1,h:1});return pptx(await g.write({outputType:'uint8array',compression:true}));
  }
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
  const source=await sourceFile(),sourceHash=await hash(source),sheets=(await W.inspect(source)).sheets,selection=sheets[0];
  async function targetFor(file,sel=selection){const plan=await Rv.preview(file,1),frame=(await Rv.listChartFrames(file,1)).frames[0];const mappings=plan.series.slice(0,2).map((s,j)=>({seriesId:s.id,seriesName:s.name,formula:s.formula,sourceKey:'Month',sourceMetric:['Actual source','Plan source'][j],chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2026-12',sourcePeriod:'2026-12'}));return {identity:plan.identity,frameIdentity:frame.identity,geometry:frame.geometry,selection:sel,mappings}}
  const mutate=async(file,fn)=>{const z=await JSZip.loadAsync(await file.arrayBuffer());await fn(z);return pptx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'}))};
  const sameBytes=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  async function exactParts(a,b,parts){const names=Object.keys(a.files).sort(),diff=[];ok(eq(names,Object.keys(b.files).sort()),'part list changed');for(const n of names){if(a.files[n].dir)continue;if(!sameBytes(await a.file(n).async('uint8array'),await b.file(n).async('uint8array')))diff.push(n)}ok(eq(diff.sort(),parts.slice().sort()),'unexpected changed parts '+diff);return names.length-diff.length}
 const original=await deck(),target=await targetFor(original),originalHash=await hash(original),review=await api.preview(original,source,target),recipe=await Recipe.create(original,source,target,review),serialized=Recipe.serialize(recipe),parsed=Recipe.parse(serialized);
 ok(eq(parsed,recipe)&&eq(await Recipe.readFile(new File([serialized],'mapping.json')),recipe),'recipe roundtrip');
 ok(!/sha256|frameId|seriesId|formula|ppt\/charts|approval|candidates|SECRET|synthetic-values.xlsx|7\.0e0/i.test(serialized),'recipe leaked data/identity');
 const monthly=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],['Feb','9','41','3'],['Mar','0','50','1'],['Jan','22','32','2']]}),monthlyHash=await hash(monthly),nextSelection=(await W.inspect(monthly)).sheets[0];
 const scopeOf=t=>({identity:t.identity,frameIdentity:t.frameIdentity,geometry:t.geometry,selection:t.selection,series:t.mappings.map(({seriesId,seriesName,formula})=>({seriesId,seriesName,formula}))}),scope={...scopeOf(target),selection:nextSelection};
 const hints=await Recipe.suggest(original,monthly,scope,recipe);ok(eq(hints.sourceMetrics,['Actual source','Plan source'])&&hints.sourceKey==='Month'&&!Object.hasOwn(hints,'declarations'),'mapping hints only');
 const declarations=target.mappings.map(()=>({chartUnit:'USD millions',sourceUnit:'USD millions',chartPeriod:'2027-01',sourcePeriod:'2027-01'})),confirmation={confirmed:true,declarations};
 const result=await Recipe.preview(original,monthly,scope,recipe,confirmation);ok(result.proposal.candidates.length===4&&result.proposal.candidates.every(c=>c.checked===false)&&result.target.mappings.every(m=>m.chartPeriod==='2027-01'),'fresh proposals only');
 const staged=await api.stageSelection(original,monthly,result.target,result.proposal,result.proposal.candidates.map(c=>c.id)),output=await api.reviseBatch(original,monthly,result.target,result.proposal,staged,{approveAll:true,JSZip}),file=pptx(output.file),plan=await Rv.preview(file,1);
 ok(eq(plan.series.map(s=>s.values),[[22,9,0],[32,41,50],[1,2,3]]),'two-series native result');
 const old=await JSZip.loadAsync(await original.arrayBuffer()),after=await JSZip.loadAsync(await file.arrayBuffer()),unchanged=await exactParts(old,after,[target.identity.chartPart,target.identity.workbookPart]),oldBook=await JSZip.loadAsync(await old.file(target.identity.workbookPart).async('uint8array')),afterBook=await JSZip.loadAsync(await after.file(target.identity.workbookPart).async('uint8array')),inner=await exactParts(oldBook,afterBook,['xl/worksheets/sheet1.xml']);
 ok(await hash(original)===originalHash&&await hash(source)===sourceHash&&await hash(monthly)===monthlyHash,'inputs immutable');
 const refused=[];async function bad(name,fn,rx){try{await fn()}catch(e){ok(rx.test(e.message),name+': '+e.message);refused.push(name);return}throw Error(name+' unexpectedly passed')}
 const sparseRecipeIds=result.proposal.candidates.map(c=>c.id);delete sparseRecipeIds[1];await bad('recipe delegated sparse stage',()=>api.stageSelection(original,monthly,result.target,result.proposal,sparseRecipeIds),/approve every/);await bad('recipe delegated sparse final',()=>api.reviseBatch(original,monthly,result.target,result.proposal,{...staged,selectedIds:sparseRecipeIds},{approveAll:true,JSZip}),/approve every/);
 const nextConfirmation={confirmed:true,declarations:declarations.map(d=>({...d,chartPeriod:'2030-12',sourcePeriod:'2030-12'}))},freshRecipe=await Recipe.preview(original,monthly,scope,recipe,nextConfirmation),freshIds=freshRecipe.proposal.candidates.map(c=>c.id);ok(eq(freshIds,result.proposal.candidates.map(c=>c.id))&&freshRecipe.proposal.candidates.every(c=>c.checked===false),'recipe inherited approvals');await bad('recipe equivalent values stale final confirmation',()=>api.reviseBatch(original,monthly,freshRecipe.target,freshRecipe.proposal,staged,{approveAll:true,JSZip}),/Final review changed/);const renewed=await api.stageSelection(original,monthly,freshRecipe.target,freshRecipe.proposal,freshIds);ok(renewed.reviewedProposalSHA256!==staged.reviewedProposalSHA256,'recipe fresh review digest unchanged');const renewedOut=await api.reviseBatch(original,monthly,freshRecipe.target,freshRecipe.proposal,renewed,{approveAll:true,JSZip});await exactParts(old,await JSZip.loadAsync(await renewedOut.file.arrayBuffer()),[target.identity.chartPart,target.identity.workbookPart]);

 await bad('ordinary recipe mode',()=>Recipe.parse(PptxNativeRecipe.serialize(PptxNativeRecipe.create('xlsx',target.mappings[0],selection))),/Unknown|Unsupported/);
 await bad('wrong version',()=>Recipe.parse(serialized.replace('"version": 1','"version": 2')),/version/);
 await bad('wrong format',()=>Recipe.parse(serialized.replace('xlsx-general','xlsx')),/schema/);
 await bad('duplicate escaped key',()=>Recipe.parse(serialized.replace('"sourceKey":','"source\\u004bey":"Month","sourceKey":')),/duplicate/);
 await bad('unknown ID',()=>Recipe.parse(serialized.replace('{','{"seriesId":"0",')),/Unknown/);
 await bad('data field',()=>Recipe.parse(serialized.replace('{','{"values":"7",')),/Unknown/);
 await bad('nonflat object',()=>Recipe.parse(serialized.replace('"Month"','{"name":"Month"}')),/strings/);
 await bad('unsafe label',()=>Recipe.parse(serialized.replace('"Month"','"M\\u200bonth"')),/safe/);
 await bad('near duplicate series',()=>Recipe.parse(serialized.replace('"Plan"','"actual"')),/distinct/);
 await bad('near duplicate columns',()=>Recipe.parse(serialized.replace('"Plan source"','"actual source"')),/distinct/);
 await bad('oversize',()=>Recipe.parse(serialized+' '.repeat(8192)),/8 KiB/);
 await bad('invalid UTF8',()=>Recipe.readFile(new File([new Uint8Array([0xff,0xff])],'bad.json')),/UTF-8/);
 await bad('BOM',()=>Recipe.readFile(new File(['\ufeff',serialized],'bom.json')),/Malformed/);
 await bad('slot reversal',()=>Recipe.suggest(original,monthly,{...scope,series:scope.series.slice().reverse()},recipe),/slot order/);
 await bad('mismatched selected sheet',()=>Recipe.suggest(original,monthly,{...scope,selection:{...nextSelection,name:'Other'}},recipe),/worksheet/);
 await bad('stale source SHA',()=>Recipe.suggest(original,monthly,scopeOf(target),recipe),/changed|identity/);
 await bad('stale frame',()=>Recipe.suggest(original,monthly,{...scope,geometry:{...scope.geometry,x:1}},recipe),/changed/);
 await bad('no fresh confirmation',()=>Recipe.preview(original,monthly,scope,recipe,{...confirmation,confirmed:false}),/Freshly confirm/);
 await bad('axis mismatch',()=>Recipe.preview(original,monthly,scope,recipe,{confirmed:true,declarations:[declarations[0],{...declarations[1],chartUnit:'EUR',sourceUnit:'EUR'}]}),/Freshly confirm/);
 const formatted=await sourceFile({formatted:true}),formattedSelection=(await W.inspect(formatted)).sheets[0];
 await bad('formatted workbook',()=>Recipe.suggest(original,formatted,{...scope,selection:formattedSelection},recipe),/General numeric/);
 await bad('stale save',()=>Recipe.create(original,monthly,{...target,selection:nextSelection},review),/current freshly verified/);
 await bad('tampered save',()=>Recipe.create(original,source,target,{...review,candidates:review.candidates.map((c,i)=>i?c:{...c,checked:true})}),/current freshly verified/);
 await bad('no matching typed column',()=>Recipe.suggest(original,monthly,scope,Recipe.parse(serialized.replace('"Plan source"','"Other missing"'))),/typed worksheet/);
 const hidden=await deck({hidden:true}),hiddenTarget=await targetFor(hidden,nextSelection);
 await bad('hidden chart',()=>Recipe.suggest(hidden,monthly,scopeOf(hiddenTarget),recipe),/visible/);
 // Ordinary v1 must still deserialize and preview independently.
 const v1=PptxNativeRecipe.create('xlsx',target.mappings[0],selection),v1Review=await PptxNativeRecipe.preview(await Rv.preview(original,1),source,v1,{confirmed:true,...Object.fromEntries(['chartUnit','sourceUnit','chartPeriod','sourcePeriod'].map(k=>[k,target.mappings[0][k]]))},selection);
 ok(v1Review.proposal.sourceProposal.candidates.length===2,'ordinary v1 changed');
 return {unchanged,inner,refused,recipeBytes:new TextEncoder().encode(serialized).length};
 });
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS dedicated two-series recipe',JSON.stringify(proof));
 }finally{server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));if(browser?.isConnected())await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
