// Check how point colours propagate to adjacent segments while preserving breaks for missing values.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const scope=vm.createContext({pointColor:(p,row,s)=>p.pointColors?.[row+':'+s]||'#ffffff'});
vm.runInContext(source.slice(source.indexOf('function chartLineColorRuns('),source.indexOf('function svg(')),scope);
const points=[[0,10,0],[20,30,1],[40,25,2],[60,5,3]];
const project={pointColors:{'0:0':'#000000','1:0':'#000000','2:0':'#ff0000'}};
let runs=scope.chartLineColorRuns(points,project,0,'line');
assert.equal(runs.length,2);assert.equal(runs[0].color,'#000000');
assert.equal(runs[0].path,'M0,10 L20,30 L40,25');
assert.equal(runs[1].path,'M40,25 L60,5');assert.equal(runs[1].color,'#ff0000');
runs=scope.chartLineColorRuns(points,project,0,'step');
assert.equal(runs[0].path,'M0,10 H20 V30 H40 V25');
assert.equal(scope.chartLineColorRuns([points[0]],project,0,'line').length,0);
// Missing values are separated by the caller; no segment may bridge them.
assert.equal(scope.chartLineColorRuns([points[2],points[3]],project,0,'line')[0].row,2);
assert.equal(scope.chartLineColorRuns(points,{},0,'line').length,1);
assert.deepEqual(project.pointColors,{'0:0':'#000000','1:0':'#000000','2:0':'#ff0000'});
console.log('Line colours passed: outgoing mark colours, contiguous runs, steps, gaps and immutable data.');
