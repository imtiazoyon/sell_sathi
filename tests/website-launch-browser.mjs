import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import bundled from '@sparticuz/chromium';
const origin='http://127.0.0.1:38897';
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...bundled.args,'--no-proxy-server'],headless:true});
const context=await browser.newContext({viewport:{width:390,height:900},serviceWorkers:'block'});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const data=new Map();let publishes=0,previews=0,approvals=0,pauses=0,featureWrites=0,resumes=0;
const adminToken='fixture-market-owner';
await context.route('**/*',async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.origin!==origin)return route.abort();
 if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<div id="root"></div><script type="module">import {paintConnections} from '/web/modules/controller/typed/website-settings-react.js';import {createTemplateAdminConnection} from '/web/modules/controller/typed/template-admin-connection.js';const owner={uid:'main-owner',shop:'42',token:'header.'+btoa(JSON.stringify({session_id:'fixture-session'}))+'.test'};const port=createTemplateAdminConnection({base:location.origin+'/market',key:'fixture-public',owner:async()=>owner,storage:sessionStorage,now:()=>Math.floor(Date.now()/1000),fetcher:(...args)=>fetch(...args)});paintConnections(document.getElementById('root'),[],'market',false,null,undefined,port);</script>`});
 if(u.pathname==='/market/auth/v1/token')return route.fulfill({json:{access_token:adminToken,refresh_token:'fixture-refresh',expires_in:3600}});
 if(u.pathname==='/market/auth/v1/logout')return route.fulfill({status:204,body:''});
 if(u.pathname==='/market/rest/v1/rpc/ss_boutique_account_v1'){assert.equal(r.headers().authorization,'Bearer '+adminToken);const body=r.postDataJSON();assert.equal(body.p_slug,'ss-demo-boutique');return route.fulfill({json:body.p_action==='session'?{verified:true,owner:true}:body.p_action==='seller_catalog'?{products:[]}:{orders:0}});}
 if(u.pathname==='/market/rest/v1/rpc/ss_website_launch_v1'){
  assert.equal(r.headers().authorization,'Bearer '+adminToken);const {p_source_slug,p_action,p_data}=r.postDataJSON();assert.equal(p_source_slug,'ss-demo-boutique');
  if(p_action==='list')return route.fulfill({json:[...data.values()]});
  const previous=data.get(p_data.id);
  let next;
  if(p_action==='save'){
   assert.equal(p_data.setup.templateId,'artisan-collection');assert.equal(p_data.setup.slug,'ss-shop-test-shop');assert.equal(p_data.setup.aiInstructions,'Use verified catalog only');assert.equal(p_data.setup.deliveryMinor,4500);assert.deepEqual(p_data.setup.payments,['cod','bkash']);assert.deepEqual(p_data.setup.social,['facebook']);
   next={id:p_data.id,revision:1,state:'draft',setup:p_data.setup,previewToken:null,url:null,featureRevision:1,customerCheckoutEnabled:false,humanInboxEnabled:false,realIntegrationsEnabled:false};
  }else{
   assert.ok(previous);assert.equal(p_data.revision,previous.revision);
   if(p_action==='preview'){assert.equal(previous.state,'draft');previews++;next={...previous,state:'previewed',previewToken:randomUUID()};}
   else if(p_action==='approve'){assert.equal(previous.state,'previewed');assert.equal(p_data.confirm,true);assert.equal(p_data.previewToken,previous.previewToken);approvals++;next={...previous,state:'approved'};}
   else if(p_action==='launch'){assert.equal(previous.state,'approved');assert.equal(p_data.confirm,true);assert.equal(p_data.previewToken,previous.previewToken);publishes++;next={...previous,state:'published',previewToken:null,url:'https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/store/'+previous.setup.slug};}
   else if(p_action==='set_sample_cod'||p_action==='set_human_inbox'){assert.equal(previous.state,'published');assert.equal(p_data.confirm,true);assert.equal(p_data.featureRevision,previous.featureRevision);featureWrites++;next={...previous,[p_action==='set_sample_cod'?'customerCheckoutEnabled':'humanInboxEnabled']:p_data.enabled,featureRevision:previous.featureRevision+1};}
   else if(p_action==='pause'){assert.equal(previous.state,'published');assert.equal(p_data.confirm,true);assert.equal(p_data.featureRevision,previous.featureRevision);pauses++;next={...previous,state:'paused',url:null,featureRevision:previous.featureRevision+1,customerCheckoutEnabled:false,humanInboxEnabled:false};}
   else if(p_action==='resume'){assert.equal(previous.state,'paused');assert.equal(p_data.confirm,true);assert.equal(p_data.featureRevision,previous.featureRevision);resumes++;next={...previous,state:'published',url:'https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/store/'+previous.setup.slug,featureRevision:previous.featureRevision+1,customerCheckoutEnabled:false,humanInboxEnabled:false};}
   else throw Error('Unexpected wizard action');
  }
  data.set(next.id,next);return route.fulfill({json:next});
 }
 if(u.pathname.startsWith('/web/')&&u.pathname.endsWith('.js'))return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+u.pathname,import.meta.url))});
 return route.fulfill({status:404,body:''});
});
try{
 await page.goto(origin);const admin=page.locator('[data-direct-template-admin]');await admin.getByLabel('Admin username / email',{exact:true}).fill('fixture@example.invalid');await admin.getByLabel('Admin password',{exact:true}).fill('fixture-password');await admin.getByRole('button',{name:'Connect',exact:true}).click();
 const w=page.locator('[data-website-launch-wizard]');await w.getByRole('button',{name:'Open Website Setup Wizard'}).click();await w.getByRole('button',{name:'+ Create a website'}).click();
 assert.equal(await w.locator('button[aria-pressed]').count(),8);
 await w.getByRole('button',{name:/Artisan Collection/}).click();await w.getByRole('button',{name:'Continue',exact:true}).click();
 await w.getByLabel('Website name').fill('Test Shop');await w.getByLabel('Website address (ss-shop-...)').fill('ss-shop-test-shop');await w.getByLabel('Homepage headline').fill('Test headline');
 await w.getByRole('button',{name:'Continue',exact:true}).click();
 await w.getByLabel('Delivery preference').selectOption('local');await w.getByLabel('Delivery charge (৳)').fill('45');await w.getByRole('button',{name:'Continue',exact:true}).click();
 await w.getByLabel('bKash',{exact:true}).check();await w.getByRole('button',{name:'Continue',exact:true}).click();
 await w.getByLabel('Facebook Page',{exact:true}).check();await w.getByLabel('AI instructions (saved privately, not sent to AI)').fill('Use verified catalog only');await w.getByRole('button',{name:'Continue',exact:true}).click();
 await w.getByRole('button',{name:'Save website draft'}).click();await w.getByText('Draft saved.',{exact:true}).waitFor();
 assert.equal(publishes,0);assert.equal(data.size,1);
 await page.reload();await w.getByRole('button',{name:'Open Website Setup Wizard'}).click();await w.getByRole('button',{name:'View setup'}).click();await w.getByRole('button',{name:'Create server preview'}).click();await w.getByText('Preview created. Nothing published.').waitFor();
 assert.equal(previews,1);assert.equal(publishes,0);assert.equal(await w.getByRole('button',{name:'Approve preview'}).isDisabled(),true);
 await w.getByLabel('I approve this exact website preview.').check();await w.getByRole('button',{name:'Approve preview'}).click();await w.getByText('Owner approval recorded. Launch is still separate.').waitFor();
 assert.equal(approvals,1);assert.equal(publishes,0);assert.equal(await w.getByRole('button',{name:'Launch website'}).isDisabled(),true);
 await w.getByLabel('I confirm publication of this new website.').check();await w.getByRole('button',{name:'Launch website'}).click();await w.getByText('Website published. Checkout and integrations remain off.').waitFor();
 assert.equal(publishes,1);assert.equal(await w.getByRole('link',{name:/Open new website/}).getAttribute('href'),'https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/store/ss-shop-test-shop');
 assert.equal(await w.getByRole('button',{name:'Enable sample COD'}).isDisabled(),true);assert.equal(await w.getByRole('button',{name:'Enable Human Inbox'}).isDisabled(),true);
 await w.getByLabel('I separately confirm enabling sample COD for this website.').check();await w.getByRole('button',{name:'Enable sample COD'}).click();await w.getByText('Sample COD enabled. No real payment or delivery.').waitFor();assert.equal(featureWrites,1);
 assert.equal(await w.getByRole('button',{name:'Enable Human Inbox'}).isDisabled(),true);
 await w.getByLabel('I separately confirm enabling Human Inbox for this website.').check();await w.getByRole('button',{name:'Enable Human Inbox'}).click();await w.getByText('Human Inbox enabled. AI and external messaging remain off.').waitFor();assert.equal(featureWrites,2);
 await w.getByLabel('I separately confirm disabling sample COD for this website.').check();await w.getByRole('button',{name:'Disable sample COD'}).click();await w.getByText('Sample COD disabled. Existing sample orders are retained.').waitFor();assert.equal(featureWrites,3);
 assert.equal(await w.getByRole('button',{name:'Pause website'}).isDisabled(),true);
 await w.getByLabel('I confirm pausing this website and its features, without deleting data.').check();await w.getByRole('button',{name:'Pause website'}).click();await w.getByText('Website paused. Your data is retained.').waitFor();
 assert.equal(pauses,1);assert.equal(await w.getByRole('link',{name:/Open new website/}).count(),0);assert.equal(await w.getByRole('button',{name:'Resume website'}).isDisabled(),true);
 await w.getByLabel('I confirm resuming this website with checkout and Inbox off.').check();await w.getByRole('button',{name:'Resume website'}).click();await w.getByText('Website resumed. Sample COD and Human Inbox remain off until separately approved.').waitFor();assert.equal(resumes,1);assert.equal(await w.getByRole('button',{name:'Enable sample COD'}).isDisabled(),true);assert.equal(await w.getByRole('button',{name:'Enable Human Inbox'}).isDisabled(),true);assert.deepEqual(errors,[]);
 console.log('PASS existing Controller mobile wizard: eight template options, persisted setup, preview + approval + separate launch, verified source session, safe pause');
}finally{await context.close();await browser.close();}
