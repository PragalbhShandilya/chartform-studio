'use strict';
const assert = require('node:assert/strict');
const F = require('../metric-formulas.js');
const { bind } = require('../metric-dependencies.js');

const sum = (id, name, ...terms) => ({ id, name, op:'sum', terms:terms.map(i => ({
  index:Math.abs(i), column:['Month','Revenue','Cost','Unused'][Math.abs(i)], sign:Math.sign(i)
})) });
const link = (id, name, op, left, right) => ({ id, name, op, left, right });
function fixture(rows = [['Jan',100,60,null],['Feb',200,null,1]]) {
  const headers = ['Month','Revenue','Cost','Unused'];
  const schema = { scope:'shared', tableId:'table:report', revision:7, complete:true, rowCount:rows.length, headers,
    fields:headers.slice(1).map(column => ({ column, unit:'USD', scale:1000000, period:'FY2026' })) };
  return [{schema, rows}, {schema:structuredClone(schema), target:'m:margin', definitions:[
    link('m:margin','Gross margin','percent','m:profit','m:total'),
    sum('m:profit','Gross profit',1,-2), sum('m:total','Revenue total',1)
  ]}];
}
function run(source, plan) {
  const session = bind(source, plan);
  if (session.status === 'held') return session;
  assert(Object.isFrozen(session));
  return session.preview(source, plan);
}
function verified(source, plan) {
  const result = run(source, plan);
  assert.equal(result.status,'verified',result.reason);
  assert.equal(result.canApply,false);
  assert.equal(result.target,result.chain.at(-1).id);
  return result;
}
let holds = 0;
function held(result, reason) {
  assert.deepEqual(Object.keys(result).sort(), ['canApply','reason','status']);
  assert.equal(result.status,'held');
  assert.equal(result.canApply,false);
  assert(Object.isFrozen(result));
  if (reason) assert.equal(result.reason,reason);
  holds++;
}
function invalid(edit, reason) {
  const args = fixture();
  edit(...args);
  held(run(...args),reason);
}
function declarations(fn, reason) {
  invalid((s,p) => { fn(s.schema); p.schema = structuredClone(s.schema); },reason);
}
function frozen(obj) {
  if (obj && typeof obj === 'object') {
    assert(Object.isFrozen(obj));
    Object.values(obj).forEach(frozen);
  }
}

// Prove both the existing inlined solution and why scalar card reuse is unsafe.
const [table, request] = fixture();
const before = structuredClone([table,request]);
const project = { headers:table.schema.headers, rows:table.rows };
const standalone = formula => F.evaluate(formula, project);
const gp = standalone('SUM([Revenue]-[Cost])'), rev = standalone('SUM([Revenue])');
assert.deepEqual([gp.value,gp.used,rev.value,rev.used], [40,1,300,2]);
assert.equal((100*gp.value/rev.value).toFixed(2),'13.33');
assert.match(standalone('100*[Gross profit]/[Revenue total]').error,/unique numeric column/);
const inline = standalone('100*SUM([Revenue]-[Cost])/SUM([Revenue])');
assert.deepEqual([inline.used,inline.total,inline.value],[1,2,40]);
const audit = verified(table,request);
assert.deepEqual([audit.used,audit.total],[1,2]);
assert.deepEqual(audit.chain.map(c => [c.id,c.display,c.unit,c.scale,c.period]),[
  ['m:profit','40','USD',1000000,'FY2026'], ['m:total','100','USD',1000000,'FY2026'],
  ['m:margin','40','percent',1,'FY2026']
]);
assert.deepEqual(audit.chain.map(c => c.formula),['SUM([Revenue] - [Cost])','SUM([Revenue])','100 * m:profit / m:total']);
assert.deepEqual(audit.evidence.map(r => [r.index,r.label,r.eligible,...r.cells.map(c => c.value)]),
  [[0,'Jan',true,100,60],[1,'Feb',false,200,null]]);
assert.deepEqual(audit.evidence[0].cells[1],{index:2,column:'Cost',value:60});
frozen(audit);
assert.throws(() => { audit.chain[0].terms[0].sign = -1; },TypeError);
assert.deepEqual([table,request],before);
assert(!Object.isFrozen(table.rows) && !Object.isFrozen(request.definitions[0]));
console.log('Matched margin 40% on 1/2 rows. Independent displayed totals would give 13.33%.');

// Signed and zero values, null exclusion on either side, precision, cancellation.
const result = rows => verified(...fixture(rows)).chain.at(-1);
const amount = (rows, expected) => assert.equal(result(rows).display,expected);
amount([['A',0,1,null],['B',2,0,1],['C',null,5,0]],'50');
amount([['A',-10,-15,null]],'-50');
amount([['A',1,1,0]],'0');
amount([['A',0.1,0.2,0],['B',0.2,0.1,0]],'0');
amount([['A',1e100,1e100,null],['B',1,0,null],['C',-1e100,-1e100,null]],'100');
amount([['A',Number.MIN_VALUE,0,null]],'100');
const thirds = result([['A',3,2,null]]);
assert.deepEqual([thirds.display,thirds.displayApproximate,thirds.numerator,thirds.denominator],
  ['33.3333333333',true,'100','3']);
assert.equal(result([['A',1,0,null]]).displayApproximate,false);
const tiny = fixture([['A',1e100,Number.MIN_VALUE,null]]);
tiny[1].definitions[1] = sum('m:profit','Tiny numerator',2);
tiny[1].definitions[0].op = 'ratio';
const tinyAnswer = verified(...tiny).chain.at(-1);
assert.deepEqual([tinyAnswer.display,tinyAnswer.unit,tinyAnswer.displayApproximate],['5e-424','ratio',false]);
const carry = fixture([['A',1,9.9999999999999,0]]);
carry[1].definitions[1] = sum('m:profit','Rounded',2);
assert.equal(verified(...carry).chain.at(-1).display,'1000');
held(run(...fixture([['A',0,60,null]])),'zero-denominator');
held(run(...fixture([['A',4,60,null],['B',-4,2,null]])),'zero-denominator');
held(run(...fixture([['A',1,null,null],['B',null,2,0]])),'no-complete-rows');
held(run(...fixture([['A',Number.MIN_VALUE,1e100,null]])),'result-out-of-range');
const mean = fixture([['A',3,2,null],['B',7,1,null],['C',null,5,null]]);
mean[1].definitions[1].op = mean[1].definitions[2].op = 'mean';
assert.deepEqual(verified(...mean).chain.map(c => c.display),['3.5','5','70']);

// A diamond must recompute revenue once on the full leaf union. The same
// target may refer to definitions listed later than their consumers.
const diamond = fixture();
diamond[1].definitions[1] = link('m:profit','Profit','subtract','m:total','m:cost');
diamond[1].definitions.push(sum('m:cost','Total costs',2));
assert.deepEqual(verified(...diamond).chain.map(c => [c.id,c.display]),[
  ['m:total','100'],['m:cost','60'],['m:profit','40'],['m:margin','40']
]);
const full = fixture();
full[1].definitions = [
  sum('m:a','A',1), sum('m:b','B',2), sum('m:c','C',1), sum('m:d','D',2),
  link('m:e','E','subtract','m:a','m:b'), link('m:f','F','add','m:c','m:d'),
  link('m:g','G','subtract','m:f','m:b'), link('m:margin','Margin','percent','m:e','m:g')
];
assert.equal(verified(...full).chain.length,8);
assert.equal(verified(...full).chain.at(-1).display,'40');
const ninth = structuredClone(full);
ninth[1].definitions.push(sum('m:nine','Ninth',1));
held(run(...ninth),'invalid-list');
// The deepest path passes through a node already visited via a shorter path.
full[1].definitions[5].left = 'm:e';
held(run(...full),'dependency-depth');
invalid((s,p) => { p.definitions[0].left = p.target; },'dependency-cycle');
invalid((s,p) => { p.definitions[1] = link('m:profit','Profit','add','m:margin','m:total'); },'dependency-cycle');
invalid((s,p) => { p.definitions[0].right = 'm:unknown'; },'unknown-dependency');
invalid((s,p) => { p.target = 'm:unknown'; },'unknown-dependency');
invalid((s,p) => { p.definitions[2].id = 'm:profit'; },'duplicate-id');
invalid((s,p) => { p.definitions[2].name = 'Gross  PROFIT'; },'ambiguous-name');
invalid((s,p) => { p.definitions[2].name = 'Ｒevenue'; },'ambiguous-name');
invalid((s,p) => { p.definitions[2].name = 'm:profit'; },'invalid-label');
invalid((s,p) => { p.definitions.push(sum('m:unused','Other',3)); },'unused-definition');
invalid((s,p) => { p.definitions.push(link('m:out','Out','ratio','m:margin','m:profit')); p.target='m:out'; },'relative-operand');
invalid((s,p) => { p.definitions[1].terms[0].index = 2; },'invalid-physical-reference');
invalid((s,p) => { p.definitions[1].terms[0].column = 'revenue'; },'invalid-physical-reference');
invalid((s,p) => { p.definitions[1].terms[0].sign = -1; },'invalid-sign');
invalid((s,p) => { p.definitions[1].terms.push(p.definitions[1].terms[0]); },'invalid-physical-reference');
invalid((s,p) => { p.definitions[1].terms.length = 0; });
invalid((s,p) => { delete p.definitions[1].terms[1]; });
invalid((s,p) => { p.definitions[1].op = 'SUM([Revenue])'; },'unsupported-operation');
invalid((s,p) => { p.definitions[1].value = 500; });
invalid((s,p) => { p.definitions[0].left = 'Gross profit'; });
invalid((s,p) => { delete p.definitions[0].right; });
invalid((s,p) => { p.definitions[1].tableId = 'table:other'; });
invalid((s,p) => { p.schema.revision++; },'source-mismatch');
invalid((s,p) => { p.schema.tableId = 'table:other'; },'source-mismatch');
invalid(s => { s.schema.headers.reverse(); s.schema.fields.reverse(); });
invalid(s => { s.schema.headers[2] = s.schema.fields[1].column = 'Costs'; },'source-mismatch');
invalid(s => { s.localTable = {}; });
invalid(s => { delete s.rows[0][1]; });
invalid(s => { s.rows.push(s.rows[0]); });
invalid(s => { s.rows[1].pop(); });
for (const v of [undefined,NaN,Infinity,-Infinity,-0,1e101,'100',false,1n,{},[]]) {
  invalid(s => { s.rows[1][1] = v; },'invalid-cell');
}
for (const [field,v] of [['unit','EUR'],['period','2025'],['scale',1]]) {
  declarations(s => { s.fields[1][field] = v; },'dimension-mismatch');
}
for (const [field,v] of [['unit',''],['unit','%'],['unit','ratio'],['unit','unknown'],['period',''],['scale',0],['scale','1']]) {
  declarations(s => { s.fields[1][field] = v; },'unsupported-dimension');
}
declarations(s => { s.headers[2] = 'REVENUE'; },'ambiguous-header');
declarations(s => { s.complete = false; },'invalid-source');
declarations(s => { s.scope = 'panel'; },'invalid-source');
declarations(s => { s.rowCount = 501; },'invalid-source');

// A declaration cannot make a visible percent column into a raw currency.
declarations(s => { s.headers[1] = s.fields[0].column = 'Revenue (%)'; },'unsupported-dimension');
invalid((s,p) => { p.definitions[1].name = 'Profit pct'; },'relative-amount-label');
invalid((s,p) => { Object.assign(p.definitions[0], {op:'ratio', name:'Margin %'}); },'ratio-label');
invalid((s,p) => { p.definitions[0].name = 'Margin in basis points'; },'percent-label');
const maximum = fixture(Array.from({length:500}, () => ['Same label',1e100,0,null]));
assert.equal(verified(...maximum).chain[1].display,'5e102');
assert.equal(verified(...maximum).used,500);
const escaped = fixture();
for (const s of [escaped[0].schema,escaped[1].schema]) s.headers[1] = s.fields[0].column = 'Revenue [USD]';
for (const d of escaped[1].definitions.slice(1)) d.terms[0].column = 'Revenue [USD]';
const escapedFormula = verified(...escaped).chain[0].formula;
assert.equal(F.evaluate(escapedFormula,{headers:escaped[0].schema.headers,rows:escaped[0].rows}).value,40);

// Keep the schema, raw header and leaf references identical. Only the
// meaning of the explicit annotation conflicts with the declaration.
function labeled(revenue, cost, dimension={}) {
  const [table, plan] = fixture();
  const headers = table.schema.headers;
  headers[1] = revenue;
  headers[2] = cost;
  table.schema.fields.slice(0,2).forEach((f,i) => Object.assign(f, dimension, {column:headers[i+1]}));
  plan.schema = structuredClone(table.schema);
  for (const d of plan.definitions) for (const t of d.terms ?? []) t.column = headers[t.index];
  return [table, plan];
}
const contradictions = [
  ['Revenue (EUR)','Cost (USD)'],
  ['Revenue (FY2025)','Cost (FY2026)'],
  ['Revenue (USD millions)','Cost (USD thousands)',{scale:1}],
  ['FX exchange rate','Cost']
];
const reasons = ['currency-label','period-label','scale-label','exchange-rate-label'];
contradictions.forEach((args,i) => held(run(...labeled(...args)), reasons[i]));
for (const [name, reason, dimension] of [
  ['Cost [ＩＮＲ]', 'currency-label'], ['Cost (JPY)', 'currency-label'],
  ['Cost (USD / GBP)', 'currency-label'], ['Cost (€)', 'currency-label'],
  ['Cost (£)', 'currency-label'], ['Cost (₹)', 'currency-label'],
  ['Cost (EUR £)', 'currency-label', {unit:'EUR'}], ['Cost [thousands]', 'scale-label'],
  ['Cost (USD bn)', 'scale-label'], ['Cost in billions', 'scale-label'],
  ['Cost (USD units)', 'scale-label'], ['Cost (INR crore)', 'scale-label', {unit:'INR'}],
  ['Cost (FY 2025)', 'period-label'], ['Cost (FY2026)', 'period-label', {period:'2026'}],
  ['Cost Q2', 'period-label'], ['Cost FY2026Q1','period-label',{period:'FY2026-Q2'}],
  ['Cost Q2FY2025','period-label',{period:'FY2026-Q2'}],
  ['Cost 2025 Q2','period-label',{period:'2026-Q2'}],
  ['Cost Q2 2025','period-label',{period:'2026-Q2'}],
  ['Foreign exchange rates', 'exchange-rate-label'], ['FX spot rate', 'exchange-rate-label'],
  ['Average exchange-rate (USD)', 'exchange-rate-label']
]) {
  held(run(...labeled('Sales',name,dimension)),reason);
  const pair = labeled('Sales','Outgoings',dimension);
  pair[1].definitions[1].name = name;
  held(run(...pair),reason);
}
const neutral = [
  ['Revenue (USD millions)','Costs [usd million]'],
  ['Sales (EUR units)','Costs (EUR)',{unit:'EUR',scale:1}],
  ['Sales (GBP thousands)','Costs (GBP k)',{unit:'GBP',scale:1000}],
  ['Sales (INR billions)','Costs (INR bn)',{unit:'INR',scale:1e9}],
  ['Sales (€)','Costs (€)',{unit:'EUR'}], ['Sales (£)','Costs (£)',{unit:'GBP'}],
  ['Sales (₹)','Costs (₹)',{unit:'INR'}], ['Sales ($)','Costs (¥)'],
  ['Sales Q3FY2026','Costs FY2026-Q3',{period:'FY2026-Q3'}],
  ['Sales FY 2026 Q3','Cost FY2026Q3',{period:'FY2026-Q3'}],
  ['Sales Q3 2026','Costs 2026 Quarter 3',{period:'2026-Q3'}],
  ['FX gains','Exchange fees'], ['Annual run rate','Unit costs'],
  ['European revenue','Millions of customers served'], ['Business unit (USD millions)','Stock exchange charges'],
  ['FX-adjusted earnings','Cost of sales'], ['Revenue by quarter','Costs Q1west']
];
for (const args of neutral) {
  const pair = labeled(...args);
  pair[1].definitions[1].name = 'Gross profit '+args[0];
  assert.equal(verified(...pair).chain.at(-1).display,'40');
}
const missing = labeled('Revenue (USD millions FY2026)','Costs');
for (const schema of [missing[0].schema,missing[1].schema]) schema.fields[0].period = '';
held(run(...missing),'unsupported-dimension');
console.log('Label checks passed for the four original conflicts, raw and derived amounts, and '+neutral.length+' matching or neutral examples.');

// Stale evidence includes unused columns, excluded rows, request order, display
// names and revision. No callbacks, setters or Proxy traps may be executed.
const bound = bind(table,request);
assert.deepEqual(bound.preview(...structuredClone(before)),audit);
for (const edit of [
  s => { s.rows[1][1]++; }, s => { s.rows[0][3] = 0; }, s => s.rows.reverse(),
  s => { s.rows[0][0] = 'January'; }, (s,p) => { s.schema.revision = p.schema.revision = 8; },
  (s,p) => { p.definitions[1].name = 'Renamed'; }, (s,p) => { p.definitions.reverse(); },
  (s,p) => { p.definitions[0].op = 'ratio'; }, (s,p) => { p.definitions[0].right = 'm:profit'; },
  (s,p) => { s.schema.fields[0].period = p.schema.fields[0].period = '2025'; }
]) {
  const changed = structuredClone(before);
  edit(...changed);
  held(bound.preview(...changed),'stale-input');
}
let calls = 0;
const trap = () => { calls++; throw Error('caller code ran'); };
for (const [o,k] of [[table,'rows'],[request,'definitions'],[table.rows[0],1],[request.definitions[1],'op'],[table.schema.fields[0],'column']]) {
  const old = Object.getOwnPropertyDescriptor(o,k);
  Object.defineProperty(o,k,{get:trap,enumerable:true,configurable:true});
  held(bound.preview(table,request));
  held(bind(table,request));
  Object.defineProperty(o,k,old);
}
const traps = {get:trap,getPrototypeOf:trap,ownKeys:trap,getOwnPropertyDescriptor:trap};
held(bound.preview(new Proxy(table,traps),request));
invalid((s,p) => { p.definitions[1] = new Proxy({},traps); });
invalid(s => { s.rows = new Proxy([],traps); });
invalid(s => { s.rows[0][2] = {valueOf:trap,toJSON:trap}; });
invalid(s => { s.then = trap; });
invalid(s => { s.rows[0] = Promise.resolve(s.rows[0]); });
invalid(s => { s.rows[0][1] = Promise.resolve(40); });
assert.equal(calls,0);
assert.deepEqual([table,request],before);
console.log('Named metric previews passed. '+holds+' held cases, no partial result or caller callbacks.');
