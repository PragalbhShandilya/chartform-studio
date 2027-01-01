'use strict';
const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../long-data-pivot-ui.js'),'utf8');
const extract=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
vm.runInNewContext(extract('const fail=', 'const storeKey=')+extract('function miniRefreshHistoryBoundary(', 'function miniRefreshHistoryState()')+`
const old=[{period:2026},{period:2026},{period:2026}],fresh=old.map(o=>({...o,period:2027}));
for(let active=0;active<3;active++){
 const undo=[old[active]],redo=[{period:2025}],deck=[{project:{period:1990},undo:[{period:1989}],redo:[{period:1991}]},...old.map(project=>({project,undo:[project],redo:[{period:2025}]})),{project:{period:1999},undo:[{period:1998}],redo:[]}];
 const untouched=[deck[0],deck[4]],oldEntries=desc(deck),before=graphOf([deck,undo,redo]);
 const boundary=miniRefreshHistoryBoundary(deck,[2,3,4],active,fresh,undo,redo),oldHistory=deck.map(e=>e.undo);
 boundary.install();assert(boundary.intact());assert(before.intact(boundary.ignored));assert(!undo.length&&!redo.length);assert(deck.slice(1,4).every((e,i)=>e.undo.length===0&&e.redo.length===0&&(i===active||e.project===fresh[i])));assert(deck[0]===untouched[0]&&deck[4]===untouched[1]);assert(deck[0].undo===oldHistory[0]&&deck[4].undo===oldHistory[4]);
 const after=graphOf([deck,undo,redo]);before.restore();assert(before.intact());assert(ownEqual(deck,oldEntries));assert(undo[0]===old[active]);assert(deck.slice(1,4).every((e,i)=>e.project===old[i]&&e.undo===oldHistory[i+1]));
 after.restore();assert(after.intact()&&boundary.intact());deck[1].undo.push(old[0]);assert(!boundary.intact());after.restore();assert(boundary.intact());
 before.restore();assert(before.intact());
}
// Missing histories are populated without altering original descriptors on rollback.
const deck=[{}, {project:old[1]},{project:old[2]}],u=[old[0]],r=[],before=graphOf([deck,u,r]);const b=miniRefreshHistoryBoundary(deck,[1,2,3],0,fresh,u,r);b.install();assert(b.intact());before.restore();assert(before.intact()&&!Object.hasOwn(deck[0],'undo'));
`,{assert:A});
console.log('PASS atomic report history boundary: three active positions, unaffected histories, graph Undo/Redo/rollback, tamper rejection and missing histories');
