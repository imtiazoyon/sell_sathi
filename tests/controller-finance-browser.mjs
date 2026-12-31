// Two isolated real SQL databases, two synthetic auth issuers. Never sends to production.
// Run beside the pinned E-commerce source: MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- node tests/controller-ai-instructions-browser.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {createWorker,processDue} from './gemini-brain-fixture.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const marketRoot=process.env.MARKET_SOURCE;
if(!marketRoot)throw Error('Set MARKET_SOURCE to the pinned Market source checkout');
const readMain=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const readMarket=p=>fs.readFileSync(path.join(marketRoot,p),'utf8');
const root='http://127.0.0.1:38901';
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
const names={main:{ss_shops:[],ss_dashboard:['p_shop'],ss_agent_snapshot:['p_shop']},market:{controller_finance_report:['p_days'],controller_cost_save:['p_product','p_revision','p_cost'],controller_expense_add:['p_key','p_date','p_category','p_description','p_amount'],controller_expense_void:['p_id'],market_ai_instructions_save:['p_revision','p_owner','p_customer'],market_ai_due_claim:['p_secret'],market_ai_due_complete:['p_thread','p_message','p_reply','p_secret'],account_product_variant:['p_id','p_revision','p_family','p_size','p_color','p_key'],account_coupons:[],account_coupon_save:['p_data','p_key'],account_coupon_quote:['p_code','p_items'],market_demo_reviews:['p_product_id'],market_engagement_state:['p_product_id'],market_wishlist_set:['p_product_id','p_saved'],market_wishlist_list:[],market_demo_review_submit:['p_order_id','p_product_id','p_rating','p_feedback'],account_saved_addresses:[],account_saved_address_change:['p_action','p_id','p_revision','p_label','p_address'],account_snapshot:[],account_orders:[],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_chat_history:['p_thread','p_before'],market_chat_send:['p_thread','p_text','p_key'],lab_public_catalog:[],market_ai_claim:['p_thread','p_message','p_secret'],market_ai_complete:['p_thread','p_message','p_reply','p_secret'],market_ai_complete_order:['p_thread','p_message','p_reply','p_secret','p_items'],account_agent_order:['p_action','p_data','p_expected','p_key'],market_chat_mark_read:['p_thread','p_through'],market_chat_customer_history:['p_thread'],market_notification_feed:[],market_chat_order_confirm:['p_draft','p_form','p_key']}};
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
 const report=()=>dbRpc('market','controller_finance_report',{p_days:30},marketOwner);
 const cost=(id,revision,value,user=marketOwner)=>dbRpc('market','controller_cost_save',{p_product:id,p_revision:revision,p_cost:value},user);
 const act=(p_action,p_data,user=marketOwner,p_key=crypto.randomUUID())=>dbRpc('market','account_action',{p_action,p_data,p_key},user);
 const order=(id,q)=>act('checkout',{items:[{id,quantity:q,price:500+id}],delivery_address:{name:'Fictional person',phone:'01700000000',district:'Dhaka',area:'Demo area',street:'Sample street 1',postal:'1200',notes:''},payment_method:'cod_preview',preview_ack:true,fulfillment_version:1,delivery_fee_quote:60},marketBuyer);
 async function paid(id){for(const a of ['confirm','pack','ship','deliver','pay'])await act(a,{order_id:id})}
 const prior=await order(3,1);const snapshotBefore=await dbRpc('market','account_snapshot',{},marketOwner);
 await marketDb.exec(readMarket('backend/controller_finance.sql'));
 assert.deepEqual(await dbRpc('market','account_snapshot',{},marketOwner),snapshotBefore,'existing orders/products must remain untouched by migration');
 let before=await report();
 assert.equal(before.products.length,500);assert.equal(before.products[0].unit_cost,null);assert.equal(before.net_result,0);
 for(const u of [marketBuyer,null]){
  await assert.rejects(dbRpc('market','controller_finance_report',{p_days:30},u));
  await assert.rejects(cost(1,0,101,u));
  await assert.rejects(dbRpc('market','controller_expense_add',{p_key:crypto.randomUUID(),p_date:before.to,p_category:'other',p_description:'Demo',p_amount:5},u));
  await assert.rejects(dbRpc('market','controller_expense_void',{p_id:crypto.randomUUID()},u));
 }
 for(const table of ['product_costs','order_cost_snapshots','business_expenses']){
  assert.equal((await marketDb.query("select relrowsecurity from pg_class where oid=('commerce_lab.'||$1)::regclass",[table])).rows[0].relrowsecurity,true);
  assert.equal((await marketDb.query("select has_table_privilege('authenticated','commerce_lab.'||$1,'select') as v",[table])).rows[0].v,false);
 }
 await assert.rejects(cost(1,0,-1));await assert.rejects(cost(1,0,1.123));
 await assert.rejects(cost(9999,0,100));
 const s=await makeContext();await mainLogin(s,owner);
 await click(s,'[data-market-open]');await s.locator('[data-form=market-connect] [name=password]').fill(pass);await click(s,'[data-form=market-connect] button:not(.password-eye)');
 await click(s,'[data-page=home]');await click(s,'[data-go=finance]');
 await s.locator('.finance-view').waitFor();
 // Actual React editor: zero is a known cost; clearing is explicit and distinct.
 await s.locator('#finance-product').selectOption('4');await s.locator('[name=cost]').fill('0');
 await click(s,'[data-form=finance-cost] [value=save]');
 assert.equal((await report()).products.find(p=>p.id===4).unit_cost,0);
 await click(s,'[data-form=finance-cost] [value=clear]');
 const cleared=(await report()).products.find(p=>p.id===4);
 assert.equal(cleared.unit_cost,null);assert.equal(cleared.revision,2);
 await s.locator('#finance-product').selectOption('1');
 await s.locator('[name=cost]').fill('200.50');
 await click(s,'[data-form=finance-cost] [value=save]');
 assert.equal((await report()).products[0].unit_cost,200.5);
 await assert.rejects(cost(1,0,300),/changed/);
 const p=await order(1,2);await cost(1,1,300);
 await paid(p.order_id);
 let a=await report();
 assert.equal(a.paid_orders,1);assert.equal(a.known_cogs,401);assert.equal(a.net_sales,1002);assert.equal(a.net_result,661);
 const key=crypto.randomUUID(),expense={p_key:key,p_date:a.to,p_category:'marketing',p_description:'<sample expense>',p_amount:100.25};
 await dbRpc('market','controller_expense_add',expense,marketOwner);await dbRpc('market','controller_expense_add',expense,marketOwner);
 await assert.rejects(dbRpc('market','controller_expense_add',{...expense,p_amount:200},marketOwner),/reused/);
 a=await report();assert.equal(a.expenses,100.25);assert.equal(a.net_result,560.75);assert.equal(a.expense_count,1);
 await click(s,'[data-finance-refresh]');
 assert.equal(await s.locator('.finance-expense-list strong').first().textContent(),'<sample expense>');
 await s.locator('[name=category]').selectOption('shipping');
 await s.locator('[name=description]').fill('Sample packing expense');
 await s.locator('[name=amount]').fill('50');
 await click(s,'[data-form=finance-expense] button');a=await report();assert.equal(a.expenses,150.25);assert.equal(a.net_result,510.75);
 await click(s,'[data-finance-void="'+key+'"]');a=await report();assert.equal(a.expenses,50);assert.equal(a.expense_count,2);
 await s.reload();await s.locator('.finance-view').waitFor();assert.equal(await s.locator('.finance-expense-list').getByText('Sample packing expense',{exact:true}).count(),1);
 for(const width of [320,390,1280]){await s.setViewportSize({width,height:844});assert(await s.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width)+JSON.stringify(await s.evaluate(()=>[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,20).map(e=>[e.tagName,e.className,e.id,e.getBoundingClientRect().right]))))}
 await s.setViewportSize({width:390,height:844});
 const o2=await order(2,1);await cost(2,0,0);await paid(o2.order_id);
 a=await report();assert.equal(a.missing_cost_lines,1);assert.equal(a.missing_cost_units,1);assert.equal(a.net_result,null);
 await click(s,'[data-finance-refresh]');
 assert.equal(await s.locator('[data-finance-result]').textContent(),'অসম্পূর্ণ');
 const o3=await order(2,1);await paid(o3.order_id);a=await report();assert.equal(a.missing_cost_lines,1);assert.equal(a.known_cogs,401);
 await act('request_return',{order_id:p.order_id},marketBuyer);await act('receive_return',{order_id:p.order_id,restock:true});await act('refund_preview',{order_id:p.order_id});a=await report();assert.equal(a.return_orders,1);assert.equal(a.refunds_recorded,1062);assert.equal(a.net_result,null);
 // Private finance fields must never be added to general Market/AI snapshot.
 for(const u of [marketOwner,marketBuyer]){
  const snap=await dbRpc('market','account_snapshot',{},u);
  assert(!JSON.stringify(snap).includes('unit_cost'));assert(!JSON.stringify(snap).includes('Sample packing expense'));
 }
 await cost(3,0,10);await paid(prior.order_id);assert.equal((await report()).missing_cost_lines,2,'pre-migration order cost remains unknown');
 const staffPage=await makeContext();await mainLogin(staffPage,staff);await click(staffPage,'[data-page=settings]');
 assert.equal(await staffPage.locator('[data-go=finance]').count(),0);
 await click(s,'[data-page=settings]');await click(s,'[data-logout]');await s.locator('#auth').waitFor();
 assert.equal(await s.locator('.finance-view').count(),0);assert(!((await s.locator('#content').innerText()).includes('Sample packing expense')));
 assert.equal(issuedCross,0);assert.equal(mainWrites,0);assert.deepEqual(errors,[]);
 console.log('PASS Controller finance: private role-protected cost and expense controls, cost freeze across checkout/edits, zero vs missing, paid revenue, expense retry/void, return guard, persisted responsive owner UI, staff denial, no customer/AI exposure.');
}finally{await browser.close();await Promise.all(Object.values(queue));await mainDb.close();await marketDb.close();}
