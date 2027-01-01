'use strict';
// Exact source-level guard-chain check and executable isolated shown/pending
// branch count; actual mounted tests separately exercise the real private API.
const A=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8'),span=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
for(const [mode,scopeName,shownName]of [['ask','graphValid','shown'],['view','visualCurrent','installed']]){
 const ui=read('presenter-mini-report-'+mode+'-ui.js'),pure=read('presenter-mini-report-'+mode+'.js');
 A.match(span(ui,'function owner()','\nfunction '),new RegExp('!'+scopeName+'\\(t\\)'));
 A.match(span(pure,'function isCurrent(p)','\n return '),/guard\(result\.o,result\.n,result\.a\)/);
 A.match(span(pure,'function createSession(readOwner)','\n async function preview'),/current\(o,snapshot\(readOwner\)\)/);
 A.match(span(ui,'function audienceDisplay()','\nfunction sync()'),/shownCurrent\(p\)/);
 A.match(span(ui,'function shownCurrent(','\nfunction audienceDisplay'),/api\?\.isCurrent\(p\)===true/);
 const shownFn=span(ui,'function shownCurrent(','\nfunction audienceDisplay'),syncFn=span(ui,'function sync()','\nfunction submit');
 if(mode==='ask')A.match(syncFn,/shown\?!shownCurrent\(shown,true\):!graphValid\(scope\)/);else A.match(syncFn,/installed\?!shownCurrent\(installed\.proof,true\):!visualCurrent\(scope\)/);
 const make=new Function('kind',shownFn+'\n'+syncFn+'\n'+`
 let proof={},scope={displayed:true},shown=kind==='ask'?proof:null,view={},installed=kind==='view'?{proof,scope,view,viewSignature:JSON.stringify({})}:null,audienceWitness={},card={isConnected:true,parentNode:{},hidden:false,outerHTML:'a'},cardMark='a',deckStage={parentNode:card.parentNode},box={},panel={hidden:true},draft=null,approved=false,approve={checked:false},showCommandSession={miniReportAskOnly:true},count=0,valid=true,domValid=true,retired=false,api={isCurrent(p){return p===proof&&(kind==='ask'?graphValid(scope):visualCurrent(scope))}},cardObserver={takeRecords:()=>domValid?[]:[{}]};
 function graphValid(){count++;return valid}function visualCurrent(){count++;return valid&&domValid}function showViewProject(){return view}function update(){}function tell(){}function retire(){retired=true;scope=shown=null}function discard(){retired=true;scope=installed=null}function reset(){discard()}function intact(){return true}function previewIntact(){return true}
 return {proof,sync,shownCurrent,stats:()=>({count,retired}),invalidate:()=>valid=false,domInvalidate:()=>domValid=false,pending(){shown=installed=null},setDraft(){draft={}}};`);
 let x=make(mode);x.sync();A.deepEqual(x.stats(),{count:1,retired:false},mode+' shown RAF single owner check');A(x.shownCurrent(x.proof));A.equal(x.stats().count,3,mode+' audience eager and private guard unchanged');
 x=make(mode);x.invalidate();x.sync();A(x.stats().retired,mode+' graph stale');
 x=make(mode);x.domInvalidate();x.sync();A(x.stats().retired,mode+' DOM stale');
 x=make(mode);x.pending();x.setDraft();x.sync();A.deepEqual(x.stats(),{count:1,retired:false},mode+' pending original validation');
 x=make(mode);x.pending();x.invalidate();x.sync();A(x.stats().retired,mode+' pending graph stale');
 console.log('PASS exact shown-frame private owner delegation',mode);
}
