// Actual bundled Worker, real SQLite statements in memory, and synthetic Site identity. No external fetches.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,copyFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const tmp=mkdtempSync(join(tmpdir(),'chartform-remote-host-'));
const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0002_presenter_remote.sql','utf8'));
const DB={prepare(sql){const s=db.prepare(sql);return {bind(...args){return {async first(){return s.get(...args)??null},async run(){return s.run(...args)}}}}}};
const origin='https://synthetic.invalid',owner='synthetic-owner',other='synthetic-other',state={index:1,count:3,pointer:false,ai:false},originalNow=Date.now,now=originalNow();let time=now;
try{
 execFileSync('python3',['-B','scripts/build_host.py','--output-dir',tmp]);const mod=join(tmp,'server/index.mjs');copyFileSync(join(tmp,'server/index.js'),mod);const {default:worker}=await import(pathToFileURL(mod));Date.now=()=>time;
 const req=async(body,{user=owner,from=origin,method='POST',env={DB}}={})=>{const headers={'content-type':'application/json',origin:from};if(user!==null)headers['oai-authenticated-user-id']=user;const r=await worker.fetch(new Request(origin+'/api/presenter-remote',{method,headers,...(method==='POST'?{body:JSON.stringify(body)}:{})}),env);assert.equal(r.headers.get('cache-control'),'no-store');return {status:r.status,body:await r.json()}};
 const create=()=>req({op:'create',state});
 assert.equal((await req({op:'create',state},{user:null})).status,401);assert.equal((await req({op:'create',state},{user:'a,b'})).status,401);assert.equal((await req({op:'create',state},{from:'https://other.invalid'})).status,403);
 assert.equal((await req({op:'create',state},{env:{}})).status,503);assert.equal((await req({op:'create',state:{...state,slides:['secret']}})).status,400);
 const c=(await create()).body;assert.match(c.id,/^[a-f0-9-]{36}$/);assert.match(c.host,/^[a-f0-9]{64}$/);assert.match(c.invite,/^[a-f0-9]{64}$/);assert.notEqual(c.host,c.invite);
 const stored=db.prepare('SELECT * FROM presenter_remotes').get();assert.notEqual(stored.host_hash,c.host);assert.notEqual(stored.invite_hash,c.invite);
 const pair=token=>req({op:'pair',id:c.id,token});
 assert.equal((await req({op:'pair',id:c.id,token:c.invite},{user:other})).status,404);assert.equal((await pair(c.host)).status,404);
 const claimed=await pair(c.invite);assert.equal(claimed.status,200);assert.equal(claimed.body.index,1);const phone=claimed.body.phone;assert.match(phone,/^[a-f0-9]{64}$/);assert.equal((await pair(c.invite)).status,404);
 const command=(action,token=phone,user=owner)=>req({op:'command',id:c.id,token,action},{user});const poll=(s=state)=>req({op:'host-poll',id:c.id,token:c.host,state:s});const phoneState=()=>req({op:'phone-state',id:c.id,token:phone});
 assert.equal((await command('next',phone,other)).status,404);assert.equal((await command('next',c.host)).status,404);assert.equal((await command('submit-ai')).status,400);
 assert.equal((await req({op:'host-poll',id:c.id,token:phone,state})).status,404);assert.equal((await req({op:'phone-state',id:c.id,token:c.host})).status,404);
 assert.equal((await command('next')).status,200);assert.equal((await command('next')).status,409);const applied=(await poll()).body;assert.deepEqual(applied.command,{seq:1,action:'next'});assert.equal((await poll()).body.command,null);
 const s={...state,index:2,pointer:true,ai:true};assert.equal((await poll(s)).body.index,2);assert.deepEqual((await phoneState()).body,{connected:true,index:2,count:3,pointer:true,ai:true});
 for(const action of ['previous','smart-pointer','chartform-ai']){assert.equal((await command(action)).status,200);assert.equal((await poll(s)).body.command.action,action)}
 assert.equal((await command('next')).status,200);time+=3600;assert.equal((await poll(s)).body.command,null,'stale command discarded');
 assert.equal((await req({op:'stop',id:c.id,token:phone})).status,200);assert.equal((await phoneState()).status,200,'wrong role cannot disconnect host');
 assert.equal((await req({op:'phone-stop',id:c.id,token:phone},{user:other})).status,200);assert.equal((await phoneState()).status,200);
 assert.equal((await req({op:'phone-stop',id:c.id,token:phone})).status,200);assert.equal((await poll()).status,404);assert.equal(db.prepare('SELECT COUNT(*) n FROM presenter_remotes').get().n,0);
 const a=(await create()).body,b=(await create()).body;assert.notEqual(a.id,b.id);assert.equal((await req({op:'pair',id:a.id,token:a.invite})).status,404);assert.equal(db.prepare('SELECT COUNT(*) n FROM presenter_remotes').get().n,1);
 time+=18001;assert.equal((await req({op:'pair',id:b.id,token:b.invite})).status,404);assert.equal((await req({op:'host-poll',id:b.id,token:b.host,state})).status,404);
 const exp=(await create()).body;for(let i=0;i<8;i++){time+=16000;assert.equal((await req({op:'host-poll',id:exp.id,token:exp.host,state})).status,200)}assert.equal((await req({op:'pair',id:exp.id,token:exp.invite})).status,404);
 assert.equal((await req({op:'stop',id:exp.id,token:exp.host})).status,200);assert.equal(db.prepare('SELECT COUNT(*) n FROM presenter_remotes').get().n,0);
 console.log('Remote Worker: origin, identity, role tokens, one-time pairing, bounded commands, at-most-once claims, expiration, replacements, and disconnects passed.');
}finally{Date.now=originalNow;db.close();rmSync(tmp,{recursive:true,force:true})}
