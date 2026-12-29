// Run at /?revise=pptx#studio against tests/native-meeting-host.mjs --loopback.
// The browser uses a synthetic deck and the actual revision dialog. Block
// external network and pass only the mock Worker the typed synthetic notes.
async function nativeMeetingTest(log=console.log,{capabilityExpected=true}={}){
 if(location.origin!=='http://127.0.0.1:19684')throw Error('Requires the loopback Worker fixture');
 const d=document.querySelector('#pptxRevision'),el=s=>d.querySelector(s),q=s=>el('[data-am-'+s+']');
 const check=(yes,why)=>{if(!yes)throw Error(why)};
 const until=async(fn,why)=>{
  for(const start=Date.now();Date.now()-start<6000;){if(fn())return;await new Promise(r=>setTimeout(r,25))}
  throw Error(why+' · '+el('[role=status]').textContent+' · '+q('status').textContent);
 };
 log('Loading synthetic PowerPoint generator');
 await new Promise((ok,fail)=>{const s=document.createElement('script');s.src=document.querySelector('[data-pptx-src]').dataset.pptxSrc;s.onload=ok;s.onerror=fail;document.head.append(s)});
 const g=new PptxGenJS();g.layout='LAYOUT_WIDE';
 const slide=g.addSlide();
 slide.addText('Unrelated private title',{x:1,y:.3,w:9,h:.5,fontSize:22});
 const labels=['January','February','March'];
 slide.addChart('bar',[{name:'Revenue',labels,values:[5,8,0]},{name:'Confidential',labels,values:[93,94,95]}],{x:.4,y:1,w:12,h:5,barDir:'col',barGrouping:'clustered',valAxisMinVal:0,valAxisMaxVal:100});
 const other=g.addSlide();other.addText('Second slide',{x:1,y:.3,w:9,h:.5,fontSize:22});
 other.addChart('bar',[{name:'Other',labels,values:[7,3,5]},{name:'Control',labels,values:[8,4,7]}],{x:.5,y:1,w:10,h:5,barDir:'col'});
 log('Writing synthetic PowerPoint');
 const bytes=await g.write({outputType:'uint8array',compression:true});
 const original=new File([bytes],'unrelated-private-name.pptx');
 const file=el('[data-original-file]'),series=el('[data-series]'),values=el('input[value=values]');
 const event=(node,type)=>node.dispatchEvent(new Event(type,{bubbles:true}));
 function pick(f){const dt=new DataTransfer();dt.items.add(f);file.files=dt.files}
 const upload=async()=>{
  pick(original);event(file,'change');
  await until(()=>!file.disabled&&!!series.options.length,'series not available');
  if(!values.checked)values.click();
  if(capabilityExpected)await until(()=>!q('panel').hidden,'AI panel unavailable');
 };
 const errors=[],record=e=>errors.push(e.message);window.addEventListener('error',record);
 const raw=window.fetch;let sends=0,release,gate=false,downloads=0,signal;
 const readiness=await raw('/api/status');check(readiness.ok&&(await readiness.json()).ready===true,'ordinary AI readiness changed');
 check(readiness.headers.get('X-Chartform-Native-Draft')===(capabilityExpected?'1':null),'wrong capability readiness');
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){downloads++};
 window.fetch=async(url,opts)=>{
  if(url!=='/api/native-meeting-draft')throw Error('Unexpected route');
  sends++;
  const sent=JSON.parse(opts.body);
  check(JSON.stringify(Object.keys(sent.context))==='["seriesLabel","targets","notes"]','unexpected context');
  check(!/Confidential|January|March|unrelated|sha256|\.pptx|before|93|94/.test(opts.body),'leak');
  const res=await raw(url,opts);
  signal=opts.signal;
  if(gate){
   // Return an independently buffered reply even after the UI aborts.
   // An abort-only implementation would accept a stale proposal here.
   gate=false;
   const buffered=new Response(await res.text(),{status:res.status});
   await new Promise(r=>{release=r});return buffered;
  }
  return res;
 };
 try{
  log('Inspecting original');await upload();log('Starting consent '+el('[data-coverage-list]').textContent);check(!el('[data-batch-mode]').disabled,'batch fixture unavailable');
  if(!capabilityExpected){
   await new Promise(r=>setTimeout(r,100));
   check(q('panel').hidden&&!q('panel').open&&!sends&&!downloads&&!errors.length,'disabled native capability became usable');
   check(el('tbody input[data-row-index="1"]').value==='8','ordinary native values editor changed');
   log('PASS default-off: ordinary AI ready, original values editor works, native panel hidden, no send or download');return;
  }
  const line="For February, let's settle on 21.";
  async function prepare(text=line){
   if(!q('panel').open)q('panel').querySelector('summary').click();
   await until(()=>!!q('rows').children.length,'missing target list');
   const b=q('rows').querySelector('input[value="1"]');if(!b.checked)b.click();
   q('notes').value=text;event(q('notes'),'input');
   const before=sends;
   q('prepare').click();await until(()=>!q('consent').hidden,'no consent');
   check(sends===before,'sent before consent');
   const c=JSON.parse(q('context').textContent);
   check(c.notes[0].text===text.split('\n')[0]&&c.targets.length===1&&c.targets[0].label==='February','consent mismatch');
  }
  const send=async text=>{await prepare(text);q('send').click();await until(()=>!q('review').hidden,'no proposal')};
  await prepare();q('cancel').click();check(!sends&&q('consent').hidden,'cancel sent');
  await send(line);check(sends===1,'unexpected sends');
  const first=q('candidates').querySelector('input');
  check(first&&!first.checked&&q('whole').disabled&&q('stage').disabled&&q('candidates').textContent.includes('8 → 21'),'candidate not exact or preapproved');
  first.click();check(q('stage').disabled,'missing whole approval');q('whole').click();first.click();first.click();
  check(!q('whole').checked&&q('stage').disabled,'approval restored after toggle');
  q('whole').click();q('stage').click();
  await until(()=>!q('draft').hidden,'staging failed');
  check(q('draft').textContent==='Revenue · February · 8 → 21','bad draft');
  check(el('tbody input[data-row-index="1"]').value==='8'&&el('[data-download]').disabled&&!downloads,'manual draft or download affected');
  const source=new Uint8Array(await original.arrayBuffer());
  check(source.length===bytes.length&&source.every((v,i)=>v===bytes[i]),'original changed');
  first.click();check(q('draft').hidden&&!q('draft').textContent,'stale draft visible');
  first.click();q('whole').click();q('stage').click();q('whole').click();q('whole').click();
  await until(()=>q('review').hidden,'approval away and back was accepted during verification');
  check(!q('draft').textContent,'late stage after revoked approval');
  log('PASS original file, exact consent, original 8 → draft 21, approvals and unchanged manual editor');
  for(const text of ['Do not set February to 21.','Set February to 21%.','Set February to 21.\nMaybe leave it unchanged','Set February to 21.\nSet February to 21.']){
   await send(text);check(q('holds').textContent&&q('stage').disabled&&q('whole').disabled,'held note could stage');
  }
  log('PASS malicious affirmative responses for negation, percent, ambiguous and conflicting lines');
  await prepare();pick(new File([bytes],'changed.pptx'));q('send').click();
  await until(()=>q('consent').hidden,'detached file consent');check(sends===5,'sent stale file');pick(original);
  async function pending(action){
   await prepare();release=null;gate=true;q('send').click();
   await until(()=>!!release,'no delayed response');
   action();release();await new Promise(r=>setTimeout(r,85));
   check(signal.aborted,'old transport still active');
   check(q('review').hidden&&q('stage').disabled&&!q('draft').textContent,'late response accepted');
  }
  await pending(()=>{q('cancel').click()});
  await pending(()=>{const n=q('notes'),prior=n.value;n.value='Set February to 90';event(n,'input');n.value=prior;event(n,'input')});
  await pending(()=>{const b=q('rows').querySelector('input');b.click();b.click()});
  await pending(()=>{series.selectedIndex=1;event(series,'change');series.selectedIndex=0;event(series,'change')});
  await pending(()=>{q('panel').open=false;q('panel').open=true});
  await pending(()=>{el('input[value=title]').click();check(!values.checked,'title mode unavailable');values.click()});
  await pending(()=>{el('[data-batch-mode]').click();check(el('[data-batch-mode]').checked,'batch unavailable');el('[data-batch-mode]').click()});
  await until(()=>!file.disabled,'batch switch');
  if(el('[data-batch-mode]').checked){el('[data-batch-mode]').click();await until(()=>!file.disabled&&!el('[data-batch-mode]').checked,'batch return')}
  if(!values.checked)values.click();
  await pending(()=>{pick(new File([bytes],'replacement.pptx'));event(file,'change');pick(original);event(file,'change')});
  await until(()=>!file.disabled&&!!series.options.length,'file return');
  if(!values.checked)values.click();
  await pending(()=>{el('[data-close]').click()});
  check(!errors.length,errors.join(' / '));
  check(!d.open&&!downloads,'dialog still open or downloaded');
  log('PASS no send on changed file, cancellation, notes, rows, series, collapse, title and batch away/back and dialog close during response');
 }finally{window.removeEventListener('error',record);window.fetch=raw;HTMLAnchorElement.prototype.click=click}
}
