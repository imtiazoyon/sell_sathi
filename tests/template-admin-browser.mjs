import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import bundled from '@sparticuz/chromium';
const origin='http://127.0.0.1:38898';
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...bundled.args,'--no-proxy-server'],headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
let edits=0,developerWrites=0;const devStates=new Map(),devDrafts=new Map();
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',variant='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const stores=['boutique','editorial','seasonal','recipe','dining','daily','stylist','artisan'];
const products=stores.map((s,i)=>({id,name:'Product '+s,category:'Fixture category',status:'published',variants:[{id:variant,label:'M',priceMinor:10000+i*100,stock:10+i,revision:1}]}));
await context.route('**/*',async route=>{
 const request=route.request(),url=new URL(request.url());
 if(url.origin==='https://salessathi-template-storefront.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/owner-developer/health'){
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}});
  assert.equal(url.searchParams.get('store'),'boutique');assert.equal(request.headers().authorization,'Bearer token-0');return route.fulfill({headers:{'Access-Control-Allow-Origin':origin},json:{slug:'ss-demo-boutique',issues:[],productCount:3,lowStock:1,checkedAt:new Date().toISOString()}});
 }
 if(url.origin==='https://salessathi-template-storefront.imtiazahmedoyon.workers.dev'&&url.pathname==='/api/owner-developer/plan'){
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type'}});
  const d=request.postDataJSON();assert.equal(d.store,'boutique');assert.equal(d.consent,true);assert.equal(request.headers().authorization,'Bearer token-0');
  const before=devStates.get(0)??{headline:'Fixture boutique',accent:'#123456',checkoutEnabled:true,heroLayout:'original',gridDensity:'original',cardStyle:'original',typography:'original',sections:[]};
  const draft={id:'11111111-1111-4111-8111-111111111111',before,after:{...before,headline:'AI winter',heroLayout:'stacked',gridDensity:'compact',cardStyle:'rounded',typography:'modern',sections:[{type:'faq',title:'Returns?',body:'Synthetic answer'}]},state:'pending',revision:1,risk:'visual'};devDrafts.set(0,draft);
  return route.fulfill({headers:{'Access-Control-Allow-Origin':origin},json:{proposal:draft}});
 }
 if(url.origin!==origin)return route.abort();
 if(url.pathname==='/'){
  return route.fulfill({contentType:'text/html',body:`<div id="root"></div><script type="module">
  import {paintConnections} from '/web/modules/controller/typed/website-settings-react.js';
  import {createTemplateAdminConnection} from '/web/modules/controller/typed/template-admin-connection.js';
  const owner={uid:'main-owner',shop:'42',token:'header.'+btoa(JSON.stringify({session_id:'fixture-session'}))+'.test'};
  const port=createTemplateAdminConnection({base:location.origin+'/market',key:'fixture-public',owner:async()=>owner,storage:sessionStorage,now:()=>Math.floor(Date.now()/1000),fetcher:(...args)=>fetch(...args)});
  paintConnections(document.getElementById('root'),[], 'market',false,null,undefined,port);
  </script>`});
 }
 if(url.pathname.startsWith('/market/')){
  const data=request.postDataJSON(),auth=request.headers().authorization?.split(' ')[1];
  if(url.pathname.endsWith('/auth/v1/token')){
   const i=Number(data.email?.match(/fixture([1-8])@/)?.[1]||0)-1;
   if(i<0||data.password!=='fixture-password')return route.fulfill({status:400,json:{error_code:'invalid_credentials'}});
   return route.fulfill({json:{access_token:'token-'+i,refresh_token:'refresh-'+i,expires_in:3600}});
  }
  if(url.pathname.endsWith('/auth/v1/logout'))return route.fulfill({status:204,body:''});
  if(url.pathname.endsWith('/ss_owner_developer_v1')){
   const n=stores.indexOf(String(data.p_slug).replace('ss-demo-',''));assert.equal(auth,'token-'+n);
   const cur=devStates.get(n)??{headline:'Fixture '+stores[n],accent:'#123456',checkoutEnabled:true,heroLayout:'original',gridDensity:'original',cardStyle:'original',typography:'original',sections:[]};
   if(data.p_action==='status')return route.fulfill({json:{current:cur,revision:1,changes:[]}});
   if(data.p_action==='propose'||data.p_action==='rollback'){
    const previous=devDrafts.get(n),after=data.p_action==='rollback'?previous.before:{...cur,...data.p_data};
    const draft={id:'11111111-1111-4111-8111-111111111111',before:cur,after,state:'pending',revision:1,risk:cur.checkoutEnabled!==after.checkoutEnabled?'major':'visual'};
    devDrafts.set(n,draft);return route.fulfill({json:draft});
   }
   const draft=devDrafts.get(n);assert.equal(data.p_data.id,draft.id);
   if(data.p_action==='approve'){developerWrites++;devStates.set(n,draft.after);draft.state='applied';return route.fulfill({json:draft})}
   if(data.p_action==='reject'){draft.state='rejected';return route.fulfill({json:draft})}
   throw Error('Unexpected developer request');
  }
  const number=stores.findIndex(s=>url.pathname.endsWith('ss_'+s+'_account_v1'));
  assert.equal(data.p_slug,'ss-demo-'+stores[number]);
  if(data.p_action==='session')return route.fulfill({json:{verified:true,owner:auth==='token-'+number}});
  assert.equal(auth,'token-'+number);
  if(data.p_action==='seller_catalog')return route.fulfill({json:{products:[products[number]]}});
  if(data.p_action==='analytics')return route.fulfill({json:{orders:number}});
  if(data.p_action==='variant_edit'){
   edits++;assert.equal(data.p_data.productId,id);assert.equal(data.p_data.variantId,variant);assert.equal(data.p_data.revision,products[number].variants[0].revision);assert.equal(data.p_data.expectedStock,products[number].variants[0].stock);
   Object.assign(products[number].variants[0],{stock:data.p_data.stock,priceMinor:data.p_data.priceMinor,revision:data.p_data.revision+1});
   return route.fulfill({json:{revision:data.p_data.revision+1}});
  }
  throw Error('Unexpected request');
 }
 if(url.pathname.startsWith('/web/')&&url.pathname.endsWith('.js'))return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+url.pathname,import.meta.url))});
 return route.fulfill({status:404,body:''});
});
try{
 await page.goto(origin);const panel=page.locator('[data-direct-template-admin]');
 const select=panel.getByLabel('Connect website');
 async function login(i){await panel.getByLabel('Admin username / email',{exact:true}).fill('fixture'+(i+1)+'@example.invalid');await panel.getByLabel('Admin password',{exact:true}).fill('fixture-password');await panel.getByRole('button',{name:'Connect',exact:true}).click()}
 await select.waitFor();await login(1);await panel.getByText('এই Website-এর Admin account ব্যবহার করুন।',{exact:true}).waitFor();
 for(const [i,store] of stores.entries()){
  await select.selectOption(store);await login(i);await panel.getByText('Product '+store,{exact:false}).waitFor();
  assert.equal(await panel.locator('input[name="adminPassword"]').inputValue(),'');
  assert.equal(await panel.locator('.hosted-template-detail').count(),1);
  if(i===0){
   const dev=panel.locator('[data-owner-developer]');await dev.getByRole('button',{name:'Run Website health check'}).click();await dev.getByText('Catalog ও storefront assets সচল').waitFor();await dev.getByRole('button',{name:'Developer settings / Refresh'}).click();
   await dev.getByLabel('Website headline').fill('New Boutique');await dev.getByLabel('Hero layout').selectOption('stacked');await dev.getByLabel('Product grid').selectOption('compact');await dev.getByLabel('Card style').selectOption('rounded');await dev.getByLabel('Typography').selectOption('editorial');await dev.getByRole('button',{name:'Add content section'}).click();await dev.getByLabel('Section type 1').selectOption('faq');await dev.getByLabel('Section title 1').fill('Delivery?');await dev.getByLabel('Section text 1').fill('Sample answer');await dev.getByRole('button',{name:'Create preview'}).click();await dev.getByText('Visual change — Owner approval required').waitFor();
   assert.equal(developerWrites,0);await dev.getByRole('button',{name:'Approve & publish'}).click();await dev.getByText('পরিবর্তন প্রকাশিত।').waitFor();assert.equal(developerWrites,1);
   await dev.getByRole('button',{name:'Preview rollback'}).click();await dev.getByText('Visual change — Owner approval required').waitFor();assert.equal(developerWrites,1);await dev.getByRole('button',{name:'Approve & publish'}).click();await dev.getByText('পরিবর্তন প্রকাশিত।').waitFor();assert.equal(developerWrites,2);assert.equal(devStates.get(0).headline,'Fixture boutique');
   await dev.getByLabel('Sample checkout চালু').uncheck();await dev.getByRole('button',{name:'Create preview'}).click();await dev.getByText('Major change — Owner approval required').waitFor();await dev.getByRole('button',{name:'Reject',exact:true}).click();await dev.getByText('পরিবর্তন বাতিল হয়েছে।').waitFor();assert.equal(developerWrites,2);
   await dev.getByLabel('Ask Owner AI Developer').fill('Change headline to AI winter');assert.equal(await dev.getByRole('button',{name:'Ask AI for preview'}).isDisabled(),true);
   await dev.getByText('এই public design instruction Gemini-তে পাঠাতে সম্মত। ব্যক্তিগত তথ্য বা password দেব না।').click();await dev.getByRole('button',{name:'Ask AI for preview'}).click();await dev.getByText('AI preview প্রস্তুত। এখনো Website বদলায়নি।').waitFor();assert.equal(developerWrites,2);
   await dev.getByRole('button',{name:'Approve & publish'}).click();await dev.getByText('পরিবর্তন প্রকাশিত।').waitFor();assert.equal(developerWrites,3);assert.equal(devStates.get(0).headline,'AI winter');assert.equal(devStates.get(0).gridDensity,'compact');assert.equal(devStates.get(0).sections[0].title,'Returns?');
   await panel.getByText('Product boutique · published',{exact:true}).click();await panel.getByRole('button',{name:'Edit',exact:true}).click();
   await panel.getByLabel('Direct variant stock').fill('19');await panel.getByRole('button',{name:'পরিবর্তন যাচাই'}).click();
   assert.equal(edits,0);await panel.getByRole('button',{name:'নিশ্চিত করে Save'}).click();await panel.getByText('পরিবর্তন সংরক্ষিত।').waitFor();assert.equal(edits,1);
  }
 }
 await select.selectOption('boutique');await panel.getByText('Product boutique',{exact:false}).waitFor();assert.equal(products[0].variants[0].stock,19);assert.equal(products[1].variants[0].stock,11);
 const stored=await page.evaluate(()=>Object.values(sessionStorage).join(' '));assert(!stored.includes('fixture-password'));
 await page.reload();await panel.getByText('Product boutique',{exact:false}).waitFor();
 await panel.getByRole('button',{name:'Disconnect',exact:true}).click();await panel.getByText('সংযোগ বন্ধ হয়েছে।').waitFor();assert.equal(await panel.locator('.hosted-template-detail').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS mobile Website Connections: eight direct logins, wrong store rejected, confirmation before stock edit, separation, reload, disconnect.');
}catch(e){console.log((await page.locator('body').innerText()).slice(0,1500));console.log(errors);throw e}finally{await browser.close()}
