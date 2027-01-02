'use strict';
const assert=require('node:assert/strict');
const {query,editView}=require('../presenter-table.js');
const t={columns:['Year','Region','Channel','Product','Revenue','Cost','Lead time'],rows:[
 ['2025','North','Online','A','0','1.11','5'],
 ['2025','North','Online','B','8.10','2.22','1'],
 ['2025','North','Store','B','17','8','3'],
 ['2024','North','Online','C','9.20','7','7'],
 ['2025','West','Online','A','5','4','4']
]};
const original=JSON.stringify(t);
const a=query(t,'What was total revenue for online orders in the North in 2025?');
assert.match(a.text,/8.1 across 2 rows/);
assert.match(query(t,'compare that with 2024',a.plan).text,/Difference -1.1/);
assert.match(query(t,'what about West?',a.plan).text,/5 across 1 rows?/);
const grouped=query(t,'Break that down by product',a.plan);
assert.equal(grouped.chart,null);
const chart=query(t,'Chart that as a bar chart',grouped.plan).chart;
assert.deepEqual(chart.rows,[['A',0],['B',8.1]]);
assert.deepEqual(query(t,'Chart total cost by region').chart.rows,[['North',18.33],['West',4]]);
assert.match(query(t,'median lead time in 2025').text,/3.5 across 4/);
assert.match(query(t,'average lead time for online in 2025').text,/3.3333/);
assert.match(query(t,'how many orders in north in 2025').text,/Row count 3/);
assert.match(query(t,'count rows where region = North').text,/Row count 4/);
assert.equal(editView('make the bars blue',chart).color,'#3984ed');
assert.equal(editView('hide labels',chart).dataLabels,false);
assert.equal(editView('Set the title to Regional sales',chart).title,'Regional sales');
assert.equal(editView('delete all slides',chart),null);
assert.throws(()=>query(t,'total cost in 2027'));
assert.throws(()=>query(t,'total cost in North or West'));
assert.throws(()=>query(t,'of those, West',a.plan));
assert.throws(()=>query({...t,rows:[...t.rows,['2025','North','Online','A','',3,5]]},'sum revenue'));
assert.throws(()=>query({...t,rows:[...t.rows,['2025','North','Online','West',10,5,2]]},'sum revenue in west'));
assert.equal(JSON.stringify(t),original);
console.log('PASS dynamic columns, aggregates, comparisons, distinct views, safe failures and immutable data');
assert.match(query(t,'What was average lead time for those orders?',grouped.plan).text,/Average Lead time 3 across 2 rows/);
assert.match(query(t,'total cost for the same rows',a.plan).text,/3.33 across 2 rows/);
assert.throws(()=>query(t,'total cost for those orders'));
assert.match(query(t,'what about West?',a.plan).text,/5 across 1 row\.$/);

// Never silently add/compare currencies, scales or an explicit mixed basis.
const money={columns:['Revenue','Region','Currency','Scale'],rows:[['120','US','USD','1'],['100','EU','EUR','1'],['2','US','USD','1000']]};
for(const request of ['total revenue','average revenue','median revenue','maximum revenue','Chart total revenue by region','total revenue where currency = USD'])assert.throws(()=>query(money,request),/different Currency|different Scale/);
assert.match(query(money,'total revenue where currency = USD and scale = 1').text,/Currency = USD.*Scale = 1.*120 across 1 row/);
assert.match(query(money,'how many rows').text,/Row count 3/);
const heldCompare=query(money,'total revenue where currency = USD and scale = 1');
assert.throws(()=>query(money,'compare that with 1000',heldCompare.plan),/exact value|different Scale/);
assert.throws(()=>query(money,'compare that with scale = 1000',heldCompare.plan),/different Scale/);
const sameScale={...money,rows:[['120','US','USD','1'],['2','US','USD','1.0']]};
assert.match(query(sameScale,'total revenue').text,/122 across 2 rows/);
assert.throws(()=>query({...money,rows:[['120','US','','1']]},'total revenue'),/missing/);
assert.throws(()=>query({columns:['Revenue','Unit'],rows:[['120','M'],['2','m']]},'total revenue'),/different Unit/);
assert.throws(()=>query({columns:['Net margin','Year'],rows:[['0.25','2024'],['0.30','2025']]},'total net margin'),/Summing rates/);
assert.throws(()=>query({columns:['Metric','Unit'],rows:[['25','%'],['30','%']]},'total metric'),/Summing rates/);
assert.match(query({columns:['Metric','Unit'],rows:[['25','%'],['30','%']]},'average metric').text,/Average Metric 27.5/);
assert.match(query(t,'sum revenue').text,/Raw values; units unverified/);
assert.match(query({columns:['Revenue','Business Unit'],rows:[['120','East'],['100','West']]},'total revenue').text,/220 across 2 rows/);
assert.match(query({columns:['Revenue','Revenue Currency'],rows:[['120','USD'],['100','USD']]},'total revenue').text,/Recorded basis: Revenue Currency = USD/);
console.log('PASS unit/currency/scale/rate holds, count and same-basis positives, raw-unit disclosure');
