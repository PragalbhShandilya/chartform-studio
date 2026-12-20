// Exercise style edits as a single transaction so an invalid change cannot leave half a chart updated.
const assert=require('node:assert/strict');
const fs=require('node:fs');const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const context=vm.createContext({InfographicStudio:require('../infographics.js')});
vm.runInContext(source.slice(source.indexOf('function applyAIAppearanceEdits('),source.indexOf('function applyAIChartChanges(')),context);
const rows=[['North',10],['South',20]],headers=['Region','Revenue'];
const base={rows,headers,type:'bar',title:'Revenue',background:'#000000',pointColors:{'1:0':'#abcdef'},legendPositions:{'series:0':{x:80,y:90,width:180}},textStyles:{title:{fontSize:30,color:'#ffffff'}},sourceLinks:[{url:'https://example.com'}],overlays:[{type:'oval'}]};
const edit=(field,value,blockId='')=>({field,value,blockId});
let changes=context.applyAIAppearanceEdits(base,[edit('titleFontSize',24),edit('legendPosition','bottom'),edit('dataLabels',true)]);
const next={...base,...changes};
assert.equal(next.rows,rows);assert.equal(next.headers,headers);assert.equal(next.sourceLinks,base.sourceLinks);assert.equal(next.pointColors,base.pointColors);assert.equal(next.overlays,base.overlays);
assert.equal(next.background,'#000000');assert.equal(next.textStyles.title.color,'#ffffff');assert.equal(next.textStyles.title.fontSize,24);
assert.deepEqual(JSON.parse(JSON.stringify(next.legendPositions)),{'series:0':{width:180}});
assert.equal(base.legendPositions['series:0'].x,80);assert.equal(base.textStyles.title.fontSize,30);
const infographic={...base,infographic:{format:'landscape',blocks:[{id:'trend',kind:'chart',chartType:'bar',x:16,y:100,width:360,height:300,color:'#ffffff',chartOptions:{color:'#123456',legend:true}},{id:'copy',kind:'text',title:'Headline',body:'Old',x:400,y:100,width:360,height:100,fontSize:24}]}};
changes=context.applyAIAppearanceEdits(infographic,[edit('color','#abcdef','trend'),edit('legendPosition','bottom','trend'),edit('chartHeight',320,'trend'),edit('body','Clear headline','copy')]);
assert.equal(changes.infographic.blocks[0].chartOptions.color,'#abcdef');assert.equal(changes.infographic.blocks[0].color,'#ffffff');assert.equal(changes.infographic.blocks[0].chartOptions.legend,true);
assert.equal(changes.infographic.blocks[1].body,'Clear headline');assert.equal(infographic.infographic.blocks[1].body,'Old');
assert.equal(changes.infographic.blocks[0].chartOptions.chartHeight,320);assert.equal(changes.infographic.blocks[0].height,300);
const fontEdits=context.applyAIAppearanceEdits(infographic,[edit('fontFamily','condensed','copy')]);
assert.equal(fontEdits.infographic.blocks[1].fontFamily,'condensed');
assert.equal(infographic.infographic.blocks[1].fontFamily,undefined);
const resetFont=context.applyAIAppearanceEdits({...infographic,...fontEdits},[edit('fontFamily','inherit','copy')]);
assert.equal(resetFont.infographic.blocks[1].fontFamily,undefined);
assert.throws(()=>context.applyAIAppearanceEdits(infographic,[edit('fontFamily','bogus','copy')]),/font does not apply/);
assert.throws(()=>context.applyAIAppearanceEdits(infographic,[edit('fontFamily','condensed','trend')]),/font does not apply/);
assert.throws(()=>context.applyAIAppearanceEdits(base,[edit('title','Changed'),edit('valueMin','50'),edit('valueMax','20')]),/maximum/);assert.equal(base.title,'Revenue');
assert.throws(()=>context.applyAIAppearanceEdits(infographic,[edit('x',700,'trend')]),/outside/);
assert.throws(()=>context.applyAIAppearanceEdits(infographic,[edit('color','#ffffff','missing')]),/no longer/);
assert.throws(()=>context.applyAIAppearanceEdits(base,[edit('rows',[])]),/unsupported/);
assert.throws(()=>context.applyAIAppearanceEdits(base,[edit('title','One'),edit('title','Two')]),/conflicting/);
console.log('AI appearance application passed: atomic edits, source/data identity, manual legend placement, typography, panel scopes and invalid ranges.');

context.sameTableEntries=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const checked={requestPlan:[{description:'Smaller title',check:'equals',field:'titleFontSize',expected:24},{description:'Keep the data',check:'preserveData'}]};
context.verifyAIRequestOutput({...base,textStyles:{title:{fontSize:24}}},checked,base);
assert.throws(()=>context.verifyAIRequestOutput({...base,textStyles:{title:{fontSize:20}}},checked,base),/Smaller title/);
assert.throws(()=>context.verifyAIRequestOutput({...base,textStyles:{title:{fontSize:24}},rows:[['Changed',99]]},checked,base),/Keep the data/);
console.log('Final output checks passed: actual typography and preserved data are verified before commit.');

assert.throws(()=>context.verifyAIRequestOutput({...base,rows:[['Demo',24]]},{chart:{rows,headers},currentDataUse:'none'},base),/does not match/);

// Live collaboration regression. A fresh 27px title became 36px when asked
// for +6 because the model received a hard-coded 30px starting measurement.
context.chartLabelMetrics={measureText:value=>({width:value.length*10})};
context.chartFonts={system:'sans-serif'};
vm.runInContext(source.slice(source.indexOf('function renderedHeadingSize('),source.indexOf('function chartHeading('))+
 source.slice(source.indexOf('function aiAppearanceContext('),source.indexOf('\n}',source.indexOf('function aiAppearanceContext('))+2),context);
const fresh={...base,textStyles:{}};
assert.equal(context.aiAppearanceContext(fresh).textStyles.title.fontSize+6,33);
assert.equal(context.aiPlannedAppearance(fresh,'','subtitleFontSize'),14);
const long={...fresh,aiComposition:true,title:'X'.repeat(100)};
assert.equal(context.aiAppearanceContext(long).textStyles.title.fontSize,22);
assert.equal(context.aiPlannedAppearance(long,'','titleFontSize'),22);

// A hosted edit on a shared infographic used to compare a text block's
// new ink with the slide's default series color, rejecting valid changes.
for(const kind of ['text','metric','shape','chart']){
 const original={...infographic,color:'#ffcc55',infographic:{...infographic.infographic,blocks:infographic.infographic.blocks.map(b=>b.id==='copy'?{...b,kind,color:'#112233',chartOptions:{color:'#335577'}}:b)}};
 const check={requestPlan:[{description:'Recolor the selected block.',blockId:'copy',field:'color',check:'equals',expected:'#FFCC55'}]};
 assert.throws(()=>context.verifyAIRequestOutput(original,check,original),/selected block\. No changes/);
 const painted={...original,...context.applyAIAppearanceEdits(original,[edit('color','#ffcc55','copy')])};
 context.verifyAIRequestOutput(painted,check,original);
 assert.equal(context.aiPlannedAppearance(painted,'trend','color'),'#123456');
 assert.equal(context.aiPlannedAppearance(original,'copy','color'),kind==='chart'?'#335577':'#112233');
}
