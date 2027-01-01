'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const InfographicStudio=require('../infographics.js'),MetricFormulas=require('../metric-formulas.js'),app=fs.readFileSync(require.resolve('../app.js'),'utf8');
const section=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const scope={InfographicStudio,MetricFormulas};
vm.createContext(scope);
vm.runInContext(section('function unverifiedAIDataNotice(project){','function aiChartSourceChanges(')+section('function infographicExportNeedsVerification(project){','function deckExportProjects(){'),scope);
const S='Unverified AI-generated data',D='AI-derived data',base={title:'Title 12',headers:['Region','Revenue','Blank'],rows:[['A',12,null],['B',0,null]],source:S,sourceNote:'Unused metadata',sourceLinks:[]};
const build=(body,patch={},block={})=>({...base,...patch,infographic:{format:'landscape',blocks:[{id:'text',kind:'text',title:'Literal label',body,x:20,y:20,width:500,height:100,...block}]}});
const cases=[
 ['positive',build('Total {{=SUM([Revenue])}}'),true],
 ['zero',build('{{=SUM([Revenue])|2}}',{rows:[['A',10,null],['B',-10,null]]}),true],
 ['signed',build('{{=SUM([Revenue])}}',{rows:[['A',-10,null]]}),true],
 ['valid count zero',build('{{=COUNT([Blank])}}'),true],
 ['multiple bindings',build('{{=SUM([Unknown])}} {{=SUM([Revenue])}}'),true],
 ['derived',build('{{=SUM([Revenue])}}',{source:D}),true],
 ['verified',build('{{=SUM([Revenue])}}',{source:'Uploaded datasets'}),false],
 ['local derived',build('{{=SUM([Revenue])}}',{source:'Uploaded datasets'},{localTable:{headers:base.headers,rows:base.rows,source:D}}),true],
 ['local verified',build('{{=SUM([Revenue])}}',{},{localTable:{headers:base.headers,rows:base.rows,source:'Imported data'}}),false],
 ['local missing source',build('{{=SUM([Revenue])}}',{},{localTable:{headers:base.headers,rows:base.rows}}),false],
 ['decorative',build('Revenue 12'),false],
 ['literal title',build('{{title}}'),false],
 ['constant formula',build('{{=1+2}}'),false],
 ['invalid',build('{{=SUM([Missing])}}'),false],
 ['unclosed',build('{{=SUM([Revenue])'),false],
 ['invalid precision',build('{{=SUM([Revenue])|9}}'),false],
 ['nonfinite',build('{{=SUM([Revenue])/0}}'),false],
 ['null',build('{{=SUM([Blank])}}'),false],
 ['empty row source',build('{{=SUM([Revenue])}}',{rows:[]}),false],
 ['lookalike source',build('{{=SUM([Revenue])}}',{source:'AI-derived data (draft)'}),false],
 ['non-formula title',build('Decorative',{},{title:'{{=SUM([Revenue])}}'}),false],
 ['not executable',build('{{=alert(1)}}'),false]
];
for(const [name,p,want] of cases){const original=JSON.stringify(p);A.equal(scope.infographicExportNeedsVerification(p),want,name);A.equal(JSON.stringify(p),original,name);}
const selected=(projects,indices)=>projects.filter((_,i)=>indices.includes(i)).some(scope.infographicExportNeedsVerification);
A.equal(selected([cases[0][1],cases[6][1]],[1]),false);A.equal(selected([cases[0][1],cases[6][1]],[0]),true);
console.log('PASS',cases.length,'closed live text formula disclosure fixtures, source owner, signed/zero/invalid/null/constant and selected/excluded, no mutation');
