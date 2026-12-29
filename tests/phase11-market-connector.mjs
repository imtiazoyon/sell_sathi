import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href:'@electric-sql/pglite');const db=new PGlite();await db.waitReady;
const read=f=>readFileSync(new URL('../backend/reference-market/'+f+'.sql',import.meta.url),'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 await db.exec(read('schema'));await db.exec(read('public_catalog'));await db.exec("insert into commerce_lab.templates select n,'Synthetic SKU '||n,'fixture',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_coupons','chat_order_drafts','controller_inbox','controller_finance','controller_ai_instructions','controller_staff','controller_backup','controller_ai_usage','controller_notifications','controller_bulk_catalog','controller_connector_identity'])await db.exec(read(f));
 await db.exec(readFileSync(new URL('../backend/candidate-market/controller_native_chat_send.sql',import.meta.url),'utf8'));await db.exec(`insert into auth.users values('00000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),('00000000-0000-4000-8000-000000000002','buyer@example.invalid',now(),'{}');insert into commerce_lab.account_admins values('00000000-0000-4000-8000-000000000001');`);
 const auth=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000000${id}',false);`);
 const one=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];const key=n=>'11000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const coupon=(p,k)=>one('select public.account_coupon_save($1::jsonb,$2::uuid)',[JSON.stringify(p),k]);const ordinary=(op,p,k)=>one('select public.account_action($1,$2::jsonb,$3::uuid)',[op,JSON.stringify(p),k]);
 const guard=(op,p,e,k)=>one('select public.account_agent_order($1,$2::jsonb,$3::jsonb,$4::uuid)',[op,JSON.stringify(p),JSON.stringify(e),k]);const snapshot=()=>one('select public.account_snapshot()');const expected=o=>Object.fromEntries(['status','paid','fulfillment_version','fulfillment_status','refund_status','fulfillment_events'].map(k=>[k,o[k]]));



 const proof=()=>one('select public.controller_connector_identity()');
 await auth(1);const ok=await proof();assert.equal(ok.protocol,'salessathi-market-controller');assert.equal(ok.version,1);assert.match(ok.workspace_id,/^[a-f0-9-]{36}$/);
 await auth(2);await assert.rejects(()=>proof(),/administrator/);await assert.rejects(()=>one('select count(*) from commerce_lab.products'),/permission denied/);
 await db.exec('reset role;grant execute on function public.account_snapshot() to anon');await auth(1);await assert.rejects(()=>proof(),/incomplete or unsafe/);
 await db.exec('reset role;revoke execute on function public.account_snapshot() from anon;grant select on commerce_lab.products to authenticated');await auth(1);await assert.rejects(()=>proof(),/private storage/);
 await db.exec('reset role;revoke select on commerce_lab.products from authenticated');await auth(1);assert.deepEqual(await proof(),ok);
 console.log('PASS actual complete connector identity and workspace pin; buyer, direct table read, unsafe public RPC grant, unsafe table grant denial and safe recovery.');
}finally{await db.close()}
