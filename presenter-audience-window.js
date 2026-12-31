// Dedicated same-origin audience page. It does not initialize Studio or load any source.
(function(){'use strict';
const stage=document.getElementById('audienceStage'),core=ChartformPresenterAudienceCore,render=ChartformPresenterAudienceRender,peer=window.opener,origin=location.origin,random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
let receiver=null,last=null,timer=null;function blank(){last=null;render.draw(stage,null)}blank();if(!peer||!window.isSecureContext)return;
try{receiver=core.createAudience({origin,peer,child:random(),now:performance.now(),advanced:true,scoped:true,series:true,groupedBar:true,crossWorkbook:true,crossWorkbookCategories:true,linkedTemporary:true,miniReportAsk:true,miniReportView:true})}catch{return}
function paint(){const p=receiver.display();if(p===last)return;last=p;if(p&&!render.draw(stage,p)){receiver.retire();blank()}else if(!p)blank()}
window.addEventListener('message',event=>{const reply=receiver.receive(event,performance.now());if(reply)try{peer.postMessage(reply,origin)}catch{receiver.retire()}paint()});
function retire(){receiver.retire();blank();if(timer!==null)clearInterval(timer);timer=null}
window.addEventListener('pagehide',retire);timer=setInterval(()=>{try{if(peer.closed){retire();return}}catch{retire();return}receiver.tick(performance.now());paint();if(receiver.status()==='retired'){clearInterval(timer);timer=null}},250);
try{peer.postMessage(receiver.hello(),origin)}catch{retire()}
})();
