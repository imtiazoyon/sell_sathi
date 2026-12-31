// Two isolated real SQL databases, two synthetic auth issuers. Never sends to production.
// Run beside the pinned E-commerce source: MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- node tests/controller-backup-browser.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {decryptSnapshot,encryptSnapshot,validateSnapshot} from '../web/backup-crypto.js';
import {createWorker,processDue} from './gemini-brain-fixture.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const marketRoot=process.env.MARKET_SOURCE;
if(!marketRoot)throw Error('Set MARKET_SOURCE to the pinned Market source checkout');
const readMain=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const readMarket=p=>fs.readFileSync(path.join(marketRoot,p),'utf8');
const root='http://127.0.0.1:38908';
const mainBase=root+'/mainapi',marketBase=root+'/marketapi';
const mainDb=new PGlite(),marketDb=new PGlite();
const baseSetup="create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,aud text,role text,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;";
await Promise.all([mainDb.exec(baseSetup),marketDb.exec(baseSetup)]);
for(const f of ['001_initial.sql','001b_private_schema.sql','002_authenticated_pilot_api.sql','004_business_agent.sql']){
 await mainDb.exec((f.startsWith('001b')?'begin;':'')+readMain('backend/migrations/'+f)+(f.startsWith('001b')?'commit;':''));
}
await marketDb.exec(readMarket('backend/schema.sql'));await marketDb.exec(readMarket('backend/public_catalog.sql'));
await marketDb.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
await marketDb.exec(readMarket('backend/account_auth.sql'));await marketDb.exec(readMarket('backend/account_checkout.sql'));await marketDb.exec(readMarket('backend/phase1_fulfillment.sql'));await marketDb.exec(readMarket('backend/phase2_variants.sql'));await marketDb.exec(readMarket('backend/phase2_engagement.sql'));await marketDb.exec(readMarket('backend/phase2_addresses.sql'));await marketDb.exec(readMarket('backend/phase2_coupons.sql'));await marketDb.exec(readMarket('backend/account_chat.sql'));await marketDb.exec(readMarket('backend/customer_ai_chat.sql'));await marketDb.exec(readMarket('backend/customer_ai_timer.sql'));await marketDb.exec(readMarket('backend/chat_order_drafts.sql'));
for(const f of ['controller_agent_order_guard.sql','controller_ai_instructions.sql','controller_inbox.sql','controller_notifications.sql','controller_finance.sql','controller_staff.sql','controller_bulk_catalog.sql','controller_backup.sql'])await marketDb.exec(readMarket('backend/'+f));
await marketDb.exec('update commerce_lab.customer_ai_config set enabled=true');
const aiSecret=(await marketDb.query('select writer_secret from commerce_lab.customer_ai_config')).rows[0].writer_secret;
const owner='owner@example.invalid',staff='staff@example.invalid',buyer='buyer@example.invalid',other='other@example.invalid',pass='synthetic-password';
const accounts={main:new Map(),market:new Map()},tokens=new Map(),refreshTokens=new Map();
async function user(which,email,name,admin=false){
 const id=crypto.randomUUID(),db=which==='main'?mainDb:marketDb;accounts[which].set(email,id);
 await db.query("insert into auth.users values($1,'authenticated','authenticated',$2,now(),$3::jsonb)",[id,email,JSON.stringify({name})]);
 if(admin)await db.query('insert into commerce_lab.account_admins values($1)',[id]);return id;
}
const mainOwner=await user('main',owner,'Main owner'),mainStaff=await user('main',staff,'Staff');
const marketOwner=await user('market',owner,'Market admin',true),marketBuyer=await user('market',buyer,'Buyer'),otherAdmin=await user('market',other,'Other admin',true);
await mainDb.exec('set role authenticated');await mainDb.query("select set_config('request.jwt.claim.sub',$1,false)",[mainOwner]);
const shop=(await mainDb.query("select public.ss_create_shop('Main shop') as v")).rows[0].v;
await mainDb.exec('reset role');await mainDb.query("insert into salessathi.shop_members(shop_id,user_id,role) values($1,$2,'staff')",[shop,mainStaff]);
const names={main:{ss_shops:[],ss_dashboard:['p_shop'],ss_agent_snapshot:['p_shop']},market:{controller_backup_snapshot:[],controller_finance_report:['p_days'],controller_cost_save:['p_product','p_revision','p_cost'],controller_expense_add:['p_key','p_date','p_category','p_description','p_amount'],controller_expense_void:['p_id'],market_ai_instructions_save:['p_revision','p_owner','p_customer'],market_ai_due_claim:['p_secret'],market_ai_due_complete:['p_thread','p_message','p_reply','p_secret'],account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],lab_public_catalog:[],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_ai_complete_order:['p_thread','p_message','p_reply','p_secret','p_items'],account_agent_order:['p_action','p_data','p_expected','p_key'],market_chat_mark_read:['p_thread','p_through'],market_chat_customer_history:['p_thread'],market_notification_feed:[],market_chat_order_confirm:['p_draft','p_form','p_key']}};
const queue={main:Promise.resolve(),market:Promise.resolve()};let heldBackup=null,issuedCross=0,mainWrites=0,errors=[],mainTransientFailure=false,transientRefreshFailure=false;
async function dbRpc(which,n,p,id){
 if(!Object.hasOwn(names[which],n)){if(which==='main')mainWrites++;throw Error('Unexpected RPC '+n);}
 const db=which==='main'?mainDb:marketDb;
 const task=queue[which].then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=names[which][n].map(k=>['p_data','p_items','p_address','p_form','p_expected','p_owner','p_customer'].includes(k)?JSON.stringify(p[k]):p[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}finally{await db.exec('reset role');}
 });
 queue[which]=task.catch(()=>{});return task;
}
const aiRequests=[];
const worker=createWorker(async(url,opts)=>{
 const u=new URL(url),which=u.hostname.startsWith('gkug')?'main':'market',identity=tokens.get(String(opts.headers.Authorization||'').replace('Bearer ',''));
 const n=u.pathname.split('/').at(-1);
 if(!identity&&which==='market'&&['market_ai_due_claim','market_ai_due_complete','lab_public_catalog'].includes(n)&&!opts.headers.Authorization){try{return Response.json(await dbRpc(which,n,JSON.parse(opts.body||'{}'),null))}catch(e){return Response.json({message:e.message},{status:403})}}
 if(!identity||identity.which!==which){issuedCross++;return Response.json({message:'Invalid token'},{status:403})}
 if(u.pathname==='/auth/v1/user')return Response.json({id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
 try{return Response.json(await dbRpc(which,u.pathname.split('/').at(-1),JSON.parse(opts.body||'{}'),identity.id))}catch(e){return Response.json({message:e.message},{status:403})}
});
const mockModel={run:async(model,params)=>{
 aiRequests.push(params);const serialized=JSON.stringify(params);
 assert(!serialized.includes(owner));assert(!serialized.includes('01700000000'));assert(!serialized.includes('Fictional street'));assert(!serialized.includes('access_token'));
 return {choices:[{message:{content:'Mock conversational response.'}}]};
}};
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args||['--no-sandbox']),'--no-proxy-server'],headless:true});
const response=(route,code,json)=>route.fulfill({status:code,json});
async function makeContext(){
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==root){await route.abort();return;}
  if(url.pathname==='/api/agent/customer'){
   const h=await req.allHeaders();h.origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
   const result=await worker.fetch(new Request(req.url(),{method:req.method(),headers:h,body:req.postData()}),{AI_DEMO_ENABLED:'true',GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:aiSecret,TEST_PROVIDER:mockModel,AGENT_LIMITER:{limit:async()=>({success:true})}});
   const answer=await result.text();if(result.status!==200)console.error('Customer AI fixture error',result.status,answer);return route.fulfill({status:result.status,body:answer,contentType:'application/json'});
  }
  if(url.pathname==='/api/agent/chat'){
   const requestHeaders=await req.allHeaders();
   const result=await worker.fetch(new Request(req.url(),{method:req.method(),headers:requestHeaders,body:req.postData()}),{AI_DEMO_ENABLED:'true',GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',GEMINI_API_KEY:'fixture-only',TEST_PROVIDER:mockModel,AGENT_LIMITER:{limit:async()=>({success:true})}});
   const answer=await result.text();if(result.status!==200)console.error('Brain pilot synthetic request error',result.status,answer);return route.fulfill({status:result.status,body:answer,contentType:'application/json'});
  }
  const match=/^\/(mainapi|marketapi)\/(.*)$/.exec(url.pathname);
  if(match){
   const which=match[1]==='mainapi'?'main':'market',endpoint=match[2];
   const token=(req.headers().authorization||'').replace('Bearer ',''),identity=tokens.get(token);
   if(identity&&identity.which!==which){issuedCross++;return response(route,403,{message:'Cross-project token denied'});}
   if(endpoint==='auth/v1/token'){
    const d=req.postDataJSON();
    let identity;
    if(url.searchParams.get('grant_type')==='refresh_token'){
     if(which==='main'&&transientRefreshFailure){transientRefreshFailure=false;return response(route,503,{message:'Synthetic transient refresh failure'});}
     identity=refreshTokens.get(d.refresh_token);if(!identity||identity.which!==which)return response(route,400,{error_code:'refresh_token_not_found'});
     refreshTokens.delete(d.refresh_token);
    }else{
     const id=accounts[which].get(d.email);if(!id||d.password!==pass)return response(route,400,{error_code:'invalid_credentials'});
     identity={which,id,email:d.email};
    }
    const value=crypto.randomUUID(),rt=crypto.randomUUID();tokens.set(value,identity);refreshTokens.set(rt,identity);
    return response(route,200,{access_token:value,refresh_token:rt,expires_in:3600});
   }
   if(endpoint==='auth/v1/user'&&req.method()==='GET'){
    if(!identity)return response(route,401,{message:'No session'});
    return response(route,200,{id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
   }
   if(endpoint==='auth/v1/logout'){tokens.delete(token);return route.fulfill({status:204,body:''});}
   if(endpoint.startsWith('rest/v1/rpc/')){
    const n=endpoint.split('/').at(-1);
    if(which==='main'&&n==='ss_dashboard'&&mainTransientFailure){mainTransientFailure=false;return response(route,503,{message:'Synthetic temporary network failure'});}
    try{if(n==='controller_backup_snapshot'&&heldBackup){const h=heldBackup;heldBackup=null;h.enter();await h.gate;}return response(route,200,await dbRpc(which,n,req.postDataJSON()||{},identity?.id));}
    catch(e){return response(route,403,{message:e.message});}
   }
   return response(route,404,{message:'Unknown endpoint'});
  }
  const market=url.pathname.startsWith('/market-site/');
  let file=market?url.pathname.slice('/market-site/'.length):url.pathname.slice(1);
  if(!file)file='index.html';
  if(file==='market-control/')file+='index.html';
  if(!/^(?:[a-z][a-z0-9-]*\/)*[a-z][a-z0-9-]*\.(?:html|js|css|svg)$/.test(file))return route.fulfill({status:404,body:'Not found'});
  let data=(market?readMarket('web/'+file):readMain('web/'+file)).replaceAll('https://gkugkjjgjamxqbfmbfzn.supabase.co',mainBase).replaceAll('https://frbikbjrecggtztnohrg.supabase.co',marketBase).replaceAll('https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/customer',root+'/api/agent/customer');
  if(file.endsWith('.html')) data=data.replace(/connect-src [^;]+;/g,"connect-src 'self';");
  const contentType=file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html';
  return route.fulfill({status:200,body:data,contentType});
 });
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());return p;
}
const idle=p=>p.locator('body[aria-busy=true]').waitFor({state:'hidden'});
async function click(p,s){await p.locator(s+':visible').first().click();await idle(p)}
async function productPage(p){await click(p,'[data-page=home]');await click(p,'[data-go=products]')}
async function mainLogin(p,email){
 await p.goto(root+'/');await p.locator('#auth-form [name=email]').fill(email);await p.locator('#auth-form [name=password]').fill(pass);await click(p,'#auth-submit');
}
async function marketLogin(p,role,email){
 await p.goto(root+'/market-site/');await p.locator('[data-product]').first().waitFor();await click(p,'[data-nav=login]');
 const f=p.locator('[data-form=account-login]');await f.locator('[name=email]').fill(email);await f.locator('[name=password]').fill(pass);await f.locator('button:not(.password-eye)').click();await idle(p);
}
async function edit(p,id,stock){
 await click(p,'[data-edit="'+id+'"]');await p.locator('[name=stock]').fill(String(stock));await click(p,'[data-form=product] button.primary');
}
async function message(p,text){await p.locator('#chat-message').fill(text);await click(p,'.chat-send');await p.locator('#chat-stream').getByText(text,{exact:true}).waitFor();}

try{
 const snapshot=(u=marketOwner)=>dbRpc('market','controller_backup_snapshot',{},u);
 const act=(p_action,p_data,user=marketOwner,p_key=crypto.randomUUID())=>dbRpc('market','account_action',{p_action,p_data,p_key},user);
 const secret='passphrase-fixture-not-real';
 const before=await snapshot();
 assert.equal(before.products.length,500);assert.equal(before.orders.length,0);
 // Buyer with user-editable admin-looking metadata still cannot use owner RPC.
 await marketDb.query("update auth.users set raw_user_meta_data='{\"role\":\"admin\"}' where id=$1",[marketBuyer]);
 await assert.rejects(snapshot(marketBuyer));await assert.rejects(snapshot(null));
 const unverified=crypto.randomUUID();await marketDb.query("insert into auth.users values($1,'authenticated','authenticated','unverified@example.invalid',null,'{}')",[unverified]);
 await marketDb.query('insert into commerce_lab.account_admins values($1)',[unverified]);await assert.rejects(snapshot(unverified));
 const perms=(await marketDb.query("select has_function_privilege('anon','public.controller_backup_snapshot()','execute') as anon,has_function_privilege('authenticated','public.controller_backup_snapshot()','execute') as auth,prosecdef from pg_proc where oid='public.controller_backup_snapshot()'::regprocedure")).rows[0];
 assert.deepEqual(perms,{anon:false,auth:true,prosecdef:false});
 // Add a legacy independent workspace and a distinctive marker. Never included.
 const wid=(await marketDb.query("insert into commerce_lab.workspaces(admin_hash,buyer_hash) values('synthetic-other-admin','synthetic-other-buyer') returning id")).rows[0].id;
 await marketDb.query("insert into commerce_lab.products(workspace,id,title,category,price,stock) values($1,1,'OTHER-WORKSPACE-MARKER','test',100,2)",[wid]);
 await dbRpc('market','controller_cost_save',{p_product:1,p_revision:0,p_cost:200.25},marketOwner);
 const order=await act('checkout',{items:[{id:1,quantity:2,price:501}],delivery_address:{name:'PRIVATE BUYER MARKER',phone:'01700000000',district:'Dhaka',area:'Demo area',street:'PRIVATE STREET MARKER',postal:'1200',notes:'PRIVATE NOTE MARKER'},payment_method:'cod_preview',preview_ack:true,fulfillment_version:1,delivery_fee_quote:60},marketBuyer);
 await dbRpc('market','controller_expense_add',{p_key:crypto.randomUUID(),p_date:new Date().toISOString().slice(0,10),p_category:'other',p_description:'PRIVATE EXPENSE MEMO',p_amount:12.5},marketOwner);
 const data=await snapshot();assert.equal(data.products.length,500);assert.equal(data.orders.length,1);assert.equal(data.items.length,1);assert.equal(data.costs[0].unit_cost,200.25);assert.equal(data.order_costs[0].unit_cost,200.25);assert.equal(data.expenses[0].amount,12.5);
 assert.equal(data.orders[0].id,String(order.order_id));assert.equal(data.items[0].quantity,2);
 for(const marker of ['OTHER-WORKSPACE-MARKER','PRIVATE BUYER MARKER','01700000000','PRIVATE STREET MARKER','PRIVATE EXPENSE MEMO',owner,buyer,marketBuyer,aiSecret,'owner_id','delivery_address','buyer_name','access_token','writer_secret','image'])assert(!JSON.stringify(data).includes(marker),marker);
 const encrypted=await encryptSnapshot(data,secret);assert(!encrypted.includes('Synthetic product 1'));
 assert.notEqual(encrypted,await encryptSnapshot(data,secret),'random salt/IV');
 assert.deepEqual(await decryptSnapshot(encrypted,secret),data);
 await assert.rejects(decryptSnapshot(encrypted,'incorrect-test-passphrase'));
 const changed=JSON.parse(encrypted);changed.data=(changed.data[0]==='A'?'B':'A')+changed.data.slice(1);
 await assert.rejects(decryptSnapshot(JSON.stringify(changed),secret));
 await assert.rejects(decryptSnapshot(JSON.stringify({...changed,iterations:999999999}),secret));
 const broken=structuredClone(data);broken.items[0].product_id=9999;assert.throws(()=>validateSnapshot(broken));
 // Recovery rehearsal: load the decrypted permitted records into an isolated
 // relational inspection DB with foreign keys and verify totals. No production
 // order/customer identity recreation, stock mutation, or restore endpoint.
 const restore=new PGlite();
 try{
  await restore.exec("create table products(id integer primary key,data jsonb not null);create table orders(id text primary key,data jsonb not null);create table items(oid text references orders(id),pid integer references products(id),data jsonb not null,primary key(oid,pid));create table costs(pid integer primary key references products(id),data jsonb not null);create table order_costs(oid text,pid integer,data jsonb not null,primary key(oid,pid),foreign key(oid,pid) references items(oid,pid));create table expenses(data jsonb not null);create table coupons(code text primary key,data jsonb not null);create table ai(data jsonb not null);");
  const recovered=await decryptSnapshot(encrypted,secret);
  for(const p of recovered.products)await restore.query('insert into products values($1,$2)',[p.id,JSON.stringify(p)]);
  for(const o of recovered.orders)await restore.query('insert into orders values($1,$2)',[o.id,JSON.stringify(o)]);
  for(const i of recovered.items)await restore.query('insert into items values($1,$2,$3)',[i.order_id,i.product_id,JSON.stringify(i)]);
  for(const c of recovered.costs)await restore.query('insert into costs values($1,$2)',[c.product_id,JSON.stringify(c)]);
  for(const c of recovered.order_costs)await restore.query('insert into order_costs values($1,$2,$3)',[c.order_id,c.product_id,JSON.stringify(c)]);
  for(const e of recovered.expenses)await restore.query('insert into expenses values($1)',[JSON.stringify(e)]);
  for(const c of recovered.coupons)await restore.query('insert into coupons values($1,$2)',[c.code,JSON.stringify(c)]);
  await restore.query('insert into ai values($1)',[JSON.stringify(recovered.ai_instructions)]);
  const counts=(await restore.query("select (select count(*)::int from products) products,(select count(*)::int from orders) orders,(select count(*)::int from items) items,(select count(*)::int from expenses) expenses,(select count(*)::int from coupons) coupons,(select sum((data->>'stock')::int)::int from products where (data->>'active')::boolean and data->>'deleted_at' is null) stock")).rows[0];
  const summary=validateSnapshot(recovered);for(const k of Object.keys(counts))assert.equal(counts[k],summary[k]);
  assert.deepEqual((await restore.query('select data from order_costs')).rows[0].data,data.order_costs[0]);
 }finally{await restore.close()}
 // Owner entrypoint: login, connect, Settings, download, verify wrong and correct
 // passphrase. Route interception ensures no credentials or backup secrets
 // leave the synthetic host and no private fields enter the downloaded file.
 const p=await makeContext();await mainLogin(p,owner);await click(p,'[data-market-open]');await p.locator('[data-form=market-connect] [name=password]').fill(pass);await click(p,'[data-form=market-connect] button:not(.password-eye)');await click(p,'[data-page=settings]');
 const f=p.locator('[data-backup-form=export]');assert.equal(await p.locator('[data-backup-react] #controller-backup').count(),1);await f.locator('[name=passphrase]').fill(secret);await f.locator('[name=confirm]').fill(secret);await f.locator('[name=ack]').check();
 const downloadPromise=p.waitForEvent('download');await f.locator('button:not(.password-eye)').click();const download=await downloadPromise;
 const filename=await download.path();const payload=fs.readFileSync(filename,'utf8');
 assert(!payload.includes(secret));assert(!payload.includes('Synthetic product'));assert(!payload.includes('PRIVATE'));
 const recovered=await decryptSnapshot(payload,secret);assert.equal(recovered.orders.length,1);assert.equal(recovered.products.length,500);
 assert.equal(await f.locator('[name=passphrase]').inputValue(),'');
 await p.locator('#controller-backup details summary').click();const v=p.locator('[data-backup-form=verify]');
 await v.locator('[name=file]').setInputFiles(filename);await v.locator('[name=passphrase]').fill('wrong-passphrase-123');await v.locator('button:not(.password-eye)').click();
 await p.locator('[data-backup-status]').getByText(/Backup যাচাই হয়নি/).waitFor();
 await v.locator('[name=file]').setInputFiles(filename);await v.locator('[name=passphrase]').fill(secret);await v.locator('button:not(.password-eye)').click();
 await p.locator('[data-backup-status]').getByText(/যাচাই সফল/).waitFor();
 for(const width of [320,390,1280]){await p.setViewportSize({width,height:860});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width))}
 // A response held until after hide/foreground must not create a stale download.
 await p.setViewportSize({width:390,height:844});
 let enter,release;const reached=new Promise(r=>enter=r),gate=new Promise(r=>release=r);
 heldBackup={enter,gate};
 await f.locator('[name=passphrase]').fill(secret);await f.locator('[name=confirm]').fill(secret);await f.locator('[name=ack]').check();
 await f.locator('button[type=submit]').click();await reached;
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'))});
 const responseDone=p.waitForResponse(r=>r.url().includes('/controller_backup_snapshot'));
 const noDownload=p.waitForEvent('download',{timeout:3000}).catch(()=>null);
 release();await responseDone;assert.equal(await noDownload,null);
 assert.equal(await f.locator('[name=passphrase]').inputValue(),'');
 assert(!(await p.locator('[data-backup-status]').innerText()).includes('Encrypted file তৈরি হয়েছে'));
 const staffPage=await makeContext();await mainLogin(staffPage,staff);await click(staffPage,'[data-page=settings]');assert.equal(await staffPage.locator('#controller-backup').count(),0);
 const after=await snapshot();delete data.exported_at;delete after.exported_at;assert.deepEqual(after,data,'backup read only');
 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 console.log('PASS Controller backup: private owner RPC, unverified/buyer/anon/cross-workspace denied, allowlisted sanitized fields, encrypted export & authenticated integrity, wrong passphrase/cipher tamper rejected, linked isolated recovery rehearsal, browser download/verify and no writes, staff blocked, 320/390/1280 responsive.');
}finally{await browser.close();await Promise.all(Object.values(queue));await mainDb.close();await marketDb.close();}
