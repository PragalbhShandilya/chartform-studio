// One ephemeral presenter-control slot per authenticated Site user. Never transports slide data, audio or prompts.
'use strict';
const OPS=new Set(['create','pair','host-poll','phone-state','command','stop','phone-stop']);
const ACTIONS=new Set(['next','previous','smart-pointer','chartform-ai']);
const idOK=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const secretOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(x))),b=>b.toString(16).padStart(2,'0')).join('');
const validState=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')==='ai,count,index,pointer'&&Number.isInteger(x.index)&&Number.isInteger(x.count)&&x.index>=1&&x.count>=x.index&&x.count<=1000&&typeof x.pointer==='boolean'&&typeof x.ai==='boolean';
const status=row=>({connected:!!row.phone_hash,index:row.slide_index,count:row.slide_count,pointer:row.pointer===1,ai:row.ai===1});
const route=async(request,owner,env,json,limitedText)=>{
 if(request.method!=='POST'||request.headers.get('origin')!==new URL(request.url).origin||request.headers.get('content-type')!=='application/json')return json({error:'Invalid remote request'},403);
 if(!owner)return json({error:'Sign in to Chartform first'},401);
 if(!env.DB)return json({error:'Phone remote is available on hosted Chartform only'},503);
 let body;try{const bounded=await limitedText(request,2048,true);if(!bounded)return json({error:'Remote request too large'},413);body=JSON.parse(bounded.text)}catch{return json({error:'Invalid remote request'},400)}
 if(!body||Array.isArray(body)||!OPS.has(body.op))return json({error:'Invalid remote operation'},400);
 const {op,id,token,state,action}=body;
 const keys={create:'op,state',pair:'id,op,token','host-poll':'id,op,state,token','phone-state':'id,op,token',command:'action,id,op,token',stop:'id,op,token','phone-stop':'id,op,token'};
 if(Object.keys(body).sort().join(',')!==keys[op]||(op==='create'||op==='host-poll')&&!validState(state)||op!=='create'&&(!idOK(id)||!secretOK(token))||op==='command'&&!ACTIONS.has(action))return json({error:'Invalid remote request'},400);
 const db=env.DB,now=Date.now(),lease=now+18000;
 try{
  if(op==='create'){
   const key=crypto.randomUUID(),host=secret(),invite=secret();
   await db.prepare('DELETE FROM presenter_remotes WHERE expires<=? OR lease<=?').bind(now,now).run();
   await db.prepare('INSERT INTO presenter_remotes(id,owner,host_hash,invite_hash,invite_expires,phone_hash,expires,lease,slide_index,slide_count,pointer,ai,seq,pending,pending_at) VALUES(?,?,?,?,?,NULL,?,?,?,?,?,?,0,NULL,0) ON CONFLICT(owner) DO UPDATE SET id=excluded.id,host_hash=excluded.host_hash,invite_hash=excluded.invite_hash,invite_expires=excluded.invite_expires,phone_hash=NULL,expires=excluded.expires,lease=excluded.lease,slide_index=excluded.slide_index,slide_count=excluded.slide_count,pointer=excluded.pointer,ai=excluded.ai,seq=0,pending=NULL,pending_at=0').bind(key,owner,await hash(host),await hash(invite),now+120000,now+2*3600000,lease,state.index,state.count,+state.pointer,+state.ai).run();
   return json({id:key,host,invite,inviteExpires:now+120000});
  }
  const digest=await hash(token);
  if(op==='pair'){
   const phone=secret();
   const row=await db.prepare('UPDATE presenter_remotes SET phone_hash=?,invite_hash=NULL WHERE id=? AND owner=? AND invite_hash=? AND invite_expires>? AND expires>? AND lease>? AND phone_hash IS NULL RETURNING phone_hash,slide_index,slide_count,pointer,ai').bind(await hash(phone),id,owner,digest,now,now,now).first();
   return row?json({phone,...status(row)}):json({error:'Link expired, already used, or not for this account'},404);
  }
  if(op==='stop'){
   await db.prepare('DELETE FROM presenter_remotes WHERE id=? AND owner=? AND host_hash=?').bind(id,owner,digest).run();return json({ok:true});
  }
  if(op==='phone-stop'){await db.prepare('DELETE FROM presenter_remotes WHERE id=? AND owner=? AND phone_hash=?').bind(id,owner,digest).run();return json({ok:true});}
  if(op==='host-poll'){
   const row=await db.prepare('UPDATE presenter_remotes SET lease=?,slide_index=?,slide_count=?,pointer=?,ai=? WHERE id=? AND owner=? AND host_hash=? AND expires>? AND lease>? RETURNING phone_hash,slide_index,slide_count,pointer,ai,seq,pending,pending_at').bind(lease,state.index,state.count,+state.pointer,+state.ai,id,owner,digest,now,now).first();
   if(!row)return json({error:'Remote session ended'},404);
   let command=null;
   if(row.pending){
    const claimed=await db.prepare('UPDATE presenter_remotes SET pending=NULL,pending_at=0 WHERE id=? AND owner=? AND host_hash=? AND seq=? AND pending=? AND expires>? AND lease>? RETURNING seq').bind(id,owner,digest,row.seq,row.pending,now,now).first();
    if(claimed&&row.pending_at>now-3500&&ACTIONS.has(row.pending))command={seq:claimed.seq,action:row.pending};
   }
   return json({...status(row),command});
  }
  if(op==='phone-state'){
   const row=await db.prepare('SELECT phone_hash,slide_index,slide_count,pointer,ai FROM presenter_remotes WHERE id=? AND owner=? AND phone_hash=? AND expires>? AND lease>?').bind(id,owner,digest,now,now).first();
   return row?json(status(row)):json({error:'Remote session ended'},404);
  }
  if(op==='command'){
   const row=await db.prepare('UPDATE presenter_remotes SET seq=seq+1,pending=?,pending_at=? WHERE id=? AND owner=? AND phone_hash=? AND expires>? AND lease>? AND (pending IS NULL OR pending_at<=?) RETURNING seq').bind(action,now,id,owner,digest,now,now,now-3500).first();
   if(row)return json({accepted:true});
   const exists=await db.prepare('SELECT 1 AS live FROM presenter_remotes WHERE id=? AND owner=? AND phone_hash=? AND expires>? AND lease>?').bind(id,owner,digest,now,now).first();
   return exists?json({error:'Wait for the previous command'},409):json({error:'Remote session ended'},404);
  }
 }catch{return json({error:'Phone remote is temporarily unavailable'},503)}
 return json({error:'Invalid remote operation'},400);
};
module.exports=route;
