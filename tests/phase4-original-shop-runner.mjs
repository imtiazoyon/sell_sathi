import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href:'@electric-sql/pglite');
const db=new PGlite();await db.waitReady;const read=f=>readFileSync(new URL('../backend/reference-original/'+f,import.meta.url),'utf8');
try{
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,aud text,role text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;`);
  for(const f of ['001_initial.sql','001b_private_schema.sql','002_authenticated_pilot_api.sql','004_business_agent.sql'])await db.exec((f==='001b_private_schema.sql'?'begin;':'')+read(f)+(f==='001b_private_schema.sql'?'commit;':''));
  const cron=read('005_business_agent_cron.sql');assert.match(cron,/cron\.schedule\('salessathi-agent-hourly','0 \* \* \* \*','SELECT salessathi\.agent_run_enabled\(\);'\)/);assert.match(read('004_business_agent.sql'),/FROM salessathi\.products/);assert.ok(!read('004_business_agent.sql').includes('commerce_lab.'));
  await db.exec(`insert into auth.users values('00000000-0000-0000-0000-000000000001','authenticated','authenticated'),('00000000-0000-0000-0000-000000000002','authenticated','authenticated'),('00000000-0000-0000-0000-000000000003','authenticated','authenticated');`);
  const auth=async id=>{await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000${id}',false);`);};
  const one=async(q,params=[])=>Object.values((await db.query(q,params)).rows[0])[0];
  await auth(1);const s=await one(`select public.ss_create_shop('Synthetic original A')`),p=await one(`select public.ss_save_product($1,'Item',45050,8,null)`,[s]);
  let a=await one('select public.ss_agent_snapshot($1)',[s]);assert.equal(a.enabled,false);assert.equal(a.last_run,null);
  a=await one('select public.ss_agent_set_rules($1,true,3)',[s]);assert.equal(a.enabled,true);const initial=a.last_run.checked_at;assert.equal(a.last_run.alerts.low_stock.length,0);
  await auth(2);const s2=await one(`select public.ss_create_shop('Synthetic original B')`);await one(`select public.ss_save_product($1,'B item',100,1,null)`,[s2]);
  // Other shop cannot read or mutate the opted-in shop.
  await assert.rejects(()=>one('select public.ss_agent_snapshot($1)',[s]));await assert.rejects(()=>one('select public.ss_agent_set_rules($1,false,1)',[s]));
  // Staff can inspect but never mutate rule or execute a manual run.
  await db.exec('reset role');await db.query(`insert into salessathi.shop_members(shop_id,user_id,role) values($1,'00000000-0000-0000-0000-000000000003','staff')`,[s]);await auth(3);assert.equal((await one('select public.ss_agent_snapshot($1)',[s])).role,'staff');await assert.rejects(()=>one('select public.ss_agent_set_rules($1,true,3)',[s]));await assert.rejects(()=>one('select public.ss_agent_run($1)',[s]));
  await auth(1);await one(`select public.ss_save_product($1,'Item',45050,2,$2)`,[s,p]);
  const before=await one('select public.ss_agent_snapshot($1)',[s]);assert.equal(before.last_run.checked_at,initial);assert.equal(before.last_run.alerts.low_stock.length,0);assert.equal(before.metrics.low_stock[0].stock,2);
  // Simulated scheduler tick invokes the exact deployed migration's function with no app principal or client request.
  await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);");await new Promise(r=>setTimeout(r,30));await db.exec('select salessathi.agent_run_enabled();');
  await auth(1);const later=await one('select public.ss_agent_snapshot($1)',[s]);assert.ok(Date.parse(later.last_run.checked_at)>Date.parse(initial));assert.equal(later.last_run.alerts.low_stock[0].stock,2);
  await auth(2);assert.equal((await one('select public.ss_agent_snapshot($1)',[s2])).last_run,null);
  await auth(1);const off=await one('select public.ss_agent_set_rules($1,false,3)',[s]);assert.equal(off.enabled,false);await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);select salessathi.agent_run_enabled();");await auth(1);assert.equal((await one('select public.ss_agent_snapshot($1)',[s])).last_run.checked_at,off.last_run.checked_at);
  console.log('PASS actual isolated PostgreSQL WASM: owner setting, no client principal during exact runner call, last-checked time and alerts update, opt-out unchanged, other shop and staff denied. Cron service execution itself NOT tested.');
}finally{await db.close();}
