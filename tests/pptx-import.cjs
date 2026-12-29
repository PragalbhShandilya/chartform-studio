const assert=require('node:assert/strict');const {archive,range,safePart,crc32,slideVisible,slideVisibility,objectVisible}=require('../pptx-import.js');const fs=require('node:fs');
function zip(name,content,{declared=Buffer.byteLength(content),flags=0,badCRC=false}={}){
 const n=Buffer.from(name),data=Buffer.from(content),local=Buffer.alloc(30+n.length+data.length),central=Buffer.alloc(46+n.length),end=Buffer.alloc(22);const checksum=badCRC?1:crc32(data);
 local.writeUInt32LE(0x04034b50);local.writeUInt16LE(flags,6);local.writeUInt32LE(checksum,14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(declared,22);local.writeUInt16LE(n.length,26);n.copy(local,30);data.copy(local,30+n.length);
 central.writeUInt32LE(0x02014b50);central.writeUInt16LE(flags,8);central.writeUInt32LE(checksum,16);central.writeUInt32LE(data.length,20);central.writeUInt32LE(declared,24);central.writeUInt16LE(n.length,28);n.copy(central,46);
 end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(local.length,16);return Buffer.concat([local,central,end]);
}
(async()=>{
 assert.equal(crc32(Buffer.from('123456789')),0xcbf43926);
 for(const [show,expected] of [[null,'visible'],['1','visible'],['true','visible'],['0','hidden'],['false','hidden'],['','invalid'],['TRUE','invalid'],[' true ','invalid'],['other','invalid']]){const root={getAttribute:k=>k==='show'?show:null};assert.equal(slideVisibility(root),expected);assert.equal(slideVisible(root),expected==='visible')}
 const pNS='http://schemas.openxmlformats.org/presentationml/2006/main',make=(localName,children=[],hidden=null)=>{const item={localName,namespaceURI:pNS,children,getAttribute:k=>k==='hidden'?hidden:null};for(const c of children)c.parentElement=item;return item};
 for(const [hidden,visible] of [[null,true],['0',true],['false',true],['1',false],['true',false],['',false],['invalid',false]]){const frame=make('graphicFrame',[make('nvGraphicFramePr',[make('cNvPr',[],hidden)])]);assert.equal(objectVisible(frame),visible);make('spTree',[make('nvGrpSpPr',[make('cNvPr',[],'true')]),frame]);assert.equal(objectVisible(frame),false)}
 assert.equal(objectVisible(make('sp',[make('nvSpPr',[make('cNvPr'),make('cNvPr')])])),false);
 for(const shown of [null,'1']){const root={getAttribute:k=>k==='show'?shown:null,attributes:[{localName:'show',namespaceURI:pNS,name:'p:show',value:'0'}]};assert.equal(slideVisibility(root),'invalid')}
 const prop=make('cNvPr');prop.attributes=[{localName:'hidden',namespaceURI:pNS,name:'p:hidden',value:'1'}];assert.equal(objectVisible(make('graphicFrame',[make('nvGraphicFramePr',[prop])])),false);
 assert.equal(objectVisible(make('sp',[make('nvSpPr',[make('cNvPr'),make('nvPr',[make('cNvPr',[],'1')])])])),false);
 assert.equal(objectVisible(make('sp',[make('nvSpPr',[make('cNvPr')]),make('spPr',[make('cNvPr')])])),false);
 const ordinary=make('graphicFrame',[make('nvGraphicFramePr',[make('cNvPr',[make('extLst',[make('ext',[make('creationId')])])])])]);make('spTree',[make('nvGrpSpPr',[make('cNvPr')]),ordinary,make('sp',[make('nvSpPr',[make('cNvPr')])])]);assert.equal(objectVisible(ordinary),true);
 assert.deepEqual(range("'FY 26''s data'!$A$2:$A$4"),{sheet:"FY 26's data",cells:['A2','A3','A4'],header:'A1'});
 assert.deepEqual(range('Sheet1!$B$1:$D$1'),{sheet:'Sheet1',cells:['B1','C1','D1'],header:'A1'});
 assert.deepEqual(range('Sheet1!A1'),{sheet:'Sheet1',cells:['A1'],header:null});
 for(const formula of ['[external.xlsx]Sheet1!$A$1','Sheet!A1:B2','Sheet!XFE1','Sheet!A2:A999','Sheet!A1048577','Sheet!A4:A2','Sheet!A1,Sheet!B1','INDIRECT(A1)'])assert.throws(()=>range(formula),/unsupported|exceeds/i);
 assert.equal(safePart('ppt/slides/slide1.xml','../charts/chart1.xml'),'ppt/charts/chart1.xml');
 for(const value of ['../../../etc/passwd','https://evil.example/x','..\\file','../a%2fb','x#fragment'])assert.throws(()=>safePart('ppt/slides/slide1.xml',value),/Unsafe/);
 assert.equal(Buffer.from(await archive(zip('document.xml','test')).part('document.xml')).toString(),'test');
 assert.throws(()=>archive(zip('../escape.xml','test')),/Unsafe/);assert.throws(()=>archive(zip('x','test',{flags:1})),/encrypted/);assert.throws(()=>archive(zip('x','test',{declared:50})),/Invalid stored/);assert.throws(()=>archive(Buffer.alloc(30)),/archive/);
 await assert.rejects(()=>archive(zip('x','test',{badCRC:true})).part('x'),/checksum/);
 await assert.rejects(()=>archive(zip('x','test'),2).part('x'),/size limit/);
 const budget={remaining:4};await archive(zip('x','test'),10,budget).part('x');assert.equal(budget.remaining,0);await assert.rejects(()=>archive(zip('x','more'),10,budget).part('x'),/size limit/);
 const app=fs.readFileSync('app.js','utf8');
 // Verify the actual storage selector, not a brittle spelling of an allowlist.
 const first=app.indexOf('function workspaceStorage(){'),last=app.indexOf('function stored(',first);
 assert.ok(first>=0&&last>first,'workspaceStorage source');
 const sessionStorage={},localStorage={};
 const storage=(search)=>new Function('location','sessionStorage','localStorage','URLSearchParams',app.slice(first,last)+';return workspaceStorage();')({search},sessionStorage,localStorage,URLSearchParams);
 for(const query of ['?qa=isolated','?demo=meeting','?import=pptx','?revise=pptx','?revise=xlsx-notes-two-target','?revise=xlsx-native-table','?qa=isolated&revise=unknown'])assert.equal(storage(query),sessionStorage,query);
 for(const query of ['','?qa=normal','?demo=other','?import=csv','?revise=unknown','?revise=xlsx-native-table-other','?import=PPTX','?revise=PPTX'])assert.equal(storage(query),localStorage,query);
 console.log('PPTX import guard checks passed: archive path/CRC/limits, workbook range and tab isolation. Browser roundtrip: tests/pptx-import-browser.mjs.');
})().catch(error=>{console.error(error);process.exitCode=1});
