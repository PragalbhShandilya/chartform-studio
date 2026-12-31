'use strict';
// Fixed sequential suite: no network, installs, browser UI, skips or implicit fallback tests.
const {spawn,spawnSync}=require('node:child_process'),path=require('node:path');
const {resolveBrowser}=require('./helpers/browser-env.cjs');
const root=path.resolve(__dirname,'..'),timeout=240000,grace=3000;
const suites=[
 'helpers/browser-env-test.cjs',
 'presenter-source-registry-browser.cjs',
 'presenter-source-preflight-batch-browser.cjs',
 'presenter-prepared-schema-ui-browser.cjs',
 'presenter-mapped-metric-ui-browser.cjs',
 'presenter-answer-ui-browser.cjs',
 'presenter-comparison-ui-browser.cjs',
 'presenter-period-comparison-ui-browser.cjs',
 'presenter-extrema-ui-browser.cjs',
 'presenter-breakdown-ui-browser.cjs',
 'presenter-literal-series-ui-browser.cjs',
 'presenter-grouped-breakdown-ui-browser.cjs',
 'presenter-grouped-bar-ui-browser.cjs',
 'presenter-local-speech-browser.cjs'
];
let active=null,interrupted=false;
function stopGroup(child,signal){
 if(!child?.pid)return;try{if(process.platform==='win32')child.kill(signal);else process.kill(-child.pid,signal)}catch(e){if(e.code!=='ESRCH')console.error('Unable to retire test process group:',e.code||'unknown')}
}
function cleanup(child){stopGroup(child,'SIGTERM');setTimeout(()=>stopGroup(child,'SIGKILL'),grace)}
process.once('SIGINT',()=>{interrupted=true;cleanup(active);process.exitCode=130});
process.once('SIGTERM',()=>{interrupted=true;cleanup(active);process.exitCode=143});
function run(suite,env){
 return new Promise((ok,no)=>{
  const started=Date.now(),child=spawn(process.execPath,[path.join(__dirname,suite)],{cwd:root,env,stdio:'inherit',detached:process.platform!=='win32'});active=child;
  let timedOut=false,killTimer=null;
  const deadline=setTimeout(()=>{timedOut=true;console.error('TIMEOUT after '+timeout/1000+'s: '+suite);stopGroup(child,'SIGTERM');killTimer=setTimeout(()=>stopGroup(child,'SIGKILL'),grace)},timeout);
  child.once('error',e=>{clearTimeout(deadline);clearTimeout(killTimer);if(active===child)active=null;no(e)});
  child.once('exit',(code,signal)=>{clearTimeout(deadline);if(active===child)active=null;if(timedOut||interrupted||code!==0||signal){stopGroup(child,'SIGTERM');if(killTimer)clearTimeout(killTimer);cleanup(child);no(Error(suite+' '+(timedOut?'timed out':signal?'ended by '+signal:'exited '+code)));return}clearTimeout(killTimer);console.log('PASS '+suite+' ('+((Date.now()-started)/1000).toFixed(1)+'s)');ok()})
 })
}
(async()=>{
 const args=process.argv.slice(2);if(args.length===1&&args[0]==='--list'){console.log(suites.join('\n'));return}if(args.length&&!(args.length===1&&args[0]==='--check-deps'))throw Error('Usage: node tests/run-presenter-portable.cjs [--list|--check-deps]');
 const config=resolveBrowser(),python=spawnSync('python3',['--version'],{encoding:'utf8',timeout:10000});if(python.error||python.status!==0)throw Error('Chartform browser test dependency: python3 must be installed on PATH; no installation attempted.');
 console.log('Browser dependencies resolved: '+config.moduleSource+'; '+config.browserSource+'; '+(python.stdout||python.stderr||'Python 3').trim()+'. No downloads.');
 if(args.length)return;
 const env={...process.env,CHROME_BIN:config.chromeBin};
 for(const suite of suites){if(interrupted)throw Error('Interrupted before '+suite);await run(suite,env)}
 console.log('PASS portable Presenter suite: '+suites.length+'/'+suites.length+' scripts (no skips).');
})().catch(e=>{console.error(e.message||e);if(!process.exitCode)process.exitCode=1});
