import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createRequire} from 'node:module';
import {createGeminiChat} from '../qa/gemini-chat.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const origin='https://salessathi-controller-qa.imtiazahmedoyon.workers.dev';
const auth='Basic '+btoa('qa:fixture-password-not-real');
let requests=0,providerCalls=0,now=0;
const handler=createGeminiChat({now:()=>now,fetcher:async(url,opts)=>{
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'fixture-owner',email:'fixture@example.invalid',email_confirmed_at:'2026-01-01'});
 if(url.endsWith('/ss_shops'))return Response.json([{id:1,role:'owner',name:'not-forwarded'}]);
 assert(url.endsWith('gemini-3.5-flash-lite:generateContent'));
 const b=JSON.parse(opts.body);providerCalls++;
 assert(!JSON.stringify(b).includes('fixture.owner.token'));
 assert(!JSON.stringify(b).includes('not-forwarded'));
 assert.equal(b.contents.length,1);assert.equal(b.contents[0].parts[0].text,'Ki kobhor');
 return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'ভালো আছি, ধন্যবাদ! <img src=x>'}]}}]});
}});
const env={GEMINI_API_KEY:'mock-not-real'};
const server=http.createServer(async(req,res)=>{
 try{
  // Real HTTP Basic challenge exercised by Chromium on every route.
  if(req.headers.authorization!==auth){res.writeHead(401,{'WWW-Authenticate':'Basic realm="SalesSathi"'}).end();return}
  if(req.url==='/'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end('<!doctype html><html lang="bn"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="salessathi-private-workspace" content="1"><link rel="stylesheet" href="/dashboard.css"><main id="app"></main><script type="module" src="/harness.js"></script></html>');return;
  }
  if(req.url==='/harness.js'){
   res.setHeader('Content-Type','text/javascript');res.end(`import {BrainAgent} from '/brain-agent.js'; BrainAgent.configure(1); const app=document.getElementById('app'); function render(){BrainAgent.mount(app,true)} render(); app.addEventListener('submit',async e=>{e.preventDefault();if(e.target.dataset.form!=='brain-query')return;const data=new FormData(e.target);await BrainAgent.ask(data.get('question'),async()=>({mainToken:'fixture.owner.token',marketToken:'never-send',shop:1}),data.get('consent')==='yes');render()});`);return;
  }
  if(req.url==='/brain-agent.js'){res.setHeader('Content-Type','text/javascript');res.end(await fs.readFile(new URL('../web/modules/controller/typed/brain-agent-react.js',import.meta.url)));return;}
  if(req.url==='/dashboard.css'){res.setHeader('Content-Type','text/css');res.end(await fs.readFile(new URL('../web/styles/dashboard.css',import.meta.url)));return;}
  if(req.url==='/api/qa/gemini-chat'){
   requests++;
   const body=Buffer.concat(await Array.fromAsync(req)).toString();
   assert(!body.includes('never-send'));
   assert.equal(req.headers['x-qa-session'],'fixture.owner.token');
   assert.equal(req.headers.authorization,auth);
   assert.ok(req.headers.origin);
   const headers=new Headers(req.headers);headers.set('Origin',origin);
   const r=await handler(new Request(origin+req.url,{method:req.method,headers,body}),env,'controller');
   res.writeHead(r.status,{'Content-Type':'application/json'});res.end(await r.text());return;
  }
  res.writeHead(404).end();
 }catch(e){res.writeHead(500).end('fixture failure');console.error('fixture assertion:',e.message)}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
try{
 for(const width of [320,390,1280]){
  now+=60001;const page=await browser.newPage({viewport:{width,height:844},httpCredentials:{username:'qa',password:'fixture-password-not-real'}});
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.goto(url);
  const send=page.getByRole('button',{name:'পাঠান'});
  await send.waitFor();
  const before=requests;await page.getByRole('textbox',{name:'তোমার মেসেজ'}).fill('Ki kobhor');await send.click();assert.equal(requests,before);
  assert.equal(await page.getByText('SalesSathi AI',{exact:true}).count(),1);
  assert(!/diagnostics|Gemini test|পরীক্ষামূলক|Owner Agent|TEST STORE/.test(await page.locator('#app').innerText()));
  await page.locator('input[name=consent]').check();await send.click();
  await page.getByText('ভালো আছি, ধন্যবাদ!',{exact:false}).waitFor();
  assert.equal(requests,before+1);assert.equal(await page.locator('img[src=x]').count(),0);
  assert.equal(await page.locator('input[name=consent]').count(),0);
  assert(await page.getByText('Gemini · 3.5 Flash-Lite').isVisible());
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  assert(!overflow,'Horizontal overflow width '+width);
  await page.close();
 }
 assert.equal(providerCalls,3);
 console.log('PASS Chromium 320px, 390px and 1280px: one Gemini chat, explicit first consent, Basic authentication retained, no hidden credentials, no test/diagnostic clutter, mock result and no horizontal overflow.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
