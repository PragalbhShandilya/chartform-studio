// Run only in an isolated, fresh local Studio at /?revise=pptx#studio.
// The test uses Studio's exporter, file inputs and approval buttons. It saves
// Blobs in memory instead of navigating the test browser to a download URL.
// A native QA runner may provide a save(name, blob) sink for PowerPoint review.
// On the fresh local page, load this script and await quarterlyFlow().
// No account, online service or customer data is required.
async function quarterlyFlow(save=async()=>{},log=console.log) {
 if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Use an isolated local Studio for this synthetic test.');
 const d=document.querySelector('#pptxRevision'), one=(k,root=d)=>root.querySelector('[data-'+k+']'),all=k=>[...d.querySelectorAll('[data-'+k+']')],da=k=>one('da-'+k);
 const check=(condition,why)=>{if(!condition)throw Error(why)};
 const wait=async(condition,why)=>{for(let i=0;i<120;i++){if(condition())return;await new Promise(r=>setTimeout(r,55))}throw Error(why+' '+[da('status'),one('bn-status'),...d.querySelectorAll('[role=status]')].map(n=>n?.textContent).filter(Boolean).join(' | ').slice(0,850))};
 function set(n,v){check(n&&!n.disabled,'disabled '+n?.outerHTML.slice(0,110)+' for '+v);n.value=v;check(n.value===v,'missing option '+v+' '+n.outerHTML.slice(0,300));for(const ev of ['input','change'])n.dispatchEvent(new Event(ev,{bubbles:true}))}
 function click(n){check(n&&!n.disabled&&!n.closest('[hidden]'),'inactive '+n?.outerHTML.slice(0,120));n.click()}
 function upload(n,f){const dt=new DataTransfer();dt.items.add(f);n.files=dt.files;n.dispatchEvent(new Event('change',{bubbles:true}))}
 const ppt=(b,n)=>new File([b],n+'.pptx',{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
 const ordinary={...structuredClone(initial),type:'bar',title:'New accounts by month',subtitle:'',headers:['Month','Accounts'],rows:[['Jul',83],['Aug',91],['Sep',97]],background:'#131923',color:'#6096FF',legend:false,grid:true,motion:'none',infographic:null,decimals:0,overlays:[],valueMin:'0',valueMax:'130',yTitle:'Accounts',xTitle:''};
 const combo={...ordinary,type:'combo',title:'Quarterly funding and transactions',headers:['Quarter','Funding (USD bn)','Transactions'],rows:[['Q1',5,376],['Q2',9,983],['Q3',0,120]],comboSecondaryAxis:true,legend:true,valueMin:'0',valueMax:'10',secondaryMin:'0',secondaryMax:'1000',yTitle:'Funding (USD bn)',secondaryTitle:'Transactions',xTitle:'Quarter',points:true};
 const trend={...ordinary,type:'line',title:'Customer renewals',headers:['Month','Renewals'],rows:[['Jul',67],['Aug',79],['Sep',88]],yTitle:'Renewals',points:true};
 const mix={...ordinary,type:'pie',title:'Transaction mix by region',headers:['Region','Transactions'],rows:[['Americas',64],['EMEA',37],['APAC',24]],yTitle:'',legend:true};
 const label=(id,body,x,y,width,fontSize,more={})=>({kind:'text',id,body,x,y,width,height:fontSize*1.7,fontSize,color:'#F5F6FF',...more});
 const cover={...ordinary,title:'Q3 operating review',infographic:{format:'landscape',blocks:[label('top','NORTHLINE    /    2026',50,95,700,18),label('headline','Q3 operating review',50,155,740,48),label('sub','Funding, transactions and customer activity',51,255,740,23),label('foot','Synthetic figures for product testing',51,387,710,14)]}};
 const group={groupId:'both',subgroups:['accounts']},pair={...group,subgroups:['renewals']};
 const detail={...ordinary,title:'Q2 customer activity',motion:'fade',motionDuration:0.6,headers:['Month','New accounts','Renewals'],rows:[['Apr',74,60],['May',85,62],['Jun',78,69]],infographic:{format:'landscape',blocks:[label('h','Q2 customer activity',30,24,700,28),label('a','New accounts',32,99,350,18,group),{...group,kind:'chart',chartType:'bar',series:1,id:'a1',x:28,y:150,width:355,height:247},label('b','Renewals',433,99,350,18,pair),{...pair,kind:'chart',chartType:'line',series:2,id:'b1',x:429,y:150,width:355,height:247}]}};
 openDeckProject({...cover,deck:{active:0,slides:[null,combo,ordinary,trend,mix,detail,{...ordinary,skipPresentation:true,title:'Hidden control'}]}});
 const before=JSON.stringify(serializeDeckProject()),slides=ChartformDeck.getSlides();
 const original=ppt(await ChartformDeckExport.powerPoint(slides,'Q3 operating review'),'Before');
 check(JSON.stringify(serializeDeckProject())===before,'export changed project');
 await save('Before.pptx',original);log('slides '+slides.length);
 // Reuse the existing native dual-axis test's source fixture with a shuffled quarter key.
   const S='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',T='http://schemas.openxmlformats.org/package/2006/content-types',CT='application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const z=new JSZip();
 z.file('[Content_Types].xml','<Types xmlns="'+T+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+CT+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+CT+'worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="'+CT+'worksheet+xml"/></Types>');
 z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 z.file('xl/workbook.xml','<workbook xmlns="'+S+'" xmlns:r="'+R+'"><sheets><sheet name="Quarterly actuals" sheetId="1" r:id="rId1"/><sheet name="HIDDEN-SENTINEL" sheetId="2" r:id="rId2" state="hidden"/></sheets></workbook>');
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>');
 const rows=[['Period','Funding source','Volume source'],['Q3','0','125'],['Q1','6','400'],['Q2','8','950']];
 const sheet='<worksheet xmlns="'+S+'"><dimension ref="A1:C4"/><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{const addr='ABC'[j]+(i+1);return i===0||j===0?'<c r="'+addr+'" t="inlineStr"><is><t>'+v+'</t></is></c>':'<c r="'+addr+'"><v>'+v+'</v></c>'}).join('')+'</row>').join('')+'</sheetData></worksheet>';
 z.file('xl/worksheets/sheet1.xml',sheet);
 z.file('xl/worksheets/sheet2.xml','<worksheet xmlns="'+S+'"><sheetData/></worksheet>');
 const source=new File([await z.generateAsync({type:'uint8array',compression:'DEFLATE'})],'Actuals.xlsx',{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 await save(source.name,source);
 const blobs=[],create=URL.createObjectURL.bind(URL),urls=new Map(),anchor=HTMLAnchorElement.prototype.click;
 URL.createObjectURL=b=>{const u=create(b);urls.set(u,b);return u};
 HTMLAnchorElement.prototype.click=function(){if(this.download&&urls.has(this.href)){blobs.push(urls.get(this.href));log(this.download);return}return anchor.call(this)};
 try{
 upload(one('original-file'),original);
 await wait(()=>!one('dual-axis-host').hidden&&!da('enable').disabled,'load original');
 click(da('enable'));set(da('slide'),'2');click(da('inspect'));
 await wait(()=>!da('source-panel').hidden,'dual inspection');
 upload(da('source'),source);await wait(()=>da('sheet').options.length===3,'sheet');check(da('sheet').options[2].disabled,'hidden selectable');
 set(da('sheet'),'0');await wait(()=>!da('map').hidden,'map');set(da('category'),'Period');
 for(const [i,role] of ['primary','secondary'].entries()){
  const box=da('role="'+role+'"'),unit=['USD bn','Transactions'][i];
  set(one('da-metric',box),['Funding source','Volume source'][i]);
  for(const [k,v] of Object.entries({chartUnit:unit,sourceUnit:unit,chartPeriod:'Q1–Q3 2026',sourcePeriod:'Q1–Q3 2026'}))set(one('da-decl="'+k+'"',box),v)
 }
 for(const n of all('da-confirm'))click(n);
 click(da('preview'));await wait(()=>!da('results').hidden,'Excel preview');
 const choices=all('da-choice');check(choices.length===5&&choices.every(n=>!n.checked),'approval defaults');choices.forEach(click);click(da('stage'));
 await wait(()=>!da('final').hidden,'Excel stage');check(da('download').disabled,'required confirmation');click(da('ack'));click(da('download'));
 await wait(()=>blobs.length===1,'Excel download');const refreshed=ppt(blobs[0],'Refresh');await save(refreshed.name,refreshed);
 const notes='Slide 3: Change Sep from 97 to 104.\nSlide 4: Set title to "Renewals rose each month in Q3".';
 await save('Meeting.txt',new Blob([notes]));
 upload(one('original-file'),refreshed);await wait(()=>!one('batch-mode').disabled&&!da('enable').checked,'reopen');
 click(one('batch-mode'));set(one('batch-method'),'notes');
 for(const [i,n] of ['3','4'].entries()){
  set(all('bn-slide')[i],n);await wait(()=>all('bn-target')[i]?.options.length>1,'note target '+n);
  const pick=all('bn-target')[i],option=[...pick.options].find(o=>o.textContent.startsWith(i?'Title':'Series'));
  check(option,'missing target '+pick.outerHTML);log(option.textContent);set(pick,option.value);
 }
 set(one('bn-text'),notes);click(one('bn-preview'));await wait(()=>one('bn-choices').querySelectorAll('input').length===2,'notes preview');
 const approvals=[...one('bn-choices').querySelectorAll('input')];check(approvals.every(n=>!n.checked),'prior approval leaked');approvals.forEach(click);click(one('bn-stage'));
 await wait(()=>!one('batch-ack').closest('[hidden]'),'notes stage');check(one('download').disabled,'notes confirmation');click(one('batch-ack'));click(one('download'));
 await wait(()=>blobs.length===2,'notes export');const out=ppt(blobs[1],'After');await save(out.name,out);
 const ax=await PptxNativeDualAxisXlsx.inspect(out,2),acc=await PptxRevision.preview(out,3),line=await PptxRevision.preview(out,4);
 const result=[ax.series.map(s=>s.values),acc.series[0].values,line.title.text];log(JSON.stringify(result));
 check(JSON.stringify(result)===JSON.stringify([[[6,8,0],[400,950,125]],[83,91,104],'Renewals rose each month in Q3']),'output mismatch');

 // Compare actual package contents. ZIP timestamps and compression are immaterial.
 async function changed(a,b){
  const names=Object.keys(a.files).sort(),differences=[];
  check(JSON.stringify(names)===JSON.stringify(Object.keys(b.files).sort()),'part list changed');
  for(const name of names){
   if(!a.files[name].dir&&await a.file(name).async('base64')!==await b.file(name).async('base64'))differences.push(name);
  }
  return differences;
 }
 const from=await JSZip.loadAsync(await original.arrayBuffer()),to=await JSZip.loadAsync(await out.arrayBuffer());
 const changedParts=await changed(from,to);
 const allowed=['ppt/slides/slide4.xml'];
 for(const id of [1,2]){
  const book='ppt/embeddings/Microsoft_Excel_Worksheet'+id+'.xlsx',part='ppt/charts/chart'+id+'.xml';
  allowed.push(book,part);
  const readBook=async z=>JSZip.loadAsync(await z.file(book).async('uint8array'));
  const oldBook=await readBook(from),newBook=await readBook(to);
  check((await changed(oldBook,newBook)).join()==='xl/worksheets/sheet1.xml','collateral workbook change');
  const xml=z=>z.file(part).async('string');
  const skeleton=text=>text.replace(/<c:val>[\s\S]*?<\/c:val>/g,block=>block.replace(/<c:v>[^<]+<\/c:v>/g,'<c:v/>'));
  check(skeleton(await xml(from))===skeleton(await xml(to)),'chart layout or formulas changed');
 }
 check(JSON.stringify(allowed.sort())===JSON.stringify(changedParts),'unexpected parts '+changedParts);
 const groups=await to.file('ppt/slides/slide6.xml').async('string');
 check((groups.match(/<p:grpSp>/g)||[]).length>=3&&groups.includes('<p:timing>')&&(groups.match(/<c:chart /g)||[]).length===2,'lost grouped charts or timing');
 check(/<p:sld [^>]*show="0"/.test(await to.file('ppt/slides/slide7.xml').async('string')),'hidden control made visible');
 log('PASS 7 slides, two revisions, five changed parts, native chart formulas, nested groups, timing and hidden control');
 }finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=anchor}
}
