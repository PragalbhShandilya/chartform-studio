'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),s=fs.readFileSync('app.js','utf8'),part=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+1));
const c={URL};vm.createContext(c);vm.runInContext(part('function unverifiedAIDataNotice(','function aiChartSourceChanges(')+part('function safeChartSources(','function fillSourceLinks(')+ 'function creditFor(state){ const canvasHeight=480,muted="#999",short=(v,n)=>v.slice(0,n),label=(x,y,value,attrs)=>({x,y,value,attrs});'+part(' const sourceWarning=',' const wrap=')+'return credit;}'+part('function nativePercentContext(','function paintNativePercentReview('),c);
const ordinary={source:'Unverified AI-generated data',sourceNote:'<script>untrusted</script>',sourceLinks:[],aiComposition:true};
const warning='Unverified AI-generated data · Verify values before use.',derived='AI-derived data · Verify calculations before use.';
A.equal(c.creditFor(ordinary).value,warning);A.equal(c.creditFor(ordinary).y,473);A.match(c.creditFor(ordinary).attrs,/data-source-credit="true" font-size="12"/);
A.equal(c.creditFor({...ordinary,source:'AI-derived data'}).value,derived);
A.equal(c.creditFor({...ordinary,source:'AI-derived data',sourceLinks:[{title:'Prior',url:'https://example.invalid'}]}).value,derived+' Original sources are references only.');
A.equal(c.creditFor({...ordinary,source:'AI-derived data',sourceLinks:[{title:'Bad',url:'javascript:alert(1)'}]}).value,derived);
A.equal(c.creditFor({...ordinary,_panelWidth:200}),'');
A.equal(c.creditFor({...ordinary,source:'Verified publication',sourceLinks:[{title:'Prior',url:'https://example.invalid'}],sourceNote:'Existing source note'}).value,'Existing source note');
A.equal(c.creditFor({...ordinary,source:'User-provided data',sourceNote:''}),'');
A.equal(c.creditFor({...ordinary,source:'Imported chart',importPptxSourceCredit:true,sourceNote:'Imported credit'}).value,'Imported credit');
const fixture={title:'Synthetic percent',subtitle:'',type:'bar',headers:['Region','Share'],rows:[['N',.5]],source:'User-provided data',sourceNote:'',sourceLinks:[],dataLabels:false,legend:false,motion:'none',valueMin:'0',valueMax:'1',showXAxis:true,showYAxis:true};
Object.assign(c,{state:fixture,currentSlideProject:()=>c.state,chosenSlides:()=>[0],window:{PptxRevision:{validNativeNumber:Number.isFinite,parseNumericEdit:Number},PptxGeneratedPercentInspect:{}},location:{hash:'#studio'},editingInfoChart:false,assistantRequest:null,hasWorkingDataDraft:()=>false,hasFormulaDrafts:()=>false,activeSlide:0,slideDeck:[{}],explicitSortStateVersion:1,exportScopeEpoch:1,nativePercentEpoch:1,deckExportContent:()=>'',deckExportBudget:()=>({}),chartCategoryOrder:()=>[0],$:()=>({value:'0%'})});
A(c.nativePercentContext().p);for(const source of ['Unverified AI-generated data','AI-derived data']){c.state={...fixture,source};A.match(c.nativePercentContext().error,/visible source credit/);}
console.log('PASS ordinary fixed warning credit, prior source/import, no panel/literal credit, specialized native percent holds warning without changing eligible control');
