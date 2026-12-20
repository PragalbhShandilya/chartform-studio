import http from 'node:http';
// Run from the project root with Node 24. Compile the same Worker as the
// private site, without credentials, in an isolated temporary directory.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const temp=mkdtempSync(join(tmpdir(),'chartform-lab-'));
process.on('exit',()=>rmSync(temp,{recursive:true,force:true}));
process.once('SIGINT',()=>process.exit(0));
execFileSync('python3',['-B','scripts/build_host.py','--output-dir',temp]);
const modulePath=join(temp,'server/index.mjs');
copyFileSync(join(temp,'server/index.js'),modulePath);
const {default:worker}=await import(pathToFileURL(modulePath));
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('drizzle/0000_drag_previews.sql','utf8'));
db.exec(readFileSync('drizzle/0001_canvas_cursor.sql','utf8'));
const DB={prepare(sql){const s=db.prepare(sql);return {bind:(...args)=>({run:()=>({meta:s.run(...args)}),all:()=>({results:s.all(...args)})})}}};
const objects=new Map(),env={DB,BUCKET:{
 async get(key){const file=objects.get(key);return file&&{etag:file.etag,json:async()=>JSON.parse(file.data)}},
 async put(key,data,{onlyIf}){if(objects.get(key)?.etag!==onlyIf.etagMatches)return null;objects.set(key,{data,etag:crypto.randomUUID()});return true},
 async delete(key){objects.delete(key)}
}};
// Local integration fixture. All six ports use the production handler with
// deterministic test users, isolated origins, no live credentials or network.
for(const [i,name] of ['Alex Test','Sam Demo','Riley Test','Observer QA','Taylor QA','Morgan QA'].entries()){
 const port=49851+i,origin='http://127.0.0.1:'+port;
 http.createServer(async(req,res)=>{
  try{
   if(req.headers.host!=='127.0.0.1:'+port||req.url.startsWith('/api/')&&req.url!=='/api/share'){
    res.writeHead(403);res.end();return;
   }
   if(req.url==='/run'){res.setHeader('content-type','text/html');res.end(readFileSync(new URL('./run.html',import.meta.url)));return}
   const chunks=[];for await(const c of req)chunks.push(c);
   const request=new Request(origin+req.url,{method:req.method,headers:{...req.headers,'oai-authenticated-user-id':'local-'+i,'oai-authenticated-user-full-name':name},body:chunks.length?Buffer.concat(chunks):undefined});
   const r=await worker.fetch(request,env,{waitUntil:p=>p.catch(()=>{})});
   if(req.url==='/api/share'&&req.method==='POST'){
    const {op}=JSON.parse(Buffer.concat(chunks));
    const info=await r.clone().json();
    if(op==='create')console.log('Peer link: http://127.0.0.1:49852/?room='+info.room+'#studio');
    if(r.status>=400)console.log(name,op,r.status);
   }
   if(req.url.startsWith('/?qa=')){
    const diag='<script>'+readFileSync(new URL('./bench.js',import.meta.url),'utf8')+'</script>';
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'});
    res.end((await r.text()).replace('</body>',diag+'</body>'));return;
   }
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
  }catch(e){console.log(e.message);res.writeHead(500);res.end()}
 }).listen(port,'127.0.0.1',()=>console.log(name,origin+'/#studio',origin+'/run'));
}
