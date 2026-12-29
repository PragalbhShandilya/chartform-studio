'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),Pivot=require('../long-data-pivot.js');
const body='Month,Scenario,Revenue\nJan,Actual,100\nJan,Actual,20\nJan,Plan,110\nFeb,Actual,0\nFeb,Plan,\nMar,Actual,-5';
const source=(text=body,name='quarter.csv')=>new File([text],name,{type:'text/csv'});
const map=(overrides={})=>({categoryIndex:0,categoryHeader:'Month',seriesIndex:1,seriesHeader:'Scenario',metricIndex:2,metricHeader:'Revenue',unit:'USD million',period:'2026 Q1',rowGrain:'One additive sale contribution',additiveRowsConfirmed:true,chartType:'bar',...overrides});
const options=(overrides={})=>({approved:true,current:()=>true,...overrides});
let positives=0,negatives=0;
const held=async(fn,pattern)=>{await assert.rejects(fn,pattern);negatives++};
const run=async(text=body,mapping=map())=>{const file=source(text),catalog=await Pivot.inspect(file),review=await Pivot.preview(file,catalog,mapping);return {file,catalog,mapping,review}};
(async()=>{
 const first=await run(),{file,catalog,mapping,review}=first;assert.equal(catalog.sha256,createHash('sha256').update(body).digest('hex'));assert.equal(catalog.rowCount,6);assert.equal(review.source.sha256,catalog.sha256);assert.deepEqual(review.headers,['Month','Actual','Plan']);assert.deepEqual(review.rows,[['Jan',120,110],['Feb',0,null],['Mar',-5,null]]);
 assert.deepEqual(review.audit.cells.map(({status,records,numeric,blank,zero,value})=>[status,records,numeric,blank,zero,value]),[['observed',2,2,0,0,120],['observed',1,1,0,0,110],['observed',1,1,0,1,0],['all-blank',1,0,1,0,null],['observed',1,1,0,0,-5],['absent',0,0,0,0,null]]);
 assert.deepEqual(review.evidence.map(e=>[e.record,e.rawMetric]),[[2,'100'],[3,'20'],[4,'110'],[5,'0'],[6,''],[7,'-5']]);assert.deepEqual(review.audit.cells[0].recordOrdinals,[2,3]);assert.equal(review.audit.numericRows,5);assert.equal(review.audit.blankRows,1);assert.equal(review.audit.absentCells,1);assert.equal(review.audit.blankCells,1);assert.equal(review.canApply,false);
 assert.ok(Object.isFrozen(review)&&Object.isFrozen(review.evidence[0])&&Object.isFrozen(review.rows[0]));assert.throws(()=>{review.rows[0][1]=999},TypeError);
 const confirmed=await Pivot.confirm(file,catalog,mapping,review,options());assert.deepEqual(confirmed.rows,review.rows);assert.equal(await file.text(),body);assert.equal(confirmed.kind,'confirmedLongCsvPivotDraft');positives++;
 await held(()=>Pivot.confirm(file,catalog,mapping,review,options()),/review/i);
 for(const [csv,expected] of [
  ['Month,Scenario,Revenue\nB,Plan,2\nA,Actual,3\nB,Actual,-2',[['B',2,-2],['A',null,3]]],
  ['Month,Scenario,Revenue\nJan,Actual,0.1\nJan,Actual,0.2\nJan,Plan,0',[['Jan',0.3,0]]],
  ['Month,Scenario,Revenue\nJan,Actual,1e100\nJan,Actual,-1e100\nJan,Actual,0.1\nJan,Plan,2',[['Jan',0.1,2]]],
  ['Month,Scenario,Revenue\nJan,Actual,3\nJan,Actual,\nJan,Plan,0',[['Jan',3,0]]],
  ['\ufeffMonth,Scenario,Revenue\r\n"Jan, Q1",Actual,1\r\n"Jan, Q1",Plan,2',[['Jan, Q1',1,2]]],
  ['Month,Scenario,Revenue\nJan,Actual,\nJan,Plan,2',[['Jan',null,2]]],
  ['Month,Scenario,Revenue\nJan,Actual,1.2e2\nJan,Plan,+0',[['Jan',120,0]]],
 ]){const r=await run(csv);assert.deepEqual(r.review.rows,expected);assert.deepEqual((await Pivot.confirm(r.file,r.catalog,r.mapping,r.review,options())).rows,expected);positives++}
 const perm=await run('Revenue,Month,Scenario\n7,Jan,Actual\n8,Feb,Plan',map({categoryIndex:1,seriesIndex:2,metricIndex:0,chartType:'line'}));assert.deepEqual(perm.review.rows,[['Jan',7,null],['Feb',null,8]]);assert.deepEqual(perm.review.evidence[0],{record:2,locator:'Decoded CSV record ordinal, not physical line',category:'Jan',series:'Actual',rawMetric:'7',value:7,categoryColumn:2,seriesColumn:3,metricColumn:1});positives++;
 for(const [csv,reason] of [
  [body.replace('Mar,Actual','jan,Actual'),/ambiguous category/i],
  [body.replace('Mar,Actual','Ｊａｎ,Actual'),/ambiguous category/i],
  [body.replace('Mar,Actual','Mar,actual'),/ambiguous series/i],
  [body.replace('Mar,Actual','Mar,Ａｃｔｕａｌ'),/ambiguous series/i],
  [body.replace('Jan,Plan,110',',Plan,110'),/label/i],
  [body.replace('Jan,Plan,110','Jan,,110'),/label/i],
  [body.replace('Jan,Plan,110','Jan, Plan,110'),/label/i],
  [body.replace('Jan,Plan,110','Jan,Plan,n/a'),/finite decimal/i],
  [body.replace('Jan,Plan,110','Jan,Plan, 110'),/finite decimal/i],
  [body.replace('Jan,Plan,110','Jan,Plan,0x10'),/finite decimal/i],
  [body.replace('Jan,Plan,110','Jan,Plan,-0e2'),/negative zero/i],
  [body.replace('Jan,Plan,110','Jan,Plan,1e101'),/supported normal range/i],
  [body.replace('Jan,Plan,110','Jan,Plan,1e-309'),/supported normal range/i],
  [body.replace('Jan,Plan,110','Jan,Plan,1.234567890123456'),/significant digits/i],
  [body.replace('Jan,Plan,110','Jan,Plan,=1+1'),/finite decimal/i],
  [body.replaceAll('Plan','Actual'),/2–8 distinct/i],
  [body.replaceAll('Plan','Month'),/collide/i],
  [body.replace('Mar,Actual','Mar,=danger'),/formula-like/i],
  [body.replace('Mar,Actual','Mar,\u200bActual'),/label/i],
  [body.replace('Revenue','month'),/headers/i],
  [body.replace('Revenue','Ｍｏｎｔｈ'),/headers/i],
  [body.replace('Jan,Plan,110','Jan,Plan,110,extra'),/rectangular/i],
  [body.replace('Jan,Plan,110','Jan,"Plan"extra,110'),/closing quote/i],
  [body+'\n\n',/rectangular/i],
  ['Month,Scenario,Revenue\nJan,Actual,\nJan,Plan,',/observed numeric/i],
  ['Month,Scenario,Revenue\nJan,Actual,1e100\nJan,Actual,1e100\nJan,Plan,1',/supported normal range/i],
  ['Month,Scenario,Revenue\nJan,Actual,999999999999999\nJan,Actual,0.1\nJan,Plan,1',/significant digits/i],
  ['Month,Scenario,Revenue\n'+Array.from({length:101},(_,i)=>'C'+i+',Actual,1').join('\n')+'\nC0,Plan,1',/too many category/i],
  ['Month,Scenario,Revenue\n'+Array.from({length:9},(_,i)=>'Jan,S'+i+',1').join('\n'),/too many series/i],
  ['Month,Scenario,Revenue\n'+Array.from({length:501},(_,i)=>'Jan,S'+i%2+',1').join('\n'),/500 data rows/i],
 ])await held(()=>run(csv),reason);
 for(const m of [map({metricIndex:1,metricHeader:'Scenario'}),map({metricIndex:2,metricHeader:'Wrong'}),map({categoryIndex:-0}),map({period:''}),map({unit:' '}),map({rowGrain:''}),map({additiveRowsConfirmed:false}),map({chartType:'pie'}),map({extra:true}),Object.assign(Object.create(null),map()),Object.defineProperty(map(),'unit',{get:()=>{throw Error('getter executed')}})])await held(()=>run(body,m),/declare|distinct/i);
 await held(()=>Pivot.inspect(new File([Uint8Array.of(0xff,0xfe)],'bad.csv')),/UTF-8/);await held(()=>Pivot.inspect(source(body,'bad.xlsx')),/CSV/);await held(()=>Pivot.inspect(new File([new Uint8Array(1048577)],'large.csv')),/1 MiB/);
 const stale=await run();
 await held(()=>Pivot.preview(source(),stale.catalog,stale.mapping),/current exact/i);
 await held(()=>Pivot.preview(stale.file,structuredClone(stale.catalog),stale.mapping),/current exact/i);
 await held(()=>Pivot.confirm(stale.file,stale.catalog,stale.mapping,structuredClone(stale.review),options()),/review/i);
 await held(()=>Pivot.confirm(stale.file,stale.catalog,map(),stale.review,options()),/review/i);
 for(const opt of [options({approved:false}),options({current:()=>false}),options({current:async()=>true}),options({current:()=>Promise.resolve(true)}),options({current:()=>{throw Error('unavailable')}}),options({extra:true})])await held(()=>Pivot.confirm(stale.file,stale.catalog,stale.mapping,stale.review,opt),/review/i);
 await held(()=>Pivot.confirm(stale.file,stale.catalog,stale.mapping,stale.review,options({current:()=>{stale.mapping.period='Changed';return true}})),/changed/i);stale.mapping.period='2026 Q1';
 const mut=options();mut.current=()=>{mut.approved=false;return true};await held(()=>Pivot.confirm(stale.file,stale.catalog,stale.mapping,stale.review,mut),/changed/i);
 const changed=await run();Object.defineProperty(changed.file,'arrayBuffer',{value:async()=>new ArrayBuffer(changed.file.size)});
 await held(()=>Pivot.confirm(changed.file,changed.catalog,changed.mapping,changed.review,options()),/review/i);
 const forged=source();Object.defineProperty(forged,'name',{value:'altered.csv'});await held(()=>Pivot.inspect(forged),/unmodified/i);
 const changedAtCallback=await run();await held(()=>Pivot.confirm(changedAtCallback.file,changedAtCallback.catalog,changedAtCallback.mapping,changedAtCallback.review,options({current:()=>{Object.defineProperty(changedAtCallback.file,'arrayBuffer',{value:async()=>new ArrayBuffer(1)});return true}})),/changed/i);
 const race=await run(),p1=Pivot.confirm(race.file,race.catalog,race.mapping,race.review,options()),p2=Pivot.confirm(race.file,race.catalog,race.mapping,race.review,options()),results=await Promise.allSettled([p1,p2]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.filter(r=>r.status==='rejected').length,1);positives++;negatives++;
 // The actual immutable File read is asynchronous. A changed declaration
 // during that pending operation must still refuse before confirmation.
 const asynchronous=await run(),confirming=Pivot.confirm(asynchronous.file,asynchronous.catalog,asynchronous.mapping,asynchronous.review,options());asynchronous.mapping.unit='Changed';await held(()=>confirming,/changed/i);
 const previewing=await run(),pending=Pivot.preview(previewing.file,previewing.catalog,previewing.mapping);previewing.mapping.period='Changed';await held(()=>pending,/changed/i);
 console.log('PASS long CSV pivot '+positives+' positive / '+negatives+' refusals, exact original bytes/ordinal, zero/blank/absent, cancellation and stale review');
})().catch(e=>{console.error(e);process.exitCode=1});
