'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{create}=require('../studio-brand-mapping.js'),{chartSeriesColor}=require('../category-layout.js');
const code=fs.readFileSync(require.resolve('../studio-library.js'),'utf8'),ctx={window:{}};
vm.runInNewContext(code.slice(0,code.indexOf('// Keep the personal collection')),ctx);
const B=ctx.window.StudioBrand,M=create(B,chartSeriesColor);
let n=0;const pass=fn=>{fn();n++},no=(fn,label)=>{assert.throws(fn,undefined,label);n++},copy=structuredClone;
const profile={name:'Synthetic comparison',background:'#ffffff',chartFont:'arial',palette:['#224466','#ee8844','#006633','#7766aa','#dd4499','#445566','#ab4545','#889900']};
const origin={projectName:'Private fixture',title:'Do not copy',type:'line',motion:'none',color:'#999999',background:'#000000',chartFont:'georgia',seriesColors:{1:'#888888',7:'#aabbcc'},source:'Original source',sourceRows:[{url:'https://example.invalid/source'}],sourceLinks:[{url:'https://example.invalid/source',title:'Private source'}],yTitle:'USD',overlays:[{id:'note',text:'Private annotation'}],markers:[{index:0,note:'Private note'}],textStyles:{title:{font:'times',color:'#111111'}},pointColors:{},colourRules:[],legendNames:{},hiddenLegends:[]};
const p=(headers,type='line')=>({...copy(origin),type,headers,rows:[['Jan',...headers.slice(1).map((_,i)=>i?null:0)],['Feb',...headers.slice(1).map((_,i)=>i?12:-10)]]});
function request(){return {deckSize:4,profile:copy(profile),targets:[
 {index:0,project:p(['Month','Actual','Plan']),series:[{column:1,header:'Actual',slot:1},{column:2,header:'Plan',slot:2}]},
 {index:1,project:p(['Month','Plan','Actual'],'bar'),series:[{column:1,header:'Plan',slot:2},{column:2,header:'Actual',slot:1}]},
 {index:3,project:p(['Month','Plan'],'horizontal'),series:[{column:1,header:'Plan',slot:2}]}]}}
const approvals=(r,current=()=>true)=>({approved:true,approvedTargets:copy(r.changedIndices),current});
pass(()=>{const q=request(),snapshot=copy(q),r=M.preview(q);assert.equal(r.canApply,false);assert.deepEqual(r.changedIndices,[0,1,3]);
 const colors=r.records.map(record=>record.after.headers.slice(1).map((h,j)=>[h,chartSeriesColor(record.after,j)]));
 assert.deepEqual(colors,[[['Actual','#224466'],['Plan','#ee8844']],[['Plan','#ee8844'],['Actual','#224466']],[['Plan','#ee8844']]]);
 const old=B.plan(q.targets.map(t=>t.project),q.profile,chartSeriesColor);
 assert.equal(chartSeriesColor(old[1].after,0),'#224466');assert.equal(chartSeriesColor(old[2].after,0),'#224466');
 for(const [i,record] of r.records.entries()){
  const before=q.targets[i].project;assert.equal(record.before,before);assert.equal(record.after.seriesColors[7],before.seriesColors[7]);
  for(const key of Object.keys(before).filter(k=>!['color','seriesColors','background','chartFont'].includes(k)))assert.equal(record.after[key],before[key],key);
  assert.ok(record.fields.every(k=>['color','seriesColors','background','chartFont'].includes(k)));
 }
 let checks=0;const draft=M.confirm(q,r,approvals(r,()=>{checks++;return true}));assert.equal(checks,2);
 assert.deepEqual(draft.records.map(d=>d.index),[0,1,3]);assert.deepEqual(q,snapshot);
 assert.equal(draft.records[0].after.rows,q.targets[0].project.rows);
 assert.equal(draft.records[0].after.sourceRows,q.targets[0].project.sourceRows);
 assert.ok(draft.records.every(d=>!Object.hasOwn(d,'series')&&!Object.hasOwn(d.after,'mapping')&&!Object.hasOwn(d.after,'seriesHeader')));
 assert.deepEqual(Object.keys(B.clean(q.profile)).sort(),['background','chartFont','name','palette']);
 no(()=>M.confirm(q,r,approvals(r)),'review one-shot');
});
pass(()=>{const q=request(),r=M.preview(q);q.targets[0].project=r.records[0].after;const fresh=M.preview(q);assert.equal(fresh.records[0].after,null);assert.deepEqual(fresh.changedIndices,[1,3]);assert.deepEqual(M.confirm(q,fresh,approvals(fresh)).records.map(x=>x.index),[1,3]);});
pass(()=>{const q=request();q.profile.palette[1]='#fefefe';const r=M.preview(q);assert.match(r.records[0].warning,/low contrast/);});
pass(()=>{const q=request();const r=M.preview(q);q.targets.forEach((t,i)=>t.project=r.records[i].after);const all=M.preview(q);assert.deepEqual(all.changedIndices,[]);no(()=>M.confirm(q,all,approvals(all)),'no-op cannot stage');});
const invalid=[
 x=>x.deckSize=31,x=>x.targets=[],x=>x.targets.reverse(),x=>x.targets[1].index=0,x=>x.targets[2].index=4,x=>x.profile.rows=['private'],x=>x.profile.palette.pop(),x=>x.profile.name=' bad ',x=>x.profile.chartFont='unknown',
 x=>x.targets[0].series.pop(),x=>x.targets[0].series[0].column=2,x=>x.targets[0].series[0].header='actual',x=>x.targets[0].series[1].slot=1,x=>x.targets[0].series[0].slot=0,x=>x.targets[0].series[0].slot=9,x=>x.targets[0].series[0].slot='1',x=>x.targets[0].series[0].extra=true,x=>x.profile.palette[1]=x.profile.palette[0],
 x=>x.targets[0].project.headers[2]='Actual',x=>x.targets[0].project.headers[2]='actual',x=>x.targets[0].project.headers[2]='Ａｃｔｕａｌ',x=>x.targets[0].project.headers[2]='Plan\u200b',x=>x.targets[0].project.headers[0]='Actual',x=>x.targets[0].project.headers[1]=' ',x=>x.targets[0].project.type='pie',x=>x.targets[0].project.type='combo',x=>x.targets[0].project.motion='build',x=>x.targets[0].project.motion='fade',x=>x.targets[0].project.columnDepth=true,x=>x.targets[0].project.comboSecondaryAxis=true,x=>x.targets[0].project.skipPresentation=true,x=>x.targets[0].project.locked=true,x=>x.targets[0].project.overlays[0].locked=true,x=>x.targets[0].project.pointColors={'0:0':'#ffffff'},x=>x.targets[0].project.colourRules=[{operator:'gt'}],x=>x.targets[0].project.signMarks=true,x=>x.targets[0].project.infographic={blocks:[]},x=>x.targets[0].project.referenceImage='data:image/png;base64,test',x=>x.targets[0].project.transparentBackground=true,x=>x.targets[0].project.legendNames={'series:0':'Alias'},x=>x.targets[0].project.hiddenLegends=['series:0'],x=>x.targets[0].project.detachedLegends={'series:0':true},x=>x.targets[0].project.partEdits={'legend':{}},x=>x.targets[0].project.chartFrame={scale:2},x=>x.targets[0].project.valueMax='10',x=>x.targets[0].project.rows[0].pop(),x=>x.targets[0].project.rows[0][1]=NaN,x=>x.targets[0].project.seriesColors={fake:'#111111'},x=>x.targets[0].project.color='bad'
];
for(const [i,mut] of invalid.entries()){const q=request();mut(q);no(()=>M.preview(q),'invalid '+i);}
for(const mut of [q=>q.deckSize++,q=>q.profile.palette[0]='#111111',q=>q.targets[0].series[0].slot=3,q=>q.targets[0].project.title='Different',q=>q.targets[0].project.rows[0][1]=7,q=>q.targets[0].project.sourceLinks[0].url='https://example.invalid/changed',q=>q.targets[0].project=copy(q.targets[0].project),q=>q.profile=copy(q.profile),q=>q.targets[0].series=copy(q.targets[0].series)]){
 const q=request(),r=M.preview(q);mut(q);no(()=>M.confirm(q,r,approvals(r)),'stale content/identity');
}
for(const mut of [r=>r.records[0].after.color='#333333',r=>r.records[0].after.rows[0][1]=99,r=>r.records[0].fields.push('rows'),r=>r.records[0].series[0].slot=8,r=>r.records[0].after=copy(r.records[0].after),r=>r.changedIndices.reverse()]){
 const q=request(),r=M.preview(q);mut(r);no(()=>M.confirm(q,r,approvals(r)),'forged issued review');
}
pass(()=>{const q=request(),r=M.preview(q);no(()=>M.confirm(q,copy(r),approvals(r)),'unissued clone');no(()=>M.confirm(copy(q),r,approvals(r)),'different request identity');});
for(const targetList of [[],[0],[0,1],[0,1,3,2],[0,1,1],[1,0,3]]){const q=request(),r=M.preview(q);no(()=>M.confirm(q,r,{approved:true,approvedTargets:targetList,current:()=>true}),'incomplete or ambiguous approval');}
for(const at of [1,2])for(const [label,mut] of [
 ['project',(q)=>q.targets[0].project.title='Different'],['profile',q=>q.profile.palette[0]='#111111'],['mapping',q=>q.targets[0].series[0].slot=3],
 ['equal project reference',q=>q.targets[0].project=copy(q.targets[0].project)],['equal profile reference',q=>q.profile=copy(q.profile)],['equal mapping reference',q=>q.targets[0].series=copy(q.targets[0].series)],
 ['review before',(q,r)=>r.records[0].before.rows[0][1]=99],['review after',(q,r)=>r.records[0].after.color='#333333'],['review identity',(q,r)=>r.records[0].after=copy(r.records[0].after)],
 ['approval false',(q,r,o)=>o.approved=false],['approval list',(q,r,o)=>o.approvedTargets.pop()],['approval ref',(q,r,o)=>o.approvedTargets=copy(o.approvedTargets)],['callback',(q,r,o)=>o.current=()=>true]
]){
 const q=request(),r=M.preview(q);let count=0;const opts=approvals(r,()=>{if(++count===at)mut(q,r,opts);return true});
 no(()=>M.confirm(q,r,opts),label+' callback '+at);assert.equal(count,at);
}
for(const check of [()=>false,()=>{throw Error('callback failed')},()=>Promise.resolve(true),()=>1,async()=>true]){const q=request(),r=M.preview(q);no(()=>M.confirm(q,r,approvals(r,check)),'current callback rejected');}
let invoked=0;const getter=request();Object.defineProperty(getter.targets[0].series[0],'header',{enumerable:true,get(){invoked++;return 'Actual'}});no(()=>M.preview(getter),'accessor');assert.equal(invoked,0);
const q=request(),r=M.preview(q),opts=approvals(r);Object.defineProperty(opts,'approved',{enumerable:true,get(){invoked++;return true}});no(()=>M.confirm(q,r,opts),'approval accessor');assert.equal(invoked,0);
console.log(n+' mapped brand exact series, reversed/subset, unchanged data, strict/refusal and stale callback checks PASS');
