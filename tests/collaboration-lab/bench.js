addEventListener('load',()=>{
 const i=Number(location.port)-49851,origin='http://127.0.0.1:49851';
 const mode=new URL(location.href).searchParams.get('case'),info=mode==='info';
 if(location.hostname!=='127.0.0.1'||!mode||parent===window)return;
 const log=msg=>parent.postMessage({msg:i+' '+msg},origin);
 const c=document.getElementById('chart');
 const all=s=>[...c.querySelectorAll(s)];
 const items=()=>all(info?'svg > .info-block:not(.peer-geometry)':'[data-overlay]');
 const sig=()=>items().slice(0,2).map(el=>{let r=el.getBoundingClientRect(),p=c.getBoundingClientRect();return [r.left-p.left,r.top-p.top,r.width,r.height].map(Math.round).join(',')}).join(' / ');
 const err=e=>log(String(e.message||e.reason));addEventListener('error',err);addEventListener('unhandledrejection',err);
 if(i===0){
  const base=structuredClone(initial);base.xTitle='Months';base.yTitle='Revenue';
  if(info)base.infographic=InfographicStudio.resultLayout('report',base);
  else {base.infographic=null;base.overlays=['rectangle','ellipse'].map((type,k)=>({type,x:20+42*k,y:30+14*k,width:15,height:12,color:'#9378ee',angle:0}))}
  applyState(base);
  $('shareProject').click();$('shareAction').click();
 }else $('shareAction').click();
 let notified=false;
 const timer=setInterval(()=>{
  const id=new URL(location.href).searchParams.get('room');
  if(!i&&id&&!notified){notified=true;parent.postMessage({room:id},origin);$('shareClose').click()}
  if($('shareProject').innerText.includes('6')){clearInterval(timer);log('Ready '+sig())}
 },250);
 // This local fixture synthesises two synchronised pointer streams. Browser
 // pointer capture only accepts real hardware IDs, so route events directly.
 onmessage=e=>{
  if(e.source!==parent||e.origin!==origin||!e.data.start)return;
  const {start,reverse,task}=e.data;
  // Use the public controls so failures in menu wiring also fail the test.
  if(task==='Layer test'||task==='Panel test'){
   const panel=task==='Panel test';
   const id=panel?state.infographic.blocks.find(b=>b.kind==='chart')?.id:slideLayers().find(r=>!info||r.item.kind==='text')?.item.id;
   if(!i)setTimeout(()=>{
    if(panel){
     all('.info-block').find(el=>el.dataset.infoId===id).dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));
     if(!editingInfoChart)throw Error('No panel');
     update({subtitle:'Inside panel',xTitle:'Reporting period'});
     finishInfoChartEdit();
    }else{
     $('layersButton').click();paintLayerList();
     document.querySelectorAll('#layerMenu .layer-list button')[slideLayers().reverse().findIndex(r=>r.item.id===id)].click();
     document.querySelector('#layerMenu [data-order=back]').click();
     if(slideLayers()[0].item.id!==id)throw Error('Back order');
     document.querySelector('#layerMenu [data-order=front]').click();
     $('layerMenu').hidePopover();
     c.querySelector('.turn-grip').click();
    }
   },start-Date.now());
   setTimeout(()=>{
    const item=slideLayers().find(r=>r.item.id===id)?.item;
    const pass=panel?item?.chartOptions?.subtitle==='Inside panel'&&c.textContent.includes('Inside panel'):slideLayers().at(-1).item.id===id&&Math.abs(item?.rotation||item?.angle)===90;
    log('Done '+(pass?'PASS':'CHECK')+' '+task+' '+id+' '+(item?.rotation||item?.angle||item?.chartOptions?.subtitle));
   },start-Date.now()+2600);
   return;
  }
  if(task==='3 AI + 3 manual'){
   // All six writers start from the same revision. Manual writers edit
   // other properties of the same objects before assistant playback ends.
   const seen=new Set();let peak=0;
   const interval=setInterval(()=>{
    const labels=all('.peer-playback span');
    peak=Math.max(peak,labels.length);
    for(const el of labels)seen.add(el.textContent.split(' · ')[0]);
   },45);
   const later=(ms,fn)=>setTimeout(fn,Math.max(0,start-Date.now()+ms));
   if(i<3)later(0,()=>{
    if(info&&i<2)selectInfoBlock(state.infographic.blocks[i].id);
    const prompts=info?['Make selected block blue','Make selected block orange']:['Make the rectangle blue','Make the circle orange'];
    $('prompt').value=prompts[i]||'Set title to Six editors';
    $('promptForm').requestSubmit();
   });
   else later(360,()=>{
    if(i===5){
     $('subtitle').value='Manual subtitle';
     $('subtitle').dispatchEvent(new Event('input',{bubbles:true}));
    }else if(info){
     selectInfoBlock(state.infographic.blocks[i-3].id);
     $('infoFontSize').value=i===3?32:21;
     $('infoFontSize').dispatchEvent(new Event('input',{bubbles:true}));
    }else updateChartOverlay(i-3,i===3?{x:34}:{width:26});
   });
   later(5800,()=>{
    clearInterval(interval);
    const [a,b]=info?state.infographic.blocks:state.overlays;
    const values=[state.title,state.subtitle,a.color,b.color,info?a.fontSize:a.x,info?b.fontSize:b.width];
    const pass=values.join('|')===['Six editors','Manual subtitle','#0000ff','#ffa500',info?32:34,info?21:26].join('|')&&$('shareProject').innerText.includes('6');
    log('Done '+(pass?'PASS':'CHECK')+' · peak '+peak+' · '+seen.size+' streams · '+values.join(' / '));
   });
   return;
  }
  if(task==='Text resize'){
   // Narrow the frame while sampling actual SVG letter sizes and line breaks.
   const phrase='Monthly sales across regions';
   if(!i)setTimeout(()=>{
    if(info)changeInfoBlock(state.infographic.blocks[0].id,{body:phrase,fontSize:24,autoSize:true,autoRotate:false,width:520,height:100,rotation:0});
    else update({overlays:[...state.overlays,{type:'text',x:10,y:32,width:63,height:20,color:'#ffbf70',fontSize:24,autoRotate:false,autoSize:true,text:phrase}]});
   },start-Date.now());
   const sizes=new Set(),lines=new Set();
   const group=()=>info?items()[0]:items().at(-1);
   if(!i)setTimeout(()=>{
    if(info)selectInfoBlock(state.infographic.blocks[0].id);else selectChartOverlay(state.overlays.length-1);
    const g=group(),handle=g.querySelector(info?'[data-info-resize]':'.overlay-handle'),target=info?c:g;
    target.setPointerCapture=()=>{};target.hasPointerCapture=()=>true;target.releasePointerCapture=()=>{};
    const r=handle.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const send=(el,type,f)=>el.dispatchEvent(new PointerEvent(type,{clientX:x-210*f,clientY:y+95*f,button:0,buttons:type==='pointerup'?0:1,pointerId:49,isPrimary:true,bubbles:true,cancelable:true,pointerType:'mouse'}));
    send(handle,'pointerdown',0);
    const t=performance.now();
    function step(){const f=Math.min(1,(performance.now()-t)/1500);send(target,'pointermove',f);if(f<1)requestAnimationFrame(step);else send(target,'pointerup',1)}
    requestAnimationFrame(step);
   },start-Date.now()+1350);
   const sample=setInterval(()=>{
    const ink=c.querySelector('.peer-geometry [data-auto-text]')||group()?.querySelector('[data-auto-text]');
    const text=ink?.querySelectorAll('text');
    if(text?.length&&ink.textContent.startsWith('Monthly')){sizes.add(getComputedStyle(text[0]).fontSize);lines.add(text.length)}
   },60);
   setTimeout(()=>{clearInterval(sample);log('Done '+(sizes.size===1&&sizes.has('24px')&&lines.size>1?'PASS':'CHECK')+' '+[...sizes]+' lines '+[...lines])},start-Date.now()+4300);
   return;
  }
  if(task==='Auto text'){
   // Change the same value three times in a fixed, narrow column.
   // Measure the actual rendered ink on each client after synchronisation.
   const result=[];
   for(const [j,word] of ['Q1','Annual revenue','Q2'].entries()){
    if(!i)setTimeout(()=>{
     if(info){
      const id=state.infographic.blocks[0].id;
      const changes=j?{body:word}:{body:word,x:36,y:34,width:46,height:260,fontSize:24,autoRotate:true,autoSize:true};
      changeInfoBlock(id,changes);
     }else{
      const t={type:'text',x:44,y:30,width:5.6,height:54,color:'#ffbf70',fontSize:24,autoRotate:true,autoSize:true,text:word};
      if(!j)update({overlays:[...state.overlays,t]});
      else updateChartOverlay(state.overlays.length-1,{text:word});
     }
    },start-Date.now()+j*1550);
    setTimeout(()=>{
     const g=c.querySelector('[data-auto-text]'),r=g?.getBoundingClientRect();
     result.push(g?g.textContent+' '+Math.round(r.width)+'×'+Math.round(r.height)+' '+(g.hasAttribute('transform')?'vertical':'horizontal'):'missing');
     if(j===2)log('Done '+result.join(' → '));
    },start-Date.now()+j*1550+1250);
   }
   return;
  }

  if(['Two conflicts','Keep mix','Transform','Same property','Different properties','Keep mine','Keep shared'].includes(task)){
   const block=()=>info?state.infographic.blocks[0]:state.overlays[0];
   const double=task==='Two conflicts',same=task==='Same property'||double;
   setTimeout(()=>{
    if(task.startsWith('Keep')){
     if($('shareProject').innerText.includes('Resolve')){
      if(!$('shareDialog').open)$('shareProject').click();
      if(task==='Keep mix')document.querySelector('#shareDialog [data-choice=mine]')?.click();
      if(task==='Keep mine')for(const b of document.querySelectorAll('#shareDialog [data-choice=mine]'))b.click();
      if(!$('combineShared').hidden)$('combineShared').click();
     }
     return;
    }
    if(i===0){
     if(info)selectInfoBlock(block().id);else selectChartOverlay(0);
     $('prompt').value=info?'Set selected block text to Sales outlook':'Make the rectangle blue';
     if(double)$('prompt').value+=info?'; make selected block blue':'; move selected overlay right 82';
     if(task==='Transform')$('prompt').value=info?'Move selected block down 12; resize selected block to 600 x 66; rotate selected block 3; set selected block font size to 26':'Move selected overlay right 82; resize selected overlay to 164 x 82; rotate selected overlay 20';
     $('promptForm').requestSubmit();
    }
    if(i===1)setTimeout(()=>{
     if(task==='Transform'&&!info){updateChartOverlay(0,{color:'#00bb99'});return}
     if(double){if(info)changeInfoBlock(block().id,{color:'#00bb99'});else updateChartOverlay(0,{x:41})}
     if(info){selectInfoBlock(block().id);const el=$(same?'infoBody':'infoColor');el.value=same?'Market review':'#00bb99';el.dispatchEvent(new Event('input',{bubbles:true}))}
     else if(same){selectChartOverlay(0);$('overlayColor').value='#ee2233';$('overlayColor').dispatchEvent(new Event('change',{bubbles:true}))}
     else updateChartOverlay(0,{x:41,width:23});
    },290);
    if(i===2)setTimeout(()=>update({yTitle:'Quarterly totals'}),460);
   },start-Date.now());
   setTimeout(()=>{
    if($('shareProject').innerText.includes('Resolve')&&!$('shareDialog').open)$('shareProject').click();
    const o=block();
    log('Done '+[o.body||o.type,o.color,o.x,o.width,o.y,o.rotation||o.angle,o.fontSize,state.yTitle,$('shareProject').innerText,$('shareDialog').open?$('shareDialog').innerText.slice(-225):'',i?'':$('chatLog').innerText.slice(-80)].join(' / '));
   },start-Date.now()+3750);
   return;
  }
  const axes=task==='Axes',shape=task==='Shapes';
  const inspect=()=>JSON.stringify([state.title,state.subtitle,state.elementPositions,state.overlays.map(o=>o.type),state.infographic?.blocks.slice(0,2).map(b=>b.body),state.infographic?.blocks.length,$('shareProject').innerText]);
  if(task&&!axes&&!shape){
   let typed=false;const seen=new Set(),sampling=setInterval(()=>{typed||=all('.peer-cursor.is-typing output').some(el=>el.textContent);seen.add(inspect());for(const el of all('.peer-playback span,.studio-skip'))seen.add('step '+el.textContent)},75);
   setTimeout(()=>{
    if(i>=2)return;
    if(task==='AI'||task==='AI manual'&&!i){$('prompt').value=i?'Set subtitle to Forecast; add a rectangle':'Set title to Sales; add an arrow';$('promptForm').requestSubmit();return}
    if(task==='Undo A'&&!i||task==='Undo B'&&i){undo();return}
    if(task==='Redo'){redo();return}
    if(!['AI manual','Typing','Conflict'].includes(task))return;
    const k=task==='Conflict'?0:i;
    const word=i?'August report':'April report';
    if(info)selectInfoBlock(state.infographic.blocks[k].id);
    let j=0;
    const timer=setInterval(()=>{
     const field=$(info?'infoBody':k?'subtitle':'title');
     field.value=word.slice(0,++j);field.dispatchEvent(new Event('input',{bubbles:true}));
     if(j===word.length){clearInterval(timer);field.dispatchEvent(new Event('change',{bubbles:true}))}
    },105);
   },start-Date.now());
   setTimeout(()=>{clearInterval(sampling);log('Done '+seen.size+' frames '+(task==='Typing'?'typing='+typed+' ':'')+inspect()+' '+[...seen].filter(s=>s.startsWith('step')).join(' ')+(task.startsWith('AI')?$('chatLog').innerText.slice(-140):''))},start-Date.now()+(task.startsWith('AI')?6300:3900));
   return;
  }
  const resize=reverse?i===0:i===1, duration=i===0?2650:3300;
  const tail=[],frames=[],gaps=[],history=[[],[]];let last,down=false,done=false,target,handle,startPoint;
  const send=(type,x,y)=>{(type==='pointerdown'?handle:target).dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,button:0,buttons:type==='pointerup'?0:1,pointerId:41,isPrimary:true,bubbles:true,cancelable:true,pointerType:'mouse'}))};
  function tick(){
   const t=Date.now()-start;
   if(t<0){requestAnimationFrame(tick);return}
   if(i<2&&!done){
    if(!down){
     if(!info&&!axes&&!shape)selectChartOverlay(i);const g=axes?all("[data-axis-title]")[i]:items()[i];g.focus=()=>{};
     handle=info?g.querySelector(resize?'[data-info-resize]':'g[data-info-drag]'):resize?g.querySelector('[data-handle=se]'):g;
     if(axes)handle=g;target=info?c:g;if(shape){setOverlayPlacement(i?'oval':'rectangle');target=handle=c}
     target.setPointerCapture=()=>{};target.hasPointerCapture=()=>true;target.releasePointerCapture=()=>{};
     let r=handle.getBoundingClientRect();startPoint=[r.x+r.width/2,r.y+r.height/2];if(!r.width){r=g.getBoundingClientRect();startPoint=[r.right,r.bottom]}
     if(shape)startPoint[0]+=i?50:-150;send('pointerdown',...startPoint);down=true;
    }
    const f=Math.min(1,t/duration),x=startPoint[0]+(info?(resize?-100:10):110)*f,y=startPoint[1]+(resize?50:82)*f;
    send('pointermove',x,y);
    if(f===1){send('pointerup',x,y);done=true}
   }
   if(t>2870&&t<3270&&i!==1)tail.push(all('.peer-geometry').length);if(t>=350&&t<=2550){
    if(last)gaps.push(t-last);last=t;
    const cursors=all('.peer-cursor'),ghosts=all('.peer-geometry');
    frames.push([cursors.length,ghosts.length]);
    for(let k=0;k<2;k++){
     const node=cursors.find(n=>n.innerText.includes(k?'Sam':'Alex'));
     if(node){const r=node.getBoundingClientRect();history[k].push([t,r.left,r.top])}
    }
   }
   if(t<5100){requestAnimationFrame(tick);return}
   const pct=v=>Math.round(100*v/frames.length);
   const stats=history.map(arr=>{if(!arr.length)return '-';let stalls=0,jump=0,changes=0,at=arr[0][0];for(let j=1;j<arr.length;j++){let [t,x,y]=arr[j],p=arr[j-1],diff=Math.hypot(x-p[1],y-p[2]);if(diff>.04){jump=Math.max(jump,diff);changes++;stalls=Math.max(stalls,t-at);at=t}}return changes+' moves, max gap '+stalls+'ms, max jump '+jump.toFixed(1)+'px'});
   const n=i>=2?2:1;
   log(Math.round(frames.length/2.2)+' fps, remaining preview '+tail.filter(Boolean).length+'/'+tail.length+', pointers '+pct(frames.filter(v=>v[0]>=n).length)+'%, ghosts '+pct(frames.filter(v=>v[1]>=n).length)+'%, '+stats.join(' | ')+' / '+$('shareProject').innerText+' '+(task?inspect():sig()));
  }requestAnimationFrame(tick);
 };
});
