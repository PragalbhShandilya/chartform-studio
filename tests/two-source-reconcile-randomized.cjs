'use strict';
const {inspect}=require('../two-source-reconcile.js');
let seed=4321;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32};
const val=()=>{let r=rand();if(r<.2)return null;if(r<.4)return 0;const m=(1+Math.floor(rand()*999999))*10**(-300+Math.floor(rand()*390));return(rand()<.5?-1:1)*m};
const spec={leftId:'l',rightId:'r',leftKey:'Key',rightKey:'Key',leftMetric:'Metric',rightMetric:'Metric',leftKeyDefinition:'ID',rightKeyDefinition:'ID',leftMeasureDefinition:'Metric',rightMeasureDefinition:'Metric',leftUnit:'Unit',rightUnit:'Unit',leftPeriod:'P',rightPeriod:'P',confirmed:true,missing:'distinct',equality:'exact-canonical',order:'left-then-right-only'};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a};
for(let i=0;i<100;i++){
 const keys=Array.from({length:20},(_,j)=>'K'+j),l=shuffle(keys.filter(()=>rand()>.25)).map(k=>[k,val()]),r=shuffle(keys.filter(()=>rand()>.25)).map(k=>[k,val()]);
 const a={id:'l',name:'Left',columns:['Key','Metric'],rows:l,rowCount:l.length,complete:true},b={id:'r',name:'Right',columns:['Key','Metric'],rows:r,rowCount:r.length,complete:true},x=inspect(a,b,spec);
 const rows=t=>t.map(([k,v])=>[k,v===null?null:String(v)]);
 console.log(JSON.stringify({left:rows(l),right:rows(r),result:x}));
}
