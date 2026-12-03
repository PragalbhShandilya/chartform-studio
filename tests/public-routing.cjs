const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('app.js','utf8');
const code=source.slice(source.indexOf('async function interpret('),source.indexOf('async function worldBankChart('));
const context={chartTypeNames:'line|bar',chartTypeFor:type=>type,indicators:[[/unemployment/i,'test']],countries:[[/Canada/i,'CAN','Canada']],worldBankChart:async()=>({connector:'World Bank'}),AbortSignal,Date};
vm.createContext(context);vm.runInContext(code,context);
(async()=>{
 for(const request of ['Chart Canada unemployment in 2020 using Statistics Canada','Chart Canada unemployment in 2020','Chart Canada monthly unemployment in 2020 using World Bank','Chart Canada unemployment in 2020, not World Bank'])await assert.rejects(()=>context.interpret(request),/source-aware/);
 assert.equal((await context.interpret('Chart Canada unemployment from 2020 to 2023 using World Bank')).connector,'World Bank');
 const supplied=await context.interpret('Bar chart: North 15, South 28');assert.equal(supplied.rows[1][1],28);
 console.log('Public routing passed: explicit publisher and frequency are preserved; local supplied values still work.');
})().catch(error=>{console.error(error);process.exitCode=1;});
