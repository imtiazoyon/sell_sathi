// Three independent local SQL databases. All network intercepted: no production
// traffic, real accounts, provisioning, or actual customer data.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const marketRoot=process.env.MARKET_SOURCE;
if(!marketRoot)throw Error('Set MARKET_SOURCE to the pinned Market source checkout');
const readMain=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const readMarket=p=>fs.readFileSync(path.join(marketRoot,p),'utf8');
const origin='http://127.0.0.1:38979',api={main:origin+'/mainapi',a:origin+'/marketapi',b:origin+'/marketbapi'};
const db={main:new PGlite(),a:new PGlite(),b:new PGlite()};
const setup="create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,aud text,role text,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;";
await Promise.all(Object.values(db).map(x=>x.exec(setup)));
for(const f of ['001_initial.sql','001b_private_schema.sql','002_authenticated_pilot_api.sql','004_business_agent.sql'])await db.main.exec((f.startsWith('001b')?'begin;':'')+readMain('backend/migrations/'+f)+(f.startsWith('001b')?'commit;':''));
const migrations=['account_auth','account_checkout','phase1_fulfillment','phase2_variants','phase2_engagement','phase2_addresses','phase2_coupons','account_chat','customer_ai_chat','customer_ai_timer','chat_order_drafts','controller_agent_order_guard','controller_ai_instructions','controller_inbox','controller_notifications','controller_finance','controller_bulk_catalog','controller_staff','controller_backup','controller_connector_identity'];
for(const [which,label] of [['a','First independent'],['b','Second independent']]){
 await db[which].exec(readMarket('backend/schema.sql'));await db[which].exec(readMarket('backend/public_catalog.sql'));
 await db[which].query("insert into commerce_lab.templates select n,$1||' '||n,'lab',500+n,10,0,0,'','sample',n,1 from generate_series(1,500)n",[label]);
 for(const name of migrations)await db[which].exec(readMarket('backend/'+name+'.sql'));
}
const email='owner@example.invalid',staffEmail='staff@example.invalid',otherEmail='buyer@example.invalid';
const users={main:new Map(),a:new Map(),b:new Map()},tokens=new Map(),pass={main:'main-synthetic-password',a:'a-synthetic-password',b:'b-synthetic-password'};
const validAuth=(which,id)=>db[which].query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);
async function user(which,email,admin=false){
 const id=crypto.randomUUID();users[which].set(email,id);
 await db[which].query("insert into auth.users values($1,'authenticated','authenticated',$2,now(),'{}')",[id,email]);
 if(admin)await db[which].query('insert into commerce_lab.account_admins values($1)',[id]);
 return id;
}
const mainOwner=await user('main',email),mainStaff=await user('main',staffEmail),ownerA=await user('a',email,true),ownerB=await user('b',email,true),buyerA=await user('a',otherEmail),buyerB=await user('b',otherEmail);
await validAuth('main',mainOwner);await db.main.exec('set role authenticated');
const shop=(await db.main.query("select public.ss_create_shop('Main sample shop') as v")).rows[0].v;
await db.main.exec('reset role');await db.main.query("insert into salessathi.shop_members(shop_id,user_id,role) values($1,$2,'staff')",[shop,mainStaff]);
await db.b.exec("update commerce_lab.products set stock=2 where id=1;update commerce_lab.products set deleted_at=now() where id>498");
const names={controller_connector_identity:[],ss_shops:[],ss_dashboard:['p_shop'],account_snapshot:[],account_coupons:[],account_coupon_save:['p_data','p_key'],account_action:['p_action','p_data','p_key'],market_chat_list:[],market_chat_send:['p_thread','p_text','p_key'],market_notification_feed:[]};
const queue={main:Promise.resolve(),a:Promise.resolve(),b:Promise.resolve()};
async function rpc(which,n,args,id){
 if(!Object.hasOwn(names,n))throw Error('Unexpected RPC '+n);
 const task=queue[which].then(async()=>{
  await db[which].exec('reset role');await validAuth(which,id);await db[which].exec('set role '+(id?'authenticated':'anon'));
  try{const vals=names[n].map(k=>k==='p_data'?JSON.stringify(args[k]):args[k]);return(await db[which].query('select public.'+n+'('+vals.map((_,i)=>'$'+(i+1)).join(',')+') as v',vals)).rows[0].v}
  finally{await db[which].exec('reset role')}
 });queue[which]=task.catch(()=>{});return task;
}
await rpc('a','market_chat_send',{p_thread:null,p_text:'First-only sample conversation',p_key:crypto.randomUUID()},buyerA);
await rpc('b','market_chat_send',{p_thread:null,p_text:'Second-only sample conversation',p_key:crypto.randomUUID()},buyerB);
assert.equal((await rpc('a','account_snapshot',{},ownerA)).products.length,500);
assert.equal((await rpc('b','account_snapshot',{},ownerB)).products.length,498);
assert.equal((await rpc('b','account_snapshot',{},buyerB)).role,'buyer');
const bIdentity=await rpc('b','controller_connector_identity',{},ownerB),aIdentity=await rpc('a','controller_connector_identity',{},ownerA);
assert.notEqual(bIdentity.workspace_id,aIdentity.workspace_id);assert.equal(bIdentity.version,1);
await assert.rejects(rpc('b','controller_connector_identity',{},buyerB),/Verified Market administrator required/);
await assert.rejects(rpc('b','controller_connector_identity',{},null),/permission denied/);
await db.b.exec('grant execute on function public.account_snapshot() to anon');
await assert.rejects(rpc('b','controller_connector_identity',{},ownerB),/incomplete or unsafe/);
await db.b.exec('revoke execute on function public.account_snapshot() from anon');
assert.equal((await rpc('b','controller_connector_identity',{},ownerB)).workspace_id,bIdentity.workspace_id);
// Pinned fixture clock-relative orders: add only to the authorized sample A
// snapshot response, never to project data. These are display test records.
const daysAgo=n=>new Date(Date.now()-n*86400000).toISOString();
const sale=(id,sku,qty,age,{paid=true,stage='delivered'}={})=>({
 id,status:'confirmed',paid,created_at:daysAgo(age??2),fulfillment_version:1,fulfillment_status:stage,
 fulfillment_events:age===null?[]:[{event:'cod_recorded_preview',at:daysAgo(age)}],
 total:qty*100,items:[{product_id:sku,title:'First independent '+sku,quantity:qty,price:100}]
});
const datedFixtures=[sale(900001,1,10,2),sale(900002,2,7,15),sale(900003,3,20,45),
 sale(900004,4,50,2,{stage:'returned'}),sale(900005,5,30,2,{paid:false}),sale(900006,6,20,null),
 sale(900007,7,100,100)];
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args||['--no-sandbox']),'--no-proxy-server'],headless:true});
let cross=0,aiCalls=0,errors=[],wrongIdentity=false,external=0;
const hostedOnly=process.env.HOSTED_TEMPLATE_ONLY==='1';
const templateSlugs=['boutique','editorial','seasonal','recipe','dining','daily','stylist','artisan'];
const templateIds=['boutique-edit','editorial-fashion','seasonal-grocery','recipe-hub','premium-dining','daily-grocery','personal-stylist','artisan-collection'];
const businessId=crypto.randomUUID(),linkId=crypto.randomUUID(),workspaceId=crypto.randomUUID();
const hostedBindings=templateSlugs.map((slug,i)=>({storeId:crypto.randomUUID(),businessId,linkId,workspaceId,slug:'ss-demo-'+slug,templateId:templateIds[i],label:'Hosted '+slug}));
let delayed=false,releaseLate,startedLate,finishedLate;let hostedReads=0;
const hostedProducts=hostedBindings.map((b,i)=>({id:crypto.randomUUID(),name:'Product '+b.slug,category:'Clothing',status:'published',variants:[{id:crypto.randomUUID(),label:'Sand / M',priceMinor:120000+i*100,stock:100+i,revision:1}]}));
const hostedSummary=i=>({...hostedBindings[i],productCount:10,stockCount:hostedProducts[i].variants[0].stock,orderCount:i,pendingCount:0});
let hostedWrites=0,staleEdit=false,delayWrite=false,writeStarted,writeRelease,writeFinished;

const json=(r,status,value)=>r.fulfill({status,json:value});
async function makePage(twoStores){
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url());if(url.origin!==origin){external++;return r.abort();}
  const match=/^\/(mainapi|marketapi|marketbapi)\/(.*)$/.exec(url.pathname);
  if(match){
   const which={mainapi:'main',marketapi:'a',marketbapi:'b'}[match[1]],endpoint=match[2],token=(req.headers().authorization||'').replace('Bearer ',''),identity=tokens.get(token);
   if(identity&&identity.which!==which){cross++;return json(r,403,{message:'Cross-source token rejected'});}
   if(endpoint==='auth/v1/token'){
    const data=req.postDataJSON(),id=users[which].get(data.email);
    if(!id||data.password!==pass[which])return json(r,400,{error_code:'invalid_credentials'});
    const key=crypto.randomUUID();tokens.set(key,{which,id,email:data.email});return json(r,200,{access_token:key,refresh_token:crypto.randomUUID(),expires_in:3600});
   }
   if(endpoint==='auth/v1/logout'){tokens.delete(token);return r.fulfill({status:204,body:''})}
   if(endpoint==='auth/v1/user')return identity?json(r,200,{id:identity.id,email:identity.email,email_confirmed_at:'2026-01-01T00:00:00Z'}):json(r,401,{message:'Invalid login'});
   if(endpoint==='rest/v1/rpc/ss_controller_template_connections_v1'){
    if(which!=='main'||identity?.id!==mainOwner||String(req.postDataJSON().p_shop)!==String(shop))return json(r,403,{message:'Owner binding required'});
    return json(r,200,hostedOnly?hostedBindings:[]);
   }
   if(endpoint==='rest/v1/rpc/ss_controller_template_summary_v1'){
    const params=req.postDataJSON(),i=hostedBindings.findIndex(b=>b.storeId===params.p_store&&b.businessId===params.p_business&&b.linkId===params.p_link&&b.workspaceId===params.p_workspace);
    if(which!=='a'||identity?.id!==ownerA||i<0)return json(r,403,{message:'Wrong store or owner'});
    hostedReads++;if(delayed&&i===0){startedLate?.();await new Promise(resolve=>{releaseLate=resolve});}
    try{return await json(r,200,hostedSummary(i))}finally{finishedLate?.()}
   }
   if(endpoint==='rest/v1/rpc/ss_controller_template_catalog_v1'){
    const params=req.postDataJSON(),i=hostedBindings.findIndex(b=>b.storeId===params.p_store&&b.businessId===params.p_business&&b.linkId===params.p_link&&b.workspaceId===params.p_workspace);
    if(which!=='a'||identity?.id!==ownerA||i<0)return json(r,403,{code:'42501',message:'Wrong store or owner'});
    const product=hostedProducts[i],v=product.variants[0];
    if(params.p_action==='catalog')return json(r,200,{scope:hostedSummary(i),products:[product]});
    const d=params.p_data;
    if(params.p_action!=='variant_edit'||d?.confirmed!==true||d.productId!==product.id||d.variantId!==v.id)return json(r,403,{code:'42501',message:'Wrong variant or consent'});
    if(staleEdit||d.revision!==v.revision||d.expectedStock!==v.stock)return json(r,409,{code:'40001',message:'Stock changed'});
    hostedWrites++;v.stock=d.stock;v.priceMinor=d.priceMinor;v.revision++;
    if(delayWrite){writeStarted?.();await new Promise(r=>{writeRelease=r})}
    try{return await json(r,200,{scope:hostedSummary(i),revision:v.revision})}finally{writeFinished?.()}
   }
   if(endpoint.startsWith('rest/v1/rpc/'))try{const data=await rpc(which,endpoint.split('/').at(-1),req.postDataJSON()||{},identity?.id);if(wrongIdentity&&which==='b'&&endpoint.endsWith('/controller_connector_identity'))data.workspace_id=aIdentity.workspace_id;if(which==='a'&&endpoint.endsWith('/account_snapshot')&&identity?.id===ownerA)data.orders=[...(data.orders||[]),...datedFixtures];return json(r,200,data)}catch(e){return json(r,403,{message:e.message})}
   return json(r,404,{message:'Unknown endpoint'});
  }
  if(url.pathname.startsWith('/api/agent/')){aiCalls++;return json(r,403,{error:'not configured in fixture'});}
  let file=url.pathname.slice(1)||'index.html';if(file==='market-control/')file+='index.html';
  if(!/^[a-zA-Z0-9_\/-]+\.(html|js|css|svg)$/.test(file)||file.includes('..'))return r.fulfill({status:404,body:'Not found'});
  let content;try{content=readMain('web/'+file)}catch{return r.fulfill({status:404,body:'Not found'})}
  content=content.replaceAll('https://gkugkjjgjamxqbfmbfzn.supabase.co',api.main).replaceAll('https://frbikbjrecggtztnohrg.supabase.co',api.a);
  if(twoStores&&file.endsWith('/store-connectors.js'))content=content.replace(/\}\)\s*\n\]\);/,"}), Object.freeze({id:'sample-b',label:'Independent sample B',website:'https://sample-b.example.invalid/',base:'"+api.b+"',key:'fixture-publishable-b',ownerAI:false,workspaceId:'"+bIdentity.workspace_id+"'})\n]);");
  if(file.endsWith('.html'))content=content.replace(/connect-src [^;]+;/g,"connect-src 'self';");
  return r.fulfill({status:200,body:content,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'});
 });
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());return p;
}
const idle=p=>p.locator('body[aria-busy=true]').waitFor({state:'hidden'});
async function click(p,s){await p.locator(s+':visible').first().click();await idle(p)}
async function login(p,who=email){await p.goto(origin+'/');await p.locator('#auth-form [name=email]').fill(who);await p.locator('#auth-form [name=password]').fill(pass.main);await click(p,'#auth-submit');}
async function connect(p,password){await p.locator('[data-form=market-connect] [name=password]').fill(password);await click(p,'[data-form=market-connect] button:not(.password-eye).primary');}
try{
 if(hostedOnly){
  const p=await makePage(true);await login(p);await click(p,'[data-page=settings]');await click(p,'[data-go=websites]');
  assert.equal(await p.locator('[data-hosted-store]').count(),0);
  await click(p,'[data-market-open]');await connect(p,pass.a);await click(p,'[data-page=settings]');await click(p,'[data-go=websites]');
  await p.locator('[data-hosted-store]').last().waitFor();assert.equal(await p.locator('[data-hosted-store]').count(),8);
  for(const slug of templateSlugs){await p.locator('[data-hosted-select="ss-demo-'+slug+'"]').click();await p.locator('[data-hosted-detail="ss-demo-'+slug+'"]').waitFor();assert((await p.locator('[data-hosted-detail]').innerText()).includes((100+templateSlugs.indexOf(slug)).toLocaleString('bn-BD')));assert.equal(await p.locator('[data-hosted-detail]').count(),1);await p.locator('[data-hosted-variant="'+hostedProducts[templateSlugs.indexOf(slug)].variants[0].id+'"]').waitFor()}
  for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
  await p.setViewportSize({width:390,height:844});
  // Controller itself can now edit a selected variant; no save before explicit confirmation.
  await p.locator('[data-hosted-select="ss-demo-boutique"]').click();await p.locator('[data-hosted-variant="'+hostedProducts[0].variants[0].id+'"]').waitFor();
  const startEdit=async(i,price,stock)=>{await p.locator('[data-hosted-edit="'+hostedProducts[i].variants[0].id+'"]').click();await p.getByLabel('Variant price',{exact:true}).fill(String(price));await p.getByLabel('Variant stock',{exact:true}).fill(String(stock));await p.getByRole('button',{name:'পরিবর্তন যাচাই',exact:true}).click();await p.locator('[data-hosted-confirm]').waitFor()};
  await startEdit(0,1450,108);await p.locator('[data-hosted-confirm]').getByRole('button',{name:'বাতিল',exact:true}).click();assert.equal(hostedWrites,0);assert.equal(hostedProducts[0].variants[0].stock,100);
  await startEdit(0,1450,108);await p.locator('[data-hosted-save]').click();await p.getByText('পরিবর্তন সংরক্ষিত।',{exact:true}).waitFor();await p.locator('[data-hosted-variant="'+hostedProducts[0].variants[0].id+'"]').waitFor();assert.equal(hostedWrites,1);assert.equal(hostedProducts[0].variants[0].stock,108);assert.equal(hostedProducts[1].variants[0].stock,101);
  await startEdit(0,1500,109);staleEdit=true;await p.locator('[data-hosted-save]').click();await p.getByRole('alert').filter({hasText:'ইতিমধ্যে পরিবর্তিত হয়েছে'}).waitFor();assert.equal(hostedWrites,1);staleEdit=false;
  await p.getByRole('button',{name:'Catalog Refresh',exact:true}).click();await p.locator('[data-hosted-variant="'+hostedProducts[0].variants[0].id+'"]').waitFor();
  await startEdit(0,1550,110);delayWrite=true;const ws=new Promise(r=>{writeStarted=r});await p.locator('[data-hosted-save]').click();await ws;await p.locator('[data-hosted-select="ss-demo-editorial"]').click();await p.locator('[data-hosted-variant="'+hostedProducts[1].variants[0].id+'"]').waitFor();const wf=new Promise(r=>{writeFinished=r});writeRelease();await wf;await p.waitForTimeout(100);assert.equal(await p.getByText('পরিবর্তন সংরক্ষিত।',{exact:true}).count(),0);assert.equal(hostedProducts[0].variants[0].stock,110);assert.equal(hostedProducts[1].variants[0].stock,101);delayWrite=false;
  // Deliberately deliver Boutique after switching to Editorial on the SAME origin.
  delayed=true;const start=new Promise(r=>{startedLate=r});await p.locator('[data-hosted-select="ss-demo-boutique"]').click();await start;
  await p.locator('[data-hosted-select="ss-demo-editorial"]').click();await p.locator('[data-hosted-detail="ss-demo-editorial"]').waitFor();const end=new Promise(r=>{finishedLate=r});releaseLate();await end;await p.waitForTimeout(100);
  assert.equal(await p.locator('[data-hosted-detail="ss-demo-boutique"]').count(),0);assert.equal(await p.locator('[data-hosted-detail="ss-demo-editorial"]').count(),1);
  // Late response after leaving the hosted view for the legacy Market dashboard.
  const start2=new Promise(r=>{startedLate=r});await p.locator('[data-hosted-select="ss-demo-boutique"]').click();await start2;
  await click(p,'[data-page=home]');const end2=new Promise(r=>{finishedLate=r});releaseLate();await end2;await p.waitForTimeout(100);
  assert.equal(await p.locator('[data-hosted-detail]').count(),0);assert.equal(await p.locator('[data-market-home=products]').innerText(),'৫০০');
  delayed=false;await click(p,'[data-page=settings]');await click(p,'[data-go=websites]');await p.locator('[data-hosted-store]').last().waitFor();await click(p,'[data-store-select=sample-b]');assert.equal(await p.locator('[data-hosted-store]').count(),0);assert.equal(await p.locator('[data-hosted-detail]').count(),0);
  await p.close();
  const staff=await makePage(false);await login(staff,staffEmail);await click(staff,'[data-page=settings]');assert.equal(await staff.locator('[data-hosted-templates]').count(),0);await staff.close();
  assert.equal(cross,0);assert.equal(external,0);assert.deepEqual(errors,[]);assert(hostedReads>=10);assert.equal(hostedWrites,2);
  console.log('PASS: eight mapped hosted websites; actual original Controller Settings, shared origin distinct IDs, stale Boutique response ignored on Editorial and legacy Market, staff denied, explicit variant confirmation/cancel, stale write rejected, late write never leaks, 320/390/1280.');
 }else{
 const one=await makePage(false);await login(one);await click(one,'[data-page=settings]');await click(one,'[data-go=websites]');
 assert.equal(await one.locator('[data-store-entry]').count(),1);
 assert.equal(await one.locator('[data-store-select]').count(),0);
 assert((await one.locator('.store-help').innerText()).includes('এখন একটি Website'));
 await one.locator('.store-setup summary').click();
 const frm=one.locator('[data-form=store-setup]');await frm.locator('[name=label]').fill('Second Shop');
 await frm.locator('[name=website]').fill('https://new-shop.example.com/');await frm.locator('[name=authorize]').check();
 await click(one,'[data-form=store-setup] button');
 assert((await one.locator('.store-setup').innerText()).includes('backend review'));
 assert.equal(await one.locator('[data-store-entry]').count(),1);
 const [download]=await Promise.all([one.waitForEvent('download'),one.locator('[data-store-download]').click()]);
 const setup=JSON.parse(fs.readFileSync(await download.path(),'utf8'));assert.equal(setup.website,'https://new-shop.example.com/');assert.equal(setup.status,'review_required');assert(!('key' in setup));
 await click(one,'[data-store-clear]');assert.equal(await one.locator('[data-store-download]').count(),0);
 await one.close();
 const p=await makePage(true);await login(p);await click(p,'[data-page=settings]');await click(p,'[data-go=websites]');
 assert.equal(await p.locator('[data-store-entry]').count(),2);
 for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await p.setViewportSize({width:390,height:844});
 await click(p,'[data-market-open]');await connect(p,pass.a);
 assert((await p.locator('#content').innerText()).includes('First independent 1'));
 await click(p,'[data-page=home]');assert.equal(await p.locator('[data-market-home=products]').innerText(),'৫০০');
 // The actual dashboard integrates the React chart with legacy delegated navigation.
 await p.locator('.home-sales-chart').waitFor();
 assert.equal(await p.locator('[data-home-sales-days="30"]').getAttribute('aria-pressed'),'true');
 const chartIds=async()=>await p.locator('.home-sales-chart [data-sales-sku]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.salesSku)).sort((a,b)=>a-b));
 const barWidth=async sku=>await p.locator('.home-sales-chart [data-sales-sku="'+sku+'"] .sales-chart-track span').evaluate(node=>node.style.width);
 assert.deepEqual(await chartIds(),[1,2]);assert.equal(await barWidth(1),'100%');assert.equal(await barWidth(2),'70%');
 await p.locator('[data-home-sales-days="7"]').press('Enter');await idle(p);
 assert.deepEqual(await chartIds(),[1]);
 assert.equal(await p.locator('[data-home-sales-days="7"]').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('[data-home-sales-days="30"]').getAttribute('aria-pressed'),'false');
 assert.equal(await p.locator('.home-sales-chart').count(),1);
 for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await p.setViewportSize({width:390,height:844});
 await click(p,'[data-home-sales-days="90"]');
 assert.equal(await p.locator('[data-home-sales-days="90"]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await chartIds(),[1,2,3]);assert.equal(await barWidth(3),'100%');assert.equal(await barWidth(1),'50%');

 // Actual React detailed analytics uses its own period and taka values,
 // never the Home chart's paid units or currently selected Home period.
 await click(p,'[data-go=analytics]');await p.getByRole('heading',{name:'Market analytics'}).waitFor();
 assert.equal(await p.locator('.analytics-bar').count(),30);
 await click(p,'[data-analytics-days="7"]');assert.equal(await p.locator('.analytics-bar').count(),7);
 assert.equal(await p.locator('[data-analytics-days="7"]').getAttribute('aria-pressed'),'true');
 const {buildAnalytics}=await import('../web/market-control/modules/analytics.js');
 const snapshotA=await rpc('a','account_snapshot',{},ownerA);
 const expected=buildAnalytics({...snapshotA,orders:[...(snapshotA.orders||[]),...datedFixtures]},7);
 assert.equal(expected.net,1000);
 const formatted='৳'+new Intl.NumberFormat('en-BD',{maximumFractionDigits:0}).format(expected.net);
 assert.equal(await p.locator('.analytics-card').filter({hasText:'Net merchandise sales'}).locator('strong').innerText(),formatted);
 assert(await p.getByText('Not a demand forecast',{exact:false}).isVisible());
 for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
 await p.setViewportSize({width:390,height:844});await click(p,'[data-analytics-days="90"]');assert.equal(await p.locator('.analytics-bar').count(),90);
 await click(p,'[data-page=home]');assert.equal(await p.locator('.analytics-panel').count(),0);assert.equal(await p.locator('[data-home-sales-days="90"]').getAttribute('aria-pressed'),'true');

 await click(p,'[data-go=restock]');await p.locator('.restock-panel').waitFor().catch(async e=>{console.error('Restock diagnostic',(await p.locator('#content').innerText()).slice(0,800),await p.locator('body').getAttribute('aria-busy'),errors);throw e;});
 await click(p,'[data-restock-days="7"]');
 await p.locator('[data-form=restock-search] [name=q]').fill('First independent 1');
 await click(p,'[data-form=restock-search] button');
 await click(p,'[data-restock-product="1"]');
 assert(await p.locator('#restock-detail').isVisible());
 // Navigation entry differs by app version; backend chat must remain scoped.
 assert((await rpc('a','market_chat_list',{},ownerA)).some(x=>x.preview==='First-only sample conversation'));
 await click(p,'[data-page=settings]');await click(p,'[data-go=websites]');await click(p,'[data-store-select=sample-b]');
 assert.equal(await p.locator('[data-active-store]').getAttribute('data-active-store'),'sample-b');
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('ss-market-control-v1-account')),null);
 await click(p,'[data-page=home]');assert.equal(await p.locator('[data-market-home=products]').count(),0);assert.equal(await p.locator('.home-sales-chart').count(),0);
 await click(p,'[data-market-open]');await connect(p,pass.a);
 assert.equal(await p.locator('[data-form=market-connect]').count(),1); // wrong project credentials
 wrongIdentity=true;await connect(p,pass.b);assert.equal(await p.locator('[data-form=market-connect]').count(),1);
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('ss-market-control-v1-account')),null);
 wrongIdentity=false;await connect(p,pass.b);
 assert((await p.locator('#content').innerText()).includes('Second independent 1'));
 assert(!(await p.locator('#content').innerText()).includes('First independent'));
 await click(p,'[data-market-edit="1"]');await p.locator('[name=stock]').fill('7');await click(p,'[data-form=market-product] button.primary');
 const a=(await rpc('a','account_snapshot',{},ownerA)).products.find(x=>x.id===1),b=(await rpc('b','account_snapshot',{},ownerB)).products.find(x=>x.id===1);
 assert.equal(a.stock,10);assert.equal(b.stock,7);
 await click(p,'[data-page=home]');assert.equal(await p.locator('[data-market-home=products]').innerText(),'৪৯৮');assert.equal(await p.locator('.sales-chart-empty').count(),1);assert.equal((await chartIds()).length,0);
 await click(p,'[data-go=analytics]');await p.getByText('No dated, paid product sales in this period.').waitFor();assert.equal(await p.locator('.analytics-bar').count(),30);
 await click(p,'[data-page=home]');await click(p,'[data-go=restock]');
 assert.equal(await p.locator('[data-restock-days="30"]').getAttribute('aria-pressed'),'true');
 assert.equal(await p.locator('[data-form=restock-search] [name=q]').inputValue(),'');
 assert.equal(await p.locator('#restock-detail').count(),0);
 assert(!(await p.locator('.restock-panel').innerText()).includes('First independent'));
 assert((await p.locator('.restock-panel').innerText()).includes('Second independent'));
 await click(p,'[data-page=agent]');assert.equal(await p.locator('[data-form=brain-query]').count(),0);
 assert.equal(aiCalls,0);
 await p.reload();await p.locator('[data-active-store=sample-b]').waitFor();assert.equal(await p.locator('[data-form=brain-query]').count(),0);
 // Backend revocation independently rejects even a still-valid Market login.
 await db.b.query('delete from commerce_lab.account_admins where user_id=$1',[ownerB]);
 await click(p,'[data-page=home]');assert.equal(await p.locator('[data-market-home=products]').count(),0);assert.equal(await p.locator('.home-sales-chart').count(),0);
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('ss-market-control-v1-account')),null);
 await db.b.query('insert into commerce_lab.account_admins values($1)',[ownerB]);await click(p,'[data-market-open]');await connect(p,pass.b);
 assert((await p.locator('#content').innerText()).includes('Second independent 1'));

 await click(p,'[data-page=settings]');await click(p,'[data-go=websites]');await click(p,'[data-store-revoke]');
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('ss-market-control-v1-account')),null);
 assert.equal(await p.evaluate(()=>sessionStorage.getItem('ss-market-control-bind-v1')),null);
 assert.equal(await p.locator('[data-active-store]').getAttribute('data-active-store'),'market');
 await click(p,'[data-page=home]');assert.equal(await p.locator('[data-market-home=products]').count(),0);assert.equal(await p.locator('.home-sales-chart').count(),0);
 await click(p,'[data-market-open]');await connect(p,pass.a);
 assert((await p.locator('#content').innerText()).includes('First independent 1'));
 // Exercise the actual standalone Market Control page, not just the connected Controller panel.
 await p.goto(origin+'/market-control/?shop='+encodeURIComponent(String(shop)));await idle(p);
 await p.locator('[data-form=connect-market], [data-standalone-catalog-react]').first().waitFor({timeout:15000}).catch(async e=>{console.error('Standalone page state',await p.locator('#app').innerText(),errors);throw e;});
 if(await p.locator('[data-form=connect-market]').count()){
  await p.locator('[data-form=connect-market] [name=password]').fill(pass.a);await click(p,'[data-form=connect-market] button.primary');
 }
 await p.locator('[data-standalone-catalog-react] [data-edit="2"]').waitFor({timeout:15000}).catch(async e=>{console.error('Standalone catalog state',(await p.locator('#app').innerText()).slice(0,350),errors);throw e;});
 await click(p,'[data-edit="2"]');await p.locator('[data-form=product] [name=stock]').fill('8');await click(p,'[data-form=product] button.primary');
 assert.equal((await rpc('a','account_snapshot',{},ownerA)).products.find(x=>x.id===2).stock,8);
 assert.equal((await rpc('b','account_snapshot',{},ownerB)).products.find(x=>x.id===2).stock,10);
 await click(p,'[data-admin=maintenance]');
 const standaloneSite=p.locator('[data-form=site-settings]');await standaloneSite.waitFor();
 await standaloneSite.locator('[name=hero_title]').fill('Standalone synthetic banner');
 await click(p,'[data-form=site-settings] button');
 assert.equal((await rpc('a','account_snapshot',{},ownerA)).settings.hero_title,'Standalone synthetic banner');
 assert.notEqual((await rpc('b','account_snapshot',{},ownerB)).settings.hero_title,'Standalone synthetic banner');
 const item=(await rpc('a','account_snapshot',{},ownerA)).products.find(x=>x.id===3);
 const payload={items:[{id:3,quantity:1,price:item.price,variant_family:item.variant_family,variant_size:item.variant_size,variant_color:item.variant_color}],payment_method:'cod_preview',delivery_address:{name:'Synthetic buyer',phone:'01700000000',district:'Dhaka',area:'Sample area',street:'Synthetic private address 1',postal:'',notes:''},preview_ack:true,fulfillment_version:1,delivery_fee_quote:60};
 const standaloneOrder=(await rpc('a','account_action',{p_action:'checkout',p_data:payload,p_key:crypto.randomUUID()},buyerA)).order_id;
 await click(p,'[data-control-refresh]');await click(p,'[data-admin=orders]');
 await click(p,'[data-order="'+standaloneOrder+'"][data-action=confirm]');
 assert.equal((await rpc('a','account_snapshot',{},ownerA)).orders.find(x=>x.id===standaloneOrder).fulfillment_status,'confirmed');
 await click(p,'[data-admin=agent]');
 await p.locator('[data-form=agent] [name=question]').fill('stock #2 6');await click(p,'[data-form=agent] button');
 assert.equal((await rpc('a','account_snapshot',{},ownerA)).products.find(x=>x.id===2).stock,8);
 await click(p,'[data-reject]');assert.equal((await rpc('a','account_snapshot',{},ownerA)).products.find(x=>x.id===2).stock,8);
 await p.locator('[data-form=agent] [name=question]').fill('stock #2 6');await click(p,'[data-form=agent] button');
 await click(p,'[data-approve]');assert.equal((await rpc('a','account_snapshot',{},ownerA)).products.find(x=>x.id===2).stock,6);
 assert.equal((await rpc('b','account_snapshot',{},ownerB)).products.find(x=>x.id===2).stock,10);
 console.log('PASS actual standalone typed catalog update, website settings receipt and exact order transition; separate store unaffected.');
 console.log('PASS actual standalone rules-only Quick Actions: proposal, cancel, explicit approved stock and selected-store isolation.');
 await click(p,'[data-admin=coupons]');await p.getByText('No coupons yet.').waitFor();
 await p.locator('[data-form=coupon-save] [name=code]').fill('SAMPLE10');await p.locator('[data-form=coupon-save] [name=value]').fill('10');
 await click(p,'[data-form=coupon-save] button[type=submit]');await p.getByText('SAMPLE10 · 10%',{exact:true}).waitFor();
 assert.equal((await rpc('a','account_coupons',{},ownerA)).find(x=>x.code==='SAMPLE10').revision,1);assert.equal((await rpc('b','account_coupons',{},ownerB)).length,0);
 await click(p,'[data-edit-coupon=SAMPLE10]');await p.locator('[data-form=coupon-save] [name=value]').fill('12');await click(p,'[data-form=coupon-save] button[type=submit]');
 assert.equal((await rpc('a','account_coupons',{},ownerA)).find(x=>x.code==='SAMPLE10').value,12);
 console.log('PASS actual standalone coupon create/edit with server revision and selected-store isolation.');

 await p.goto(origin+'/');await idle(p);
 await click(p,'[data-page=settings]');await click(p,'.settings-logout');await login(p,staffEmail);await click(p,'[data-page=settings]');
 assert.equal(await p.locator('[data-store-entry]').count(),0);
 await click(p,'[data-page=home]');assert.equal(await p.locator('.home-sales-chart').count(),0);assert.equal(await p.locator('.home-management').count(),0);assert.equal(await p.locator('[data-market-home=products]').count(),0);
 assert.equal(cross,0);assert.equal(external,0);assert.deepEqual(errors,[]);
 console.log('PASS: setup request download, compatibility fail closed, explicit revocation, primary-only production registry; sample A/B switch, isolated counts and stock write, fresh authentication, secondary AI disabled, reload continuity, staff denied, responsive 320/390/1280, zero cross-project tokens.');
 await p.close();
 }
}finally{await browser.close();await Promise.all(Object.values(db).map(x=>x.close()))}
