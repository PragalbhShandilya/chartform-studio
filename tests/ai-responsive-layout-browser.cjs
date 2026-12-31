'use strict';
const A=require('node:assert/strict'),{chromium,chromeBin}=require('./helpers/browser-env.cjs').resolveBrowser(),{spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),mode='ai-layout',out=process.env.COMPOSER_EVIDENCE;
(async()=>{let b,s;try{
s=spawn('python3',['-B','-c','import sys; from pathlib import Path; from scripts import serve; s=serve.PreviewServer(0,Path.cwd(),(sys.executable,"-c","raise SystemExit(1)"),{});print(s.server_port,flush=True);s.serve_forever()'],{cwd:root,stdio:['ignore','pipe','ignore']});
const port=await new Promise((ok,no)=>{s.stdout.once('data',x=>ok(Number(x.toString().trim())));s.once('exit',no)}),base='http://127.0.0.1:'+port;
b=await chromium.launch({executablePath:chromeBin,headless:true,args:['--disable-gpu','--disable-background-networking']});
const ctx=await b.newContext({reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[],requests=[],results=[];
p.on('pageerror',e=>errors.push(String(e)));await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base&&u.pathname==='/api/status'&&r.request().method()==='GET')return r.fulfill({json:{ready:false}});if(u.origin!==base||u.pathname.startsWith('/api/')){requests.push(u.href);return r.abort()}return r.continue()});
await p.goto(base+'/?qa=isolated#ai');await p.waitForFunction(()=>studioRecoveryReady&&!datasetRestoring&&document.querySelector('#aiConversationVoiceHost details'));
const dims=[[320,568],[390,844],[768,480],[1440,900],[1710,480],[1920,1080]];
const measure=async(stage,w,h)=>{await p.setViewportSize({width:w,height:h});await p.waitForTimeout(100);A.equal(await p.locator('#openTwoSourceAI').count(),0);const d=await p.evaluate(()=>{const selectors=['#aiView','#aiView>.top','#aiView .studio-nav','#aiView .ai-workspace','.ai-conversation','.ai-workspace-tools','#aiOpenChats','#aiHeading','.ai-chat-card','.ai-chat-box','#aiMessages','#aiForm','#aiPrompt','#aiOutputMode','#aiUpload','#aiConversationVoiceHost','#aiSend','#aiConnectionNote','#aiChartPanel','#aiChart','#aiSplitDivider','#aiCloseResult','#aiEditResult'];const rect=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return e.getClientRects().length?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),sw:e.scrollWidth,cw:e.clientWidth,sh:e.scrollHeight,ch:e.clientHeight}:null};return {doc:{w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight},bounds:Object.fromEntries(selectors.map(s=>[s,rect(s)]))}});results.push({stage,w,h,...d});if(out&&[[320,568],[1440,900],[1710,480]].some(a=>a[0]===w&&a[1]===h)) await p.screenshot({path:path.join(out,mode+'-'+stage+'-'+w+'x'+h+'.png')});};
for(const [w,h] of dims) await measure('empty',w,h);
await p.evaluate(()=>{chatHistory.push(...Array.from({length:12},(_,i)=>({role:i%2?'assistant':'user',message:i%2?'Synthetic review response '+i+'. Values are illustrative, not linked. A long response to test readable wrapping and scrolling. '.repeat(3):'Synthetic question '+i+': review the selected sales chart.'})));renderAIConversation();renderAIChart();});
for(const [w,h] of dims) await measure('chat',w,h);
await p.evaluate(()=>{const c={...structuredClone(initial),title:'Synthetic responsive chart',type:'bar',headers:['Month','Revenue'],rows:[['Jan',5],['Feb',0],['Mar',-1]],source:'Synthetic local'};openDeckProject(c);aiHasResult=true;aiChartDismissed=false;renderAIChart()});
await p.locator('#aiChartPanel').waitFor({state:'visible'});
for(const [w,h] of dims) await measure('split',w,h);
await p.locator('#aiPrompt').fill('Line one\n'+('A longer draft should wrap and scroll without shifting the controls. '.repeat(12)));for(const [w,h] of dims)await measure('draft',w,h);
for(const v of results){
 const {bounds:b,w,h,stage}=v,form=b['#aiForm'],note=b['#aiConnectionNote'],mic=b['#aiConversationVoiceHost'],send=b['#aiSend'],log=b['#aiMessages'],result=b['#aiChartPanel'];
 A(v.doc.w<=w+1&&form.sw<=form.cw+1&&form.x>=0&&form.x+form.w<=w+1,JSON.stringify(v));
 A(mic.w>=44&&send.w>=44&&Math.abs(mic.y-send.y)<=1&&send.x-mic.x-mic.w>=-1&&send.x-mic.x-mic.w<=12);
 A(form.y+form.h<=note.y&&note.y+note.h<=h+1,JSON.stringify(v));
 if(stage==='split'||stage==='draft'){if(w<=850){A(note.y+note.h<=result.y&&log.h>=75,JSON.stringify(v));A(b['#aiView .ai-workspace'].sh>=result.y+result.h-b['#aiView .ai-workspace'].y-1)}else A(form.x+form.w<=result.x);}
}
const original=await p.locator('#aiPrompt').inputValue();
for(const [w,h] of [[320,568],[768,480]]){
 await p.setViewportSize({width:w,height:h});
 await p.locator('#aiCloseResult').scrollIntoViewIfNeeded();
 A(await p.locator('.ai-workspace').evaluate(e=>e.scrollTop>0));
 if(out)await p.screenshot({path:path.join(out,'ai-layout-chart-scroll-'+w+'.png')});
 await p.locator('#aiCloseResult').click();
 A(await p.locator('#aiChartPanel').isHidden());
 await p.locator('#aiShowResult').click();
 A(await p.locator('#aiChartPanel').isVisible());
 A.equal(await p.locator('#aiPrompt').inputValue(),original);
}
A.deepEqual(errors,[]);A.deepEqual(requests,[]);console.log('PASS six AI viewport sizes × four states, no overlap, 44px adjacent controls, protected note and scrollable result, no provider');
await ctx.close();}finally{await b?.close();s?.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
