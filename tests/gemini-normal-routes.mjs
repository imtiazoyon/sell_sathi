import assert from 'node:assert/strict';
import {createWorker,processDue} from '../worker/index.mjs';
import {MODEL} from '../worker/brain.mjs';
import qaWorker from '../qa/worker.mjs';
const mainOrigin='https://controller.fixture.invalid', marketOrigin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const source='https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const secret='a'.repeat(64),key='fixture-only-api-key',thread='00000000-0000-4000-8000-000000000042';
const user='fixture@example.invalid',mainToken='Bearer main.fixture.token', marketToken='Bearer market.fixture.token';
const products=[{id:5,title:'Sample Notebook',category:'stationery',price:120,stock:9,active:true,revision:7,description:'NOT_SENT_PRIVATE_PRODUCT_IMAGE'}];
let requests=[],calls=[],saved=[],scenario='owner',providerStatus=200,turn=0,legacyCalls=0,role='owner';
const claim={claimed:true,thread_id:thread,message_id:1,message:'Give me notebook suggestion; 01711112222 and buyer@example.invalid',history:[]};
const main={shop_id:1,role:'owner',products:[{id:7,name:'Sample',price_paisa:100,stock:2,active:true}],orders:[]};
const market={role:'admin',email:user,products,orders:[{id:8,status:'pending',paid:false,total:120,buyer_name:'NOT_SENT_PRIVATE_BUYER'}]};
const fetcher=async(url,opts)=>{
 if(url===source){
  calls.push(JSON.parse(opts.body));
  assert.deepEqual(Object.keys(opts.headers).sort(),['Content-Type','x-goog-api-key']);
  assert.equal(opts.headers['x-goog-api-key'],key);assert.equal(opts.redirect,'error');
  const data=JSON.stringify(calls.at(-1));
  for(const x of [secret,key,mainToken,marketToken,user,'01711112222','buyer@example.invalid','NOT_SENT_PRIVATE_BUYER','NOT_SENT_PRIVATE_PRODUCT_IMAGE'])assert(!data.includes(x),x);
  assert.equal(calls.at(-1).toolConfig.functionCallingConfig.mode,'AUTO');
  if(providerStatus!==200)return new Response('',{status:providerStatus});
  const parts=turn++===0?[{functionCall:{name:'search_products',args:{query:'Sample Notebook',...(scenario==='owner'?{source:'market'}:{})},id:'fn01'},thoughtSignature:'sig-fixture'}]:
    [{text:scenario==='owner'?'Sample Notebook costs 120.':'Sample Notebook costs 120.'}];
  if(turn===2){const native=calls.at(-1).contents.find(x=>x.role==='model').parts[0];assert.equal(native.thoughtSignature,'sig-fixture');const result=calls.at(-1).contents.at(-1).parts[0].functionResponse;assert.equal(result.id,'fn01');assert.equal(result.name,'search_products');assert.equal(result.response.products[0].price_bdt,120);}
  return Response.json({candidates:[{finishReason:'STOP',content:{parts}}]});
 }
 requests.push(url);
 assert(!url.includes('googleapis.com'),'unexpected alternate provider');
 assert(url.includes('supabase.co'));
 const n=url.split('/').at(-1),auth=opts.headers.Authorization;
 if(n==='user')return Response.json({id:'fixture-user',email:user,email_confirmed_at:'2026-01-01'});
 if(n==='ss_shops')return Response.json([{id:1,role}]);
 if(n==='ss_dashboard')return Response.json(main);
 if(n==='account_snapshot')return Response.json(market);
 if(n==='account_coupons')return Response.json([]);
 if(n==='market_ai_claim'||n==='market_ai_due_claim')return Response.json(claim);
 if(n==='market_text_reply_context')return Response.json({products,context:null});
 if(n==='market_ai_complete'||n==='market_ai_due_complete'){saved.push({n,data:JSON.parse(opts.body)});return Response.json({saved:true,id:2});}
 if(n==='market_shared_text_save')return Response.json({saved:true});
 throw Error('Unexpected fixture endpoint '+n);
};
const app=createWorker(fetcher);
const env={AI_DEMO_ENABLED:'true',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:secret,GEMINI_API_KEY:key,GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',AGENT_LIMITER:{limit:async()=>({success:true})},AI:{run:async()=>{legacyCalls++;throw Error('must never call')}}};
const owner=()=>new Request(mainOrigin+'/api/agent/chat',{method:'POST',headers:{Origin:mainOrigin,Authorization:mainToken,'X-Market-Authorization':marketToken,'Content-Type':'application/json'},body:JSON.stringify({shopId:1,mode:'owner',message:'What is the price of Sample Notebook, 01711112222?'})});
const buyer=()=>new Request(mainOrigin+'/api/agent/customer',{method:'POST',headers:{Origin:marketOrigin,Authorization:marketToken,'Content-Type':'application/json'},body:JSON.stringify({threadId:thread,messageId:1})});
const reset=mode=>{scenario=mode;turn=0;calls=[];requests=[];saved=[];};
for(const patch of [{GEMINI_API_KEY:undefined},{GEMINI_TEXT_ENABLED:undefined},{GEMINI_TEXT_PROCESSING_APPROVED:undefined}]){
 reset('owner');
 assert.equal((await app.fetch(owner(),{...env,...patch})).status,503);
 assert.equal((await app.fetch(buyer(),{...env,...patch})).status,503);
 assert.deepEqual(await processDue({...env,...patch},fetcher),{saved:false});
 assert.deepEqual([requests.length,calls.length,saved.length,legacyCalls],[0,0,0,0]);
}
reset('owner');role='staff';assert.equal((await app.fetch(owner(),env)).status,403);assert.equal(calls.length,0);role='owner';
reset('owner');let r=await app.fetch(owner(),env);assert.equal(r.status,200);let b=await r.json();assert.equal(b.model,MODEL);assert.equal(b.model,'gemini-3.5-flash-lite');assert.equal(calls.length,2);assert.equal(saved.length,0);
reset('buyer');r=await app.fetch(buyer(),env);assert.equal(r.status,200);b=await r.json();assert(b.saved);assert.equal(saved[0].n,'market_ai_complete');assert.equal(calls.length,2);
reset('buyer');assert.deepEqual(await processDue(env,fetcher),{saved:true});assert.equal(calls.length,2);assert.equal(saved[0].n,'market_ai_due_complete');
for(const status of [429,403,500]){providerStatus=status;reset('owner');r=await app.fetch(owner(),env);assert.equal(r.status,status===429?429:503);assert.equal(calls.length,1);assert.equal(saved.length,0);
 reset('buyer');r=await app.fetch(buyer(),env);assert.equal(r.status,status===429?429:503);assert.equal(saved.length,0);assert.equal(calls.length,1);
 reset('buyer');assert.deepEqual(await processDue(env,fetcher),{saved:false});assert.equal(saved.length,0);assert.equal(calls.length,1);}
assert.equal(legacyCalls,0);
assert.equal((await qaWorker.fetch(owner(),env)).status,503);
assert.equal((await qaWorker.fetch(buyer(),env)).status,503);
console.log('PASS ordinary Gemini default transport: owner, customer immediate, scheduled; fixed HTTPS endpoint, thought signatures and tool replay, no private raw record fields or credentials; missing flags/key/role denied, 429/403/500 no fallback/write; private QA blocks real inference.');
