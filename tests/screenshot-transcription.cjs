'use strict';
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto'),T=require('../screenshot-transcription');
const png=spawnSync('python3',['-B','-c',`import struct,zlib,sys
w,h=100,50
chunk=lambda n,d:struct.pack('>I',len(d))+n+d+struct.pack('>I',zlib.crc32(n+d))
raw=b''.join(b'\\0'+bytes([20,70,200])*w for _ in range(h));sys.stdout.buffer.write(b'\\x89PNG\\r\\n\\x1a\\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b''))`]).stdout;
const hash=b=>createHash('sha256').update(b).digest('hex'),file=new File([png],'synthetic.png',{type:'image/png'}),current=()=>true,approvalCurrent=()=>true,approve={approved:true,current,approvalCurrent};
const input={image:{sha256:hash(png),epoch:4,width:100,height:50,size:png.length},scope:{slideId:'actual-slide-1',projectRevision:7,requestEpoch:4,target:'ordinary-chart'},chartType:'line',title:'Printed revenue',categoryHeader:'Month',seriesHeaders:['Actual','Plan'],axisUnit:'USD millions',rows:[['Jan','-1.25','0'],['Feb','0.000000','-2.125'],['Mar','0.000001','1000000000000']]};
(async()=>{let pass=0,hold=0;const proof=await T.review(file,input,current);assert.deepEqual(proof.rows,[['Jan',-1.25,0],['Feb',0,-2.125],['Mar',0.000001,1e12]]);assert.equal(proof.canApply,false);assert.equal(proof.verified,false);assert(Object.isFrozen(proof.rows[0]));assert(!JSON.stringify(proof).includes('synthetic.png'));const result=await T.confirm(file,input,proof,approve);assert.deepEqual(result.patch.rows,proof.rows);assert.match(result.patch.source,/not independently verified/);assert(!JSON.stringify(result).includes('synthetic.png'));pass++;
 const held=async(fn)=>{await assert.rejects(fn);hold++};
 await held(()=>T.confirm(file,input,proof,approve));
 const one={...input,chartType:'bar',seriesHeaders:['Actual'],rows:[['Jan','100.00'],['Feb','0'],['Mar','-0.5']]};assert.deepEqual((await T.confirm(file,one,await T.review(file,one,current),approve)).patch.rows,[['Jan',100],['Feb',0],['Mar',-.5]]);pass++;
 for(const v of ['',' ','NaN','Infinity','1e3','+1','-0','-0.00','01','1,000','1.2345678','1000000000001','999999999999.123456','0.0000001','0x10','1/2','=2+3','1.',' .5','1\n','１２','1.0000000']){const t=structuredClone(input);t.rows[0][1]=v;await held(()=>T.review(file,t,current))}
 for(const mutate of [t=>t.rows[1][0]='Jan',t=>t.rows[1][0]='Ｊａｎ',t=>t.rows[1][0]='',t=>t.rows[1].pop(),t=>t.rows[1].push('1'),t=>delete t.rows[1],t=>t.seriesHeaders=['Actual','ＡＣＴＵＡＬ'],t=>t.seriesHeaders=['Month','Plan'],t=>t.chartType='bar',t=>t.chartType='scatter',t=>t.axisUnit='',t=>t.title='bad\u200b title',t=>t.rows=[],t=>t.scope.target='summary',t=>t.scope.requestEpoch++,t=>t.image.size++,t=>t.image.sha256='0'.repeat(64),t=>t.image.width=0,t=>t.rows.push(['Mar','1','2'])]){const t=structuredClone(input);mutate(t);await held(()=>T.review(file,t,current))}
 await held(()=>T.review(new File([Buffer.alloc(png.length)],'same.png'),input,current));
 await held(()=>T.review(file,input,()=>false));
 const copy=await T.review(file,input,current);await held(()=>T.confirm(new File([png],'renamed.png'),input,copy,approve));
 const partial=await T.review(file,input,current);await held(()=>T.confirm(file,input,partial,{approved:false,current,approvalCurrent}));await held(()=>T.confirm(file,input,partial,approve));
 const fabricated=structuredClone(await T.review(file,input,current));await held(()=>T.confirm(file,input,fabricated,approve));
 const changed=await T.review(file,input,current);const order=structuredClone(input);order.rows.reverse();await held(()=>T.confirm(file,order,changed,approve));
 const moved=await T.review(file,input,current);const movedInput=structuredClone(input);movedInput.scope.slideId='slide-2';await held(()=>T.confirm(file,movedInput,moved,approve));
 let active=true;const live=()=>active;const stale=await T.review(file,input,live);active=false;await held(()=>T.confirm(file,input,stale,{approved:true,current:live,approvalCurrent}));
 let check=0;const late=await T.review(file,input,current);await held(()=>T.confirm(file,input,late,{approved:true,current,approvalCurrent:()=>++check<3}));
 const pending=structuredClone(input);let n=0;await held(()=>T.review(file,pending,()=>{if(++n===2)pending.rows[0][1]='4';return true}));
 const racing=await T.review(file,input,current);const [a,b]=await Promise.allSettled([T.confirm(file,input,racing,approve),T.confirm(file,input,racing,approve)]);assert.equal(a.status,'fulfilled');assert.equal(b.status,'rejected');pass++;hold++;
 console.log(JSON.stringify({pass,hold,rawImageSHA256:input.image.sha256}));})().catch(e=>{console.error(e);process.exitCode=1});
