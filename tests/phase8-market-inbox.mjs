import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href:'@electric-sql/pglite');const db=new PGlite();await db.waitReady;
const read=f=>readFileSync(new URL('../backend/reference-market/'+f+'.sql',import.meta.url),'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 await db.exec(read('schema'));await db.exec(read('public_catalog'));await db.exec("insert into commerce_lab.templates select n,'Synthetic SKU '||n,'fixture',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_coupons','chat_order_drafts','controller_inbox'])await db.exec(read(f));
 await db.exec(readFileSync(new URL('../backend/candidate-market/controller_native_chat_send.sql',import.meta.url),'utf8'));await db.exec(`insert into auth.users values('00000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),('00000000-0000-4000-8000-000000000002','buyer@example.invalid',now(),'{}');insert into commerce_lab.account_admins values('00000000-0000-4000-8000-000000000001');`);
 const auth=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000000${id}',false);`);
 const one=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];const key=n=>'11000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const coupon=(p,k)=>one('select public.account_coupon_save($1::jsonb,$2::uuid)',[JSON.stringify(p),k]);const ordinary=(op,p,k)=>one('select public.account_action($1,$2::jsonb,$3::uuid)',[op,JSON.stringify(p),k]);
 const guard=(op,p,e,k)=>one('select public.account_agent_order($1,$2::jsonb,$3::jsonb,$4::uuid)',[op,JSON.stringify(p),JSON.stringify(e),k]);const snapshot=()=>one('select public.account_snapshot()');const expected=o=>Object.fromEntries(['status','paid','fulfillment_version','fulfillment_status','refund_status','fulfillment_events'].map(k=>[k,o[k]]));

 const send=(thread,text,k,guarded=false)=>one('select public.'+(guarded?'controller_native_chat_send':'market_chat_send')+'($1::uuid,$2,$3::uuid)',[thread,text,k]);const list=()=>one('select public.market_chat_list()');const history=(id,before=null)=>one('select public.market_chat_history($1::uuid,$2::bigint)',[id,before]);
 await auth(2);const incoming=await send(null,'Synthetic product question',key(10));const thread=incoming.thread_id;assert.equal(incoming.sender_role,'buyer');await assert.rejects(()=>send(thread,'Impersonate human',key(11),true),/administrator/);
 await auth(1);let t=(await list()).find(x=>x.id===thread);assert.equal(t.unread_count,1);
 const reply=await send(thread,'Synthetic admin reply',key(12),true);assert.equal(reply.sender_role,'admin');assert.deepEqual(await send(thread,'Synthetic admin reply',key(12),true),reply);await assert.rejects(()=>send(thread,'changed',key(12),true),/key|changed|conflict/i);
 t=(await list()).find(x=>x.id===thread);assert.ok(t.human_until);assert.equal(t.ai_wait_until,null);
 const p=await history(thread);assert.deepEqual(p.messages.map(x=>x.sender_role),['buyer','admin']);const older=await history(thread,reply.id);assert.equal(older.messages.length,1);
 await assert.rejects(()=>one('select public.market_chat_mark_read($1::uuid,$2)',[thread,reply.id]),/unavailable/);
 const readResult=await one('select public.market_chat_mark_read($1::uuid,$2)',[thread,incoming.id]);assert.equal(readResult.unread_count,0);
 assert.equal((await one('select public.market_chat_customer_history($1::uuid)',[thread])).total_orders,0);
 await db.exec("reset role;insert into auth.users values('00000000-0000-4000-8000-000000000003','second@example.invalid',now(),'{}')");
 await auth(3);const other=await send(null,'Other synthetic buyer',key(20));assert.notEqual(other.thread_id,thread);await assert.rejects(()=>history(thread),/unavailable/);await assert.rejects(()=>send(thread,'cross customer',key(21),true),/administrator/);await assert.rejects(()=>one('select public.market_chat_customer_history($1::uuid)',[thread]),/administrator/);
 await auth(1);assert.equal((await history(other.thread_id)).messages.length,1);await db.exec("reset role;delete from commerce_lab.account_admins where user_id='00000000-0000-4000-8000-000000000001'");
 await auth(1);await assert.rejects(()=>send(other.thread_id,'demoted',key(22),true),/administrator/);
 await db.exec('reset role;set role anon');await assert.rejects(()=>send(thread,'anonymous',key(23),true),/permission denied/);
 console.log('PASS actual isolated Market Inbox: verified-admin reply + replay, human priority, role attribution, history cursor, exact inbound watermark, buyer isolation and demotion/anon guard');
}finally{await db.close()}
