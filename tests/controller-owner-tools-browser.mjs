// Two isolated real SQL databases, two synthetic auth issuers. Never sends to production.
// Run beside the pinned E-commerce source: MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- node tests/controller-owner-tools-browser.mjs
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
const root='http://127.0.0.1:38869';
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
const names={main:{ss_shops:[],ss_dashboard:['p_shop'],ss_agent_snapshot:['p_shop']},market:{account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_agent_order:['p_action','p_data','p_expected','p_key'],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],lab_public_catalog:[],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_ai_complete_order:['p_thread','p_message','p_reply','p_secret','p_items'],market_ai_instructions_save:['p_revision','p_owner','p_customer'],market_chat_mark_read:['p_thread','p_through'],market_chat_customer_history:['p_thread'],market_notification_feed:[],market_chat_order_confirm:['p_draft','p_form','p_key']}};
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
 if(!identity||identity.which!==which){issuedCross++;return Response.json({message:'Invalid token'},{status:403})}
 if(u.pathname==='/auth/v1/user')return Response.json({id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'});
 try{return Response.json(await dbRpc(which,u.pathname.split('/').at(-1),JSON.parse(opts.body||'{}'),identity.id))}catch(e){return Response.json({message:e.message},{status:403})}
});
let nextTool=null;
const mockModel={run:async(model,params)=>{
 aiRequests.push(params);
 assert(!JSON.stringify(params).includes(owner));assert(!JSON.stringify(params).includes('Synthetic private address'));assert(!JSON.stringify(params).includes('01700000000'));
 if(params.messages.at(-1).role==='tool')return {choices:[{message:{content:'প্রস্তাব বা তথ্য প্রস্তুত।'}}]};
 assert(nextTool&&params.tools.some(t=>t.function.name===nextTool.name));
 return {choices:[{message:{content:null,tool_calls:[{id:'fixture-call',type:'function',function:{name:nextTool.name,arguments:JSON.stringify(nextTool.args)}}]}}]};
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
const snapshot=()=>dbRpc('market','account_snapshot',{},marketOwner);
const coupons=()=>dbRpc('market','account_coupons',{},marketOwner);
const action=(op,data,id=marketOwner)=>dbRpc('market','account_action',{p_action:op,p_data:data,p_key:crypto.randomUUID()},id);
const old=o=>({status:o.status,paid:o.paid,fulfillment_version:o.fulfillment_version,fulfillment_status:o.fulfillment_status,refund_status:o.refund_status,fulfillment_events:o.fulfillment_events});
const guarded=(op,data,expected,key=crypto.randomUUID(),id=marketOwner)=>dbRpc('market','account_agent_order',{p_action:op,p_data:data,p_expected:expected,p_key:key},id);
const order=id=>snapshot().then(s=>s.orders.find(o=>o.id===id));
try{
 const s=await makeContext();await mainLogin(s,owner);await click(s,'[data-market-open]');
 await s.locator('[data-form=market-connect]').waitFor();await s.locator('[data-form=market-connect] [name=password]').fill(pass);await click(s,'[data-form=market-connect] button:not(.password-eye)');
 await click(s,'[data-page=home]');assert.equal(await s.locator('.management-card').count(),2);assert(await s.locator('.home-sales-chart').isVisible());assert.equal(await s.locator('[data-sales-sku]').count(),0);
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const banner=await s.locator('.workspace-banner').boundingBox(),actions=await s.locator('.top-actions').boundingBox(),profile=await s.locator('.banner-profile').boundingBox();assert(actions.y<profile.y&&actions.y>=banner.y);}
 assert.equal(await s.locator('.market-open').count(),0);assert.equal(await s.locator('[data-go=ai-instructions]').count(),0);assert.equal(await s.locator('[data-go=websites]').count(),0);
 await click(s,'[data-page=settings]');await click(s,'[data-go=websites]');const site=s.locator('[data-form=site-settings]');await site.waitFor();
 assert.equal(await s.locator('[data-codes]').count(),0);
 await site.locator('[name=hero_title]').fill('Synthetic banner only');
 await site.locator('[name=hero_subtitle]').fill('Synthetic subtitle only');
 await site.locator('[name=announcement]').fill('Synthetic announcement only');
 await site.locator('[name=maintenance]').check();
 // A stale painted form cannot mutate the current store snapshot.
 const oldSiteRevision=await site.getAttribute('data-site-revision');assert(oldSiteRevision);
 const priorBanner=(await snapshot()).settings.hero_title;
 await site.evaluate(f=>f.dataset.siteRevision='stale');
 await click(s,'[data-form=site-settings] button');assert.equal((await snapshot()).settings.hero_title,priorBanner);
 await site.evaluate((f,v)=>f.dataset.siteRevision=v,oldSiteRevision);
 await click(s,'[data-form=site-settings] button');
 assert.equal((await snapshot()).settings.hero_title,'Synthetic banner only');assert.equal((await snapshot()).settings.maintenance,true);
 await site.locator('[name=maintenance]').uncheck();await click(s,'[data-form=site-settings] button');
 assert.equal((await snapshot()).settings.maintenance,false);
 assert(await s.getByText('Recent audit',{exact:true}).isVisible());
 await click(s,'[data-page=settings]');assert.equal(await s.locator('.management-card,.store-preferences,[data-form=ai-instructions]').count(),0);assert.equal(await s.locator('[data-go=ai-instructions]').count(),1);assert.equal(await s.locator('[data-go=websites]').count(),1);
 await click(s,'[data-page=agent]');assert(!(await s.locator('.brain-panel').innerText()).includes('Owner কথোপকথন'));assert(!(await s.locator('.brain-panel').innerText()).includes('তোমার মেসেজ'));
 async function ask(name,args,question='নমুনা পরিবর্তনের প্রস্তাব দাও'){
  nextTool={name,args};
  await s.locator('[data-form=brain-query] [name=question]').fill(question);
  await click(s,'[data-form=brain-query] button');
  await s.locator('[data-brain-approve]').waitFor({timeout:8000}).catch(async e=>{console.error(await s.locator('.brain-panel').innerText());throw e;});
 }
 async function approve(){await click(s,'[data-brain-approve]');await s.locator('[data-brain-approve]').waitFor({state:'hidden'});}
 await ask('propose_market_product',{id:1,operation:'rename',text_value:'Renamed sample'});assert.equal((await snapshot()).products[0].title,'Synthetic product 1');await approve();assert.equal((await snapshot()).products[0].title,'Renamed sample');
 await ask('propose_market_variant',{id:1,operation:'set',family:'Fixture Family',size:'M',color:'Red'});assert.equal((await snapshot()).products[0].variant_family,null);await approve();assert.equal((await snapshot()).products[0].variant_family,'Fixture Family');
 // Discard can never mutate the current revision.
 let rev=(await snapshot()).products[0].revision;
 await ask('propose_market_product',{id:1,operation:'price',value:999});await click(s,'[data-brain-discard]');assert.equal((await snapshot()).products[0].revision,rev);
 // Product update after proposal cannot be overwritten by UI approval.
 await ask('propose_market_product',{id:1,operation:'stock',value:20});
 const p=(await snapshot()).products[0];await action('product_edit',{id:1,revision:p.revision,title:p.title,category:p.category,description:p.description,price:p.price,stock:8});
 await approve();assert.equal((await snapshot()).products[0].stock,8);assert.match(await s.locator('.brain-panel').innerText(),/বদলে গেছে/);
 const couponData={code:'NEWDEMO',operation:'create',kind:'percent',value:10,min_subtotal:100,max_discount:200,starts_on:'2026-01-01',ends_on:'2026-12-31',max_uses:20,per_buyer_limit:2};
 await ask('propose_market_coupon',couponData);assert.equal((await coupons()).length,0);await approve();assert.equal((await coupons())[0].value,10);
 await ask('propose_market_coupon',{code:'NEWDEMO',operation:'edit',value:15});
 const cp=(await coupons())[0];const changed=Object.fromEntries(['code','kind','value','min_subtotal','max_discount','starts_on','ends_on','max_uses','per_buyer_limit','active','revision'].map(k=>[k,cp[k]]));await dbRpc('market','account_coupon_save',{p_data:{...changed,value:12},p_key:crypto.randomUUID()},marketOwner);
 await approve();assert.equal((await coupons())[0].value,12);assert.match(await s.locator('.brain-panel').innerText(),/বদলে গেছে/);
 await ask('propose_market_coupon',{code:'NEWDEMO',operation:'disable'});await approve();assert.equal((await coupons())[0].active,false);
 // A real local sample buyer checkout, never targeting live systems.
 const product=(await snapshot()).products[0],payload={items:[{id:1,quantity:1,price:product.price,variant_family:product.variant_family,variant_size:product.variant_size,variant_color:product.variant_color}],payment_method:'cod_preview',delivery_address:{name:'Synthetic buyer',phone:'01700000000',district:'Dhaka',area:'Sample area',street:'Synthetic private address 1',postal:'',notes:''},preview_ack:true,fulfillment_version:1,delivery_fee_quote:60};
 const o=(await action('checkout',payload,marketBuyer)).order_id;
 const pending=await order(o);assert.equal(pending.fulfillment_status,'pending');
 await click(s,'[data-page=orders]');assert.equal(await s.locator('[data-order-tab]').count(),3);
 await click(s,'[data-order-tab=pending]');assert.equal(await s.locator('[data-order="'+o+'"][data-action=confirm]').count(),1);
 for (const width of [320,390,1280]) {await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await click(s,'[data-page=agent]');
 await ask('propose_market_order',{order_id:o,operation:'cancel'});assert.equal((await order(o)).fulfillment_status,'pending');
 // Independent admin changes Pending -> Confirmed; cancel is normally still valid,
 // but the exact stale Agent approval MUST fail rather than cancel newer state.
 await action('confirm',{order_id:o});await approve();assert.equal((await order(o)).fulfillment_status,'confirmed');assert.match(await s.locator('.brain-panel').innerText(),/বদলে গেছে/);
 await ask('propose_market_order',{order_id:o,operation:'pack'});await approve();assert.equal((await order(o)).fulfillment_status,'packed');
 await ask('propose_market_order',{order_id:o,operation:'ship'});await approve();let shipped=await order(o);assert.equal(shipped.fulfillment_status,'shipped');assert.equal(shipped.tracking_number,'DEMO-'+o);
 await ask('propose_market_order',{order_id:o,operation:'deliver'});await approve();assert.equal((await order(o)).fulfillment_status,'delivered');
 await click(s,'[data-page=orders]');await click(s,'[data-order-tab=confirmed]');assert.equal(await s.locator('[data-order="'+o+'"][data-action=pay]').count(),1);
 await click(s,'[data-order-tab=pending]');assert.equal(await s.locator('[data-order="'+o+'"]').count(),0);
 await click(s,'[data-page=agent]');
 await ask('propose_market_order',{order_id:o,operation:'pay'});await approve();assert.equal((await order(o)).paid,true);
 await click(s,'[data-page=home]');await s.locator('[data-sales-sku="1"]').waitFor();
 assert.equal(await s.locator('[data-sales-sku="1"]').count(),1);
 await click(s,'[data-home-sales-days="7"]');assert.equal(await s.locator('[data-home-sales-days="7"]').getAttribute('aria-pressed'),'true');
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await click(s,'[data-page=agent]');

 await action('request_return',{order_id:o},marketBuyer);
 const stockPre=(await snapshot()).products[0].stock;
 await ask('propose_market_order',{order_id:o,operation:'receive_return',restock:false});await approve();assert.equal((await order(o)).fulfillment_status,'returned');assert.equal((await order(o)).refund_status,'pending_preview');assert.equal((await snapshot()).products[0].stock,stockPre);
 await ask('propose_market_order',{order_id:o,operation:'refund_preview'});await approve();assert.equal((await order(o)).refund_status,'refunded_preview');
 // Verify backend rejects stale expected even where transition normally valid;
 // exact replay (same idempotency key) returns receipt without repeated writes.
 const second=(await action('checkout',payload,marketBuyer)).order_id;
 let b=await order(second),key=crypto.randomUUID();
 await assert.rejects(()=>guarded('confirm',{order_id:second},old(b),key,marketBuyer),/admin/);
 await assert.rejects(()=>guarded('confirm',{order_id:second},old(b),key,null),/permission denied/);
 const receipt=await guarded('confirm',{order_id:second},old(b),key);assert.deepEqual(await guarded('confirm',{order_id:second},old(b),key),receipt);
 await assert.rejects(()=>guarded('cancel',{order_id:second},old(b),crypto.randomUUID()),/Order changed/);
 let current=await order(second);assert.equal(current.fulfillment_events.length,2);
 await assert.rejects(()=>guarded('cancel',{order_id:second},old(current),key),/Request key/);
 await assert.rejects(()=>guarded('cancel',{order_id:second},old(current),crypto.randomUUID(),marketBuyer),/admin/);
 const before=(await snapshot()).products[0].stock;
 let cancelKey=crypto.randomUUID();let cancelled=await guarded('cancel',{order_id:second},old(current),cancelKey);assert.equal((await snapshot()).products[0].stock,before+1);
 assert.deepEqual(await guarded('cancel',{order_id:second},old(current),cancelKey),cancelled);assert.equal((await snapshot()).products[0].stock,before+1);
 await click(s,'[data-page=orders]');await click(s,'[data-order-tab=cancelled]');
 assert.equal(await s.locator('[data-order="'+o+'"][data-action=invoice]').count(),1);
 assert.equal(await s.locator('[data-order="'+second+'"][data-action=invoice]').count(),1);
 await click(s,'[data-order-tab=pending]');assert.equal(await s.locator('[data-order="'+second+'"]').count(),0);

 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 assert.equal(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS real Owner AI browser + mock inference + isolated Market/Main SQL: product rename/variant, stale price/stock rejected, coupon create/disable/stale update, sample COD pack/ship/deliver/pay/return/refund, stale order guarded under workspace lock, exact retry and stock return once, anon/buyer denied, no live effects.');
}finally{await browser.close();await mainDb.close();await marketDb.close();}
