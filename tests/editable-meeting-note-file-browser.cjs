'use strict';
// Strict local editable meeting text loading, explicit review and unchanged legacy paths.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
(async()=>{let server,browser;try{
 server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost'),p=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(root+path.sep))throw Error('Path');res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-gpu','--disable-background-networking']});
 const c=await browser.newContext({viewport:{width:390,height:780}}),p=await c.newPage(),errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||u.pathname.startsWith('/api/')){external.push(u.href);return r.abort()}return r.continue()});await p.goto(base+'/?qa=isolated#studio');
 await p.waitForFunction(()=>typeof openDeckProject==='function'&&typeof PptxMeetingLocal==='object');
 await p.evaluate(()=>{window.sampleDeck=()=>{const make=i=>({...structuredClone(initial),projectName:'Synthetic file notes',title:i?'FY26 Revenue':'Market overview',type:'bar',headers:['Quarter','Revenue'],rows:[['Q1',24],['Q2',31]],grid:true,legend:true});return {...make(0),deck:{active:0,slides:[null,make(1)]}}};openDeckProject(sampleDeck());DeckReview.meeting()});
 const d=p.locator('#meetingRevisions'),input=d.locator('textarea'),picker=d.locator('input[type=file]'),feedback=d.locator('[data-upload-status]'),review=d.locator('[data-review]'),apply=d.locator('[data-apply]'),edits=d.locator('[data-edit-index]'),snap=()=>p.evaluate(()=>JSON.stringify(serializeDeckProject())),before=await snap();
 await p.evaluate(()=>{window.storeTrace=[];const old=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){storeTrace.push([k,String(v)]);return old.call(this,k,v)}});
 const note='Slide 1: Title: Approved heading\nSlide 2: Hide grid\n\nUNASSIGNED_RAW_NOTE_SENTINEL';const good='Slide 1: Title: Approved heading\nSlide 2: Hide grid';const choose=(text,name='notes.txt')=>picker.setInputFiles({name,mimeType:'text/plain',buffer:Buffer.isBuffer(text)?text:Buffer.from(text)});
 const message=text=>p.waitForFunction(text=>document.querySelector('#meetingRevisions [data-upload-status]')?.textContent.includes(text),text);
 const unchecked=async()=>{assert.equal(await edits.count(),0);assert.equal(await apply.isDisabled(),true);assert.equal(await d.locator('[data-ai]').isVisible(),false)};
 // Manual-only path retains its previous deterministic review defaults.
 await input.fill(good);await review.click();assert.equal(await edits.count(),2);assert.equal(await d.locator('[data-edit-index]:checked').count(),2);
 // TXT/MD file load invalidates prior approvals and leaves exact editable text.
 await choose('\ufeff'+note.replaceAll('\n','\r\n'),'PRIVATE_PARENT/meeting.MD');await message('Notes loaded');assert.equal(await input.inputValue(),note);assert.equal(await picker.inputValue(),'');assert(!(await feedback.textContent()).includes('PRIVATE_PARENT'));assert.equal(await snap(),before);await unchecked();
 assert(await feedback.evaluate(el=>el.getBoundingClientRect().bottom<=el.nextElementSibling.getBoundingClientRect().top+1));
 await review.click();assert.equal(await edits.count(),2);assert.equal(await d.locator('[data-edit-index]:checked').count(),0);assert.equal(await apply.isDisabled(),true);
 // Edits to an imported excerpt retain unchecked review provenance.
 await input.fill(good);await review.click();assert.equal(await d.locator('[data-edit-index]:checked').count(),0);await edits.first().check();assert.equal(await apply.isDisabled(),false);await apply.click();let applied=await snap();assert.notEqual(applied,before);assert(await p.evaluate(()=>state.title==='Approved heading'&&slideDeck[1].project.grid===true));assert(await d.locator('[data-undo]').isVisible());
 // Invalid replacements preserve text and applied project; no stale selected edits.
 for(const [bad,name,expected] of [[Buffer.from([0xc3,0x28]),'bad.txt','UTF-8'],['bad\u200b','hidden.md','invisible'],['\u2800 \n\u2800','braille-blank.txt','visible text'],['\u0301\u093c','marks-only.md','visible text'],['x'.repeat(24001),'long.txt','24,000'],['x'.repeat(96004),'huge.txt','24,000'],[' \n','empty.md','non-empty'],['test','bad.pdf','TXT, MD or DOCX']]){
  await choose(bad,name);await message(expected);assert.equal(await input.inputValue(),good);await unchecked();assert.equal(await snap(),applied);assert(await d.locator('[data-undo]').isEnabled());
 }
 await choose('Slide 1: Title: Á ⠁⠀ नमस्ते','valid-unicode.md');await message('Notes loaded');assert.equal(await input.inputValue(),'Slide 1: Title: Á ⠁⠀ नमस्ते');await unchecked();assert.equal(await snap(),applied);assert(await d.locator('[data-undo]').isEnabled());
 await d.locator('[data-undo]').click();assert.equal(await snap(),before);
 // Delay text reads, prove manual edits and same-name replacements win.
 await p.evaluate(()=>{window.oldBuffer=File.prototype.arrayBuffer;File.prototype.arrayBuffer=async function(){if(this.name==='delayed.txt')await new Promise(r=>setTimeout(r,200));return oldBuffer.call(this)}});
 await choose('late file','delayed.txt');await message('Reading');assert.equal(await review.isDisabled(),true);await input.fill('Slide 1: Title: Manual after wait');await p.waitForTimeout(260);assert.equal(await input.inputValue(),'Slide 1: Title: Manual after wait');assert(await review.isEnabled());await unchecked();
 await choose('late file','delayed.txt');await choose(good,'notes.txt');await message('Notes loaded');await p.waitForTimeout(260);assert.equal(await input.inputValue(),good);await unchecked();
 await choose(note,'notes.txt');await message('Notes loaded');assert.equal(await input.inputValue(),note);
 // A source mutation or same-content replacement cannot receive old file text.
 await choose('stale source','delayed.txt');await p.evaluate(()=>update({title:'Source changed'}));await message('deck changed');assert.equal(await input.inputValue(),note);await unchecked();
 await choose('stale replacement','delayed.txt');await p.evaluate(()=>openDeckProject(sampleDeck()));await p.waitForTimeout(260);assert(!await d.isVisible()||await input.inputValue()===note);
 if(!await d.isVisible())await p.evaluate(()=>DeckReview.meeting());
 await choose('late on route change','delayed.txt');await p.evaluate(()=>history.replaceState(null,'','#ai'));await p.waitForTimeout(260);assert(!await d.isVisible()||await input.inputValue()!=='late on route change');await p.evaluate(()=>history.replaceState(null,'','#studio'));if(!await d.isVisible())await p.evaluate(()=>DeckReview.meeting());
 await choose('late on close','delayed.txt');await message('Reading');await d.locator('[data-close]').click();await p.waitForTimeout(260);assert.equal(await d.count(),0);await p.evaluate(()=>DeckReview.meeting());assert.equal(await input.inputValue(),'');
 // DOCX existing extraction, automatic review and manual defaults are unchanged.
 const docx=execFileSync('python3',['-B','-c','import zipfile,io,sys; b=io.BytesIO(); z=zipfile.ZipFile(b,"w"); z.writestr("word/document.xml",\'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Slide 1: Title: DOCX title</w:t></w:r></w:p></w:body></w:document>\'); z.close(); sys.stdout.buffer.write(b.getvalue())']);
 await picker.setInputFiles({name:'synthetic.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:docx});await edits.first().waitFor();assert.equal(await d.locator('[data-edit-index]:checked').count(),1);assert.equal(await apply.isEnabled(),true);assert.equal(await input.inputValue(),'Slide 1: Title: DOCX title');
 await input.fill(good);await review.click();assert.equal(await d.locator('[data-edit-index]:checked').count(),2);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(!(await p.evaluate(()=>JSON.stringify(storeTrace))).includes('UNASSIGNED_RAW_NOTE_SENTINEL'));assert(!(await snap()).includes('UNASSIGNED_RAW_NOTE_SENTINEL'));console.log('PASS editable TXT/MD strict UTF8, explicit unchecked review (including edited excerpt), selective apply/undo, invalid/pending/stale source/close/retry, manual/DOCX compatibility, no raw note persistence or external requests.');
 await c.close();
 }finally{await browser?.close();server?.closeAllConnections();if(server)await new Promise(r=>server.close(r))}})().catch(error=>{console.error(error);process.exitCode=1});
