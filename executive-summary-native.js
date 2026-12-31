// Never store or reuse derived narrative in the project model. Generic
// render/export paths use the held placeholder. Only current-deck UI owners
// can pass a fresh resolved result for an actual Studio/presenter view.
(function(root){
'use strict';
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const tag='portableExecutiveSummary';
const isSummary=p=>p!=null&&Object.hasOwn(p,tag);
const text=(x,y,t,size,weight=400,color='#dce5f4')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+esc(t)+'</text>';
const held=()=>base('NEEDS REVIEW',text(44,206,'Source binding must be verified against the current deck.',20,500)+text(44,240,'No stored numerical narrative is available.',17),'needs-review');
const preview=()=>base('Open summary to view',text(44,206,'Facts are resolved only in the current native deck view.',20,500)+text(44,240,'No cached numerical preview.',17),'preview-only');
function base(status,body,mode){
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 480" role="img" aria-label="Executive summary: '+status+'" data-native-summary-status="'+mode+'" font-family="system-ui,sans-serif"><style>.summary-print{display:none}@media print{.summary-live{display:none}.summary-print{display:inline}}</style><rect width="820" height="480" fill="#121a29"/>'+text(44,62,'Executive summary',32,700,'#ffffff')+('<g class="summary-live">'+text(44,94,status,16,600,mode==='resolved'?'#8de4c0':'#ffc998')+body+'</g><g class="summary-print">'+text(44,94,'Print unavailable',16,600,'#ffc998')+text(44,206,'Present in Chartform or save the portable project.',20,500)+'</g>')+'</svg>'
}
// Bound exact text to its layout: no clipping, no truncation. If the exact
// labels cannot fit this landscape layout, fail closed instead of paraphrasing.
function wrap(s,width){
 let out=[],line='';
 for(const token of s.split(' ')){
  if(Array.from(token).length>width)return null;
  if(line&&Array.from(line+' '+token).length>width){out.push(line);line=token}else line+=(line?' ':'')+token
 }
 if(line)out.push(line);
 return out
}
function render(result){
 if(result?.status!=='resolved'||!Array.isArray(result.sentences)||result.sentences.length!==2)return held();
 const lines=result.sentences.map(s=>wrap(s.text,42));
 if(lines.some(x=>!x||x.length>6))return held();
 let body='';
 for(let i=0;i<2;i++){
  const y=116+i*145;
  body+='<rect x="32" y="'+y+'" width="756" height="132" rx="12" fill="#202b3e" stroke="#34445a"/>';
  body+=lines[i].map((line,j)=>text(48,y+25+j*18,line,16)).join('')
 }
 body+=text(44,451,'Historical retained source evidence only • exact stored-decimal arithmetic.',13,400,'#a8b9d1');
 return base('Source-bound facts',body,'resolved')
}
const api=Object.freeze({isSummary,held,preview,render});if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ChartformExecutiveSummaryNative=api;
})(globalThis);
