// Two isolated real SQL databases, two synthetic auth issuers. Never sends to production.
// Run beside the pinned E-commerce source: MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- node tests/controller-inbox-browser.mjs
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
const root='http://127.0.0.1:38864';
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
for(const f of ['controller_agent_order_guard.sql','controller_ai_instructions.sql','controller_inbox.sql','controller_notifications.sql','voice_call_records.sql','human_voice_calls.sql'])await marketDb.exec(readMarket('backend/'+f));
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
const marketOwner=await user('market',owner,'Market admin',true),marketBuyer=await user('market',buyer,'Same Buyer'),buyer2=await user('market','buyer2@example.invalid','Same Buyer'),buyer3=await user('market','buyer3@example.invalid','AI Customer'),otherAdmin=await user('market',other,'Other admin',true);
await mainDb.exec('set role authenticated');await mainDb.query("select set_config('request.jwt.claim.sub',$1,false)",[mainOwner]);
const shop=(await mainDb.query("select public.ss_create_shop('Main shop') as v")).rows[0].v;
await mainDb.exec('reset role');await mainDb.query("insert into salessathi.shop_members(shop_id,user_id,role) values($1,$2,'staff')",[shop,mainStaff]);
const names={main:{ss_shops:[],ss_dashboard:['p_shop'],ss_agent_snapshot:['p_shop']},market:{market_human_call_create:['p_id','p_thread','p_device'],market_human_call_poll:['p_id','p_device'],market_human_call_action:['p_id','p_device','p_action','p_description'],market_human_call_history:['p_thread'],market_voice_call_records:['p_thread'],account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],market_chat_mark_read:['p_thread','p_through'],market_chat_customer_history:['p_thread'],lab_public_catalog:[],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_ai_complete_order:['p_thread','p_message','p_reply','p_secret','p_items'],account_agent_order:['p_action','p_data','p_expected','p_key'],market_ai_instructions_save:['p_revision','p_owner','p_customer'],market_notification_feed:[],market_chat_order_confirm:['p_draft','p_form','p_key']}};
const queue={main:Promise.resolve(),market:Promise.resolve()};let issuedCross=0,mainWrites=0,errors=[],mainTransientFailure=false,transientRefreshFailure=false;
async function dbRpc(which,n,p,id){
 if(!Object.hasOwn(names[which],n)){if(which==='main')mainWrites++;throw Error('Unexpected RPC '+n);}
 const db=which==='main'?mainDb:marketDb;
 const task=queue[which].then(async()=>{
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+(id?'authenticated':'anon'));
  try{const values=names[which][n].map(k=>['p_data','p_items','p_address','p_form','p_expected','p_owner','p_customer','p_description'].includes(k)?JSON.stringify(p[k]):p[k]);return(await db.query('select public.'+n+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') as v',values)).rows[0].v;}finally{await db.exec('reset role');}
 });
 queue[which]=task.catch(()=>{});return task;
}
const aiRequests=[];
const worker=createWorker(async(url,opts)=>{
 const u=new URL(url),which=u.hostname.startsWith('gkug')?'main':'market',identity=tokens.get(String(opts.headers.Authorization||'').replace('Bearer ',''));
 if(!identity||identity.which!==which){issuedCross++;return Response.json({message:'Invalid token'},{status:403})}
 if(u.pathname==='/auth/v1/user')return Response.json({id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
 try{return Response.json(await dbRpc(which,u.pathname.split('/').at(-1),JSON.parse(opts.body||'{}'),identity.id))}catch(e){return Response.json({message:e.message},{status:403})}
});
const mockModel={run:async(model,params)=>{
 aiRequests.push(params);const serialized=JSON.stringify(params);
 assert(!serialized.includes(owner));assert(!serialized.includes('01700000000'));assert(!serialized.includes('Fictional street'));assert(!serialized.includes('access_token'));
 if(params.messages.at(-1).role==='tool')return {choices:[{message:{content:'[order:42:2][order:43:1]'}}]};
 return {choices:[{message:{tool_calls:[{id:'find42',function:{name:'search_products',arguments:'{"query":"42"}'}},{id:'find43',function:{name:'search_products',arguments:'{"query":"43"}'}}]}}]};
}};
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server','--disable-features=WebRtcHideLocalIpsWithMdns','--allow-loopback-in-peer-connection','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],headless:true});
const response=(route,code,json)=>route.fulfill({status:code,json});
async function makeContext(){
 const ctx=await browser.newContext({viewport:{width:390,height:844},permissions:['microphone']});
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
  if(file.endsWith('human-call.js'))data=data.replace("iceServers=[{urls:'stun:stun.cloudflare.com:3478'}]","iceServers=[]");
  if(file.endsWith('.html')) data=data.replace(/connect-src [^;]+;/g,"connect-src 'self';");
  const contentType=file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html';
  return route.fulfill({status:200,body:data,contentType});
 });
 const p=await ctx.newPage();p.setDefaultNavigationTimeout(90000);p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());return p;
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
 const addr={name:'Fictional buyer',phone:'01700000000',district:'Dhaka',area:'Sample area',street:'Fictional street 1',postal:'',notes:''};
 const send=(actor,t,text)=>dbRpc('market','market_chat_send',{p_thread:t,p_text:text,p_key:crypto.randomUUID()},actor);
 const list=actor=>dbRpc('market','market_chat_list',{},actor);
 const checkout=(actor,id,qty)=>dbRpc('market','account_action',{p_action:'checkout',p_data:{items:[{id,quantity:qty,price:500+id,variant_family:null,variant_size:null,variant_color:null}],payment_method:'cod_preview',fulfillment_version:1,delivery_fee_quote:60,preview_ack:true,delivery_address:addr},p_key:crypto.randomUUID()},actor);
 const a1=await send(marketBuyer,null,'Hello seller');
 const a2=await send(marketBuyer,a1.thread_id,'Need Blue');
 const b1=await send(buyer2,null,'Need Red');
 await send(marketOwner,b1.thread_id,'Human is here');
 const c1=await send(buyer3,null,'AI question');
 const claim=await dbRpc('market','market_ai_claim',{p_thread:c1.thread_id,p_message:c1.id,p_secret:aiSecret},buyer3);assert(claim.claimed);
 await dbRpc('market','market_ai_complete',{p_thread:c1.thread_id,p_message:c1.id,p_reply:'AI answer',p_secret:aiSecret},buyer3);
 const oa=await checkout(marketBuyer,42,2),ob=await checkout(buyer2,43,1);
 assert.equal((await list(marketOwner)).find(t=>t.id===a1.thread_id).unread_count,2);
 const s=await makeContext();await mainLogin(s,owner);await click(s,'[data-market-open]');await s.locator('[data-form=market-connect] [name=password]').fill(pass);await click(s,'[data-form=market-connect] button:not(.password-eye)');
 await click(s,'[data-page=settings]');await s.getByText('চ্যানেল সেটআপ',{exact:true}).waitFor();assert.equal(await s.locator('[data-channel-setup] details').count(),3);
 await click(s,'[data-page=inbox]');await s.locator('.chat-thread').first().waitFor();
 assert.equal(await s.locator('[data-inbox-channel]').count(),4);
 await click(s,'[data-inbox-channel=whatsapp]');await s.getByText('WhatsApp Inbox',{exact:true}).waitFor();assert.equal(await s.locator('.chat-shell').count(),0);assert.equal(await s.locator('[data-inbox-channel=whatsapp]').getAttribute('aria-selected'),'true');
 await click(s,'[data-inbox-channel=website]');await s.locator('.chat-thread').first().waitFor();
 assert.equal(await s.locator('[data-inbox-channel=website]').getAttribute('aria-selected'),'true');
 assert.equal(await s.locator('.chat-thread').count(),3);
 assert.equal(await s.locator('#chat-unread-total').innerText(),'3');
 assert.equal(await s.locator('[data-chat-thread="'+a1.thread_id+'"] .chat-unread-badge').innerText(),'2');
 await s.locator('#chat-search').fill('same buyer');assert.equal(await s.locator('.chat-thread').count(),2);
 await s.locator('#chat-search').fill('Need Blue');assert.equal(await s.locator('.chat-thread').count(),1);assert.equal(await s.locator('.chat-thread').getAttribute('data-chat-thread'),a1.thread_id);
 await s.locator('#chat-search').fill('not a conversation');await s.getByText('No conversations match.',{exact:true}).waitFor();
 await click(s,'[data-chat-clear-filter]');assert.equal(await s.locator('.chat-thread').count(),3);
 await s.locator('#chat-search').fill(b1.thread_id.slice(0,8));assert.equal(await s.locator('.chat-thread').getAttribute('data-chat-thread'),b1.thread_id);await s.locator('#chat-search').fill('');
 await click(s,'[data-chat-filter=waiting]');assert.equal(await s.locator('.chat-thread').getAttribute('data-chat-thread'),a1.thread_id);
 await click(s,'[data-chat-filter=ai]');assert.equal(await s.locator('.chat-thread').getAttribute('data-chat-thread'),c1.thread_id);
 await click(s,'[data-chat-filter=human]');assert.equal(await s.locator('.chat-thread').getAttribute('data-chat-thread'),b1.thread_id);
 await click(s,'[data-chat-filter=unread]');assert.equal(await s.locator('.chat-thread').count(),3);
 await s.setViewportSize({width:320,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click(s,'[data-chat-thread="'+a1.thread_id+'"]');
 await s.locator('#chat-stream').getByText('Need Blue',{exact:true}).waitFor();
 await s.waitForFunction(()=>document.querySelector('#chat-unread-total')?.textContent==='2');
 assert.equal((await list(marketOwner)).find(t=>t.id===a1.thread_id).unread_count,0);
 assert.equal((await list(marketOwner)).find(t=>t.id===b1.thread_id).unread_count,1);
 assert.equal((await list(otherAdmin)).find(t=>t.id===a1.thread_id).unread_count,2);
 await click(s,'[data-chat-history-toggle]');
 await s.locator('#chat-history').getByText('Order #'+oa.order_id,{exact:true}).waitFor();
 assert(await s.locator('#chat-history').getByText('৳1,144',{exact:true}).isVisible());
 assert(!(await s.locator('#chat-history').innerText()).includes('Order #'+ob.order_id));
 assert(!(await s.locator('#chat-history').innerText()).includes('Fictional street'));
 assert(!(await s.locator('#chat-history').innerText()).includes('01700000000'));
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await s.locator('#chat-stream').isVisible());assert(await s.locator('.chat-send').isVisible());}
 await s.setViewportSize({width:390,height:844});
 const composer=s.locator('#chat-message');await composer.fill('Unsent fixture draft');await composer.focus();await s.evaluate(()=>{window.fixtureComposer=document.getElementById('chat-message')});
 await s.waitForTimeout(4600);
 assert.equal(await composer.inputValue(),'Unsent fixture draft');assert(await s.evaluate(()=>document.activeElement===window.fixtureComposer&&document.getElementById('chat-message')===window.fixtureComposer));
 await message(s,'Human reply from controller');
 assert(await s.locator('.chat-attribution').getByText('Human',{exact:true}).isVisible());
 await click(s,'[data-chat-back]');await s.locator('[data-chat-thread="'+b1.thread_id+'"]').waitFor();
 assert.equal(await s.locator('.chat-thread').count(),2);
 const a3=await send(marketBuyer,a1.thread_id,'New unread after closing');
 await click(s,'[aria-label="Refresh Inbox"]');
 await s.locator('[data-chat-thread="'+a1.thread_id+'"] .chat-unread-badge').waitFor();
 assert.equal(await s.locator('[data-chat-thread="'+a1.thread_id+'"] .chat-unread-badge').innerText(),'1');
 assert((await list(marketOwner)).find(t=>t.id===a1.thread_id).ai_wait_until);
 await click(s,'[data-chat-thread="'+b1.thread_id+'"]');
 await s.locator('#chat-stream').getByText('Human is here',{exact:true}).waitFor();
 assert.equal(await s.locator('#chat-history').isVisible(),false);
 await click(s,'[data-chat-history-toggle]');
 await s.locator('#chat-history').getByText('Order #'+ob.order_id,{exact:true}).waitFor();
 assert(!(await s.locator('#chat-history').innerText()).includes('Order #'+oa.order_id));
 await click(s,'[data-chat-back]');await click(s,'[data-chat-filter=ai]');await click(s,'[data-chat-thread="'+c1.thread_id+'"]');
 await s.locator('#chat-stream').getByText('AI answer',{exact:true}).waitFor();assert(await s.locator('.chat-attribution').getByText('SalesSathi AI',{exact:true}).isVisible());
 await click(s,'[data-chat-history-toggle]');await s.locator('#chat-history').getByText('No sample orders for this customer yet.',{exact:true}).waitFor();
 await click(s,'[data-chat-back]');await click(s,'[data-chat-filter=all]');
 await s.reload({waitUntil:'domcontentloaded'});await s.locator('[data-chat-thread="'+a1.thread_id+'"] .chat-unread-badge').waitFor();
 assert.equal(await s.locator('#chat-unread-total').innerText(),'1');
 // Reload did not modify unread state or expose other buyer/order history.
 assert.equal((await list(marketOwner)).find(t=>t.id===a1.thread_id).last_buyer_message_id,a3.id);
 assert.equal(await s.locator('#chat-history').count(),0);
 // Real Controller + Market entrypoints, local network fake microphones.
 const customer=await makeContext();await marketLogin(customer,'buyer',buyer);await click(customer,'.inbox-head');
 await click(s,'[data-chat-thread="'+a1.thread_id+'"]');
 await click(customer,'[data-human-call]');await click(customer,'[data-human-start]');
 await s.locator('[data-human-accept]').click({timeout:10000});
 await s.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});
 await customer.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});
 await customer.locator('[data-human-end]').click();
 await s.getByText('Call ended.',{exact:true}).waitFor({timeout:10000});await s.locator('[data-human-end]').click();
 await s.locator('.ss-call-summary').filter({hasText:'Human voice call'}).waitFor({timeout:10000});
 await customer.locator('.chat-line.outgoing .chat-call-record').filter({hasText:'Human voice call'}).waitFor({timeout:10000});
 await s.locator('.chat-line.incoming .ss-call-summary').filter({hasText:'Human voice call'}).waitFor({timeout:10000});
 await click(s,'[data-human-call]');await click(s,'[data-human-start]');
 await customer.locator('[data-human-accept]').click({timeout:10000});
 await s.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});
 await customer.getByText('Connected · Human call',{exact:true}).waitFor({timeout:30000});
 await s.locator('[data-human-end]').click();await customer.getByText('Call ended.',{exact:true}).waitFor({timeout:10000});await customer.locator('[data-human-end]').click();
 await s.locator('.chat-line.outgoing .ss-call-summary').filter({hasText:'Human voice call'}).waitFor({timeout:10000});
 await customer.locator('.chat-line.incoming .chat-call-record').filter({hasText:'Human voice call'}).waitFor({timeout:10000});
 console.log('PASS actual Market to Controller and Controller to Market WebRTC, persisted call summaries on both sites.');
 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 console.log('PASS Controller Inbox actual browser: React channels/setup; search by name/latest text/ref; focused draft survives poll; five filters; backend unread persists on reload, separate admin, new unread after reply; selected same-name customer bounded order history, no address/phone; Human/AI labels and single composer; 320/390/1280 no overflow, no hosted traffic.');
}finally{await browser.close();await Promise.all(Object.values(queue));await mainDb.close();await marketDb.close();}
