const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process'),crypto=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const base='http://127.0.0.1:49648',root=path.resolve(__dirname,'..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let server,browser,temp;
(async()=>{try{
 temp=await fs.mkdtemp(path.join(os.tmpdir(),'chartform-workbook-recovery-browser-'));server=spawn('python3',['-B','-m','http.server','49648','--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const errors=[],external=[],api=[];async function page(w,h,route="pptx"){const c=await browser.newContext({viewport:{width:w,height:h},acceptDownloads:true});const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname.startsWith('/api/')){api.push(u.pathname);return route.abort()}if(u.origin===base)return route.continue();external.push(u.origin);return route.abort()});await p.goto(base+'/?revise='+route+'#studio');await p.waitForSelector((route==='pptx'?'#pptxRevision':'#pptxXlsxBatch')+'[open]');return [c,p]}
 const [ctx,p]=await page(320,568);await p.addScriptTag({url:base+'/vendor/pptxgen.bundle.js'});
 const original=Buffer.from(await p.evaluate(async()=>{const g=new PptxGenJS();g.layout='LAYOUT_WIDE';for(let i=0;i<3;i++){const slide=g.addSlide();if(i===1)slide.hidden=true;slide.addText('Source heading '+(i+1),{x:.4,y:.2,w:10,h:.5,fontSize:24});slide.addChart('bar',[{name:'Revenue',labels:['Jan','Feb','Mar'],values:[20,8,0]},{name:'Plan',labels:['Jan','Feb','Mar'],values:[30,40,50]}],{x:.4,y:1.3,w:12,h:5,barDir:'col',barGrouping:'clustered',chartColors:['3366AA','449988'],valAxisMinVal:0,valAxisMaxVal:100})}const pie=g.addSlide();pie.addChart('pie',[{name:'Mix',labels:['A','B'],values:[1,2]}],{x:.4,y:1,w:12,h:5});const artwork=g.addSlide();artwork.addText('Unrelated control',{x:.4,y:.2,w:9,h:1});return Array.from(await g.write({outputType:'uint8array',compression:true}))}));
 const input=path.join(temp,'source.pptx');await fs.writeFile(input,original);const digest=hash(original);

 const workbook=Buffer.from(await p.evaluate(async()=>{const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const stringCell=(address,value)=>'<c r="'+address+'" t="inlineStr"><is><t>'+esc(value)+'</t></is></c>';
const numberCell=(address,value,style='')=>'<c r="'+address+'"'+style+'><v>'+value+'</v></c>';
const row=(n,cells)=>'<row r="'+n+'">'+cells.join('')+'</row>';
const worksheet=(rows,dimension='A1:B4',extra='')=>'<worksheet xmlns="'+S+'"><dimension ref="'+dimension+'"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData>'+rows.join('')+'</sheetData>'+extra+'</worksheet>';
const baselineRows=[row(1,['<c r="A1" t="s"><v>0</v></c>','<c r="B1" t="s"><v>1</v></c>']),row(2,[stringCell('A2','Mar'),numberCell('B2','0')]),row(3,['<c r="A3" t="s"><v>2</v></c>',numberCell('B3','7.0e0')]),row(4,[stringCell('A4','Jan'),numberCell('B4','20')])];
async function makeWorkbook(){
 const z=new JSZip();
 const types={ '/xl/workbook.xml':CT+'sheet.main+xml','/xl/worksheets/sheet1.xml':CT+'worksheet+xml','/xl/worksheets/sheet2.xml':CT+'worksheet+xml','/xl/worksheets/sheet3.xml':CT+'worksheet+xml','/xl/styles.xml':CT+'styles+xml','/xl/sharedStrings.xml':CT+'sharedStrings+xml'};
 z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+Object.entries(types).map(([n,t])=>'<Override PartName="'+n+'" ContentType="'+t+'"/>').join('')+'</Types>');
 z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><workbookPr date1904="0"/><sheets><sheet name="Monthly data" sheetId="1" r:id="rId1"/><sheet name="Other visible" sheetId="2" r:id="rId2"/><sheet name="Hidden control" sheetId="3" state="hidden" r:id="rId5"/></sheets><calcPr calcId="191029"/></workbook>');
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId5" Type="'+R+'/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId3" Type="'+R+'/styles" Target="styles.xml"/><Relationship Id="rId4" Type="'+R+'/sharedStrings" Target="sharedStrings.xml"/></Relationships>');
 z.file('xl/styles.xml','<styleSheet xmlns="'+S+'"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 z.file('xl/sharedStrings.xml','<sst xmlns="'+S+'" count="3" uniqueCount="3"><si><t>Region</t></si><si><t>Actual USDm</t></si><si><t>Feb</t></si></sst>');
 z.file('xl/worksheets/sheet1.xml',worksheet(baselineRows));
 // A nonselected hidden worksheet is deliberately never read; it cannot
 // be selected even if its contents appear otherwise valid.
 z.file('xl/worksheets/sheet2.xml','<notAWorksheet/>');z.file('xl/worksheets/sheet3.xml','<notAWorksheet/>');
 return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
return Array.from(await makeWorkbook())}));
 const xlsx=path.join(temp,'source.xlsx');await fs.writeFile(xlsx,workbook);const xhash=hash(workbook);
 const fileSelector='[data-original-file]';
 async function waitStatus(page,pattern){await page.waitForFunction(re=>new RegExp(re).test(document.querySelector('#pptxRevision [data-csv-status]')?.textContent||''),pattern)}
 async function load(page){const d=page.locator('#pptxRevision');await d.locator(fileSelector).setInputFiles(input);await page.waitForFunction(()=>!document.querySelector('#pptxRevision [data-review]').disabled);await d.locator('input[value=values]').check();await d.locator('[data-csv-panel] summary').click();await page.waitForFunction(()=>document.querySelector('#pptxRevision [data-csv-panel]').open);return d}
 async function upload(page,d){await d.locator('[data-csv-file]').setInputFiles([]);await d.locator('[data-csv-file]').setInputFiles(xlsx);await waitStatus(page,'Workbook inspected');assert.equal(await d.locator('[data-source-sheet]').inputValue(),'');assert.equal(await d.locator('[data-csv-key]').isDisabled(),true);assert.match(await d.locator('[data-sheet-status]').textContent(),new RegExp(xhash));assert.match(await d.locator('[data-source-format]').textContent(),/XLSX/);assert.equal(await d.locator('[data-source-sheet] option[value="3"]').evaluate(o=>o.disabled),true);assert.equal(await d.locator('[data-source-sheet]').textContent().then(t=>t.includes('xl/')),false)}
 async function select(page,d){await d.locator('[data-source-sheet]').selectOption('1');await waitStatus(page,'worksheet rows loaded');await d.locator('[data-csv-key]').selectOption('Region');await d.locator('[data-csv-metric]').selectOption('Actual USDm');for(const [k,v] of [['chart-unit','USD millions'],['source-unit','USD millions'],['chart-period','2026'],['source-period','2026']])await d.locator('[data-csv-'+k+']').fill(v)}
 async function preview(page,d){await d.locator('[data-csv-preview]').click();await waitStatus(page,'matched');assert.match(await d.locator('[data-csv-choices]').textContent(),/Monthly data · B3 · Actual USDm · 7.0e0/);assert.equal(await d.locator('[data-csv-choices] input').count(),1);assert.equal(await d.locator('[data-csv-choices] input').isChecked(),false)}
 async function stage(page,d){await d.locator('[data-csv-choices] input').check();await d.locator('[data-csv-stage]').click();await waitStatus(page,'staged');await d.locator('[data-review]').click();await page.waitForFunction(()=>!document.querySelector('#pptxRevision [data-download]').disabled);assert.match(await d.locator('[data-review-list]').textContent(),/Monthly data · B3/)}

 const d=await load(p),hint='Create a separate values-only XLSX: Paste Special → Values, set numeric cells to General, keep category labels exact. Verify values and units; don’t round.';
 const known=['Formula cells are unsupported, even when cached','Custom number formats are unsupported','Only unambiguous General numeric cells, explicitly applied built-in plain number formats 1–4, and plain text cells are supported; dates, times, percent and custom styles are refused','Same-slide frame refresh requires General numeric worksheet cells only'];
 const unrelated=['Unexpected worksheet namespace or structure','Unsupported workbook parts (macros, external links, formulas/calc chain, comments, tables, drawings or additional structures are not supported)','Precision-as-displayed or ambiguous workbook calculation precision is unsupported for numeric data','Formula cells are unsupported, even when cached: extra','Chart and source unit and period declarations must match exactly; no conversion is inferred.','Worksheet headers must be unique plain text without ambiguous or invisible characters'];
 const messages=await p.evaluate(messages=>messages.map(PptxRevisionUI.workbookRecovery),[...known,...unrelated]);assert.deepEqual(messages,[...known.map(m=>m+'. '+hint),...unrelated]);
 async function bookVariant(kind){const raw=await p.evaluate(async({bytes,kind})=>{const z=await JSZip.loadAsync(Uint8Array.from(bytes)),part='xl/worksheets/sheet1.xml';let xml=await z.file(part).async('string');if(kind==='formula')xml=xml.replace('<c r="B3"><v>7.0e0</v></c>','<c r="B3"><f>3+4</f><v>7.0e0</v></c>');else if(kind==='percent'||kind==='number')xml=xml.replace('<c r="B3"><v>7.0e0</v></c>','<c r="B3" s="1"><v>7.0e0</v></c>');if(kind==='number'){const style='xl/styles.xml';z.file(style,(await z.file(style).async('string')).replace('numFmtId="9"','numFmtId="2"'))}z.file(part,xml);return [...await z.generateAsync({type:'uint8array',compression:'DEFLATE'})]},{bytes:[...workbook],kind});return Buffer.from(raw)}
 const formula=await bookVariant('formula'),percent=await bookVariant('percent'),number=await bookVariant('number');
 async function singleBook(book,name,sheet){await d.locator('[data-csv-file]').setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:book});await waitStatus(p,'Workbook inspected');await d.locator('[data-source-sheet]').selectOption(sheet)}
 for(const [book,name,expected] of [[formula,'formula.xlsx',known[0]],[percent,'percent.xlsx',known[2]]]){
  await singleBook(book,name,'1');await waitStatus(p,'Paste Special');assert.equal(await d.locator('[data-csv-status]').textContent(),expected+'. '+hint);assert.equal(await d.locator('[data-csv-status]').evaluate(e=>e.childElementCount),0);assert(await d.locator('[data-csv-key]').isDisabled());assert(await d.locator('[data-csv-preview]').isDisabled());assert(await d.locator('[data-download]').isDisabled());
  const dims=await p.evaluate(()=>{const b=document.querySelector('#pptxRevision .prBody'),d=document.querySelector('#pptxRevision');return {b:b.scrollWidth-b.clientWidth,d:d.scrollWidth-d.clientWidth}});assert(dims.d<=2);
 }
 await singleBook(workbook,'malformed-sheet.xlsx','2');await waitStatus(p,'Unexpected worksheet');assert.equal(await d.locator('[data-csv-status]').textContent(),unrelated[0]);assert(await d.locator('[data-download]').isDisabled());
 await upload(p,d);await select(p,d);await d.locator('[data-csv-source-unit]').fill('USD');await d.locator('[data-csv-preview]').click();await waitStatus(p,'must match exactly');assert.equal(await d.locator('[data-csv-status]').textContent(),unrelated[4]);assert(await d.locator('[data-download]').isDisabled());
 // Same existing verified replacement remains usable and exact after correction.
 await d.locator('[data-csv-source-unit]').fill('USD millions');await preview(p,d);await stage(p,d);const [out]=await Promise.all([p.waitForEvent('download'),d.locator('[data-download]').click()]);const file=path.join(temp,'revised.pptx');await out.saveAs(file);assert.equal(hash(await fs.readFile(input)),digest);assert.equal(hash(await fs.readFile(xlsx)),xhash);assert(await fs.stat(file));
 const [batch,bp]=await page(1440,900,'xlsx-batch'),bd=bp.locator('#pptxXlsxBatch');await bd.locator('[data-pxb-pptx]').setInputFiles(input);
 async function batchBook(book,name,sheet,expected,frame=false){
  await bd.locator('[data-pxb-xlsx]').setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:book});
  await bp.waitForFunction(()=>document.querySelector('[data-pxb-xlsx-status]').textContent.includes('visible worksheet'));
  const r=bd.locator('fieldset').first();await r.locator('[data-pxb-sheet]').selectOption(sheet);
  const status=frame?r.locator('[data-pxb-sheet-note]'):r.locator('p[role=status]:not([data-pxb-sheet-note])');
  await status.filter({hasText:expected}).waitFor();assert.equal(await status.textContent(),expected);assert.equal(await status.evaluate(e=>e.childElementCount),0);assert(await r.locator('[data-pxb-key]').isDisabled());assert(await bd.locator('[data-pxb-preview]').isDisabled());assert(await bd.locator('[data-pxb-download]').isDisabled());
 }
 await batchBook(formula,'formula.xlsx','1',known[0]+'. '+hint);
 await batchBook(percent,'percent.xlsx','1',known[2]+'. '+hint);
 await batchBook(workbook,'other.xlsx','2',unrelated[0]);
 await bd.locator('[data-pxb-same]').check();
 await batchBook(number,'number.xlsx','1',known[3]+'. '+hint,true);
 await batchBook(formula,'formula.xlsx','1',known[0]+'. '+hint,true);
 await batchBook(workbook,'other.xlsx','2',unrelated[0],true);
 assert.deepEqual(errors,[]);assert.deepEqual(api,[]);assert.deepEqual(external,[]);console.log('PASS narrow single and desktop distinct/same-slide batch workbook refusal recovery, exact known messages only, unchanged malformed/unit errors and disabled approvals; valid source still revises, original/source unchanged, no network.');
 await batch.close();await ctx.close();
 }finally{await browser?.close();server?.kill();if(temp)await fs.rm(temp,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
