(function(){'use strict';
const q=id=>document.getElementById(id),status=q('remoteStatus'),slide=q('remoteSlide'),controls=q('remoteControls'),smart=q('remoteSmart'),ai=q('remoteAI'),pair=q('remoteConnect'),disconnect=q('remoteDisconnect'),endpoint=new URL('./api/presenter-remote',location.href);
let id=null,invite=null,token=null,busy=false,connected=false,timer=null,epoch=0;
const actions=['previous','next','smart-pointer','chartform-ai'];
async function request(body){const c=new AbortController(),t=setTimeout(()=>c.abort(),5000);try{const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:c.signal});const data=await response.json();if(!response.ok){const error=Error('Remote request failed');error.status=response.status;throw error}return data}finally{clearTimeout(t)}}
function update(d){if(!Number.isInteger(d.index)||!Number.isInteger(d.count)||d.index<1||d.index>d.count||d.count>1000||typeof d.pointer!=='boolean'||typeof d.ai!=='boolean')throw Error('Invalid state');slide.textContent=d.index+' / '+d.count;smart.setAttribute('aria-pressed',String(d.pointer));ai.setAttribute('aria-pressed',String(d.ai));
 // The slide number cannot tell us whether an animation step remains.
 // The presenting device guards both ends using the actual build position.
 q('remotePrevious').disabled=busy;q('remoteNext').disabled=busy;smart.disabled=busy;ai.disabled=busy}
function stop(text='Remote disconnected. Create a new link on the presenting device.'){epoch++;connected=false;busy=false;token=null;invite=null;if(timer!==null)clearTimeout(timer);timer=null;controls.hidden=true;pair.hidden=true;disconnect.hidden=true;status.textContent=text}
async function poll(ticket){
 if(ticket!==epoch||!connected||!token)return;
 try{const d=await request({op:'phone-state',id,token});if(ticket!==epoch||!connected)return;update(d);timer=setTimeout(()=>poll(ticket),1300)}
 catch{if(ticket===epoch)stop('Connection ended. Create a new link on the presenting device.')}
}
pair.addEventListener('click',async e=>{
 if(!e.isTrusted||busy||!id||!invite)return;busy=true;pair.disabled=true;status.textContent='Connecting…';const ticket=++epoch;
 try{const d=await request({op:'pair',id,token:invite});if(ticket!==epoch)return;if(!/^[a-f0-9]{64}$/.test(d.phone))throw Error('Invalid pairing');
  token=d.phone;invite=null;connected=true;busy=false;pair.hidden=true;controls.hidden=false;disconnect.hidden=false;status.textContent='Connected';update(d);poll(ticket)
 }catch(e){if(ticket===epoch){if(e.status===404||e.status===401)stop('This link is expired, already used, or belongs to another account.');else{busy=false;pair.disabled=false;status.textContent='Could not connect. Check your Chartform sign-in and try again.'}}}
});
controls.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]');if(!e.isTrusted||!b||b.disabled||!connected||!token||busy||!actions.includes(b.dataset.action))return;
 busy=true;for(const btn of controls.querySelectorAll('button'))btn.disabled=true;
 // Retire the previous poll, including a late error from an older request.
 clearTimeout(timer);const ticket=++epoch;
 try{await request({op:'command',id,token,action:b.dataset.action});if(ticket!==epoch)return;status.textContent=b.dataset.action==='smart-pointer'&&smart.getAttribute('aria-pressed')==='false'?'Requested. Start the microphone on the presenting device if needed.':'Command sent';}
 catch(error){if(ticket===epoch){if(error.status===404){stop('Connection ended. Create a new link.');return}status.textContent=error.status===409?'Wait for the previous command.':'Command not confirmed. Check the connection.';}}
 finally{if(ticket===epoch){busy=false;try{const d=await request({op:'phone-state',id,token});if(ticket===epoch){update(d);timer=setTimeout(()=>poll(ticket),1300)}}catch{if(ticket===epoch)stop('Connection ended. Create a new link.')}}}
});
disconnect.addEventListener('click',e=>{if(!e.isTrusted)return;const old=token,oldID=id;stop();if(old)request({op:'phone-stop',id:oldID,token:old}).catch(()=>{})});
function loadInvite(){
 const parts=location.hash.slice(1).match(/^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.([a-f0-9]{64})$/);
 if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 const old=token,oldID=id;stop('Open a fresh phone remote link from Chartform Presenter.');
 if(old)request({op:'phone-stop',id:oldID,token:old}).catch(()=>{});
 if(!parts)return;id=parts[1];invite=parts[2];status.textContent='Pair with your presentation. Sign into the same Chartform account.';pair.disabled=false;pair.hidden=false
}
window.addEventListener('hashchange',loadInvite);loadInvite();
})();
