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
for(const f of ['001_initial.sql','001b_private_schema.sql','002_authenticated_pilot_api.sql','004_business_agent.sql']){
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
 // The current Worker reads only the secret-guarded, claimed-job catalog
 // and writes optional shared memory through the existing anonymous RPCs.
 const name=u.pathname.split('/').at(-1);
 if(which==='market'&&!opts.headers.Authorization&&['market_text_reply_context','market_shared_text_save'].includes(name)){
  try{return Response.json(await dbRpc('market',name,JSON.parse(opts.body||'{}'),null))}catch(e){return Response.json({message:e.message},{status:403})}
 }
 if(!identity||identity.which!==which){issuedCross++;return Response.json({message:'Invalid token'},{status:403})}
 if(u.pathname==='/auth/v1/user')return Response.json({id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
 try{return Response.json(await dbRpc(which,u.pathname.split('/').at(-1),JSON.parse(opts.body||'{}'),identity.id))}catch(e){return Response.json({message:e.message},{status:403})}
});
const mockModel={run:async(model,params)=>{
 aiRequests.push(params);const serialized=JSON.stringify(params);
 assert(!serialized.includes(owner));assert(!serialized.includes('01700000000'));assert(!serialized.includes('Fictional street'));assert(!serialized.includes('access_token'));
 const current=[...params.messages].reverse().find(x=>x.role==='user')?.content||'';
 const single=/Product 42 কিনতে চাই|^২টা$/u.test(current);
 if(params.messages.at(-1).role==='tool')return {choices:[{message:{content:single?'[order:42:4]':'[order:42:2][order:43:1]'}}]};
 const requests=[{id:'find42',function:{name:'search_products',arguments:'{"query":"42"}'}}];
 if(!single)requests.push({id:'find43',function:{name:'search_products',arguments:'{"query":"43"}'}});
 return {choices:[{message:{tool_calls:requests}}]};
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
 const sampleAddress={name:'Fictional buyer',phone:'01700000000',district:'Dhaka',area:'Sample area',street:'Fictional street 1',postal:'',notes:''};
 const day=n=>new Date(Date.now()+(6+n*24)*3600000).toISOString().slice(0,10);
 const before=await dbRpc('market','account_snapshot',{},marketOwner);
 await dbRpc('market','account_product_variant',{p_id:42,p_revision:before.products.find(p=>p.id===42).revision,p_family:'Sample options',p_size:'M',p_color:'Red',p_key:crypto.randomUUID()},marketOwner);
 await dbRpc('market','account_coupon_save',{p_data:{code:'CHAT50',kind:'fixed',value:50,min_subtotal:0,max_discount:null,starts_on:day(-1),ends_on:day(1),max_uses:5,per_buyer_limit:1,active:true,revision:0},p_key:crypto.randomUUID()},marketOwner);
 await dbRpc('market','account_saved_address_change',{p_action:'create',p_id:crypto.randomUUID(),p_revision:0,p_label:'Demo home',p_address:sampleAddress},marketBuyer);
 const b=await makeContext();await marketLogin(b,'buyer',buyer);
 await click(b,'[data-add="1"]');assert.equal(await b.locator('#cartCount').innerText(),'1');
 await click(b,'.inbox-head');
 await message(b,'Product 42 কিনতে চাই');
 await b.locator('#chat-stream').getByText('প্রতিটি পণ্যের কতটি', {exact:false}).last().waitFor();
 assert.equal(await b.locator('[data-review-chat-draft]').count(),0);
 await message(b,'২টা');
 await b.locator('[data-review-chat-draft]').waitFor({timeout:15000});
 assert(await b.locator('#chat-stream').getByText('পণ্যের মোট: ৳1084',{exact:false}).isVisible());
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders.length,0);
 await message(b,'আমি ২টা Product 42 এবং ১টা Product 43 কিনতে চাই');
 await b.locator('[data-review-chat-draft]').waitFor({timeout:15000});
 await b.locator('#chat-stream').getByText('পণ্যের মোট: ৳1627',{exact:false}).waitFor();
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders.length,0);
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).products.find(p=>p.id===42).stock,10);
 await click(b,'[data-review-chat-draft]');
 await b.getByRole('heading',{name:'Review AI order',exact:true}).waitFor();
 assert.equal(await b.locator('[name=payment_method]').inputValue(),'cod_preview');
 assert.equal(await b.locator('[name=payment_method][value=online_preview]').count(),0);
 assert.equal(await b.locator('[data-form=delivery-checkout] [name=district]').inputValue(),'');
 await b.locator('[data-address-use]').waitFor();await click(b,'[data-address-use]');
 assert.equal(await b.locator('#checkoutTotal').innerText(),'৳1,687');
 await b.locator('[name=coupon_entry]').fill('CHAT50');await click(b,'[data-apply-coupon]');
 assert.equal(await b.locator('#checkoutTotal').innerText(),'৳1,637');
 assert(await b.locator('.checkout-summary').getByText('M / Red',{exact:false}).isVisible());
 for(const width of [320,390,1280]){await b.setViewportSize({width,height:844});assert(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await b.setViewportSize({width:390,height:844});
 await b.locator('[name=preview_ack]').check();await click(b,'[data-form=delivery-checkout] button[type=submit]');
 await b.locator('.chat-order-card').getByText('Sample order #',{exact:false}).waitFor();
 assert.equal(await b.locator('[data-review-chat-draft]').count(),0);
 assert.equal(await b.locator('#cartCount').innerText(),'1');
 let snapshot=await dbRpc('market','account_snapshot',{},marketOwner),o=snapshot.orders[0];
 assert.equal(snapshot.orders.length,1);assert.equal(o.source_channel,'chat_ai');assert.equal(o.status,'pending');assert.equal(o.total,1627);assert.equal(o.discount_amount,50);assert.equal(o.delivery_fee,60);assert.equal(o.items[0].variant_size,'M');assert.equal(o.paid,false);
 assert.equal(snapshot.products.find(p=>p.id===42).stock,8);assert.equal(snapshot.products.find(p=>p.id===43).stock,9);assert.equal(snapshot.products.find(p=>p.id===1).stock,10);
 const s=await makeContext();await mainLogin(s,owner);await click(s,'[data-market-open]');await s.locator('[data-form=market-connect] [name=password]').fill(pass);await click(s,'[data-form=market-connect] button:not(.password-eye)');
 await click(s,'[data-page=orders]');await s.getByText('AI-assisted order',{exact:true}).waitFor();assert(await s.getByText('৳1,637',{exact:true}).isVisible());
 await click(s,'[data-order="'+o.id+'"][data-action=confirm]');assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders[0].status,'confirmed');
 await click(s,'[data-page=inbox]');await s.locator('.chat-thread').first().waitFor();await s.locator('.chat-thread').first().click();await s.locator('.chat-order-card').getByText('Sample order #',{exact:false}).waitFor();
 assert.equal(await s.locator('[data-review-chat-draft]').count(),0);
 // Existing-order wording must not invite or create a duplicate, even if the mock provider supplies a product marker.
 await message(b,'আমার পেন্ডিং অর্ডারটা কনফার্ম করো');
 await b.locator('#chat-stream').getByText('My orders',{exact:false}).last().waitFor();
 assert.equal(await b.locator('[data-review-chat-draft]').count(),0);
 assert.equal((await dbRpc('market','account_snapshot',{},marketOwner)).orders.length,1);
 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 console.log('PASS actual Market buyer + SalesSathi owner browser, isolated SQL + mock TEST_PROVIDER:multi-SKU draft, no reservation until explicit review, separate cart, saved sample address/coupon, exact stock/variant, confirmed one sample COD, admin sees source and manages it, existing-order reply no duplicate.');
}finally{await browser.close();await Promise.all(Object.values(queue));await mainDb.close();await marketDb.close();}
