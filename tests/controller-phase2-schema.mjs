// Combined migration smoke test, using isolated synthetic Market database.
// No production endpoints or real accounts.
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const market=process.env.MARKET_SOURCE;
if(!market)throw Error('Set MARKET_SOURCE');
const read=f=>fs.readFileSync(path.join(market,'backend',f+'.sql'),'utf8');
const db=new PGlite();
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
 await db.exec(read('schema'));await db.exec(read('public_catalog'));
 await db.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");
 for(const f of ['account_auth','account_checkout','account_chat','customer_ai_chat','customer_ai_timer','phase1_fulfillment','phase2_variants','phase2_engagement','phase2_addresses','phase2_coupons','chat_order_drafts','controller_agent_order_guard','controller_ai_instructions','controller_inbox','controller_notifications'])await db.exec(read(f));
 const oldTables=['products','orders','order_items','actions','chat_messages','ai_instruction_profiles','chat_admin_reads','customer_ai_jobs'];
 const counts=async()=>Object.fromEntries(await Promise.all(oldTables.map(async t=>[t,(await db.query('select count(*)::int as n from commerce_lab.'+t)).rows[0].n])));
 const before=await counts();
 const phase2Files=fs.readdirSync(path.join(market,'backend')).filter(f=>['controller_finance.sql','controller_bulk_catalog.sql','controller_staff.sql'].includes(f)).sort();
 assert.equal(phase2Files.length,3);
 for(const f of phase2Files)await db.exec(read(f.replace(/\.sql$/,'')));
 assert.deepEqual(await counts(),before);
 const security=await db.query("select c.relname as name,c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='commerce_lab' and c.relkind='r' and (c.relname like 'controller_staff_%' or c.relname in ('product_costs','order_cost_snapshots','business_expenses')) order by c.relname");
 assert.equal(security.rows.length,5);assert(security.rows.every(r=>r.rls));
 for(const {name} of security.rows){
   for(const role of ['anon','authenticated']){
    const v=(await db.query("select has_table_privilege($1,$2,'select') as r,has_table_privilege($1,$2,'insert') as i,has_table_privilege($1,$2,'update') as u,has_table_privilege($1,$2,'delete') as d",[role,'commerce_lab.'+name])).rows[0];
    assert.deepEqual(v,{r:false,i:false,u:false,d:false});
   }
 }
 const fn=(await db.query("select p.proname as name,has_function_privilege('anon',p.oid,'execute') as anon,has_function_privilege('authenticated',p.oid,'execute') as authenticated,p.prosecdef as definer from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and (p.proname like 'controller_staff_%' or p.proname in ('account_bulk_catalog','controller_cost_save','controller_expense_add','controller_expense_void','controller_finance_report')) order by p.proname")).rows;
 assert.equal(fn.length,9);assert(fn.every(f=>!f.anon&&f.authenticated&&!f.definer));
 console.log('PASS controller phase2 combined schema: old table counts unchanged; all finance and staff tables private/RLS; nine new RPCs authenticated only and security invoker; all new migrations applied together.');
}finally{await db.close()}
