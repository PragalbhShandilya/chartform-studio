// Actual local synthetic one-chart/two-series native refresh; no UI/persistence.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{let browser,server;try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+'/'))throw Error('Path');res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const c=await browser.newContext(),p=await c.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});
 await p.goto(base+'/?qa=isolated#studio');await p.waitForFunction(()=>typeof PptxNativeWorkbook==='object');await p.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});await p.addScriptTag({url:base+'/pptx-native-category-rollover.js'});
 const donorPath=process.env.CHARTFORM_OFFICE_ROLLOVER_FIXTURE;if(!donorPath)throw Error('Provide the separately verified disposable synthetic Office fixture through CHARTFORM_OFFICE_ROLLOVER_FIXTURE.');const bytes=await fs.readFile(donorPath);
 const proof=await p.evaluate(async a=>{
  const api=PptxNativeCategoryRollover,Rv=PptxRevision,W=PptxNativeWorkbook,ok=(x,msg)=>{if(!x)throw Error(msg)},eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=async f=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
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
 const original=pptx(Uint8Array.from(a)),originalHash=await hash(original);ok(originalHash==='00f7506a2308083b3a91b6c6ceca0f67b136c95623bb3693c56b99925acc6e45','Genuine synthetic donor hash changed');
 const source=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],['Apr','0','50','1'],['Feb','7','31','2'],['Mar','5','39','3']]}),sourceHash=await hash(source),selection=(await W.inspect(source)).sheets[0];
 const frame=(await Rv.listChartFrames(original,1)).frames[0],plan=await Rv.previewFrame(original,frame.identity);ok(eq(plan.series[0].categories,['Jan','Feb','Mar'])&&eq(plan.series[0].values,[20,8,5]),'Office source mismatch');
 const {chartRelId,...identity}=plan.identity;const target={identity,frameIdentity:frame.identity,geometry:frame.geometry,selection,mapping:{seriesId:plan.series[0].id,seriesName:plan.series[0].name,formula:plan.series[0].formula,sourceKey:'Month',sourceMetric:'Actual source',chartUnit:'Units',sourceUnit:'Units',oldPeriod:'Jan–Mar',newPeriod:'Feb–Apr',sourcePeriod:'Feb–Apr'},positions:[{oldCategory:'Jan',newCategory:'Feb'},{oldCategory:'Feb',newCategory:'Mar'},{oldCategory:'Mar',newCategory:'Apr'}]};
 const review=await api.preview(original,source,target),ids=review.candidates.map(c=>c.id);ok(ids.length===6&&review.candidates.every(c=>c.checked===false),'Expected all three label and all three changed values');ok(eq(review.positions.map(r=>[r.oldCategory,r.newCategory,r.before,r.after,r.sourceRecord]),[['Jan','Feb',20,7,3],['Feb','Mar',8,5,4],['Mar','Apr',5,0,2]]),'Wrong source positions');
 const staged=await api.stageSelection(original,source,target,review,ids),result=await api.revise(original,source,target,review,staged,{approveAll:true,JSZip}),output=pptx(result.file),outFrame=(await Rv.listChartFrames(output,1)).frames[0],nextPlan=await Rv.previewFrame(output,outFrame.identity);ok(eq(nextPlan.series[0].categories,['Feb','Mar','Apr'])&&eq(nextPlan.series[0].values,[7,5,0]),'Native rollover differs');
 const old=await JSZip.loadAsync(await original.arrayBuffer()),next=await JSZip.loadAsync(await output.arrayBuffer()),cp=plan.identity.chartPart,wp=plan.identity.workbookPart,oldBook=await JSZip.loadAsync(await old.file(wp).async('uint8array')),newBook=await JSZip.loadAsync(await next.file(wp).async('uint8array'));
 const names=Object.keys(old.files).sort(),bookNames=Object.keys(oldBook.files).sort();ok(eq(names,Object.keys(next.files).sort())&&eq(bookNames,Object.keys(newBook.files).sort()),'Native part set changed');
 const changes=[],inner=[];for(const n of names){if(!old.files[n].dir&&await old.file(n).async('base64')!==await next.file(n).async('base64'))changes.push(n)}for(const n of bookNames){if(!oldBook.files[n].dir&&await oldBook.file(n).async('base64')!==await newBook.file(n).async('base64'))inner.push(n)}
 ok(eq(changes.sort(),[cp,wp].sort())&&eq(inner.sort(),['xl/sharedStrings.xml','xl/worksheets/sheet1.xml']),'Unexpected package changes');
 let chart=await old.file(cp).async('string'),strings=await oldBook.file('xl/sharedStrings.xml').async('string'),sheet=await oldBook.file('xl/worksheets/sheet1.xml').async('string');
 const newCat=['Feb','Mar','Apr'],newVal=[7,5,0];chart=chart.replace(/<c:cat>[\s\S]*?<\/c:cat>/,part=>part.replace(/(<c:pt idx="([0-2])"><c:v>)[^<]*(<\/c:v>)/g,(_,a,i,b)=>a+newCat[+i]+b)).replace(/<c:val>[\s\S]*?<\/c:val>/,part=>part.replace(/(<c:pt idx="([0-2])"><c:v>)[^<]*(<\/c:v>)/g,(_,a,i,b)=>a+newVal[+i]+b));strings=strings.replace(/(<si><t>)(Jan|Feb|Mar)(<\/t><\/si>)/g,(_,a,v,b)=>a+newCat[['Jan','Feb','Mar'].indexOf(v)]+b);sheet=sheet.replace(/(<c r="B([2-4])"[^>]*><v>)[^<]*(<\/v>)/g,(_,a,i,b)=>a+newVal[+i-2]+b);
 ok(chart===await next.file(cp).async('string')&&strings===await newBook.file('xl/sharedStrings.xml').async('string')&&sheet===await newBook.file('xl/worksheets/sheet1.xml').async('string'),'Independent exact lexical proof failed');
 ok(await hash(original)===originalHash&&await hash(source)===sourceHash,'Inputs mutated');
 const refused=[];async function bad(name,fn,rx){try{await fn()}catch(e){ok(rx.test(e.message),name+': '+e.message);refused.push(name);return}throw Error(name+' unexpectedly passed')}
 await bad('partial approvals',()=>api.stageSelection(original,source,target,review,ids.slice(1)),/every changed/);await bad('duplicate approvals',()=>api.stageSelection(original,source,target,review,[ids[0],...ids.slice(0,-1)]),/every changed/);await bad('missing final consent',()=>api.revise(original,source,target,review,staged,{JSZip}),/approve complete/);
 // Staged approvals bind the exact complete reviewed evidence, not reused candidate IDs.
 const planTarget={...target,mapping:{...target.mapping,sourceMetric:'Plan source'}},planReview=await api.preview(original,source,planTarget);
 ok(planReview.proposalSHA256!==review.proposalSHA256&&eq(planReview.candidates.map(c=>c.id),ids),'Expected same IDs with different authoritative metric proposal');
 await bad('stale staged approval different metric',()=>api.revise(original,source,planTarget,planReview,staged,{approveAll:true,JSZip}),/Final review changed/);
 const planStaged=await api.stageSelection(original,source,planTarget,planReview,planReview.candidates.map(c=>c.id)),planResult=await api.revise(original,source,planTarget,planReview,planStaged,{approveAll:true,JSZip}),planFile=pptx(planResult.file),planFrame=(await Rv.listChartFrames(planFile,1)).frames[0],planAfter=await Rv.previewFrame(planFile,planFrame.identity);
 ok(eq(planAfter.series[0].values,[31,39,50])&&planStaged.proposalSHA256===planReview.proposalSHA256,'Fresh explicit approval of Plan failed');
 const permutation={...target,positions:target.positions.map((r,i)=>({...r,newCategory:['Mar','Apr','Feb'][i]}))},permutationReview=await api.preview(original,source,permutation);
 await bad('stale staged approval positional label change',()=>api.revise(original,source,permutation,permutationReview,staged,{approveAll:true,JSZip}),/Final review changed/);
 const sparse=ids.slice();delete sparse[sparse.indexOf('value-1')];
 await bad('sparse approvals',()=>api.stageSelection(original,source,target,review,sparse),/every changed/);
 const forged=structuredClone(review);forged.positions[1].after=999;await bad('forged reviewed value',()=>api.stageSelection(original,source,target,forged,ids),/proposal changed/);
 const changedDecl={...target,mapping:{...target.mapping,chartUnit:'Boxes',sourceUnit:'Boxes'}},declReview=await api.preview(original,source,changedDecl);
 await bad('stale staged approval matching but changed declaration',()=>api.revise(original,source,changedDecl,declReview,staged,{approveAll:true,JSZip}),/Final review changed/);
 await bad('forged geometry',()=>api.preview(original,source,{...target,geometry:{...target.geometry,x:1}}),/verified standalone/);
 await bad('duplicate new category',()=>api.preview(original,source,{...target,positions:target.positions.map((r,i)=>i===2?{...r,newCategory:'Feb'}:r)}),/unique/);
 await bad('mere reordering',()=>api.preview(original,source,{...target,positions:target.positions.map((r,i)=>({...r,newCategory:['Feb','Mar','Jan'][i]}))}),/changed fixed-size/);
 await bad('old category mismatch',()=>api.preview(original,source,{...target,positions:target.positions.map((r,i)=>i===0?{...r,oldCategory:'Dec'}:r)}),/changed/);
 await bad('units mismatch',()=>api.preview(original,source,{...target,mapping:{...target.mapping,sourceUnit:'Other'}}),/matching units/);
 await bad('period mismatch',()=>api.preview(original,source,{...target,mapping:{...target.mapping,sourcePeriod:'May'}}),/periods/);
 const changed=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],['Apr','1','50','1'],['Feb','7','31','2'],['Mar','5','39','3']]}),changedSelection=(await W.inspect(changed)).sheets[0];await bad('stale source',()=>api.stageSelection(original,changed,target,review,ids),/changed|identity/);await bad('fresh source stale approval',()=>api.stageSelection(original,changed,{...target,selection:changedSelection},review,ids),/changed/);
 let reads=0;const originalSourceBytes=await source.arrayBuffer(),differentBytes=originalSourceBytes.slice(0);new Uint8Array(differentBytes)[10]^=1;const mutable={name:source.name,size:source.size,arrayBuffer:async()=>++reads===1?originalSourceBytes.slice(0):differentBytes.slice(0)};await bad('same-reference late source mutation',()=>api.revise(original,mutable,target,review,staged,{approveAll:true,JSZip}),/changed during final verification/);
 let originalReads=0;const originalBytes=await original.arrayBuffer(),differentOriginal=originalBytes.slice(0);new Uint8Array(differentOriginal)[10]^=1;const mutableOriginal={name:original.name,size:original.size,arrayBuffer:async()=>++originalReads===1?originalBytes.slice(0):differentOriginal.slice(0)};await bad('same-reference late original mutation',()=>api.revise(mutableOriginal,source,target,review,staged,{approveAll:true,JSZip}),/changed during final verification/);
 reads=0;await bad('same-reference late source during preview',()=>api.preview(original,mutable,target),/changed during final verification/);reads=0;await bad('same-reference late source during stage',()=>api.stageSelection(original,mutable,target,review,ids),/changed during final verification/);
 const formatted=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],['Apr','0','50','1'],['Feb','7','31','2'],['Mar','5','39','3']],formatted:true});await bad('formatted source',async()=>api.preview(original,formatted,{...target,selection:(await W.inspect(formatted)).sheets[0]}),/General numeric/);
 const sourceHidden=await JSZip.loadAsync(await source.arrayBuffer()),sourceSheetPath='xl/worksheets/sheet1.xml';sourceHidden.file(sourceSheetPath,(await sourceHidden.file(sourceSheetPath).async('string')).replace('<row r="3"','<row xmlns:fake="urn:fake" fake:hidden="1" r="3"'));const qualifiedSource=xlsx(await sourceHidden.generateAsync({type:'uint8array',compression:'DEFLATE'}));await bad('qualified hidden source row',async()=>api.preview(original,qualifiedSource,{...target,selection:(await W.inspect(qualifiedSource)).sheets[0]}),/visibility flag|Malformed or ambiguous workbook attribute|worksheet row/);

 // Stage47 shared parser must reject a malformed worksheet source at fresh
 // preview, stage and final, even with current bytes/selection SHA supplied.
 for(const [name,part,mutate] of [
  ['qualified style','xl/worksheets/sheet1.xml',s=>s.replace('<c r="B2"','<c xmlns:q="urn:fake" q:s="99" r="B2"')],
  ['qualified hidden','xl/worksheets/sheet1.xml',s=>s.replace('<row r="2"','<row xmlns:q="urn:fake" q:hidden="1" r="2"')],
  ['qualified state','xl/workbook.xml',s=>s.replace('<sheet name="Monthly values"','<sheet xmlns:q="urn:fake" q:state="hidden" name="Monthly values"')],
  ['zero-height row','xl/worksheets/sheet1.xml',s=>s.replace('<row r="2"','<row ht="0" customHeight="1" r="2"')]
 ]){
  const z=await JSZip.loadAsync(await source.arrayBuffer()),old=await z.file(part).async('string'),next=mutate(old);
  ok(next!==old,'Shared parser regression mutation '+name);z.file(part,next);
  const malformed=xlsx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'})),originalSourceHash=await hash(malformed),freshTarget={...target,selection:{...selection,sourceSHA256:originalSourceHash}};
  const reason=/malformed|ambiguous|visibility|hidden|zero.height|row height|unsupported|worksheet row/i;
  await bad(name+' shared preview',()=>api.preview(original,malformed,freshTarget),reason);
  await bad(name+' shared stage',()=>api.stageSelection(original,malformed,freshTarget,review,ids),reason);
  await bad(name+' shared final',()=>api.revise(original,malformed,freshTarget,review,staged,{approveAll:true,JSZip}),reason);
  ok(await hash(malformed)===originalSourceHash&&await hash(original)===originalHash,'Refusal changed source or original');
 }
 const count=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],['Apr','0','50','1'],['Feb','7','31','2']]});await bad('count change',async()=>api.preview(original,count,{...target,selection:(await W.inspect(count)).sheets[0]}),/row count/);
 const rebuild=async (part,fn,inner=false)=>{const z=await JSZip.loadAsync(await original.arrayBuffer());if(inner){const b=await JSZip.loadAsync(await z.file(wp).async('uint8array'));b.file(part,fn(await b.file(part).async('string')));z.file(wp,await b.generateAsync({type:'uint8array',compression:'DEFLATE'}))}else z.file(part,fn(await z.file(part).async('string')));const file=pptx(await z.generateAsync({type:'uint8array',compression:'DEFLATE'})),digest=await hash(file);return [file,{...target,identity:{...target.identity,sha256:digest},frameIdentity:{...target.frameIdentity,sha256:digest}}]};
 const attacks=[['malformed table range','xl/tables/table1.xml',s=>s.replace('ref="A1:B4"','ref="A1:B5"'),true,/Table range/],['table connection dependency','xl/tables/table1.xml',s=>s.replace('ref="A1:B4"','ref="A1:B4" connectionId="1"'),true,/dependencies/],['invalid dimension','xl/worksheets/sheet1.xml',s=>s.replace('ref="A1:D5"','ref="A1:A2"'),true,/dimension/],['unsupported content type','[Content_Types].xml',s=>s.replace('spreadsheetml.table+xml','spreadsheetml.worksheet+xml'),true,/content type graph/],['unattached table','xl/worksheets/sheet1.xml',s=>s.replace(/<tableParts[^>]*>[\s\S]*?<\/tableParts>/,''),true,/tableParts/],['calculated table','xl/tables/table1.xml',s=>s.replace('name="Volume"/>','name="Volume"><calculatedColumnFormula>A2</calculatedColumnFormula></tableColumn>'),true,/calculated/],['formula outside table','xl/worksheets/sheet1.xml',s=>s.replace('<row r="5" spans="1:4" x14ac:dyDescent="0.2"/>','<row r="5"><c r="C5"><f>B2</f><v>20</v></c></row>'),true,/dependent|Unsupported/],['shared text index','xl/worksheets/sheet1.xml',s=>s.replace('<c r="A3" s="1" t="s"><v>3</v>','<c r="A3" s="1" t="s"><v>2</v>'),true,/differs|verified|supported/],['unknown extension',cp,s=>s.replace('{C3380CC4-5D6E-409C-BE32-E72D297353CC}','{00000000-0000-0000-0000-000000000000}'),false,/metadata extension/],['hidden slide',plan.identity.slidePart,s=>s.replace('<p:sld ','<p:sld show="0" '),false,/visible/]];
 const relPath='ppt/slides/_rels/slide1.xml.rels';
 attacks.push(
 ['hidden selected worksheet row','xl/worksheets/sheet1.xml',s=>s.replace('<row r="3"', '<row r="3" hidden="1"'),true,/Hidden embedded/],
 ['hidden category column','xl/worksheets/sheet1.xml',s=>s.replace('<col min="1"','<col hidden="true" min="1"'),true,/Hidden embedded/],
 ['hidden metric column','xl/worksheets/sheet1.xml',s=>s.replace('</cols>','<col min="2" max="2" hidden="1"/></cols>'),true,/Hidden embedded/],
 ['malformed hidden row','xl/worksheets/sheet1.xml',s=>s.replace('<row r="3"','<row r="3" hidden="TRUE"'),true,/visibility flag/],
 ['qualified hidden column','xl/worksheets/sheet1.xml',s=>s.replace('<col min="1"','<col r:hidden="1" min="1"'),true,/visibility flag/],
 ['hidden default rows','xl/worksheets/sheet1.xml',s=>s.replace('<sheetFormatPr ','<sheetFormatPr zeroHeight="1" '),true,/Hidden default/],
 ['case variant workbook ownership',relPath,s=>s.replace('</Relationships>','<Relationship Id="rId9" Type="'+R+'/package" Target="../embeddings/microsoft_excel_worksheet.xlsx"/></Relationships>'),false,/relationship destination|ownership/],
 ['extra exact workbook owner',relPath,s=>s.replace('</Relationships>','<Relationship Id="rId9" Type="'+R+'/package" Target="../embeddings/Microsoft_Excel_Worksheet.xlsx"/></Relationships>'),false,/ownership|shared by multiple/],
 ['unknown relationship child',relPath,s=>s.replace('</Relationships>','<Unknown Target="../embeddings/Microsoft_Excel_Worksheet.xlsx"/></Relationships>'),false,/outer relationship/],
 ['invalid target mode',relPath,s=>s.replace('Id="rId1"','Id="rId1" TargetMode="Unknown"'),false,/outer relationship/],
 ['duplicate relationship ID',relPath,s=>s.replace('</Relationships>','<Relationship Id="rId1" Type="'+R+'/package" Target="../embeddings/Microsoft_Excel_Worksheet.xlsx"/></Relationships>'),false,/[Dd]uplicate relationship|outer relationship/],
 ['scaled value axis',cp,s=>s.replace('</c:valAx>','<c:dispUnits><c:builtInUnit val="thousands"/></c:dispUnits></c:valAx>'),false,/display units|scal|[Vv]erified standalone/]
 );
 // The shared Stage42 visibility guards are required, not optional.
 ok(typeof PptxImport.objectVisible==='function'&&typeof PptxImport.slideVisible==='function','Missing strict shared visibility guards');attacks.push(
 ['qualified slide show false',plan.identity.slidePart,s=>s.replace('<p:sld ','<p:sld xmlns:cf="urn:fake" cf:show="false" '),false,/visible|hidden/i],
 ['conflicting qualified slide show',plan.identity.slidePart,s=>s.replace('<p:sld ','<p:sld xmlns:cf="urn:fake" show="1" cf:show="0" '),false,/visible|hidden/i],

 ['hidden chart frame',plan.identity.slidePart,s=>s.replace('<p:cNvPr id="4"','<p:cNvPr hidden="1" id="4"'),false,/hidden|visible|verified standalone/i],
 ['hidden root',plan.identity.slidePart,s=>s.replace('<p:cNvPr id="1"','<p:cNvPr hidden="1" id="1"'),false,/hidden|visible|verified standalone/i],
 ['qualified hidden chart frame',plan.identity.slidePart,s=>s.replace('<p:cNvPr id="4"','<p:cNvPr p:hidden="1" id="4"'),false,/hidden|visible|verified standalone/i]);
 for(const [name,part,fn,isInner,rx] of attacks){const [file,t]=await rebuild(part,fn,isInner);await bad(name,()=>api.preview(file,source,t),rx)}
 // The genuine no-show source passed above. An explicitly visible variant
 // remains eligible, including final original/output reinspection.
 const [explicitVisible,visibleTarget]=await rebuild(plan.identity.slidePart,s=>s.replace('<p:sld ','<p:sld show="true" ')),visibleHash=await hash(explicitVisible),visibleReview=await api.preview(explicitVisible,source,visibleTarget),visibleStaged=await api.stageSelection(explicitVisible,source,visibleTarget,visibleReview,visibleReview.candidates.map(c=>c.id)),visibleResult=await api.revise(explicitVisible,source,visibleTarget,visibleReview,visibleStaged,{approveAll:true,JSZip}),visibleZip=await JSZip.loadAsync(await visibleResult.file.arrayBuffer()),visibleBefore=await JSZip.loadAsync(await explicitVisible.arrayBuffer());
 ok(eq(visibleResult.changedParts,[cp,wp])&&await visibleZip.file(plan.identity.slidePart).async('string')===await visibleBefore.file(plan.identity.slidePart).async('string')&&await hash(explicitVisible)===visibleHash,'Explicit true slide update or original identity differs');
 // Reuse the same genuine derived hidden input through stage/final too:
 // fresh exact identity must still refuse before old review/approval matters.
 for(const [label,fn] of [['qualified slide show false',s=>s.replace('<p:sld ','<p:sld xmlns:cf="urn:fake" cf:show="false" ')],['conflicting qualified slide show',s=>s.replace('<p:sld ','<p:sld xmlns:cf="urn:fake" show="1" cf:show="0" ')]]){const [file,t]=await rebuild(plan.identity.slidePart,fn);await bad(label+' stage',()=>api.stageSelection(file,source,t,review,ids),/visible|hidden/i);await bad(label+' final',()=>api.revise(file,source,t,review,staged,{approveAll:true,JSZip}),/visible|hidden/i)}
 // Reproduce the independent non-text fallback bypass and protect linked placeholder scope at every step.
 ok(await api.verifyFallback(original,frame.identity)===true,'Genuine Office empty title/subtitle proof');
 const emptyAttacks=[
  ['arbitrary emptied shape','ppt/slides/slide1.xml',s=>s.replace('<p:ph type="ctrTitle"/>','')],
  ['different empty placeholder','ppt/slides/slide1.xml',s=>s.replace('<p:ph type="ctrTitle"/>','<p:ph type="body"/>')],
  ['mismatched empty placeholder layout identity','ppt/slides/slide1.xml',s=>s.replace('<p:ph type="ctrTitle"/>','<p:ph type="ctrTitle" idx="7"/>')],
  ['duplicate empty placeholder identity','ppt/slides/slide1.xml',s=>s.replace('<p:ph type="ctrTitle"/>','<p:ph type="ctrTitle"/><p:ph type="ctrTitle"/>')],
  ['nonempty unsupported placeholder paragraph','ppt/slides/slide1.xml',s=>s.replace('<a:endParaRPr lang="en-US"/>','<a:fld id="arbitrary"/><a:endParaRPr lang="en-US"/>')],
  ['empty placeholder artwork','ppt/slides/slide1.xml',s=>s.replace('<p:spPr/>','<p:spPr><a:solidFill><a:srgbClr val="FF0000"/></a:solidFill></p:spPr>')],
  ['linked layout placeholder no exact match','ppt/slideLayouts/slideLayout1.xml',s=>s.replace('<p:ph type="ctrTitle"/>','<p:ph type="body"/>')],
 ];
 for(const [name,part,fn] of emptyAttacks){const [file,t]=await rebuild(part,fn);await bad(name+' picker',()=>api.verifyFallback(file,t.frameIdentity),/placeholder|layout|scope|structure|identity|metadata/i);await bad(name+' preview',()=>api.preview(file,source,t),/placeholder|layout|scope|structure|identity|metadata/i);await bad(name+' final',()=>api.revise(file,source,t,review,staged,{approveAll:true,JSZip}),/placeholder|layout|scope|structure|identity|metadata/i)}
 // A nonempty XML string is not necessarily a displayed category or declaration.
 for(const [name,newLabel] of [['Braille blank','\u2800'],['combining-only','\u0301'],['blank Braille and marks','\u2800\u0301'],['ignorable mark','\u034F']]){
  const blank=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],[newLabel,'0','50','1'],['Feb','7','31','2'],['Mar','5','39','3']]}),blankTarget={...target,selection:(await W.inspect(blank)).sheets[0],positions:target.positions.map((v,k)=>k===2?{...v,newCategory:newLabel}:v)};
  await bad(name+' new label',()=>api.preview(original,blank,blankTarget),/position labels|unique/);
  await bad(name+' old label',()=>api.preview(original,source,{...target,positions:target.positions.map((v,k)=>k===0?{...v,oldCategory:newLabel}:v)}),/position labels|unique/);
  await bad(name+' matching declaration',()=>api.preview(original,source,{...target,mapping:{...target.mapping,chartUnit:newLabel,sourceUnit:newLabel}}),/matching units/);
 }
 for(const newLabel of ['⠁⠀ e\u0301 — 日本語!','!?']){
  const visibleSource=await sourceFile({rows:[['Month','Actual source','Plan source','Other'],[newLabel,'0','50','1'],['Feb','7','31','2'],['Mar','5','39','3']]}),visibleTarget={...target,selection:(await W.inspect(visibleSource)).sheets[0],positions:target.positions.map((v,k)=>k===2?{...v,newCategory:newLabel}:v)},proof=await api.preview(original,visibleSource,visibleTarget),approved=await api.stageSelection(original,visibleSource,visibleTarget,proof,proof.candidates.map(c=>c.id)),out=await api.revise(original,visibleSource,visibleTarget,proof,approved,{approveAll:true,JSZip}),file=pptx(out.file),f=(await Rv.listChartFrames(file,1)).frames[0],actual=await Rv.previewFrame(file,f.identity);
  ok(eq(actual.series[0].categories,['Feb','Mar',newLabel])&&eq(actual.series[0].values,[7,5,0])&&out.verifiedUnchangedParts===40&&out.verifiedUnchangedWorkbookParts===10,'Visible Braille/multilingual/accent/punctuation exact native rollover');
 }
 return {changed:changes,innerChanged:inner,untouched:result.verifiedUnchangedParts,innerUntouched:result.verifiedUnchangedWorkbookParts,refused,sourceHash,originalHash,proposalSHA256:review.proposalSHA256,planApprovalSHA256:planStaged.proposalSHA256};
 },[...bytes]);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS genuine Office fixed-size rollover',JSON.stringify(proof));
 }finally{server?.closeAllConnections();if(server)await new Promise(r=>server.close(r));if(browser?.isConnected())await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
