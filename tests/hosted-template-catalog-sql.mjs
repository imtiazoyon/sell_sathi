import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {PGlite} from '@electric-sql/pglite';
const platform=process.env.PLATFORM_SOURCE;if(!platform)throw Error('Set PLATFORM_SOURCE to the verified storefront platform checkout.');
const sql=f=>readFile(path.join(platform,'db',f),'utf8');
const local=f=>readFile(new URL('../backend/integrations/'+f,import.meta.url),'utf8');
const db=new PGlite();
const ids=['boutique','editorial','seasonal','recipe','dining','daily','stylist','artisan'];
const templates=['boutique-edit','editorial-fashion','seasonal-grocery','recipe-hub','premium-dining','daily-grocery','personal-stylist','artisan-collection'];
const [owner,other,staff,buyer,unverified,business,link,workspace,foreignBusiness,foreignLink,foreignWorkspace]=Array.from({length:11},()=>crypto.randomUUID());
const sessions=new Map([owner,other,staff,buyer,unverified].map(u=>[u,crypto.randomUUID()]));
const fixtures=ids.map((slug,i)=>({id:crypto.randomUUID(),slug:'ss-demo-'+slug,template:templates[i],product:crypto.randomUUID(),variant:crypto.randomUUID(),cat:crypto.randomUUID(),stock:i+2}));
const foreign={id:crypto.randomUUID(),slug:'ss-demo-boutique-other',template:'boutique-edit',product:crypto.randomUUID(),variant:crypto.randomUUID(),cat:crypto.randomUUID(),stock:91};
const call=(u,f,action='catalog',data={},b=business,l=link,w=workspace,role='authenticated',sid=sessions.get(u))=>db.transaction(async tx=>{await tx.exec('set local role '+role);await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[u??'',JSON.stringify({session_id:sid})]);return(await tx.query('select public.ss_controller_template_catalog_v1($1,$2,$3,$4,$5,$6::jsonb) v',[f.id,b,l,w,action,JSON.stringify(data)])).rows[0].v});
const variant=async(f)=>(await db.query("select price_minor,stock,revision from ss_platform_market.catalog_variants where store_id=$1 and id=$2",[f.id,f.variant])).rows[0];
const change=(f,price=155000,stock=f.stock+1)=>({productId:f.product,variantId:f.variant,revision:1,expectedStock:f.stock,priceMinor:price,stock,confirmed:true});
try{
 await db.exec(await sql('db/local-auth.sql'.replace('db/','')));
 await db.exec("create role service_role nologin bypassrls;create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);alter table auth.users add column email_confirmed_at timestamptz,add column is_anonymous boolean default false,add column banned_until timestamptz;create schema commerce_lab;create table commerce_lab.account_admins(user_id uuid);create schema ss_market_link;create table ss_market_link.grants(id uuid primary key,controller_business uuid,workspace uuid,owner_id uuid,expires_at timestamptz,revoked_at timestamptz);");
 for(const f of ['market-foundation','market-unified-inbox-proposal','market-shared-catalog-order-proposal','market-template-provision-proposal','market-template-storefront-gateway-proposal','market-boutique-account-proposal','market-boutique-seller-proposal','market-boutique-admin-proposal','market-editorial-account-proposal','market-recipe-provision-proposal','market-seasonal-account-proposal','market-recipe-account-proposal','market-dining-provision-proposal','market-dining-account-proposal','market-daily-provision-proposal','market-daily-account-proposal','market-stylist-provision-proposal','market-stylist-account-proposal','market-artisan-provision-proposal','market-artisan-account-proposal'])await db.exec(await sql('hosted/'+f+'.sql'));
 for(const [u,sid] of sessions){await db.query("insert into auth.users(id,email,name,password_hash,email_confirmed_at) values($1,$2,'fixture','fixture',case when $3 then null else now() end)",[u,u+'@example.invalid',u===unverified]);await db.query("insert into auth.sessions values($1,$2,now()+interval '1 day')",[sid,u])}
 await db.query("insert into commerce_lab.account_admins values($1),($2),($3)",[owner,other,unverified]);
 await db.query("insert into ss_market_link.grants values($1,$2,$3,$4,now()+interval '1 day',null),($5,$6,$7,$8,now()+interval '1 day',null)",[link,business,workspace,owner,foreignLink,foreignBusiness,foreignWorkspace,other]);
 for(const f of [...fixtures,foreign]){
  const own=f===foreign?other:owner,b=f===foreign?foreignBusiness:business,l=f===foreign?foreignLink:link;
  await db.query("insert into ss_platform_market.stores(id,controller_business_id,slug,name,state) values($1,$2,$3,$3,'published')",[f.id,b,f.slug]);
  await db.query("insert into ss_platform_market.store_settings(store_id) values($1)",[f.id]);await db.query("insert into ss_platform_market.template_provisions(store_id,template_id,template_version,link_id,fingerprint,config,customer_enabled) values($1,$2,'0.1.0',$3,$4,'{}',true)",[f.id,f.template,l,'a'.repeat(64)]);
  await db.query("insert into ss_platform_market.inbox_channel_settings(store_id) values($1)",[f.id]);await db.query("insert into ss_platform_market.store_memberships values($1,$2,'owner'),($1,$3,'staff')",[f.id,own,staff]);
  await db.query("insert into ss_platform_market.catalog_categories(store_id,id,name) values($1,$2,'Tops')",[f.id,f.cat]);
  await db.query("insert into ss_platform_market.products(store_id,id,name,price_minor,stock,category_id,status) values($1,$2,$3,120000,$4,$5,'published')",[f.id,f.product,f.slug,f.stock,f.cat]);
  await db.query("insert into ss_platform_market.catalog_variants(store_id,product_id,id,label,price_minor,stock) values($1,$2,$3,'Sand / M',120000,$4)",[f.id,f.product,f.variant,f.stock]);
 }
 await db.exec(await local('hosted-template-market-summary.sql'));await db.exec(await local('hosted-template-market-catalog.sql'));
 for(const f of fixtures){const r=await call(owner,f);assert.equal(r.scope.storeId,f.id);assert.equal(r.scope.stockCount,f.stock);assert.equal(r.products[0].id,f.product);assert.equal(r.products[0].variants[0].id,f.variant)}
 const f0=fixtures[0],f1=fixtures[1],before=await Promise.all(fixtures.map(variant));
 for(const u of [other,staff,buyer,unverified]){await assert.rejects(()=>call(u,f0),{code:'42501'});await assert.rejects(()=>call(u,f0,'variant_edit',change(f0)),{code:'42501'})}
 await assert.rejects(()=>call(owner,f0,'variant_edit',change(f0),foreignBusiness),{code:'42501'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',change(f0),business,foreignLink),{code:'42501'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',change(f0),business,link,foreignWorkspace),{code:'42501'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',change(f0),business,link,workspace,'authenticated',sessions.get(other)),{code:'42501'});
 await assert.rejects(()=>call(null,f0,'catalog',{},business,link,workspace,'anon'),{code:'42501'});
 await assert.rejects(()=>call(owner,foreign,'catalog',{},foreignBusiness,foreignLink,foreignWorkspace),{code:'42501'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',{...change(f0),confirmed:false}),{code:'22023'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',{...change(f0),stock:'3'}),{code:'22023'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',{...change(f1)}),{code:'40001'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',{...change(f0),expectedStock:999}),{code:'40001'});
 await assert.rejects(()=>call(owner,f0,'visibility',{}),{code:'22023'});
 assert.deepEqual(await Promise.all(fixtures.map(variant)),before);
 for(const f of fixtures){
  const old=await variant(f),r=await call(owner,f,'variant_edit',change(f));assert.equal(r.revision,2);assert.equal(r.scope.stockCount,f.stock+1);assert.deepEqual(await variant(f),{price_minor:155000,stock:f.stock+1,revision:2});assert.equal(old.stock,f.stock);
  await assert.rejects(()=>call(owner,f,'variant_edit',change(f)),{code:'40001'}); // stale and replay
 }
 assert.equal((await variant(foreign)).stock,91);
 assert.equal((await db.query("select count(*)::int n from ss_platform_market.seller_audit where action='variant_edit'")).rows[0].n,8);
 await db.query("update ss_market_link.grants set expires_at=now()-interval '1 second' where id=$1",[link]);await assert.rejects(()=>call(owner,f0),{code:'42501'});
 await db.query("update ss_market_link.grants set expires_at=now()+interval '1 day' where id=$1",[link]);
 await db.query('update ss_market_link.grants set revoked_at=now() where id=$1',[link]);await assert.rejects(()=>call(owner,f0),{code:'42501'});
 await assert.rejects(()=>call(owner,f0,'variant_edit',{...change(f0),revision:2,expectedStock:3}),{code:'42501'});assert.equal((await variant(f0)).stock,3);
 const priv=await db.query("select has_schema_privilege('authenticated','ss_platform_market','usage') private_schema,has_table_privilege('authenticated','ss_platform_market.catalog_variants','update') direct_write,has_function_privilege('anon','public.ss_controller_template_catalog_v1(uuid,uuid,uuid,uuid,text,jsonb)','execute') anon_exec");assert.deepEqual(priv.rows[0],{private_schema:false,direct_write:false,anon_exec:false});
 console.log('PASS eight real canonical catalogs, confirmed revision/expected-stock updates, stale/cross-owner/cross-store/forged-session/expired-grant denies, isolated audit and stock.');
}finally{await db.close()}
