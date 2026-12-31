// Two isolated real SQL databases, two synthetic auth issuers. Never sends to production.
// Run beside the pinned E-commerce source with controller_notifications.sql: MARKET_SOURCE=/path/to/Market node tests/controller-notifications-browser.mjs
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
const root='http://127.0.0.1:38942';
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
for(const f of ['controller_agent_order_guard.sql','controller_ai_instructions.sql','controller_inbox.sql','controller_notifications.sql'])await marketDb.exec(readMarket('backend/'+f));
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
const mainOther=await user('main',other,'Other owner');await mainDb.query("select set_config('request.jwt.claim.sub',$1,false)",[mainOther]);await mainDb.exec('set role authenticated');await mainDb.query("select public.ss_create_shop('Other shop')");await mainDb.exec('reset role');
const names={main:{ss_shops:[],ss_dashboard:['p_shop'],ss_agent_snapshot:['p_shop']},market:{account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_notification_feed:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],lab_public_catalog:[],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_ai_complete_order:['p_thread','p_message','p_reply','p_secret','p_items'],account_agent_order:['p_action','p_data','p_expected','p_key'],market_ai_instructions_save:['p_revision','p_owner','p_customer'],market_chat_mark_read:['p_thread','p_through'],market_chat_customer_history:['p_thread'],market_chat_order_confirm:['p_draft','p_form','p_key']}};
const queue={main:Promise.resolve(),market:Promise.resolve()};let issuedCross=0,mainWrites=0,errors=[],mainTransientFailure=false,transientRefreshFailure=false;let noticeFailure=false,noticeCalls=0;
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
    if(n==='market_notification_feed'){noticeCalls++;if(noticeFailure){noticeFailure=false;return response(route,503,{message:'Synthetic transient failure'})}}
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
 const sampleAddress={name:'Fictional recipient',phone:'01700000000',district:'Dhaka',area:'Sample area',street:'Fictional street 1',postal:'',notes:''};
 const before=await dbRpc('market','market_notification_feed',{},marketOwner);
 assert.equal(before.orders.length,0);assert.equal(before.messages.length,0);assert.equal(before.low_stock.length,0);
 await assert.rejects(()=>dbRpc('market','market_notification_feed',{},marketBuyer));
 await assert.rejects(()=>dbRpc('market','market_notification_feed',{},null));
 const a=await dbRpc('market','market_chat_send',{p_thread:null,p_text:"Private customer content: do not show phone 01700000000",p_key:crypto.randomUUID()},marketBuyer);
 await dbRpc('market','market_chat_send',{p_thread:a.thread_id,p_text:'Private human reply',p_key:crypto.randomUUID()},marketOwner);
 const o=await dbRpc('market','account_action',{p_action:'checkout',p_data:{items:[{id:42,price:542,quantity:1}],delivery_address:sampleAddress,payment_method:'cod_preview',preview_ack:true,simulation_result:null,fulfillment_version:1,delivery_fee_quote:60},p_key:crypto.randomUUID()},marketBuyer);
 await marketDb.exec("update commerce_lab.products set stock=2,revision=revision+1 where id=1;update commerce_lab.products set stock=0,revision=revision+1 where id=2;update commerce_lab.products set stock=1,active=false where id=3;update commerce_lab.products set stock=1,deleted_at=now() where id=4;");
 // Outside the singleton, add an isolated low-stock row that must not leak.
 await marketDb.exec("insert into commerce_lab.workspaces(admin_hash,buyer_hash) values('notices-isolated-admin','notices-isolated-buyer');insert into commerce_lab.products(workspace,id,title,category,price,stock) select id,999,'Isolated','lab',1,0 from commerce_lab.workspaces where admin_hash='notices-isolated-admin'");
 const feed=await dbRpc('market','market_notification_feed',{},marketOwner),serialized=JSON.stringify(feed);
 assert.equal(feed.orders.length,1);assert.equal(feed.orders[0].id,o.order_id);assert.equal(feed.messages.length,1);assert.equal(feed.messages[0].id,a.id);assert.equal(feed.messages[0].thread_id,a.thread_id);assert.deepEqual(feed.low_stock.map(p=>p.id),[2,1]);
 assert(!serialized.includes('Private customer'));assert(!serialized.includes('Private human'));assert(!serialized.includes('Fictional'));assert(!serialized.includes('01700000000'));assert(!serialized.includes(buyer));assert(!serialized.includes(marketBuyer));assert(!serialized.includes('buyer_name'));assert(!serialized.includes('owner_id'));
 const otherFeed=await dbRpc('market','market_notification_feed',{},otherAdmin);assert.notEqual(feed.scope,otherFeed.scope);
 const s=await makeContext();await mainLogin(s,owner);
 await click(s,'#notification-bell');assert(await s.locator('#notification-center').getByText('Connect Market',{exact:true}).isVisible());
 await click(s,'[data-market-open]');await s.locator('[data-form=market-connect] [name=password]').fill(pass);await click(s,'[data-form=market-connect] button:not(.password-eye)');
 await s.locator('#notification-badge').waitFor({state:'visible'});assert.equal(await s.locator('#notification-badge').innerText(),'২');
 await click(s,'#notification-bell');await s.locator('[data-notice-row]').first().waitFor();assert.equal(await s.locator('[data-notice-row]').count(),2);
 assert.equal(await s.locator('#nav [data-page]').count(),5);assert(!(await s.locator('#notification-center').innerText()).includes('Private customer'));
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await s.setViewportSize({width:390,height:844});
 await click(s,'[data-notice-type=order]');assert.equal(await s.locator('[data-notice-row]').count(),1);
 await click(s,'[data-notice-open="o:'+o.order_id+'"]');assert.equal(await s.locator('#heading').innerText(),'অর্ডার');
 await click(s,'#notification-bell');await s.locator('[data-notice-row]').first().waitFor();assert.equal(await s.locator('#notification-badge').innerText(),'১');
 await click(s,'[data-notice-type=message]');assert.equal(await s.locator('[data-notice-row]').count(),1);
 await click(s,'[data-notice-open="m:'+a.id+'"]');assert.equal(await s.locator('#heading').innerText(),'Inbox');
 await click(s,'#notification-bell');await click(s,'[data-notice-type=stock]');assert.equal(await s.locator('[data-notice-row]').count(),2);
 const stockKey='s:'+feed.low_stock[0].id+':'+feed.low_stock[0].revision;
 await click(s,'[data-notice-dismiss="'+stockKey+'"]');assert.equal(await s.locator('[data-notice-row]').count(),1);
 await click(s,'[data-notice-status=dismissed]');assert.equal(await s.locator('[data-notice-row]').count(),1);await click(s,'[data-notice-restore]');assert.equal(await s.locator('[data-notice-row]').count(),0);
 await click(s,'[data-notice-status=all]');await click(s,'[data-notice-open="'+stockKey+'"]');assert.equal(await s.locator('#heading').innerText(),'পণ্য ও স্টক');
 await click(s,'#notification-bell');await s.locator('[data-notice-row]').first().waitFor();await click(s,'[data-notice-type=all]');if(await s.locator('[data-notice-read-all]').count())await click(s,'[data-notice-read-all]');assert.equal(await s.locator('#notification-badge').isVisible(),false);
 await s.reload();await s.locator('[data-notice-row]').first().waitFor();assert.equal(await s.locator('#notification-badge').isVisible(),false);
 await click(s,'[data-notice-status=read]');assert.equal(await s.locator('[data-notice-row]').count(),2);
 await marketDb.exec('update commerce_lab.products set stock=1,revision=revision+1 where id=1');
 await click(s,'[data-notice-refresh]');await s.locator('.notice-stock-summary').waitFor();assert.equal(await s.locator('#notification-badge').isVisible(),false);
 noticeFailure=true;await click(s,'[data-notice-refresh]');await s.locator('#notification-center .warning').waitFor();assert.equal(await s.locator('#notification-badge').isVisible(),false);assert.equal(await s.locator('[data-notice-row]').count(),0);
 await click(s,'[data-notice-refresh]');await s.locator('.notice-stock-summary').waitFor();assert.equal(await s.locator('#notification-badge').isVisible(),false);
 const keys=await s.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('ss-market-notices-v1:')));assert.equal(keys.length,1);assert(!keys[0].includes(owner));
 await click(s,'[data-page=settings]');await click(s,'.settings-logout');await mainLogin(s,other);await click(s,'[data-market-open]');await s.locator('[data-form=market-connect] [name=password]').fill(pass);await click(s,'[data-form=market-connect] button:not(.password-eye)');
 await s.locator('#notification-badge').waitFor({state:'visible'});assert.equal(await s.locator('#notification-badge').innerText(),'২');
 await click(s,'#notification-bell');await s.locator('[data-notice-row]').first().waitFor();assert.equal(await s.locator('.notice-unread').count(),2);
 await click(s,'[data-notice-read-all]');const keys2=await s.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('ss-market-notices-v1:')));assert.equal(keys2.length,2);
 // AI answering must not mark the buyer's message seen. Inbox read watermark
 // clears only the exact conversation's notification on subsequent refresh.
 const bb=await user('market','notification-buyer-a@example.invalid','New buyer A'),bc=await user('market','notification-buyer-b@example.invalid','New buyer B');
 const aa=await dbRpc('market','market_chat_send',{p_thread:null,p_text:'Unread A question',p_key:crypto.randomUUID()},bb);
 const claim=await dbRpc('market','market_ai_claim',{p_thread:aa.thread_id,p_message:aa.id,p_secret:aiSecret},bb);assert(claim.claimed);
 await dbRpc('market','market_ai_complete',{p_thread:aa.thread_id,p_message:aa.id,p_reply:'AI response A',p_secret:aiSecret},bb);
 const cc=await dbRpc('market','market_chat_send',{p_thread:null,p_text:'Unread B question',p_key:crypto.randomUUID()},bc);
 const pendingFeed=await dbRpc('market','market_notification_feed',{},otherAdmin);
 assert.equal(pendingFeed.messages.find(x=>x.id===aa.id).seen,false);assert.equal(pendingFeed.messages.find(x=>x.id===cc.id).seen,false);
 const list=await dbRpc('market','market_chat_list',{},otherAdmin);assert.equal(list.find(x=>x.id===aa.thread_id).last_role,'ai');assert.equal(list.find(x=>x.id===aa.thread_id).unread_count,1);assert.equal(list.find(x=>x.id===cc.thread_id).last_role,'buyer');assert.equal(list.find(x=>x.id===cc.thread_id).unread_count,1);
 await click(s,'[data-notice-refresh]');await s.locator('[data-notice-row="m:'+aa.id+'"]').waitFor();assert(await s.locator('[data-notice-row="m:'+aa.id+'"]').evaluate(e=>e.classList.contains('notice-unread')));
 await click(s,'[data-page=inbox]');await s.locator('[data-chat-thread="'+aa.thread_id+'"]').waitFor();await click(s,'[data-chat-thread="'+aa.thread_id+'"]');await s.locator('#chat-stream').getByText('AI response A',{exact:true}).waitFor();
 for(let i=0;i<15;i++){const v=await dbRpc('market','market_notification_feed',{},otherAdmin);if(v.messages.find(x=>x.id===aa.id).seen)break;await new Promise(r=>setTimeout(r,200));}
 const seenFeed=await dbRpc('market','market_notification_feed',{},otherAdmin);assert.equal(seenFeed.messages.find(x=>x.id===aa.id).seen,true);assert.equal(seenFeed.messages.find(x=>x.id===cc.id).seen,false);
 await click(s,'#notification-bell');await s.locator('[data-notice-row="m:'+aa.id+'"]').waitFor();await click(s,'[data-notice-refresh]');
 await s.waitForFunction(id=>!document.querySelector('[data-notice-row="m:'+id+'"]')?.classList.contains('notice-unread'),aa.id);
 assert(await s.locator('[data-notice-row="m:'+cc.id+'"]').evaluate(e=>e.classList.contains('notice-unread')));
 // 100 new incoming messages in the same thread count as one conversation, not 100 badge increments.
 await marketDb.exec("reset role");
 await marketDb.query("insert into commerce_lab.chat_messages(thread_id,sender_id,sender_role,client_key,body) select $1,$2,'buyer',gen_random_uuid(),'Synthetic unread message' from generate_series(1,100)",[cc.thread_id,bc]);
 await click(s,'[data-notice-refresh]');
 await s.waitForFunction(()=>document.querySelector('#notification-center').textContent.includes('১০১টি অপঠিত বার্তা'));
 assert.equal(await s.locator('[data-notice-row]').filter({hasText:'১০১টি অপঠিত বার্তা'}).count(),1);
 assert.equal(await s.locator('#notification-badge').innerText(),'১');
 await click(s,'[data-page=settings]');await click(s,'.settings-logout');const beforeStaff=noticeCalls;await mainLogin(s,staff);assert.equal(await s.locator('#notification-bell').isVisible(),false);assert.equal(noticeCalls,beforeStaff);
 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 console.log('PASS notification center: verified admin read-only bounded Market feed; anonymous/buyer denied; no private content, isolated workspaces excluded; order/message/stocks; mobile 320/390, filters, links, read/dismiss/restore, reload persistence, new alert, error, separate owners and staff gate. No live requests.');
}finally{await browser.close();await Promise.all(Object.values(queue));await mainDb.close();await marketDb.close();}
