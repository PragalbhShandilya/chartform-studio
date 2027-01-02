// The phone relay only carries four bounded presentation actions and the current control state.
(function(root){'use strict';
const q=id=>document.getElementById(id),dialog=q('deckShow'),panel=q('showPhoneRemotePanel'),open=q('showPhoneRemoteToggle'),create=q('showPhoneRemoteCreate'),end=q('showPhoneRemoteEnd'),copy=q('showPhoneRemoteCopy'),field=q('showPhoneRemoteLink'),status=q('showPhoneRemoteStatus'),badge=q('showPhoneRemoteBadge');
if(!dialog||!panel||!open||!create||!end||!status||!field||!badge)return;
const endpoint=new URL('./api/presenter-remote',location.href),remotePage=new URL('./presenter-remote.html',location.href),validID=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x),validSecret=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),actions=new Set(['next','previous','smart-pointer','chartform-ai']);
let host=null,epoch=0,timer=null,busy=false;
const staticOnly=location.hostname.endsWith('.github.io');
const trusted=e=>e instanceof Event&&e.isTrusted===true&&navigator.userActivation?.isActive===true;
const live=()=>dialog.open&&!dialog.classList.contains('rehearsing')&&document.visibilityState==='visible'&&['#studio','#ai'].includes(location.hash);
function state(){const m=/^(\d+)\s*\/\s*(\d+)$/.exec(q('showCount').textContent.trim());return m?{index:Number(m[1]),count:Number(m[2]),pointer:root.ChartformSmartPointerUI?.active?.()===true,ai:!q('showCommandPanel').hidden}:null}
async function request(body,{keepalive=false}={}){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);try{const response=await fetch(endpoint,{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,keepalive});if(!response.ok)throw Error('Remote unavailable');const result=await response.json();if(!result||typeof result!=='object'||Array.isArray(result))throw Error('Invalid remote result');return result}finally{clearTimeout(timeout)}}
function say(text){status.textContent=text}
function render(){const s=host;create.disabled=staticOnly||busy||!!s;end.disabled=!s&&!busy;copy.disabled=!s||s.connected||Date.now()>=s.inviteExpires;field.hidden=!s||s.connected||Date.now()>=s.inviteExpires;copy.hidden=field.hidden;badge.hidden=!s;badge.textContent=s?.connected?'Phone connected':'Phone remote ready';if(field.hidden)field.value=''}
function stop(message='Phone remote disconnected.'){const old=host;host=null;busy=false;epoch++;if(timer!==null)clearTimeout(timer);timer=null;render();say(message);if(old)request({op:'stop',id:old.id,token:old.token},{keepalive:true}).catch(()=>{});}
function apply(action){
 if(!live())return;
 if(action==='next'||action==='previous'){const b=q(action==='next'?'showForward':'showBack');if(b&&!b.disabled)b.click();return}
 if(action==='chartform-ai'){const b=q('showCommandToggle');if(b&&!b.hidden&&!b.disabled)b.click();return}
 if(action==='smart-pointer')root.ChartformSmartPointerUI?.remoteRequest?.()
}
async function poll(s){
 if(host!==s)return;if(!live()){stop();return}
 const snapshot=state();if(!snapshot){stop();return}
 try{const v=await request({op:'host-poll',id:s.id,token:s.token,state:snapshot});if(host!==s)return;
  if(!live()){stop();return}
  if(typeof v.connected!=='boolean')throw Error('Invalid state');
  if(v.connected!==s.connected){s.connected=v.connected;say(s.connected?'Phone connected. Use the phone to control this presentation.':'Waiting for your phone.')}
  if(!s.connected&&Date.now()>=s.inviteExpires){stop('Link expired. Create another.');return}
  render();
  const c=v.command;if(c&&Number.isSafeInteger(c.seq)&&c.seq>s.seq&&actions.has(c.action)){s.seq=c.seq;apply(c.action)}
  timer=setTimeout(()=>poll(s),850);
 }catch{if(host===s)stop('Connection ended. Create a new remote link.')}
}
async function start(e){
 if(!trusted(e)||!live()||host||busy||staticOnly)return;
 const snapshot=state();if(!snapshot)return;const ticket=++epoch;busy=true;render();say('Creating a one-time link…');
 try{const v=await request({op:'create',state:snapshot});if(!validID(v.id)||!validSecret(v.host)||!validSecret(v.invite)||!Number.isFinite(v.inviteExpires))throw Error('Invalid link');
  if(ticket!==epoch||!live()){request({op:'stop',id:v.id,token:v.host},{keepalive:true}).catch(()=>{});return}
  const s={id:v.id,token:v.host,inviteExpires:v.inviteExpires,seq:0,connected:false};host=s;busy=false;const url=new URL(remotePage);url.hash=v.id+'.'+v.invite;field.value=url.href;say('Open this link on a phone signed into the same Chartform account. Link expires in 2 minutes.');render();poll(s)
 }catch{if(ticket===epoch){busy=false;render();say('Phone remote is available on hosted Chartform only, or the connection is unavailable.')}}}
open.addEventListener('click',e=>{if(!trusted(e)||!live())return;panel.hidden=!panel.hidden;open.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){render();if(staticOnly)say('Phone remote requires the hosted Chartform version. The public static version has no relay.');else (host?end:create).focus({preventScroll:true})}});
create.addEventListener('click',start);end.addEventListener('click',e=>{if(trusted(e))stop()});
copy.addEventListener('click',async e=>{if(!trusted(e)||!host||!field.value||field.hidden)return;try{await navigator.clipboard.writeText(field.value);say('Link copied. Open it on your phone.')}catch{field.focus();field.select();say('Select and copy the link to your phone.')}});
badge.addEventListener('click',e=>{if(trusted(e)&&host)stop()});
function collapse(){panel.hidden=true;open.setAttribute('aria-expanded','false')}
// Close the nested panel before the outer options, without disconnecting.
panel.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.isComposing)return;
 e.preventDefault();e.stopPropagation();collapse();open.focus({preventScroll:true})
});
const options=q('showAudiencePanel');
if(options)new MutationObserver(()=>{if(options.hidden)collapse()}).observe(options,{attributes:true,attributeFilter:['hidden']});
function leave(){stop();collapse()}
dialog.addEventListener('close',()=>{if(!dialog.open)leave()});dialog.addEventListener('cancel',e=>{if(e.target===dialog)leave()});
q('showClose').addEventListener('click',leave,true);root.addEventListener('hashchange',leave);root.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')leave()});
render();
})(globalThis);
