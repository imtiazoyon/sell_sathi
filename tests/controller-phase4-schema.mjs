// Phase 4 combined migration smoke test using disposable synthetic Market only.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const market=process.env.MARKET_SOURCE;
if(!market)throw Error('Set MARKET_SOURCE');
const read=f=>fs.readFileSync(path.join(market,'backend',f+'.sql'),'utf8');
const db=new PGlite();
try {
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
 await db.exec(read('schema'));await db.exec(read('public_catalog'));
 await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");
 for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_engagement','phase2_addresses','phase2_coupons','chat_order_drafts','controller_agent_order_guard','controller_ai_instructions','controller_inbox','controller_notifications','controller_bulk_catalog','controller_finance','controller_staff'])await db.exec(read(f));
 const users={owner:crypto.randomUUID(),buyer:crypto.randomUUID(),staff:crypto.randomUUID()};
 for(const [k,id] of Object.entries(users))await db.query('insert into auth.users values($1,$2,now(),$3)',[id,k+'@example.invalid',JSON.stringify({name:'Sample '+k})]);
 await db.query('insert into commerce_lab.account_admins values($1)',[users.owner]);
 const set=async k=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[k?users[k]:'']);await db.exec('set role '+(k?'authenticated':'anon'))};
 const rpc=async(n,p=[]) => (await db.query('select public.'+n+'('+p.map((_,i)=>'$'+(i+1)).join(',')+') as v',p)).rows[0].v;
 await set('owner');await rpc('controller_cost_save',[1,0,199]);await rpc('controller_staff_save',['staff@example.invalid',true,false,null,null]);
 await set('buyer');const checkout=await rpc('account_action',['checkout',JSON.stringify({items:[{id:1,quantity:2,price:501,variant_family:null,variant_size:null,variant_color:null}],payment_method:'cod_preview',fulfillment_version:1,delivery_fee_quote:60,preview_ack:true,delivery_address:{name:'Fictional recipient',phone:'01700000000',district:'Dhaka',area:'Demo area',street:'Private address',postal:'',notes:''}}),crypto.randomUUID()]);assert(checkout.order_id);
 await db.exec('reset role');
 const oldTables=(await db.query("select c.relname as name from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='commerce_lab' and c.relkind='r' order by c.relname")).rows.map(x=>x.name);
 const snapshots=async()=>Object.fromEntries(await Promise.all(oldTables.map(async t=>[t,(await db.query('select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text),\'[]\'::jsonb) as rows from commerce_lab.'+t+' x')).rows[0].rows])));
 const before=await snapshots();assert.equal(before.products.length,500);assert.equal(before.orders.length,1);assert.equal(before.order_cost_snapshots.length,1);assert.equal(before.controller_staff_members.length,1);
 const files=['controller_backup','controller_ai_usage','controller_connector_identity'];
 for(const f of files)await db.exec(read(f));
 assert.deepEqual(await snapshots(),before);
 const sec=await db.query("select c.relname as name,c.relrowsecurity as rls,has_table_privilege('anon',c.oid,'select,insert,update,delete') as anon,has_table_privilege('authenticated',c.oid,'select,insert,update,delete') as auth from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='commerce_lab' and c.relkind='r' order by c.relname");
 assert(sec.rows.every(r=>r.rls&&!r.anon&&!r.auth));assert(sec.rows.some(r=>r.name==='controller_ai_usage_day'));
 const fn=(await db.query("select p.proname as name,has_function_privilege('anon',p.oid,'execute') as anon,has_function_privilege('authenticated',p.oid,'execute') as authenticated,p.prosecdef as definer from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('controller_backup_snapshot','controller_ai_usage_report','controller_ai_usage_record','controller_connector_identity') order by p.proname")).rows;
 assert.equal(fn.length,4);assert(fn.every(f=>f.definer===(f.name==='controller_ai_usage_record')));assert(fn.filter(f=>f.name!=='controller_ai_usage_record').every(f=>!f.anon&&f.authenticated));assert(fn.find(f=>f.name==='controller_ai_usage_record').anon&&!fn.find(f=>f.name==='controller_ai_usage_record').authenticated);
 await set('buyer');for(const [n,p] of [['controller_backup_snapshot',[]],['controller_ai_usage_report',[7]],['controller_connector_identity',[]]])await assert.rejects(()=>rpc(n,p));
 await set('staff');for(const [n,p] of [['controller_backup_snapshot',[]],['controller_ai_usage_report',[7]],['controller_connector_identity',[]]])await assert.rejects(()=>rpc(n,p));
 await set('owner');const backup=await rpc('controller_backup_snapshot');assert.equal(backup.products.length,500);assert.equal(backup.orders.length,1);assert.equal(backup.order_costs.length,1);assert(!JSON.stringify(backup).includes('Private address'));assert(!JSON.stringify(backup).includes('01700000000'));const usage=await rpc('controller_ai_usage_report',[7]);assert.equal(usage.rows.length,0);const identity=await rpc('controller_connector_identity');assert.equal(identity.protocol,'salessathi-market-controller');
 await set();await assert.rejects(()=>rpc('controller_ai_usage_record',['invalid','owner','failed',1,0,100,false,false]));await assert.rejects(()=>rpc('controller_backup_snapshot'));await assert.rejects(()=>rpc('controller_connector_identity'));
 console.log('PASS phase4 combined schema: three migrations applied together; every old synthetic table exact snapshot preserved; all private RLS and closed grants; buyer/staff/anonymous gate; owner backup/report/identity; telemetry secret gate.');
} finally {await db.close();}
