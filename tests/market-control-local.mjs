// Two isolated real SQL databases, two synthetic auth issuers. Never sends to production.
// Run beside the pinned E-commerce source: MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- node tests/market-control-local.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {createWorker} from './gemini-brain-fixture.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const marketRoot=process.env.MARKET_SOURCE;
if(!marketRoot)throw Error('Set MARKET_SOURCE to the pinned Market source checkout');
const readMain=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const readMarket=p=>fs.readFileSync(path.join(marketRoot,p),'utf8');
const root='http://127.0.0.1:38860';
const mainBase=root+'/mainapi',marketBase=root+'/marketapi';
const mainDb=new PGlite(),marketDb=new PGlite();
const baseSetup="create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,aud text,role text,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;";
await Promise.all([mainDb.exec(baseSetup),marketDb.exec(baseSetup)]);
await mainDb.exec("create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,update,delete on storage.objects to authenticated;");

for(const f of ['001_initial.sql','001b_private_schema.sql','002_authenticated_pilot_api.sql','003_product_photos.sql','004_business_agent.sql']){
 await mainDb.exec((f.startsWith('001b')?'begin;':'')+readMain('backend/migrations/'+f)+(f.startsWith('001b')?'commit;':''));
}
await marketDb.exec(readMarket('backend/schema.sql'));await marketDb.exec(readMarket('backend/public_catalog.sql'));
await marketDb.exec("insert into commerce_lab.templates select n,'Synthetic product '||n,'lab',500+n,10,0,0,'','test',n,1 from generate_series(1,500)n");
await marketDb.exec(readMarket('backend/account_auth.sql'));await marketDb.exec(readMarket('backend/account_checkout.sql'));await marketDb.exec(readMarket('backend/phase1_fulfillment.sql'));await marketDb.exec(readMarket('backend/phase2_variants.sql'));await marketDb.exec(readMarket('backend/phase2_engagement.sql'));await marketDb.exec(readMarket('backend/phase2_addresses.sql'));await marketDb.exec(readMarket('backend/phase2_coupons.sql'));await marketDb.exec(readMarket('backend/account_chat.sql'));await marketDb.exec(readMarket('backend/customer_ai_chat.sql'));await marketDb.exec(readMarket('backend/customer_ai_timer.sql'));await marketDb.exec(readMarket('backend/chat_order_drafts.sql'));
for(const f of ['controller_agent_order_guard.sql','controller_ai_instructions.sql','controller_inbox.sql','controller_notifications.sql','voice_call_records.sql','human_voice_calls.sql','shared_ai_context.sql','text_reply_context.sql'])await marketDb.exec(readMarket('backend/'+f));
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
const names={main:{ss_shops:[],ss_dashboard:['p_shop'],ss_agent_snapshot:['p_shop']},market:{market_text_reply_context:['p_thread','p_message','p_secret'],market_shared_text_save:['p_thread','p_message','p_reply','p_ids','p_topic','p_secret'],market_voice_call_records:['p_thread'],market_human_call_history:['p_thread'],market_human_call_poll:['p_id','p_device'],account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],lab_public_catalog:[],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_ai_complete_order:['p_thread','p_message','p_reply','p_secret','p_items'],market_chat_order_confirm:['p_draft','p_form','p_key'],account_agent_order:['p_action','p_data','p_expected','p_key'],market_ai_instructions_save:['p_revision','p_owner','p_customer'],market_chat_mark_read:['p_thread','p_through'],market_chat_customer_history:['p_thread'],market_notification_feed:[]}};
const queue={main:Promise.resolve(),market:Promise.resolve()};let issuedCross=0,mainWrites=0,errors=[],mainTransientFailure=false,transientRefreshFailure=false;
const localNames={ss_save_product:['p_shop','p_name','p_price_paisa','p_stock','p_product'],ss_create_order:['p_shop','p_customer','p_items','p_request_key'],ss_change_order:['p_shop','p_order','p_action']};
let localWindow=false,localWrites=0,photoWrites=0;const photos=new Map();

async function dbRpc(which,n,p,id){
 const local=which==='main'&&Object.hasOwn(localNames,n);if(local&&localWindow)localWrites++;else if(!Object.hasOwn(names[which],n)){if(which==='main')mainWrites++;throw Error('Unexpected RPC '+n);}
 const db=which==='main'?mainDb:marketDb;
 const task=queue[which].then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=(local?localNames[n]:names[which][n]).map(k=>['p_data','p_items','p_address','p_form','p_expected','p_owner'].includes(k)||which==='market'&&k==='p_customer'?JSON.stringify(p[k]):p[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}finally{await db.exec('reset role');}
 });
 queue[which]=task.catch(()=>{});return task;
}
const aiRequests=[];
const authFixture={signup:0,recover:0,reset:0};
const worker=createWorker(async(url,opts)=>{
 const u=new URL(url),which=u.hostname.startsWith('gkug')?'main':'market',identity=tokens.get(String(opts.headers.Authorization||'').replace('Bearer ',''));
 // Match the current Worker claimed-job catalog/memory RPCs exactly.
 const name=u.pathname.split('/').at(-1);
 if(which==='market'&&!opts.headers.Authorization&&['market_text_reply_context','market_shared_text_save'].includes(name)){
  try{return Response.json(await dbRpc('market',name,JSON.parse(opts.body||'{}'),null))}catch(e){return Response.json({message:e.message},{status:403})}
 }
 if(!identity||identity.which!==which){issuedCross++;return Response.json({message:'Invalid token'},{status:403})}
 if(u.pathname==='/auth/v1/user')return Response.json({id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
 try{return Response.json(await dbRpc(which,u.pathname.split('/').at(-1),JSON.parse(opts.body||'{}'),identity.id))}catch(e){return Response.json({message:e.message},{status:403})}
});
const mockModel={run:async(model,params)=>{
 aiRequests.push(params);
 assert(!JSON.stringify(params).includes(owner));assert(!JSON.stringify(params).includes('access_token'));
 if(params.messages.at(-1).role==='tool')return {choices:[{message:{content:'প্রস্তাব বা তথ্য প্রস্তুত।'}}]};
 const names=params.tools.map(x=>x.function.name);
 const name=names.includes('propose_market_product')?'propose_market_product':'search_products';
 const args=name==='propose_market_product'?{id:1,operation:'stock',value:16}:{query:'Synthetic product 1',limit:2};
 return {choices:[{message:{content:null,tool_calls:[{id:'fixture-call',type:'function',function:{name,arguments:JSON.stringify(args)}}]}}]};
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
   if(which==='main'&&endpoint==='auth/v1/signup'){authFixture.signup++;const d=req.postDataJSON();assert.equal(d.email,'signup@example.invalid');assert.equal(d.password,'synthetic-password');assert(!Object.hasOwn(d,'role'));return response(route,200,{user:{id:'synthetic'}});}
   if(which==='main'&&endpoint==='auth/v1/recover'){authFixture.recover++;assert.equal(req.postDataJSON().email,'signup@example.invalid');return response(route,200,{});}
   if(which==='main'&&endpoint==='auth/v1/user'&&req.method()==='PUT'){assert(identity?.id===mainOwner);assert.equal(req.postDataJSON().password,'synthetic-new-password');authFixture.reset++;return response(route,200,{});}
   if(endpoint==='auth/v1/user'&&req.method()==='GET'){
    if(!identity)return response(route,401,{message:'No session'});
    return response(route,200,{id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
   }
   if(endpoint==='auth/v1/logout'){tokens.delete(token);return route.fulfill({status:204,body:''});}
   if(which==='main'&&endpoint.startsWith('storage/v1/object/')){
    const found=/^storage\/v1\/object\/(authenticated\/)?salessathi-product-photos\/(\d+\/\d+\.jpg)$/.exec(endpoint);
    if(!found||!identity?.id)return response(route,403,{message:'Denied photo'});
    const path=found[2],write=req.method()==='POST';
    const job=queue.main.then(async()=>{
     await mainDb.exec('reset role');await mainDb.query("select set_config('request.jwt.claim.sub',$1,false)",[identity.id]);await mainDb.exec('set role authenticated');
     try{
      if(write){if(!localWindow)throw Error('Unexpected photo write');const bytes=req.postDataBuffer();assert.equal(req.headers()['content-type'],'image/jpeg');assert(bytes&&bytes.length<=1048576&&bytes[0]===255&&bytes[1]===216);
       await mainDb.query("insert into storage.objects(bucket_id,name) values('salessathi-product-photos',$1) on conflict(bucket_id,name) do update set name=excluded.name",[path]);photos.set(path,bytes);photoWrites++;return response(route,200,{Key:path});}
      const allowed=(await mainDb.query("select name from storage.objects where bucket_id='salessathi-product-photos' and name=$1",[path])).rows.length;
      if(!allowed||!photos.has(path))return response(route,403,{message:'Denied photo'});return route.fulfill({status:200,body:photos.get(path),contentType:'image/jpeg'});
     }finally{await mainDb.exec('reset role')}
    });queue.main=job.catch(()=>{});return job;
   }
   if(endpoint.startsWith('rest/v1/rpc/')){
    const n=endpoint.split('/').at(-1);
    if(which==='main'&&n==='ss_dashboard'&&mainTransientFailure){mainTransientFailure=false;return response(route,503,{message:'Synthetic temporary network failure'});}
    try{return response(route,200,await dbRpc(which,n,req.postDataJSON()||{},identity?.id));}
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
 // Staff cannot enter the control, even using a hand-written direct route.
 // The new typed actual auth binding runs against the same isolated fixture routes.
 const authPage=await makeContext();await authPage.goto(root+'/');await click(authPage,'#auth-switch');
 await authPage.locator('#auth-form [name=email]').fill('signup@example.invalid');await authPage.locator('#auth-form [name=password]').fill(pass);await authPage.locator('#auth-form [name=confirm]').fill('different-password');
 await click(authPage,'#auth-submit');assert.equal(authFixture.signup,0);
 await authPage.locator('#auth-form [name=confirm]').fill(pass);await click(authPage,'#auth-submit');assert.equal(authFixture.signup,1);
 assert(await authPage.getByText(/ভেরিফিকেশন লিংক যাবে/).isVisible());
 assert.equal(await authPage.evaluate(()=>localStorage.getItem('ss-cloud-session-v1')),null);
 await click(authPage,'#auth-switch');await authPage.locator('#auth-form [name=email]').fill('signup@example.invalid');await click(authPage,'#forgot');
 await click(authPage,'#recover-form button');assert.equal(authFixture.recover,1);
 const rt=crypto.randomUUID(),at=crypto.randomUUID(),identity={which:'main',id:mainOwner,email:owner};tokens.set(at,identity);refreshTokens.set(rt,identity);
 await authPage.goto(root+'/live.html#access_token='+at+'&refresh_token='+rt+'&type=recovery&expires_in=3600');await authPage.locator('#resetgate').waitFor();
 assert.equal(await authPage.evaluate(()=>localStorage.getItem('ss-cloud-session-v1')),null);assert(await authPage.evaluate(()=>sessionStorage.getItem('ss-cloud-session-v1')));
 assert(!authPage.url().includes('access_token'));
 await authPage.locator('#reset-form [name=password]').fill('synthetic-new-password');await authPage.locator('#reset-form [name=confirm]').fill('synthetic-new-password');await click(authPage,'#reset-form button[type=submit]');assert.equal(authFixture.reset,1,await authPage.locator('#status').textContent());assert(await authPage.locator('#auth').isVisible());assert.equal(await authPage.evaluate(()=>sessionStorage.getItem('ss-cloud-session-v1')),null);
 await authPage.close();
 console.log('PASS typed Controller auth UI: signup mismatch, verification, recovery, tab-local reset and logout (local synthetic only)');
 const blocked=await makeContext();await mainLogin(blocked,staff);assert.equal(await blocked.locator('.market-open').count(),0);await click(blocked,'[data-page=settings]');assert.equal(await blocked.locator('[data-go=products]').count(),0);
 await blocked.goto(root+'/market-control/?shop='+shop);await idle(blocked);await blocked.locator('.control-link').filter({hasText:'SalesSathi'}).last().waitFor();assert.equal(await blocked.locator('[data-form=connect-market]').count(),0);await blocked.close();
 const s=await makeContext();await mainLogin(s,owner);await s.goto(root+'/market-control/?shop='+shop+'&view=products&return=home');await idle(s);
 const login=s.locator('[data-form=connect-market]');await login.waitFor();
 assert.equal(await login.locator('[name=email]').inputValue(),owner);
 await login.locator('[name=password]').fill(pass);await click(s,'[data-form=connect-market] button:not(.password-eye)');
 await s.locator('[data-new-product]').waitFor();
 await edit(s,1,17);
 let snapshot=await dbRpc('market','account_snapshot',{},marketOwner);assert.equal(snapshot.products[0].stock,17);
 // The original Market Admin is a second client of the very same backend.
 const m=await makeContext();await marketLogin(m,'admin',owner);await m.locator('[data-new-product]').waitFor();
 await click(m,'[data-edit="1"]');assert.equal(await m.locator('[name=stock]').inputValue(),'17');
 await m.locator('[name=stock]').fill('12');await click(m,'[data-form=product] button.primary');
 await click(s,'[data-control-refresh]');await click(s,'[data-edit="1"]');assert.equal(await s.locator('[name=stock]').inputValue(),'12');
 assert.equal(await s.locator('[data-standalone-catalog-react] [data-edit]').count(),20);
 assert.equal(await s.locator('[data-standalone-product-modal] [data-form=product]').count(),1);
 await s.locator('[name=stock]').fill('99');
 await edit(m,1,13);await click(s,'[data-form=product] button.primary');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,13);
 await s.locator('#toast').getByText(/Product changed/).waitFor();
 await click(s,'[data-close]');assert.equal(await s.locator('[data-standalone-product-modal] [data-form=product]').count(),0);
 await edit(m,1,12);await click(s,'[data-control-refresh]');
 // Standalone owner Market Control uses the exact same React analytics adapter.
 await click(s,'[data-admin=analytics]');await s.locator('.analytics-panel').waitFor();
 assert.equal(await s.locator('.analytics-bar').count(),30);
 await click(s,'[data-analytics-days="7"]');assert.equal(await s.locator('.analytics-bar').count(),7);
 await click(s,'[data-admin=products]');assert.equal(await s.locator('.analytics-panel').count(),0);
 // Returning to the native Products view automatically shows the connected catalog,
 // with a distinct local inventory and same Market RPC (not copied product rows).
 await s.goBack();await idle(s);await s.locator('[data-go=products]').waitFor();assert.equal(await s.locator('#auth').isVisible(),false);await click(s,'[data-page=home]');await s.locator('[data-market-home=products]').waitFor();
 await click(s,'[data-page=home]');assert.equal(await s.locator('[data-market-home=products]').innerText(),'৫০০');assert.equal(await s.locator('[data-market-home=pending]').innerText(),'০');assert.equal(await s.getByText('নিজস্ব তালিকার পণ্য',{exact:true}).count(),0);await s.locator('[data-market-home=stock]').waitFor();mainTransientFailure=true;await click(s,'#reload');assert.equal(await s.locator('#auth').isVisible(),false);await click(s,'#reload');assert.equal(await s.locator('[data-market-home=products]').innerText(),'৫০০');
 await s.evaluate(()=>{const key='ss-cloud-session-v1',storage=localStorage.getItem(key)?localStorage:sessionStorage,v=JSON.parse(storage.getItem(key));if(!v)throw Error('Missing fixture session');v.expires_at=1;storage.setItem(key,JSON.stringify(v))});
 transientRefreshFailure=true;await click(s,'#reload');assert.equal(await s.locator('#auth').isVisible(),false);
 await click(s,'#reload');assert.equal(await s.locator('[data-market-home=products]').innerText(),'৫০০');
 assert(await s.evaluate(()=>JSON.parse(localStorage.getItem('ss-cloud-session-v1')||sessionStorage.getItem('ss-cloud-session-v1')).expires_at>Date.now()/1000));

 await productPage(s);await s.locator('[data-market-edit="1"]').waitFor();assert.equal(await s.locator('[data-market-products-react] .market-product-row').count(),20);
 assert.equal(await s.locator('.controller-market').innerText().then(t=>t.includes('৫০০')),true);
 assert.equal(await s.locator('.market-product-row').first().innerText().then(t=>t.includes('স্টক ১২')),true);
 await click(s,'[data-market-edit="1"]');await s.locator('#market-editor [name=stock]').fill('19');await click(s,'[data-form=market-product] button.primary');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,19);
 await m.reload();await idle(m);await m.locator('[data-edit="1"]').waitFor();
 await click(m,'[data-edit="1"]');assert.equal(await m.locator('[name=stock]').inputValue(),'19');
 await m.locator('[name=stock]').fill('12');await click(m,'[data-form=product] button.primary');
 await s.locator('.market-product-row').first().getByText(/স্টক ১২/).waitFor({timeout:45000});
 // A draft opened before an original Market edit must not overwrite that edit.
 await click(s,'[data-market-edit="1"]');await s.locator('#market-editor [name=stock]').fill('99');
 await click(m,'[data-edit="1"]');await m.locator('[name=stock]').fill('13');await click(m,'[data-form=product] button.primary');
 await click(s,'[data-form=market-product] button.primary');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,13);
 await s.getByText(/পণ্য অন্য জায়গায় পরিবর্তিত হয়েছে/).waitFor();
 await click(m,'[data-edit="1"]');await m.locator('[name=stock]').fill('12');await click(m,'[data-form=product] button.primary');
 await click(s,'[data-market-reload]');

 await click(s,'[data-page=settings]');await s.getByText('পুরোনো নিজস্ব দোকানের ডেটা',{exact:true}).click();await click(s,'[data-go=local-products]');assert.equal(await s.locator('[data-form=product]').count(),1);assert.equal(await s.locator('.market-product-row').count(),0);
 // Isolated own-shop write window: real SQL/RLS and real browser JPEG, no Market writes.
 const marketBeforeLocal=await dbRpc('market','account_snapshot',{},marketOwner);
 localWindow=true;
 const localForm=s.locator('[data-form=product]');
 await localForm.locator('[name=name]').fill('Synthetic own product');await localForm.locator('[name=price]').fill('123.45');await localForm.locator('[name=stock]').fill('6');
 await localForm.locator('[name=photo]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC','base64')});
 await click(s,'[data-form=product] button.primary');
 let own=await dbRpc('main','ss_dashboard',{p_shop:shop},mainOwner);const ownId=own.products.find(p=>p.name==='Synthetic own product').id;
 assert.equal(own.products[0].price_paisa,12345);assert.equal(own.products[0].photo_path,shop+'/'+ownId+'.jpg');assert.equal(photoWrites,1);
 await s.locator('.product-photo').waitFor();
 await click(s,'[data-edit="'+ownId+'"]');await localForm.locator('[name=stock]').fill('7');await click(s,'[data-form=product] button.primary');
 await click(s,'[data-page=settings]');await s.getByText('পুরোনো নিজস্ব দোকানের ডেটা',{exact:true}).click();await click(s,'[data-go=local-orders]');
 const orderForm=s.locator('[data-form=order]');await orderForm.locator('[name=name]').fill('Synthetic own buyer');await orderForm.locator('[name=product]').selectOption(String(ownId));await orderForm.locator('[name=qty]').fill('2');await click(s,'[data-form=order] button.primary');
 own=await dbRpc('main','ss_dashboard',{p_shop:shop},mainOwner);const ownOrder=own.orders[0].id;assert.equal(own.orders[0].items[0].unit_price_paisa,12345);
 await click(s,'[data-order="'+ownOrder+'"][data-action=confirm]');own=await dbRpc('main','ss_dashboard',{p_shop:shop},mainOwner);assert.equal(own.products[0].stock,5);
 await click(s,'[data-order="'+ownOrder+'"][data-action=record_payment]');own=await dbRpc('main','ss_dashboard',{p_shop:shop},mainOwner);assert.equal(own.orders[0].paid,true);
 await click(s,'[data-order="'+ownOrder+'"][data-action=cancel]');own=await dbRpc('main','ss_dashboard',{p_shop:shop},mainOwner);assert.equal(own.products[0].stock,7);assert.equal(own.orders[0].status,'cancelled');
 localWindow=false;assert.equal(localWrites,6);
 const marketAfterLocal=await dbRpc('market','account_snapshot',{},marketOwner);assert.deepEqual(marketAfterLocal.products,marketBeforeLocal.products);assert.deepEqual(marketAfterLocal.orders,marketBeforeLocal.orders);
 console.log('PASS own-shop React create + JPEG upload under real SQL RLS, edit, order/confirm/payment/cancel and Market isolation');
 const staffView=await makeContext();await mainLogin(staffView,staff);await click(staffView,'[data-page=settings]');await staffView.getByText('পুরোনো নিজস্ব দোকানের ডেটা',{exact:true}).click();await click(staffView,'[data-go=local-products]');
 assert(await staffView.getByText('Synthetic own product',{exact:true}).isVisible());assert.equal(await staffView.locator('[data-form=product],[data-edit],[data-photo-upload]').count(),0);
 await staffView.locator('.product-photo').waitFor();await staffView.close();
 console.log('PASS staff read-only local product/authorized photo; owner-only edit and upload hidden');

 await productPage(s);await click(s,'[data-market-add]');
 for(const [k,v] of Object.entries({title:'Controller test product',category:'test',price:'654',stock:'4'}))await s.locator('#market-editor [name='+k+']').fill(v);
 await s.locator('#market-editor [name=photo]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC','base64')});
 await click(s,'[data-form=market-product] button.primary');
 let created=(await dbRpc('market','account_snapshot',{},marketOwner)).products.find(x=>x.title==='Controller test product');assert(created);assert.match(created.image,/^data:image\/jpeg;base64,/);
 await s.locator('[data-form=market-search] [name=q]').fill('Controller test product');await click(s,'[data-form=market-search] button');
 await click(s,'[data-market-visibility="'+created.id+'"]');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products.find(x=>x.id===created.id).active,false);
 await click(s,'[data-market-visibility="'+created.id+'"]');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products.find(x=>x.id===created.id).active,true);
 await click(s,'[data-market-delete="'+created.id+'"]');assert(!(await dbRpc('market','account_snapshot',{},marketOwner)).products.some(x=>x.id===created.id));
 assert.equal(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 // Real main web UI -> Worker permission boundary -> simulated model -> actual Market SQL.
 await click(s,'[data-page=agent]');await s.locator('[data-form=brain-query]').waitFor();
 await s.locator('[data-form=brain-query] [name=question]').fill('Market-এর ১ নম্বর পণ্যের স্টক ১৬ করো');
 await click(s,'[data-form=brain-query] button');
 await s.locator('[data-brain-approve]').waitFor({timeout:8000}).catch(async e=>{console.error(await s.locator('.brain-panel').innerText());throw e});
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,12);
 await click(s,'[data-brain-discard]');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,12);
 await s.locator('[data-form=brain-query] [name=question]').fill('আবার স্টক ১৬ করার প্রস্তাব দাও');await click(s,'[data-form=brain-query] button');await click(s,'[data-brain-approve]');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,16);
 assert.equal(await s.locator('[data-brain-mode]').count(),0);
 assert.equal(await s.locator('[data-form=agent]').count(),0);
 // Restore the synthetic fixture for existing legacy-control regression.
 await productPage(s);await s.locator('[data-form=market-search] [name=q]').fill('');await click(s,'[data-form=market-search] button');await click(s,'[data-market-edit="1"]');await s.locator('#market-editor [name=stock]').fill('12');await click(s,'[data-form=market-product] button.primary');
 console.log('PASS: native AI owner proposal review/approve/discard, owner-only page, dual credentials scoped to respective projects, simulated inference only');
 // Phase 2: owner assigns variant metadata on native Controller without touching stock.
 await click(s,'[data-market-edit="1"]');
 let variantForm=s.locator('[data-form=market-product-variant]');
 await variantForm.locator('[name=variant_family]').fill('Demo family');await variantForm.locator('[name=variant_size]').fill('M');await variantForm.locator('[name=variant_color]').fill('Red');
 await click(s,'[data-form=market-product-variant] button');
 let phase2p=(await dbRpc('market','account_snapshot',{},marketOwner)).products[0];assert.equal(phase2p.variant_size,'M');assert.equal(phase2p.stock,12);
 await click(s,'[data-page=home]');await click(s,'[data-go=coupons]');
 await s.getByText('No coupons yet.',{exact:true}).waitFor();
 const cp=s.locator('[data-form=coupon-save]');await cp.locator('[name=code]').fill('PHASE2DEMO');await cp.locator('[name=kind]').selectOption('fixed');await cp.locator('[name=value]').fill('50');await click(s,'[data-form=coupon-save] button.primary');
 await s.getByText('PHASE2DEMO · ৳50',{exact:true}).waitFor();
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}await s.setViewportSize({width:390,height:844});
 await m.reload();await idle(m);await click(m,'[data-admin=coupons]');await m.getByText('PHASE2DEMO · ৳50',{exact:true}).waitFor();
 // Standalone coupon editor captures exact revision. Independent seller updates it before submit.
 await s.goto(root+'/market-control/?shop='+shop);await idle(s);await click(s,'[data-admin=coupons]');
 await s.getByText('PHASE2DEMO · ৳50',{exact:true}).waitFor();await click(s,'[data-edit-coupon=PHASE2DEMO]');
 const oldCoupon=(await dbRpc('market','account_coupons',{},marketOwner)).find(x=>x.code==='PHASE2DEMO');
 const couponFields=Object.fromEntries(['code','kind','value','min_subtotal','max_discount','starts_on','ends_on','max_uses','per_buyer_limit','active','revision'].map(k=>[k,oldCoupon[k]]));
 await dbRpc('market','account_coupon_save',{p_data:{...couponFields,value:51},p_key:crypto.randomUUID()},marketOwner);
 await s.locator('[data-form=coupon-save] [name=value]').fill('55');await click(s,'[data-form=coupon-save] button.primary');
 await s.getByText(/Coupon changed; reload and review/).first().waitFor();
 assert.equal((await dbRpc('market','account_coupons',{},marketOwner))[0].value,51);
 await click(s,'[data-refresh-coupons]');await s.getByText('PHASE2DEMO · ৳51',{exact:true}).waitFor();await click(s,'[data-edit-coupon=PHASE2DEMO]');
 await s.locator('[data-form=coupon-save] [name=value]').fill('50');await click(s,'[data-form=coupon-save] button.primary');
 await s.getByText('PHASE2DEMO · ৳50',{exact:true}).waitFor();
 assert.equal((await dbRpc('market','account_coupons',{},marketOwner))[0].value,50);

 // New connection can also be started directly from Products.
 const inline=await makeContext();await mainLogin(inline,owner);await productPage(inline);
 await inline.locator('[data-form=market-connect] [name=password]').fill(pass);await click(inline,'[data-form=market-connect] button:not(.password-eye)');await inline.locator('[data-market-edit="1"]').waitFor();
 await click(inline,'[data-market-disconnect]');assert.equal(await inline.locator('.market-product-row').count(),0);
 await inline.close();
 await s.goto(root+'/market-control/?shop='+shop);await idle(s);await s.locator('[data-new-product]').waitFor();
 console.log('PASS: native Products auto display after connect; independent source; CRUD both directions; inline connect/disconnect; 390px');
 // The standalone owner maintenance screen uses the shared React form.
 await click(s,'[data-admin=maintenance]');const maintenance=s.locator('[data-form=site-settings]');await maintenance.waitFor();
 const oldSettings=(await dbRpc('market','account_snapshot',{},marketOwner)).settings;
 await maintenance.locator('[name=hero_title]').fill('Synthetic standalone banner');
 await click(s,'[data-form=site-settings] button');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).settings.hero_title,'Synthetic standalone banner');
 await maintenance.locator('[name=hero_title]').fill(oldSettings.hero_title);
 await click(s,'[data-form=site-settings] button');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).settings.hero_title,oldSettings.hero_title);
 assert(await s.getByText('Recent audit',{exact:true}).isVisible());
 // Agent from SalesSathi changes the same stock after human approval.
 await click(s,'[data-admin=agent]');await s.locator('[data-form=agent] input').fill('stock #1 15');await click(s,'[data-form=agent] button');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,12);await click(s,'[data-approve]');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products[0].stock,15);
 // Buyer checkout from the Market website reaches the control center.
 const b=await makeContext();await marketLogin(b,'buyer',buyer);
 await click(b,'[data-nav=account]');await b.locator('[data-address-new]').waitFor();await click(b,'[data-address-new]');
 const af=b.locator('[data-form=saved-address-change]');
 for(const [n,v] of Object.entries({label:'Sample home',name:'Synthetic buyer',phone:'01700000000',area:'Sample area',street:'Synthetic street 1'}))await af.locator('[name='+n+']').fill(v);
 await af.locator('[name=district]').selectOption('Dhaka');await click(b,'[data-form=saved-address-change] button[type=submit]');
 await b.getByText('Sample home',{exact:true}).waitFor();
 await click(b,'[data-nav=store]');await click(b,'[data-product="1"]');
 await b.locator('[data-wishlist-save=true]').waitFor();await click(b,'[data-wishlist-save=true]');
 await b.locator('[data-wishlist-save=false]').waitFor();await click(b,'[data-close]');
 await click(b,'[data-nav=account]');await click(b,'[data-nav=wishlist]');await b.locator('#wishlist-region [data-product="1"]').waitFor();await click(b,'#wishlist-region [data-product="1"]');
 assert(await b.getByText('Selected SKU #1',{exact:true}).isVisible());
 await click(b,'[data-add-detail="1"]');await click(b,'[data-nav=cart]');await click(b,'[data-checkout]');
 await b.locator('[data-address-use]').waitFor();assert.equal(await b.locator('[data-form=delivery-checkout] [name=district]').inputValue(),'');await click(b,'[data-address-use]');assert.equal(await b.locator('[data-form=delivery-checkout] [name=district]').inputValue(),'Dhaka');
 await b.locator('[name=coupon_entry]').fill('PHASE2DEMO');await click(b,'[data-apply-coupon]');
 assert.equal(await b.locator('#checkoutTotal').innerText(),'৳511');
 await b.locator('[name=preview_ack]').check();
 await click(b,'[data-form=delivery-checkout] button[type=submit]');
 snapshot=await dbRpc('market','account_snapshot',{},marketOwner);assert.equal(snapshot.orders.length,1);assert.equal(snapshot.products[0].stock,14);
 await b.locator('[data-nav=account]').count();
 const h=await makeContext();await mainLogin(h,owner);await click(h,'[data-market-open]');await h.locator('[data-form=market-connect] [name=password]').fill(pass);await click(h,'[data-form=market-connect] button:not(.password-eye)');await click(h,'[data-page=home]');
 assert.equal(await h.locator('[data-market-home=products]').innerText(),'৫০০');assert.equal(await h.locator('[data-market-home=pending]').innerText(),'১');assert.equal(await h.locator('[data-market-home=orders]').innerText(),'১');await h.close();
 const oid=snapshot.orders[0].id;await s.goto(root+'/');await idle(s);await click(s,'[data-page=orders]');
 await s.locator('.order-delivery summary').first().click();
 assert(await s.getByText('Synthetic street 1, Sample area, Dhaka').isVisible());
 assert.equal(snapshot.orders[0].payment_method,'cod_preview');assert.equal(snapshot.orders[0].discount_amount,50);assert.equal(snapshot.orders[0].coupon_code,'PHASE2DEMO');assert.equal(snapshot.orders[0].items[0].variant_size,'M');
 assert.equal(snapshot.orders[0].paid,false);
 // React owner order controls reject a stale rendered revision and disallowed action.
 const confirmButton=s.locator('[data-order="'+oid+'"][data-action=confirm]');
 const revision=await confirmButton.getAttribute('data-order-revision');assert(revision);
 await confirmButton.evaluate(el=>el.dataset.orderRevision='stale');
 await click(s,'[data-order="'+oid+'"][data-action=confirm]');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].status,'pending');
 await confirmButton.evaluate((el,v)=>el.dataset.orderRevision=v,revision);
 await click(s,'[data-order="'+oid+'"][data-action="confirm"]');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].status,'confirmed');await click(s,'[data-page=home]');assert.equal(await s.locator('[data-market-home=pending]').innerText(),'০');
 await click(s,'[data-page=orders]');
 assert.equal(snapshot.orders[0].fulfillment_version,1);assert.equal(snapshot.orders[0].delivery_fee,60);
 // Standalone Market Control uses the same React order list and authoritative actions.
 await s.goto(root+'/market-control/?shop='+shop);await idle(s);await click(s,'[data-admin=orders]');
 await s.locator('[data-standalone-orders-react] .fulfillment-order').waitFor();
 await click(s,'[data-order="'+oid+'"][data-action=pack]');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].fulfillment_status,'packed');
 await s.goto(root+'/');await idle(s);await click(s,'[data-page=orders]');await click(s,'[data-order-tab=confirmed]');
 for(const [action,status] of [['ship','shipped'],['deliver','delivered']]){
  await click(s,'[data-order="'+oid+'"][data-action="'+action+'"]');
  assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].fulfillment_status,status);
 }
 await click(s,'[data-order="'+oid+'"][data-action="pay"]');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].paid,true);
 await click(s,'[data-page=home]');await click(s,'[data-go=analytics]');await s.locator('.analytics-panel').waitFor();
 assert((await s.locator('.analytics-card').filter({hasText:'Net merchandise sales'}).innerText()).includes('৳451'));
 assert((await s.locator('.analytics-card').filter({hasText:'Delivery fees recorded'}).innerText()).includes('৳60'));
 assert((await s.locator('.analytics-card').filter({hasText:'Demo COD/payment total'}).innerText()).includes('৳511'));
 await click(s,'[data-analytics-days="7"]');assert.equal(await s.locator('[data-analytics-days="7"]').getAttribute('aria-pressed'),'true');
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}await s.setViewportSize({width:390,height:844});

 await click(b,'[data-nav=account]');await click(b,'[data-refresh]');
 assert(await b.getByText('DEMO-'+oid+' · SalesSathi demo courier',{exact:false}).isVisible());
 assert(await b.getByText('Delivered',{exact:true}).first().isVisible());
 await click(b,'[data-nav=store]');await click(b,'[data-product="1"]');
 await b.locator('[data-form=demo-review]').waitFor();await b.locator('[data-form=demo-review] [name=rating]').selectOption('5');await click(b,'[data-form=demo-review] button');await b.getByText('1 verified demo order rating',{exact:true}).waitFor();await click(b,'[data-close]');await click(b,'[data-nav=account]');
 await click(b,'[data-order="'+oid+'"][data-action="request_return"]');
 await click(s,'[data-page=home]');await click(s,'[data-page=orders]');
 await click(s,'[data-order="'+oid+'"][data-action="receive_return"]');await click(s,'[data-order="'+oid+'"][data-action="refund_preview"]');
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].refund_status,'refunded_preview');

 // Actual chat from the synthetic buyer. The control center replies via shared Inbox.
 await click(b,'.inbox-head');
 assert.equal(await b.locator('[data-form=market-chat] button[type=submit]').count(),1);
 await b.locator('#chat-message').fill('AI price question');await click(b,'.chat-send');
 await b.locator('#chat-stream .chat-attribution').getByText('SalesSathi AI',{exact:true}).first().waitFor();
 assert.deepEqual(aiRequests.at(-1).tools.map(x=>x.function.name),['search_products']);
 await message(b,'Market support test');
 await click(s,'[data-page=inbox]');assert.deepEqual(await s.locator('[data-inbox-channel]').allTextContents(),['Website','WhatsApp','Facebook / Meta','Instagram']);await click(s,'[data-inbox-channel=whatsapp]');assert(await s.getByText('WhatsApp Inbox',{exact:true}).isVisible());await s.goBack();await idle(s);await s.locator('.chat-thread').first().waitFor();assert.equal(await s.locator('#auth').isVisible(),false);assert.equal(await s.locator('[data-inbox-channel=website]').getAttribute('aria-selected'),'true');await s.reload();await idle(s);await s.locator('.chat-thread').first().waitFor();assert.equal(await s.locator('#auth').isVisible(),false);await s.locator('.chat-thread').first().waitFor();await s.locator('.chat-thread').first().click();
 await s.locator('#chat-stream').getByText('Market support test',{exact:true}).waitFor();assert.equal(await s.locator('[data-chat-refresh]').count(),1);assert.equal(await s.locator('[data-form=market-chat] button[type=submit]').count(),1);await s.locator('#chat-stream .chat-attribution').getByText('SalesSathi AI',{exact:true}).first().waitFor();await message(s,'Reply from SalesSathi');
 await b.locator('#chat-stream').getByText('Reply from SalesSathi',{exact:true}).waitFor({timeout:15000});await b.locator('#chat-stream .chat-attribution').getByText('Human',{exact:true}).waitFor();
 const beforeAI=aiRequests.length;
 await message(b,'Follow-up during Human priority');
 assert.equal(aiRequests.length,beforeAI);
 assert((await b.locator('#toast').innerText()).includes('Human support has priority'));
 const timer=(await marketDb.query("select extract(epoch from p.ready_at-m.sent_at) seconds from commerce_lab.customer_ai_pending p join commerce_lab.chat_messages m on m.id=p.message_id")).rows[0];
 assert.equal(Number(timer.seconds),120);

 // The original admin UI opens that same customer conversation.
 assert.equal(await m.locator('[data-nav=chat]:visible').count(),1);assert.equal(await m.locator('.cart-head').isVisible(),false);await click(m,'[data-nav=chat]');await m.locator('.chat-thread').first().waitFor();await m.locator('.chat-thread').first().click();
 await m.locator('#chat-stream').getByText('Reply from SalesSathi',{exact:true}).waitFor();
 assert.equal(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await s.setViewportSize({width:320,height:740});assert.equal(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(await s.locator('#nav [data-page]').evaluateAll(xs=>xs.map(x=>x.dataset.page)),['home','agent','inbox','orders','settings']);
 await s.setViewportSize({width:390,height:844});
 await click(s,'[data-page=settings]');assert.equal(await s.locator('#content .panel').last().locator('[data-logout]').count(),1);
 await click(s,'#content [data-logout]');await s.locator('#auth').waitFor();await s.goBack();await idle(s);assert.equal(await s.locator('#layout').isVisible(),false);
 await s.locator('#auth-form [name=email]').fill(owner);await s.locator('#auth-form [name=password]').fill(pass);await click(s,'#auth-submit');
 await s.locator('[data-page=home][aria-current=page]').waitFor();assert.equal(await s.locator('#auth').isVisible(),false);
 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 console.log('PASS: main verified owner gate; staff denied; shared Market stock edits in both directions, approved Agent mutation, buyer checkout → main order confirmation, native four-channel Inbox, shared Market Home and orders, back/reload and transient session recovery, no main writes or cross-project token transmission');
}finally{await browser.close();await Promise.all(Object.values(queue));await mainDb.close();await marketDb.close();}
