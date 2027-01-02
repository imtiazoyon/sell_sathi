import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import bundled from '@sparticuz/chromium';
import {randomUUID} from 'node:crypto';
const origin='http://127.0.0.1:38903';
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...bundled.args,'--no-proxy-server'],headless:true});
const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true});
const page=await ctx.newPage();page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const stores=['boutique','editorial','seasonal','recipe','dining','daily','stylist','artisan'];
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const now=new Date().toISOString();
const data=stores.map((s,i)=>({
 product:{id:randomUUID(),name:'Product '+s,category:'Fixture',status:'published',variants:[{id:randomUUID(),label:'M',priceMinor:10000,stock:10,revision:1}]},
 order:{id:randomUUID(),status:'pending',fulfillment_status:'pending',revision:1,created_at:now,subtotal_minor:10000+i*100,delivery_minor:1000,discount_minor:0,total_minor:11000+i*100,paid_at:null,refund_at:null,items:[{name:'Product '+s,variant:'M',priceMinor:10000+i*100,quantity:1}],delivery_address:{name:'Fixture '+s,phone:'01700000000',street:'Synthetic street',area:'Area',district:'Dhaka'},events:[]},
 thread:{id:randomUUID(),created_at:now,last_activity:now,unread_count:1,customer_name:'Customer '+s},messages:[{id:randomUUID(),author:'customer',body:'Question '+s,created_at:now}],
 expenses:[],coupons:[],settings:{name:'Store '+s,accent:'#123456',headline:'Hello '+s,deliveryMinor:1000,freeDeliveryMinor:100000,acceptOrders:true,revision:1},writes:0
}));
let requests=0;
const failRoute=[];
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
  const i=stores.indexOf(d.p_slug?.replace('ss-demo-',''));assert(i>=0);const v=data[i];const canonical=url.pathname.endsWith('ss_'+stores[i]+'_account_v1');
  if(d.p_action==='session'){assert(canonical);return route.fulfill({json:{verified:true,owner:auth==='token-'+i}})}
  assert.equal(auth,'token-'+i);const p=d.p_data;
  const reply=json=>route.fulfill({json});
  if(canonical){
   if(d.p_action==='seller_catalog')return reply({products:[v.product]});
   if(d.p_action==='analytics')return reply({orders:1});
   if(d.p_action==='fulfillment'){assert.equal(p.orderId,v.order.id);assert.equal(p.revision,v.order.revision);assert.equal(p.action,'confirm');v.order.status='confirmed';v.order.fulfillment_status='confirmed';v.order.revision++;v.writes++;return reply({revision:v.order.revision})}
   if(d.p_action==='chat_send'){assert.equal(p.threadId,v.thread.id);assert.equal(p.text,'Reply '+stores[i]);const m={id:randomUUID(),author:'human',body:p.text,created_at:now};v.messages.push(m);v.writes++;return reply({messageId:m.id})}
   if(d.p_action==='settings_read')return reply(v.settings);
   if(d.p_action==='audit_read')return reply([]);
   if(d.p_action==='settings_save'){assert.equal(p.revision,v.settings.revision);assert.equal(p.name,'Changed '+stores[i]);v.settings={...p,revision:p.revision+1};v.writes++;return reply({revision:v.settings.revision})}
   if(d.p_action==='coupons_read')return reply(v.coupons);
   if(d.p_action==='coupon_save'){assert.equal(p.revision,0);assert.equal(p.code,'FIX'+i);v.coupons.push({code:p.code,kind:p.kind,value:p.value,min_minor:p.minMinor,cap_minor:p.capMinor,starts_on:p.startsOn,ends_on:p.endsOn,max_uses:p.maxUses,per_buyer:p.perBuyer,active:p.active,used:0,revision:1});v.writes++;return reply({revision:1})}
  }
  assert(url.pathname.endsWith('/ss_template_owner_ops_v1'));requests++;
  if(d.p_action==='orders_page')return reply({rows:[v.order],next:null});
  if(d.p_action==='inbox_page')return reply({rows:[v.thread],next:null});
  if(d.p_action==='inbox_mark_read'){assert.equal(p.threadId,v.thread.id);assert(v.messages.some(m=>m.id===p.messageId));v.thread.unread_count=0;return reply({read:true})}
  if(d.p_action==='inbox_history_page'){assert.equal(p.threadId,v.thread.id);return reply({rows:[...v.messages].reverse(),next:null})}
  if(d.p_action==='finance_report')return reply({from:date,to:date,days:p.days,orders:1,collectedMinor:11000+i*100,refundedMinor:0,expenseMinor:v.expenses.filter(e=>!e.voided_at).reduce((a,e)=>a+e.amount_minor,0),expenseCount:v.expenses.length,series:Array.from({length:p.days},()=>({day:date,orders:1,collected:0,refunded:0})),topProducts:[]});
  if(d.p_action==='expense_page')return reply({rows:v.expenses,next:null});
  if(d.p_action==='expense_add'){assert.equal(p.amountMinor,12500+i*100);assert.equal(p.note,'Expense '+stores[i]);const e={id:randomUUID(),expense_date:p.date,category:p.category,amount_minor:p.amountMinor,note:p.note,revision:1,voided_at:null};v.expenses.push(e);v.writes++;return reply({id:e.id,revision:1})}
  if(d.p_action==='expense_void'){assert.equal(p.id,v.expenses[0].id);assert.equal(p.revision,1);v.expenses[0].voided_at=now;v.expenses[0].revision=2;v.writes++;return reply({id:p.id,revision:2})}
  throw Error('Unexpected fixture action '+d.p_action);
 }catch(e){failRoute.push(String(e));return route.fulfill({status:500,json:{error:'fixture'}})}}
 if(url.pathname.startsWith('/web/')&&/\.(js|css)$/.test(url.pathname))return route.fulfill({contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('..'+url.pathname,import.meta.url))});
 return route.fulfill({status:404,body:''})
});
try{
 await page.goto(origin);const external=page.locator('[data-direct-template-admin]'),select=external.getByLabel('Connect website'),desk=external.locator('[data-template-owner-desk]');
 for(const [i,s] of stores.entries()){
   await select.selectOption(s);
   await external.getByLabel('Admin username / email',{exact:true}).fill('fixture'+(i+1)+'@example.invalid');
   await external.getByLabel('Admin password',{exact:true}).fill('fixture-password');
   await external.getByRole('button',{name:'Connect',exact:true}).click();
   await desk.waitFor();const v=data[i];
   await desk.getByRole('button',{name:'Orders',exact:true}).click();const orderRef='#'+v.order.id.slice(0,8).toUpperCase();
   await desk.getByText(new RegExp(orderRef)).first().click();
   await desk.getByRole('button',{name:'Confirm order',exact:true}).click();assert.equal(v.writes,0);
   await desk.getByRole('button',{name:'Confirm order change',exact:true}).click();await desk.getByText('Order-এর sample status সংরক্ষিত হয়েছে।').waitFor();assert.equal(v.order.fulfillment_status,'confirmed');
   await desk.getByRole('button',{name:'Inbox',exact:true}).click();await desk.getByRole('button',{name:new RegExp('Customer '+s)}).click();
   await desk.getByText('Question '+s,{exact:true}).waitFor();await desk.getByRole('button',{name:new RegExp('Customer '+s)}).waitFor();await desk.getByLabel('Human reply').fill('Reply '+s);await desk.getByRole('button',{name:'Send human reply'}).click();await desk.locator('.tod-message.human').getByText('Reply '+s,{exact:true}).waitFor();
   assert.equal(v.writes,2);assert.equal(v.thread.unread_count,0);
   await desk.getByRole('button',{name:'Finance',exact:true}).click();await desk.getByText('After recorded expenses (not profit)',{exact:true}).waitFor();
   await desk.getByLabel('Amount (৳)',{exact:true}).fill(String(125+i));await desk.getByLabel('Note (optional)',{exact:true}).fill('Expense '+s);await desk.getByRole('button',{name:'Review expense'}).click();assert.equal(v.expenses.length,0);
   await desk.getByRole('button',{name:'Confirm finance change'}).click();await desk.getByRole('button',{name:'Void expense'}).waitFor();assert.equal(v.expenses.length,1);
   await desk.getByRole('button',{name:'Void expense'}).click();assert.equal(v.expenses[0].voided_at,null);await desk.getByRole('button',{name:'Confirm finance change'}).click();await desk.getByText(/Voided ·/).waitFor();assert(v.expenses[0].voided_at);
   await desk.getByRole('button',{name:'Settings',exact:true}).click();await desk.getByLabel('Store name').fill('Changed '+s);await desk.getByRole('button',{name:'Review settings'}).click();assert.equal(v.settings.name,'Store '+s);
   await desk.getByRole('button',{name:'Confirm website settings'}).click();await desk.getByText('Website settings সংরক্ষিত হয়েছে।').waitFor();assert.equal(v.settings.name,'Changed '+s);
   await desk.getByRole('button',{name:'Coupons',exact:true}).click();await desk.getByLabel('Coupon code').fill('FIX'+i);await desk.getByRole('button',{name:'Review coupon'}).click();assert.equal(v.coupons.length,0);
   await desk.getByRole('button',{name:'Confirm coupon change'}).click();await desk.getByRole('button',{name:'Edit FIX'+i}).waitFor();assert.equal(v.coupons[0].code,'FIX'+i);assert.equal(v.writes,6);
   assert.equal(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+2),true,s+' mobile overflow');
   for(const other of data.slice(i+1))assert.equal(other.writes,0);
 }
 assert(requests>=stores.length*8);assert.deepEqual(errors,[]);assert.deepEqual(failRoute,[]);
 console.log('PASS Controller Settings → Website Admin Connect → Business Control: all 8 stores, exact account, order confirmation, canonical Human reply, sample expense review/void, settings preview, coupon preview, mobile layout, no cross-store mutations.');
}catch(e){console.log(await page.locator('body').innerText());console.log(errors,failRoute);throw e}finally{await browser.close()}
