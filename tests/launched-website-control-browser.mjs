import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import bundled from '@sparticuz/chromium';
import {randomUUID} from 'node:crypto';
const origin='http://127.0.0.1:38904';
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...bundled.args,'--no-proxy-server'],headless:true});
const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
const page=await ctx.newPage();page.setDefaultTimeout(20000);
const stores=['boutique','editorial','seasonal','recipe','dining','daily','stylist','artisan'];
const templates=['boutique-edit','editorial-fashion','seasonal-grocery','recipe-hub','premium-dining','daily-grocery','personal-stylist','artisan-collection'];
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),now=new Date().toISOString();
const errors=[],failRoute=[];page.on('pageerror',e=>errors.push(e.message));
function fixture(s,i,extra=''){
 const name='Launched '+s+extra;const slug='ss-shop-'+s+extra;
 return {site:{id:randomUUID(),slug,name,templateId:templates[i],customerCheckoutEnabled:false,humanInboxEnabled:false},settings:{name,accent:'#123456',headline:'Fresh '+s,deliveryMinor:1000,freeDeliveryMinor:100000,acceptOrders:false,revision:1},catalog:{categories:[],products:[]},order:{id:randomUUID(),status:'pending',fulfillment_status:'pending',revision:1,created_at:now,subtotal_minor:10000,delivery_minor:1000,discount_minor:0,total_minor:11000,paid_at:null,refund_at:null,items:[{name:'Dynamic '+s,variant:'M',priceMinor:10000,quantity:1}],delivery_address:null,events:[]},thread:{id:randomUUID(),created_at:now,last_activity:now,unread_count:1,customer_name:'Buyer '+s+extra},messages:[{id:randomUUID(),author:'customer',body:'Question '+s+extra,created_at:now}],expenses:[],writes:0}
}
const groups=stores.map((s,i)=>[fixture(s,i)]);groups[0].push(fixture('boutique',0,'-second'));
const pinned=stores.map(s=>({id:randomUUID(),name:'Pinned '+s,category:'Fixture',status:'published',variants:[{id:randomUUID(),label:'M',priceMinor:1000,stock:1,revision:1}]}));
await ctx.route('**/*',async route=>{
 const ref=route.request(),url=new URL(ref.url());
 if(url.origin!==origin)return route.abort();
 if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/web/styles/store-connections.css"><div id="root"></div><script type="module">
 import {paintConnections} from '/web/modules/controller/typed/website-settings-react.js';
 import {createTemplateAdminConnection} from '/web/modules/controller/typed/template-admin-connection.js';
 const owner={uid:'main-owner',shop:'42',token:'header.'+btoa(JSON.stringify({session_id:'fixture-session'}))+'.test'};
 const port=createTemplateAdminConnection({base:location.origin+'/market',key:'fixture-public',owner:async()=>owner,storage:sessionStorage,now:()=>Math.floor(Date.now()/1000),fetcher:(...args)=>fetch(...args)});
 paintConnections(document.getElementById('root'),[], 'market',false,null,undefined,port);
 </script>`});
 if(url.pathname.startsWith('/market/')){try{
  const d=ref.postDataJSON(),auth=ref.headers().authorization?.split(' ')[1];
  if(url.pathname.endsWith('/auth/v1/token')){const i=Number(d.email?.match(/fixture([1-8])@/)?.[1]||0)-1;if(i<0||d.password!=='fixture-password')return route.fulfill({status:400,json:{error_code:'invalid_credentials'}});return route.fulfill({json:{access_token:'token-'+i,refresh_token:'refresh-'+i,expires_in:3600}})}
  if(url.pathname.endsWith('/auth/v1/logout'))return route.fulfill({status:204,body:''});
  const i=stores.indexOf((d.p_source_slug||d.p_slug)?.replace('ss-demo-',''));assert(i>=0);
  const reply=json=>route.fulfill({json});
  if(d.p_action==='session'){assert(url.pathname.endsWith('ss_'+stores[i]+'_account_v1'));return reply({verified:true,owner:auth==='token-'+i})}
  assert.equal(auth,'token-'+i);const p=d.p_data;
  if(url.pathname.endsWith('ss_'+stores[i]+'_account_v1')){if(d.p_action==='seller_catalog')return reply({products:[pinned[i]]});if(d.p_action==='analytics')return reply({orders:0});throw Error('Unexpected pinned action')}
  if(url.pathname.endsWith('/ss_wizard_controller_sites_v1'))return reply(groups[i].map(x=>x.site));
  const v=groups[i].find(g=>g.site.slug===d.p_target_slug);assert(v,'Exact target source pairing');
  if(url.pathname.endsWith('/ss_wizard_controller_developer_v1')){
   const cur=v.design??{headline:v.settings.headline,accent:v.settings.accent,checkoutEnabled:v.site.customerCheckoutEnabled,heroLayout:'original',gridDensity:'original',cardStyle:'original',typography:'original',sections:[]};
   if(d.p_action==='status')return reply({slug:v.site.slug,revision:1,current:cur,changes:[]});
   if(d.p_action==='propose'){assert.equal(p.checkoutEnabled,undefined);v.designDraft={id:randomUUID(),state:'pending',before:cur,after:{...cur,...p},risk:'visual',revision:1};return reply(v.designDraft)}
   if(d.p_action==='approve'){assert.equal(p.id,v.designDraft.id);v.design=v.designDraft.after;v.designWrites=(v.designWrites??0)+1;return reply({...v.designDraft,state:'applied',revision:2})}
   throw Error('Unexpected dynamic developer action '+d.p_action);
  }
  if(url.pathname.endsWith('/ss_wizard_controller_account_v1')){
   if(d.p_action==='seller_catalog')return reply(v.catalog);
   if(d.p_action==='category_create'){v.catalog.categories.push({id:p.id,name:p.name,revision:1});v.writes++;return reply({revision:1})}
   if(d.p_action==='product_create'){assert.equal(p.categoryId,v.catalog.categories[0].id);v.catalog.products.push({id:p.productId,name:p.name,description:p.description,category_id:p.categoryId,category:v.catalog.categories[0].name,price_minor:p.variants[0].priceMinor,stock:p.variants[0].stock,revision:2,status:'draft',variants:p.variants.map(x=>({...x,id:randomUUID(),revision:1}))});v.writes++;return reply({id:p.productId})}
   if(d.p_action==='visibility'){const product=v.catalog.products[0];assert.equal(p.productId,product.id);assert.equal(p.revision,product.revision);product.status=p.status;product.revision++;v.writes++;return reply({revision:product.revision})}
   if(d.p_action==='variant_edit'){const product=v.catalog.products[0],variant=product.variants[0];assert.equal(p.productId,product.id);assert.equal(p.variantId,variant.id);assert.equal(p.revision,variant.revision);assert.equal(p.expectedStock,variant.stock);variant.stock=p.stock;variant.priceMinor=p.priceMinor;variant.revision++;product.stock=p.stock;product.price_minor=p.priceMinor;product.revision++;v.writes++;return reply({revision:variant.revision})}
   if(d.p_action==='settings_read')return reply(v.settings);
   if(d.p_action==='audit_read')return reply([]);
   if(d.p_action==='settings_save'){assert.equal(p.revision,v.settings.revision);assert.equal(p.acceptOrders,v.site.customerCheckoutEnabled);v.settings={...p,revision:p.revision+1};v.writes++;return reply({revision:v.settings.revision})}
   if(d.p_action==='fulfillment'){assert.equal(p.orderId,v.order.id);assert.equal(p.revision,v.order.revision);assert.equal(p.action,'confirm');v.order.status='confirmed';v.order.fulfillment_status='confirmed';v.order.revision++;v.writes++;return reply({revision:v.order.revision})}
   if(d.p_action==='chat_send'){assert(v.site.humanInboxEnabled);assert.equal(p.threadId,v.thread.id);const m={id:randomUUID(),author:'human',body:p.text,created_at:now};v.messages.push(m);v.writes++;return reply({messageId:m.id})}
   if(d.p_action==='coupons_read')return reply([]);
   throw Error('Unexpected dynamic account action '+d.p_action);
  }
  assert(url.pathname.endsWith('/ss_wizard_owner_ops_v1'));
  if(d.p_action==='orders_page')return reply({rows:[v.order],next:null});
  if(d.p_action==='inbox_page'){assert(v.site.humanInboxEnabled);return reply({rows:[v.thread],next:null})}
  if(d.p_action==='inbox_history_page'){assert(v.site.humanInboxEnabled);assert.equal(p.threadId,v.thread.id);return reply({rows:[...v.messages].reverse(),next:null})}
  if(d.p_action==='inbox_mark_read'){assert(v.site.humanInboxEnabled);assert.equal(p.threadId,v.thread.id);assert(v.messages.some(m=>m.id===p.messageId));v.thread.unread_count=0;return reply({read:true})}
  if(d.p_action==='finance_report')return reply({from:date,to:date,days:p.days,orders:1,collectedMinor:11000,refundedMinor:0,expenseMinor:v.expenses.reduce((a,e)=>a+e.amount_minor,0),expenseCount:v.expenses.length,series:Array.from({length:p.days},()=>({day:date,orders:0,collected:0,refunded:0})),topProducts:[]});
  if(d.p_action==='expense_page')return reply({rows:v.expenses,next:null});
  if(d.p_action==='expense_add'){const e={id:randomUUID(),expense_date:p.date,category:p.category,amount_minor:p.amountMinor,note:p.note,revision:1,voided_at:null};v.expenses.push(e);v.writes++;return reply({id:e.id,revision:1})}
  throw Error('Unexpected dynamic owner operation '+d.p_action)
 }catch(e){failRoute.push(String(e));return route.fulfill({status:500,json:{error:'fixture'}})}}
 if(url.pathname.startsWith('/web/')&&/\.(js|css)$/.test(url.pathname))return route.fulfill({contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('..'+url.pathname,import.meta.url))});
 return route.fulfill({status:404,body:''})
});
try{
 await page.goto(origin);const external=page.locator('[data-direct-template-admin]'),select=external.getByLabel('Connect website'),launched=external.locator('[data-launched-website-control]');
 for(const [i,s] of stores.entries()){
   await select.selectOption(s);
   await external.getByLabel('Admin username / email',{exact:true}).fill('fixture'+(i+1)+'@example.invalid');await external.getByLabel('Admin password',{exact:true}).fill('fixture-password');await external.getByRole('button',{name:'Connect',exact:true}).click();
   const v=groups[i][0];await launched.getByRole('button',{name:'Load launched websites'}).click();
   const target=launched.getByLabel('Manage launched website',{exact:true});await target.waitFor();
   assert.equal(await target.locator('option').count(),groups[i].length+1);
   await target.selectOption(v.site.id);
   const active=launched.locator('[data-selected-launched-website]'),desk=active.locator('[data-template-owner-desk]'),catalog=active.locator('[data-dynamic-catalog]');
   await active.getByText('Sample COD: Disabled',{exact:true}).waitFor();const developer=active.locator('[data-dynamic-developer]');await developer.getByRole('button',{name:'Developer settings / Refresh'}).click();await developer.getByLabel('Hero layout').selectOption('stacked');await developer.getByLabel('Product grid').selectOption('compact');assert.equal(await developer.getByLabel('Sample checkout চালু').count(),0);assert.equal(await developer.getByRole('button',{name:'Ask AI for preview'}).count(),0);await developer.getByRole('button',{name:'Create preview'}).click();await developer.getByText('Visual change — Owner approval required').waitFor();assert.equal(v.designWrites??0,0);await developer.getByRole('button',{name:'Approve & publish'}).click();await developer.getByText('পরিবর্তন প্রকাশিত।').waitFor();assert.equal(v.design.gridDensity,'compact');assert.equal(v.designWrites,1);assert.equal(await desk.getByRole('button',{name:'Inbox',exact:true}).isDisabled(),true);
   await desk.getByRole('button',{name:'Settings',exact:true}).click();await desk.getByLabel('Store name').fill('Updated '+s);
   assert.equal(await desk.getByLabel('Accept sample COD orders').isDisabled(),true);assert.equal(await desk.getByLabel('Accept sample COD orders').isChecked(),false);
   await desk.getByRole('button',{name:'Review settings'}).click();assert.equal(v.writes,0);await desk.getByRole('button',{name:'Confirm website settings'}).click();await desk.getByText('Website settings সংরক্ষিত হয়েছে।',{exact:true}).waitFor();assert.equal(v.settings.name,'Updated '+s);
   await catalog.getByRole('button',{name:'Manage launched catalog'}).click();
   await catalog.getByLabel('New category name').fill('Category '+s);await catalog.getByRole('button',{name:'Review new category'}).click();assert.equal(v.catalog.categories.length,0);
   await catalog.getByRole('button',{name:'Confirm launched catalog change'}).click();await catalog.getByLabel('Edit category Category '+s).waitFor();
   await catalog.getByLabel('New product name').fill('Product '+s);await catalog.getByLabel('Initial price (৳)').fill('150');await catalog.getByLabel('Initial stock').fill('4');await catalog.getByRole('button',{name:'Review draft product'}).click();assert.equal(v.catalog.products.length,0);await catalog.getByRole('button',{name:'Confirm launched catalog change'}).click();
   await catalog.getByText(new RegExp('Product '+s+' · Draft')).click();await catalog.getByRole('button',{name:'Review publish product'}).click();assert.equal(v.catalog.products[0].status,'draft');await catalog.getByRole('button',{name:'Confirm launched catalog change'}).click();await catalog.getByText(new RegExp('Product '+s+' · Published')).waitFor();
   await catalog.getByLabel('Variant stock',{exact:true}).fill('9');await catalog.getByRole('button',{name:'Review variant edit'}).click();assert.equal(v.catalog.products[0].stock,4);await catalog.getByRole('button',{name:'Confirm launched catalog change'}).click();await catalog.getByText(new RegExp('Product '+s+' · Published · .*stock 9')).waitFor();
   // Fixture changes represent separate wizard decisions outside ordinary desk.
   v.site.customerCheckoutEnabled=true;v.site.humanInboxEnabled=true;v.settings.acceptOrders=true;v.settings.revision++;
   await launched.getByRole('button',{name:'Refresh launched websites'}).click();await active.getByText('Sample COD: Enabled',{exact:true}).waitFor();
   await desk.getByRole('button',{name:'Settings',exact:true}).click();await desk.getByLabel('Accept sample COD orders').waitFor();assert.equal(await desk.getByLabel('Accept sample COD orders').isChecked(),true);assert.equal(await desk.getByLabel('Accept sample COD orders').isDisabled(),true);
   await desk.getByRole('button',{name:'Inbox',exact:true}).click();await desk.getByRole('button',{name:new RegExp('Buyer '+s)}).click();await desk.getByText('Question '+s,{exact:true}).waitFor();
   await desk.getByLabel('Human reply').fill('Reply '+s);await desk.getByRole('button',{name:'Send human reply'}).click();await desk.locator('.tod-message.human').getByText('Reply '+s,{exact:true}).waitFor();
   await desk.getByRole('button',{name:'Orders',exact:true}).click();await desk.getByText(new RegExp('#'+v.order.id.slice(0,8).toUpperCase())).first().click();
   await desk.getByRole('button',{name:'Confirm order',exact:true}).click();assert.equal(v.order.status,'pending');await desk.getByRole('button',{name:'Confirm order change'}).click();await desk.getByText('Order-এর sample status সংরক্ষিত হয়েছে।').waitFor();assert.equal(v.order.status,'confirmed');
   await desk.getByRole('button',{name:'Finance',exact:true}).click();await desk.getByText('After recorded expenses (not profit)').waitFor();await desk.getByLabel('Amount (৳)',{exact:true}).fill('25');await desk.getByRole('button',{name:'Review expense'}).click();assert.equal(v.expenses.length,0);await desk.getByRole('button',{name:'Confirm finance change'}).click();await desk.getByRole('button',{name:'Void expense'}).waitFor();assert.equal(v.expenses.length,1);assert.equal(v.writes,8);
   assert.equal(await active.evaluate(el=>el.scrollWidth<=el.clientWidth+2),true,s+' mobile overflow');
   if(i===0){const other=groups[0][1];await target.selectOption(other.site.id);await active.getByText('Sample COD: Disabled',{exact:true}).waitFor();const developer=active.locator('[data-dynamic-developer]');await developer.getByRole('button',{name:'Developer settings / Refresh'}).click();await developer.getByLabel('Product grid').waitFor();assert.equal(await developer.getByLabel('Product grid').inputValue(),'original');assert.equal(other.designWrites??0,0);assert.equal(await active.getByText('Launched boutique-second',{exact:false}).count()>0,true);assert.equal(other.writes,0);await desk.getByRole('button',{name:'Orders',exact:true}).click();await desk.getByText(new RegExp('#'+other.order.id.slice(0,8).toUpperCase())).waitFor();assert.equal(await desk.getByText(new RegExp('#'+v.order.id.slice(0,8).toUpperCase())).count(),0);}
   for(const group of groups.slice(i+1))for(const x of group)assert.equal(x.writes,0);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failRoute,[]);
 console.log('PASS dynamic Controller entry: eight verified source admins and exact launched targets, empty catalog setup, review/confirm changes, locked activation settings, approved human inbox, order & expense flow, mobile UI, switching isolation.');
}catch(e){console.log(await page.locator('body').innerText());console.log(errors,failRoute);throw e}finally{await browser.close()}
