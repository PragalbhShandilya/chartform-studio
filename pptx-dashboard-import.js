// Two verified independent native chart frames -> one rebuilt editable slide.
// No provider, no package rewrite and no destination mutation. The existing
// single-chart importer remains unchanged. The caller owns the isolated UI.
(function(root){
 'use strict';
 const common=typeof module!=='undefined'&&module.exports;
 const revision=common?require('./pptx-revise.js'):root.PptxRevision;
 const privateReviews=new WeakMap(),max=25*1024*1024;
 const fail=reason=>{throw Error(reason)},freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v)}return v};
 const safeLabel=(v,max=160)=>typeof v==='string'&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\p{Zl}\p{Zp}]/u.test(v)&&!/[{}]{2}/.test(v);
 const distinct=labels=>new Set(labels.map(v=>v.normalize('NFKC').toLowerCase())).size===labels.length;
 const valid=v=>v===null||revision.validNativeNumber(v)&&!Object.is(v,-0);
 const clone=structuredClone;
 async function capture(file){
  if(!(file instanceof File))fail('Choose a PowerPoint file up to 25 MB');
  const name=file.name,size=file.size;
  if(!/^.+\.pptx$/i.test(name)||!Number.isSafeInteger(size)||size<=0||size>max)fail('Choose a PowerPoint file up to 25 MB');
  const data=await file.arrayBuffer();if(!(data instanceof ArrayBuffer)||data.byteLength!==size||data.byteLength>max||file.name!==name||file.size!==size)fail('PowerPoint file identity or size changed');
  const bytes=new Uint8Array(data).slice(),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(file.name!==name||file.size!==size)fail('PowerPoint file identity changed during review');
  return {file:new File([bytes],name,{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}),sha256};
 }
 function verifyTable(project){
  const {headers,rows}=project;
  if(!['bar','horizontal','line'].includes(project.type)||!safeLabel(project.title,150)||!Array.isArray(headers)||headers.length<2||headers.length>9||!headers.every(h=>safeLabel(h))||!distinct(headers)||!Array.isArray(rows)||!rows.length||rows.length>500||rows.some(r=>!Array.isArray(r)||r.length!==headers.length||!safeLabel(r[0])||!r.slice(1).every(valid))||!distinct(rows.map(r=>r[0])))fail('Each chart needs a readable title, exact distinct category and series labels, and verified numeric or blank data');
  if([project.xTitle,project.yTitle].some(text=>text&&!safeLabel(text)))fail('Chart axis title is not a safe single label');
 }
 const appearance=['decimals','xTitle','yTitle','legend','legendPosition','grid','gridHorizontal','gridVertical','dataLabels','showXAxis','showYAxis','points','color','seriesColors','pointColors','valueMin','valueMax'];
 function table(project){return {headers:clone(project.headers),rows:clone(project.rows),source:'Imported native PowerPoint chart',sourceNote:'',sourceLinks:[],sourceRows:[],link:''};}
 function build(intake){
  if(!intake||!Array.isArray(intake.frames)||intake.frames.length!==2||!safeLabel(intake.heading,150))fail('Both verified chart frames and a simple slide title are required');
  const [a,b]=intake.frames,ag=a.descriptor.geometry,bg=b.descriptor.geometry;
  const sideBySide=ag.x+ag.w<=bg.x||bg.x+bg.w<=ag.x;
  const order=[a,b].sort((u,v)=>sideBySide?u.descriptor.geometry.x-v.descriptor.geometry.x:u.descriptor.geometry.y-v.descriptor.geometry.y);
  order.forEach(f=>verifyTable(f.project));
  const panels=order.map(({descriptor,project,warnings},i)=>({frameId:descriptor.identity.frameId,frameName:descriptor.frameName,chartPart:descriptor.identity.chartPart,workbookPart:descriptor.identity.workbookPart,geometry:clone(descriptor.geometry),title:project.title,type:project.type,headers:clone(project.headers),rows:clone(project.rows),xTitle:project.xTitle,yTitle:project.yTitle,warnings:clone(warnings),dataBinding:i?'Independent panel worksheet':'Slide worksheet (first chart only)'}));
  const bgColor=intake.background,ink=/^#[0-9a-f]{6}$/i.test(bgColor)&&parseInt(bgColor.slice(1),16)<0x808080?'#f5f5f5':'#17212a';
  // Both native panels use their own original dataset. First is the sole
  // host-bound panel, second has an independent local table; no dummy rows,
  // duplicate host table or aggregation across unrelated category grids.
  const blocks=[{id:'dashboard-title',kind:'text',title:'Slide title',body:'{{title}}',x:24,y:16,width:772,height:50,fontSize:27,fontWeight:700,color:ink,transparentBackground:true}];
  const footer=!!intake.sourceNote;
  for(const [{descriptor,project},i] of order.map((f,i)=>[f,i])){
   const options=Object.fromEntries(appearance.filter(key=>Object.hasOwn(project,key)).map(key=>[key,clone(project[key])]));
   Object.assign(options,{fullFrame:true,motion:'none'});
   blocks.push({id:'dashboard-frame-'+descriptor.identity.frameId,kind:'chart',title:project.title,chartType:project.type,series:0,chartSeries:project.headers.slice(1).map((_,i)=>i+1),x:i?416:24,y:74,width:380,height:footer?338:376,color:ink,fill:project.background||bgColor,transparentBackground:false,chartOptions:options,...(i?{localTable:table(project)}:{})});
  }
  if(footer)blocks.push({id:'dashboard-source',kind:'text',title:'Original slide source note',body:intake.sourceNote,x:24,y:420,width:772,height:34,fontSize:12,color:ink,transparentBackground:true});
  const first=order[0].project;
  const project={...table(first),type:first.type,title:intake.heading,subtitle:'',background:bgColor,color:first.color,decimals:first.decimals,motion:'none',source:'Imported native PowerPoint dashboard',sourceNote:'',sourceLinks:[],sourceRows:[],link:'',skipPresentation:false,infographic:{format:'landscape',blocks}};
  return {panels,project};
 }
 async function inspect(file,slideNumber){
  if(!Number.isInteger(slideNumber)||slideNumber<1||slideNumber>30)fail('Choose an existing slide number (1–30)');
  const captured=await capture(file),intake=await revision.verifiedDashboardFrames(captured.file,slideNumber);
  if(intake.sha256!==captured.sha256)fail('Original PowerPoint bytes changed during review');
  const {panels,project}=build(intake);
  const review=freeze({fileName:captured.file.name,sha256:captured.sha256,slideNumber,title:project.title,sourceNote:intake.sourceNote,panels,layout:'Rebuilt side-by-side; original layout, masters and animation are not reproduced.'});
  privateReviews.set(review,{file,project,approved:false});return review;
 }
 function approved(review,ids,whole){
  if(whole!==true||!Array.isArray(ids)||ids.length!==2||Reflect.ownKeys(ids).length!==3)return false;
  return [0,1].every(i=>{const d=Object.getOwnPropertyDescriptor(ids,i);return !!d&&d.enumerable&&Object.hasOwn(d,'value')&&d.value===review.panels[i].frameId;});
 }
 async function confirm(file,review,approvedFrameIds,wholeApproved){
  const entry=privateReviews.get(review);
  if(!entry||entry.approved||entry.file!==file||!approved(review,approvedFrameIds,wholeApproved))fail('Review both exact frames and confirm the whole slide again');
  const captured=await capture(file);
  if(privateReviews.get(review)!==entry||entry.approved||captured.sha256!==review.sha256||captured.file.name!==review.fileName||!approved(review,approvedFrameIds,wholeApproved))fail('Original file or whole-slide approval changed since review');
  entry.approved=true;
  return clone(entry.project);
 }
 const api={inspect,confirm};if(common)module.exports=api;else root.PptxDashboardImport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
