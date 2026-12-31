import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import {createRequire} from 'node:module';
import {createWorker} from '../worker/index.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
let requests=0,providerCalls=0;
const fetcher=async(url,opts)=>{
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'fixture-owner',email:'fixture@example.invalid',email_confirmed_at:'2026-01-01'});
 if(url.endsWith('/ss_shops'))return Response.json([{id:1,role:'owner'}]);
 assert(url.endsWith('gemini-3.5-flash-lite:generateContent'));
 const b=JSON.parse(opts.body);providerCalls++;
 assert(!JSON.stringify(b).includes('fixture.owner.token'));
 const tool=b.contents.at(-1).parts[0].functionResponse;
 const parts=tool?[{text:'নমুনা খাতার দাম ১২০ টাকা, স্টক ১২টি। <img src=x>'}]:[{functionCall:{name:'search_products',args:{query:'2147483640'}}}];
 return Response.json({candidates:[{finishReason:'STOP',content:{parts}}]});
};
const worker=createWorker(fetcher);
const env={GEMINI_TEXT_PILOT_ENABLED:'true',GEMINI_TEXT_PILOT_OWNER:'fixture@example.invalid',GEMINI_API_KEY:'mock-not-real',AGENT_LIMITER:{limit:async()=>({success:true})}};
const server=http.createServer(async(req,res)=>{
 try{
  if(req.url==='/'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   res.end('<!doctype html><html lang="bn"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/dashboard.css"><main id="app"></main><script type="module" src="/harness.js"></script></html>');return;
  }
  if(req.url==='/harness.js'){
   res.setHeader('Content-Type','text/javascript');res.end("import {BrainAgent} from '/brain-agent.js'; BrainAgent.configure(1); const app=document.getElementById('app'); function render(){BrainAgent.mount(app,true); app.querySelector('details').open=true;} render(); app.addEventListener('submit',async e=>{e.preventDefault();if(e.target.dataset.form!=='gemini-text-pilot')return;const data=new FormData(e.target);await BrainAgent.testGemini(data.get('scenario'),data.get('consent')==='yes',async()=>({mainToken:'fixture.owner.token',marketToken:'never-send',shop:1}));render()});");return;
  }
  if(req.url==='/brain-agent.js'){res.setHeader('Content-Type','text/javascript');res.end(await fs.readFile(new URL('../web/modules/controller/typed/brain-agent-react.js',import.meta.url)));return;}
  if(req.url==='/dashboard.css'){res.setHeader('Content-Type','text/css');res.end(await fs.readFile(new URL('../web/styles/dashboard.css',import.meta.url)));return;}
  if(req.url==='/api/agent/gemini-text-pilot'){
   requests++;
   const body=Buffer.concat(await Array.fromAsync(req)).toString();
   assert(!body.includes('never-send'));
   const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body}),env);
   res.writeHead(r.status,{'Content-Type':'application/json'});res.end(await r.text());return;
  }
  res.writeHead(404).end();
 }catch(e){res.writeHead(500).end('fixture failure');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
try{
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
  await page.goto(url);
  const test=page.getByRole('button',{name:'Gemini test করুন'});
  await test.waitFor();
  const before=requests;await test.click();assert.equal(requests,before);
  await page.locator('select[name=scenario]').selectOption('product');
  await page.locator('input[name=consent]').check();await test.click();
  await page.getByText('নমুনা খাতার দাম ১২০ টাকা, স্টক ১২টি।',{exact:false}).waitFor();
  assert.equal(requests,before+1);assert.equal(await page.locator('img[src=x]').count(),0);
  assert(await page.getByText('Gemini 3.5 Flash-Lite · Owner Agent').isVisible());
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
  assert(!overflow,'Horizontal overflow width '+width);
  await page.close();
 }
 assert.equal(providerCalls,6);
 console.log('PASS Chromium 320px, 390px and 1280px: existing Agent, explicit consent, fixed sample selector, actual mock Worker result, request isolation and no horizontal overflow.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
