import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href:'@electric-sql/pglite');const db=new PGlite();await db.waitReady;
const read=f=>readFileSync(new URL('../backend/reference-market/'+f+'.sql',import.meta.url),'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 await db.exec(read('schema'));await db.exec(read('public_catalog'));await db.exec("insert into commerce_lab.templates select n,'Synthetic SKU '||n,'fixture',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_coupons','chat_order_drafts','controller_inbox','voice_call_records','human_voice_calls'])await db.exec(read(f));
 await db.exec(readFileSync(new URL('../backend/candidate-market/controller_native_chat_send.sql',import.meta.url),'utf8'));await db.exec(`insert into auth.users values('00000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),('00000000-0000-4000-8000-000000000002','buyer@example.invalid',now(),'{}');insert into commerce_lab.account_admins values('00000000-0000-4000-8000-000000000001');`);
 const auth=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000000${id}',false);`);
 const one=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];const key=n=>'11000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const coupon=(p,k)=>one('select public.account_coupon_save($1::jsonb,$2::uuid)',[JSON.stringify(p),k]);const ordinary=(op,p,k)=>one('select public.account_action($1,$2::jsonb,$3::uuid)',[op,JSON.stringify(p),k]);
 const guard=(op,p,e,k)=>one('select public.account_agent_order($1,$2::jsonb,$3::jsonb,$4::uuid)',[op,JSON.stringify(p),JSON.stringify(e),k]);const snapshot=()=>one('select public.account_snapshot()');const expected=o=>Object.fromEntries(['status','paid','fulfillment_version','fulfillment_status','refund_status','fulfillment_events'].map(k=>[k,o[k]]));


 const send=(thread,text,k)=>one('select public.market_chat_send($1::uuid,$2,$3::uuid)',[thread,text,k]);
 const create=(id,thread,device)=>one('select public.market_human_call_create($1::uuid,$2::uuid,$3::uuid)',[id,thread,device]);
 const poll=(id,device)=>one('select public.market_human_call_poll($1::uuid,$2::uuid)',[id,device]);
 const action=(id,dev,act,description=null)=>one('select public.market_human_call_action($1::uuid,$2::uuid,$3,$4::jsonb)',[id,dev,act,description==null?null:JSON.stringify(description)]);
 const history=thread=>one('select public.market_human_call_history($1::uuid)',[thread]);
 await db.exec("reset role;insert into auth.users values('00000000-0000-4000-8000-000000000003','otherbuyer@example.invalid',now(),'{}'),('00000000-0000-4000-8000-000000000004','otheradmin@example.invalid',now(),'{}');insert into commerce_lab.account_admins values('00000000-0000-4000-8000-000000000004')");
 const buyerDev=key(91),adminDev=key(92),otherDev=key(93),id=key(101),reverse=key(102),fallback=key(103);
 await auth(2);const thread=(await send(null,'Synthetic call test',key(80))).thread_id;
 const created=await create(id,null,buyerDev);assert.equal(created.phase,'ringing');assert.equal(created.direction,'buyer');assert.ok(Date.parse(created.ring_until)-Date.parse(created.server_now)<=10000);
 await assert.rejects(()=>action(id,buyerDev,'fallback'),/cannot claim/);
 await auth(1);assert.equal((await poll(null,adminDev)).id,id);const accepted=await action(id,adminDev,'accept');assert.equal(accepted.phase,'human');assert.equal(accepted.mine,true);
 await auth(4);assert.equal(await poll(id,otherDev),null);await assert.rejects(()=>action(id,otherDev,'accept'),/unavailable/);
 await auth(2);await assert.rejects(()=>action(id,buyerDev,'fallback'),/cannot claim/);const offer={type:'offer',sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'};await action(id,buyerDev,'offer',offer);
 await auth(1);assert.deepEqual((await poll(id,adminDev)).offer,offer);const answer={type:'answer',sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'};await action(id,adminDev,'answer',answer);
 await auth(3);assert.equal(await poll(id,otherDev),null);await assert.rejects(()=>action(id,otherDev,'end'),/unavailable/);
 await auth(2);assert.deepEqual((await poll(id,buyerDev)).answer,answer);await action(id,buyerDev,'connected');await action(id,buyerDev,'end');const h=await history(thread);assert.equal(h[0].direction,'buyer');assert.equal(h[0].kind,'human');assert.ok(h[0].duration_seconds>=0);
 await auth(1);const outgoing=await create(reverse,thread,adminDev);assert.equal(outgoing.direction,'admin');assert.equal(outgoing.phase,'ringing');
 await auth(2);assert.equal((await poll(null,buyerDev)).id,reverse);await action(reverse,buyerDev,'accept');
 await auth(1);await action(reverse,adminDev,'offer',offer);await auth(2);await action(reverse,buyerDev,'answer',answer);await auth(1);await action(reverse,adminDev,'connected');await action(reverse,adminDev,'end');assert.equal((await history(thread)).find(x=>x.id===reverse).direction,'admin');
 await auth(2);await create(fallback,null,buyerDev);await db.exec("reset role;update commerce_lab.human_voice_calls set created_at=clock_timestamp()-interval '12 seconds',ring_until=clock_timestamp()-interval '1 second' where id='"+fallback+"'");
 await auth(1);await assert.rejects(()=>action(fallback,adminDev,'accept'),/no longer ringing/);
 await auth(2);assert.equal((await action(fallback,buyerDev,'fallback')).phase,'ai');await auth(1);assert.equal(await poll(fallback,adminDev),null);
 await auth(2);await action(fallback,buyerDev,'ai_unavailable');
 await db.exec('reset role');assert.equal(await one("select count(*)::int from commerce_lab.human_voice_calls where phase='ended' and (offer is not null or answer is not null)"),0);
 await auth(3);assert.deepEqual(await history(thread),[]);
 console.log('PASS actual isolated call signalling: 10s buyer window, early fallback refused, one human wins, offer/answer scoped, reverse call, timeout AI claim, summary caller direction, no retained SDP, other buyer isolation. No actual audio.');
}finally{await db.close()}
