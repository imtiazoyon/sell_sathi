import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const ids=['boutique','editorial','seasonal','recipe','dining','daily','stylist','artisan'];
const templates=['boutique-edit','editorial-fashion','seasonal-grocery','recipe-hub','premium-dining','daily-grocery','personal-stylist','artisan-collection'];
const [owner,other,staff,unverified,buyer,linkedBusiness,link,workspace,otherBusiness,otherLink,otherWorkspace]=Array.from({length:11},()=>crypto.randomUUID());
const stores=ids.map(()=>crypto.randomUUID()),sessions=new Map([owner,other,staff,unverified,buyer].map(u=>[u,crypto.randomUUID()]));
const common=`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean default false,banned_until timestamptz);create table auth.sessions(id uuid primary key,user_id uuid references auth.users,not_after timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;`;
const init=async db=>{await db.exec(common);for(const [u,s] of sessions){await db.query("insert into auth.users values($1,case when $2 then null else now() end,false,null)",[u,u===unverified]);await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[s,u])}};
const run=(db,user,sql,args=[],role='authenticated',sid=sessions.get(user))=>db.transaction(async tx=>{
 await tx.exec('set local role '+role);
 await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[user??'',JSON.stringify({session_id:sid})]);
 return (await tx.query(sql,args)).rows[0]?.v;
});
const main=new PGlite(),market=new PGlite();
try{
 await init(main);await init(market);
 await main.exec("create schema salessathi;create table salessathi.shop_members(shop_id bigint,user_id uuid,role text);create schema ss_platform_controller;create table ss_platform_controller.legacy_shop_links(business_id uuid,legacy_shop_id bigint,linked_by uuid);create table ss_platform_controller.memberships(business_id uuid,user_id uuid,role text);create table ss_platform_controller.market_links(business_id uuid,id uuid,market_workspace uuid,linked_by uuid,sealed_token text);create table ss_platform_controller.website_drafts(business_id uuid,id uuid,domain_label text,template_id text);create table ss_platform_controller.website_connections(business_id uuid,id uuid,name text,mode text,state text);");
 await main.query("insert into salessathi.shop_members values(10,$1,'owner'),(11,$1,'owner'),(10,$2,'staff'),(12,$3,'owner'),(13,$4,'owner')",[owner,staff,other,unverified]);
 await main.query("insert into ss_platform_controller.legacy_shop_links values($1,10,$2),($3,12,$4)",[linkedBusiness,owner,otherBusiness,other]);
 await main.query("insert into ss_platform_controller.memberships values($1,$2,'owner'),($1,$3,'staff'),($4,$5,'owner')",[linkedBusiness,owner,staff,otherBusiness,other]);
 await main.query("insert into ss_platform_controller.market_links values($1,$2,$3,$4,'never-return-this'),($5,$6,$7,$8,'other-secret')",[linkedBusiness,link,workspace,owner,otherBusiness,otherLink,otherWorkspace,other]);
 for(let i=0;i<8;i++){await main.query('insert into ss_platform_controller.website_drafts values($1,$2,$3,$4)',[linkedBusiness,stores[i],'ss-demo-'+ids[i],templates[i]]);await main.query("insert into ss_platform_controller.website_connections values($1,$2,$3,'hosted',$4)",[linkedBusiness,stores[i],ids[i],i<3?'draft':'ready'])}
 const foreign=crypto.randomUUID();await main.query("insert into ss_platform_controller.website_drafts values($1,$2,'ss-demo-boutique','boutique-edit')",[otherBusiness,foreign]);await main.query("insert into ss_platform_controller.website_connections values($1,$2,'foreign boutique','hosted','ready')",[otherBusiness,foreign]);
 await main.exec(await readFile(new URL('../backend/integrations/hosted-template-controller-bindings.sql',import.meta.url),'utf8'));
 const list=(u,shop,role='authenticated',sid=sessions.get(u))=>run(main,u,'select public.ss_controller_template_connections_v1($1) v',[shop],role,sid);
 const rows=await list(owner,'10');assert.equal(rows.length,8);assert.deepEqual(rows.map(x=>x.storeId).sort(),[...stores].sort());assert.equal(JSON.stringify(rows).includes('secret'),false);assert.equal(JSON.stringify(rows).includes('never-return-this'),false);
 assert.deepEqual(await list(owner,'11'),[]);assert.equal((await list(other,'12'))[0].storeId,foreign);
 await assert.rejects(()=>list(staff,'10'),{code:'42501'});await assert.rejects(()=>list(unverified,'13'),{code:'42501'});await assert.rejects(()=>list(owner,'12'),{code:'42501'});await assert.rejects(()=>list(owner,'10','authenticated',sessions.get(other)),{code:'42501'});await assert.rejects(()=>list(null,'10','anon'),{code:'42501'});
 await main.query("update ss_platform_controller.website_connections set state='disabled' where id=$1",[stores[0]]);assert.equal((await list(owner,'10')).length,7);

 await market.exec("create schema ss_platform_market;create schema ss_market_link;create schema commerce_lab;create table commerce_lab.account_admins(user_id uuid);create table ss_platform_market.stores(id uuid,controller_business_id uuid,slug text,name text,state text);create table ss_platform_market.template_provisions(store_id uuid,template_id text,link_id uuid,customer_enabled boolean);create table ss_market_link.grants(id uuid,controller_business uuid,workspace uuid,owner_id uuid,revoked_at timestamptz,expires_at timestamptz);create table ss_platform_market.store_memberships(store_id uuid,user_id uuid,role text);create table ss_platform_market.products(store_id uuid,id uuid,status text);create table ss_platform_market.catalog_variants(store_id uuid,product_id uuid,stock int);create table ss_platform_market.sample_orders(store_id uuid,id uuid,status text);");
 // Same verification contract as the deployed private Market helper.
 await market.exec(`create function ss_platform_market.inbox_verified_user() returns uuid language plpgsql stable security definer set search_path='' as $$ declare u uuid:=auth.uid();sid uuid;begin sid:=nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id';if u is null or sid is null or not exists(select 1 from auth.sessions s join auth.users a on a.id=s.user_id where s.id=sid and s.user_id=u and (s.not_after is null or s.not_after>now()) and a.email_confirmed_at is not null and a.is_anonymous is not true and (a.banned_until is null or a.banned_until<=now())) then raise exception 'Verified session required' using errcode='42501';end if;return u;end $$;`);
 await market.query("insert into commerce_lab.account_admins values($1),($2),($3)",[owner,other,unverified]);
 await market.query("insert into ss_market_link.grants values($1,$2,$3,$4,null,now()+interval '1 day'),($5,$6,$7,$8,null,now()+interval '1 day')",[link,linkedBusiness,workspace,owner,otherLink,otherBusiness,otherWorkspace,other]);
 for(let i=0;i<8;i++){
  const store=stores[i],p=crypto.randomUUID(),hidden=crypto.randomUUID();await market.query("insert into ss_platform_market.stores values($1,$2,$3,$4,'published')",[store,linkedBusiness,'ss-demo-'+ids[i],ids[i]]);
  await market.query('insert into ss_platform_market.template_provisions values($1,$2,$3,true)',[store,templates[i],link]);await market.query("insert into ss_platform_market.store_memberships values($1,$2,'owner'),($1,$3,'staff')",[store,owner,staff]);
  await market.query("insert into ss_platform_market.products values($1,$2,'published'),($1,$3,'hidden')",[store,p,hidden]);await market.query('insert into ss_platform_market.catalog_variants values($1,$2,$3),($1,$4,999)',[store,p,i+2,hidden]);
  for(let j=0;j<i;j++)await market.query("insert into ss_platform_market.sample_orders values($1,$2,$3)",[store,crypto.randomUUID(),j%2?'confirmed':'pending']);
 }
 await market.query("insert into ss_platform_market.stores values($1,$2,'ss-demo-boutique','foreign','published')",[foreign,otherBusiness]);await market.query("insert into ss_platform_market.template_provisions values($1,'boutique-edit',$2,true)",[foreign,otherLink]);await market.query("insert into ss_platform_market.store_memberships values($1,$2,'owner')",[foreign,other]);
 await market.exec(await readFile(new URL('../backend/integrations/hosted-template-market-summary.sql',import.meta.url),'utf8'));
 const summary=(u,store,b=linkedBusiness,l=link,w=workspace,role='authenticated',sid=sessions.get(u))=>run(market,u,'select public.ss_controller_template_summary_v1($1,$2,$3,$4) v',[store,b,l,w],role,sid);
 for(let i=0;i<8;i++){const v=await summary(owner,stores[i]);assert.equal(v.stockCount,i+2);assert.equal(v.productCount,1);assert.equal(v.orderCount,i);assert.equal(v.pendingCount,Math.ceil(i/2));assert.equal(v.storeId,stores[i]);assert.equal(v.slug,'ss-demo-'+ids[i])}
 for(const u of [staff,buyer,other,unverified])await assert.rejects(()=>summary(u,stores[0]),{code:'42501'});
 await assert.rejects(()=>summary(owner,foreign,otherBusiness,otherLink,otherWorkspace),{code:'42501'});
 await assert.rejects(()=>summary(owner,stores[0],otherBusiness),{code:'42501'});await assert.rejects(()=>summary(owner,stores[0],linkedBusiness,otherLink),{code:'42501'});await assert.rejects(()=>summary(owner,stores[0],linkedBusiness,link,otherWorkspace),{code:'42501'});await assert.rejects(()=>summary(owner,stores[0],linkedBusiness,link,workspace,'authenticated',sessions.get(buyer)),{code:'42501'});await assert.rejects(()=>summary(null,stores[0],linkedBusiness,link,workspace,'anon'),{code:'42501'});
 await market.query('update ss_market_link.grants set revoked_at=now() where id=$1',[link]);await assert.rejects(()=>summary(owner,stores[0]),{code:'42501'});
 for(const db of [main,market])assert.equal((await db.query("select has_schema_privilege('authenticated','ss_platform_"+(db===main?'controller':'market')+"','usage') v")).rows[0].v,false);
 console.log('PASS: eight exact Controller/Market bindings, independent counts, verified sessions, owner/staff, disabled, replayed/mismatched/foreign and revoked mappings denied.');
}finally{await main.close();await market.close()}
