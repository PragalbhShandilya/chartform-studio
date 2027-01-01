'use strict';
// Run only with an explicit isolated browser lane. No provider or user browser.
// node tests/presenter-mini-report-shown-benchmark.cjs BASE CANDIDATE [320,1440] [trials] [duration-ms]
const A=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
const [base,candidate,widths='320,1440',trials='3',duration='5000']=process.argv.slice(2);
A(base&&candidate&&Number(trials)>=3&&Number(duration)>=1000,'explicit checked-out source trees and >=3 repetitions required');
const harness=path.join(__dirname,'presenter-mini-report-shown-benchmark-browser.cjs'),out=[],quant=(v,q)=>{const a=v.slice().sort((a,b)=>a-b);return a[Math.min(a.length-1,Math.floor(a.length*q))]};
for(const width of widths.split(',').map(Number)){A([320,1440].includes(width));for(let trial=0;trial<Number(trials);trial++){for(const [side,root]of trial%2?[['candidate',candidate],['base',base]]:[['base',base],['candidate',candidate]]){
 const r=spawnSync(process.execPath,[harness,String(width),root,duration],{cwd:path.resolve(__dirname,'..'),encoding:'utf8',maxBuffer:1024*1024,timeout:180000});
 process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');A.equal(r.status,0,side+' trial '+trial+' failed');
 const line=r.stdout.split('\n').find(l=>l.startsWith('RESULT '));A(line);for(const row of JSON.parse(line.slice(7)))out.push({...row,side,trial})
}}}
const summary=[];for(const width of widths.split(',').map(Number))for(const size of ['small','large'])for(const kind of ['ask','view']){
 const samples=side=>out.filter(r=>r.width===width&&r.size===size&&r.kind===kind&&r.side===side);
 const describe=a=>({frames:quant(a.map(x=>x.frames),.5),graphPerFrame:quant(a.map(x=>x.graphJSON/x.frames),.5),capturePerFrame:quant(a.map(x=>x.canonicalJSON/x.frames),.5),medianMs:quant(a.map(x=>x.medianMs),.5),p95Ms:quant(a.map(x=>x.p95Ms),.5),medianGap:quant(a.map(x=>x.medianGap),.5),p95Gap:quant(a.map(x=>x.p95Gap),.5),slowFrames:quant(a.map(x=>x.slowFrames),.5)});
 const b=describe(samples('base')),c=describe(samples('candidate'));A(b.graphPerFrame>=2.8&&c.graphPerFrame<=1.2&&c.capturePerFrame>=.90&&b.capturePerFrame>=.90,{width,size,kind,b,c});summary.push({width,size,kind,base:b,candidate:c})
}console.log('SUMMARY',JSON.stringify(summary));
