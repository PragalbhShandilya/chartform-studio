'use strict';
const assert=require('node:assert/strict');
const {pairedPlotDomain}=require('../paired-review-scale.js');
const cases=require('./gemma-08-adapted-fixtures.json');
let n=0;
for(const c of cases){
 const r=pairedPlotDomain(c.before,c.after,c.unitBefore,c.unitAfter,c.includeZero);
 assert.equal(r.status,c.expectedStatus,'fixture '+(n+1));
 if(c.domain) assert.deepEqual(r.domain,c.domain);
 if(c.marks) assert.deepEqual(r.marks,c.marks);
 if(c.unit) assert.equal(r.unit,c.unit);
 n++;
}
console.log('PASS adapted Gemma 08 scale fixtures',n,'named cases');
