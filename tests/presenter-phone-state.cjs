// Simulate a one-slide show with builds, and a slow previous poll.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const nodes={},actions=[],pending=[];
function element(id){
 return nodes[id]??={id,addEventListener(k,fn){this[k]=fn},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
 querySelectorAll:()=>[element('remoteNext'),element('remotePrevious')]}
}
const state={index:1,count:1,pointer:false,ai:false};
const response=data=>({ok:true,json:async()=>data});
vm.runInNewContext(fs.readFileSync('presenter-remote-phone.js','utf8'),{
 document:{getElementById:element},location:{href:'https://example.test/',hash:'#aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.'+'b'.repeat(64)},history:{replaceState(){}},window:{addEventListener(){}},
 URL,AbortController,clearTimeout,setTimeout:()=>1,
 fetch:async(_,req)=>{
  const b=JSON.parse(req.body);
  if(b.op==='pair')return response({...state,phone:'c'.repeat(64)});
  if(b.op==='command'){actions.push(b.action);return response({})}
  if(!pending.length)return new Promise(resolve=>pending.push(resolve));
  return response({...state,pointer:true})
 }
});
(async()=>{
 await element('remoteConnect').click({isTrusted:true});
 for(const action of ['next','previous']){
  const button=element(action==='next'?'remoteNext':'remotePrevious');
  assert.equal(button.disabled,false);button.dataset={action};
  await element('remoteControls').click({isTrusted:true,target:{closest:()=>button}});
 }
 assert.deepEqual(actions,['next','previous']);
 pending[0](response(state));await new Promise(setImmediate);
 assert.equal(element('remoteSmart')['aria-pressed'],'true');
 assert.equal(element('remoteSlide').textContent,'1 / 1');
 console.log('PASS single-slide animation controls and late poll isolation');
})().catch(e=>{console.error(e);process.exitCode=1});
