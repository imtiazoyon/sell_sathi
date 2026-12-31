import assert from 'node:assert/strict';
import {createWorker,processDue} from './gemini-brain-fixture.mjs';
import {MODEL} from '../worker/brain.mjs';
const secret='a'.repeat(64),owner='owner@example.invalid',mainToken='Bearer main.fixture.token',marketToken='Bearer market.fixture.token';
const origin='https://controller.fixture.invalid',customerOrigin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const thread='00000000-0000-4000-8000-000000000042';
const products=[{id:1,title:'Synthetic item',price:10,stock:4,active:true,revision:1}];
let logged=[],outputs=[],blocked=false,ownerRole='owner',claimed=true,saved=true,writeMode='success',apiCalls=0;
const fetcher=async(url,opts)=>{
 const ep=url.split('/').at(-1),auth=opts.headers.Authorization,body=opts.body?JSON.parse(opts.body):null;
 if(ep==='controller_ai_usage_record'){
  assert.equal(auth,undefined);assert(url.includes('frbikbjrecggtztnohrg'));assert.equal(body.p_secret,secret);
  assert.deepEqual(Object.keys(body).sort(),['p_secret','p_mode','p_outcome','p_calls','p_returned','p_elapsed_ms','p_proposal','p_draft'].sort());
  logged.push({...body,p_secret:'redacted'});
  if(writeMode==='fail')throw Error('Synthetic telemetry unavailable');
  if(writeMode==='slow')return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('aborted'))));
  return Response.json(true);
 }
 if(url.includes('gkugkjjgjamxqbfmbfzn')){
  assert.equal(auth,mainToken);
  if(ep==='user')return Response.json({id:'u',email:owner,email_confirmed_at:'ok'});
  if(ep==='ss_shops')return Response.json([{id:1,role:ownerRole}]);
  if(ep==='ss_dashboard')return Response.json({shop_id:1,role:'owner',products,orders:[]});
 }
 if(ep==='account_snapshot')return Response.json({role:'admin',email:owner,products,orders:[]});
 if(ep==='account_coupons')return Response.json([]);
 if(['market_ai_claim','market_ai_due_claim'].includes(ep))return Response.json({claimed,thread_id:thread,message_id:9,message:'দাম কত?',history:[]});
 if(ep==='market_text_reply_context')return Response.json({products,context:null});
 if(ep==='market_ai_complete'||ep==='market_ai_due_complete')return Response.json({saved,id:42});
 throw Error('Unexpected route');
};
const env={AI_DEMO_ENABLED:'true',GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_ENABLED:'true',AI_USAGE_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:secret,AGENT_LIMITER:{limit:async()=>({success:!blocked})},TEST_PROVIDER:{run:async(model,params)=>{apiCalls++;assert.equal(model,MODEL);assert(!JSON.stringify(params).includes(secret));const next=outputs.shift();if(next instanceof Error)throw next;return next}}};
const worker=createWorker(fetcher),answer=content=>({choices:[{message:{content}}]});
const tool=(name,args)=>({choices:[{message:{tool_calls:[{id:'id',function:{name,arguments:JSON.stringify(args)}}]}}]});
async function ownerAsk(ctx){return worker.fetch(new Request(origin+'/api/agent/chat',{method:'POST',headers:{Origin:origin,Authorization:mainToken,'X-Market-Authorization':marketToken},body:JSON.stringify({shopId:'1',mode:'owner',message:'One private test'})}),env,ctx);}
async function customerAsk(){return worker.fetch(new Request(origin+'/api/agent/customer',{method:'POST',headers:{Origin:customerOrigin,Authorization:marketToken},body:JSON.stringify({threadId:thread,messageId:9})}),env);}
outputs=[tool('search_products',{source:'market',query:'Synthetic'}),answer('Found')];assert.equal((await ownerAsk()).status,200);assert.equal(logged[0].p_mode,'owner');assert.equal(logged[0].p_outcome,'succeeded');assert.equal(logged[0].p_calls,2);assert.equal(logged[0].p_returned,2);
outputs=[tool('search_products',{source:'market',query:'Synthetic'}),new Error('Private provider failure text')];assert.equal((await ownerAsk()).status,503);assert.equal(logged[1].p_calls,2);assert.equal(logged[1].p_returned,1);assert.equal(logged[1].p_outcome,'failed');
const last=logged.length;ownerRole='staff';assert.equal((await ownerAsk()).status,403);ownerRole='owner';blocked=true;assert.equal((await ownerAsk()).status,429);blocked=false;assert.equal(logged.length,last);
claimed=false;assert.equal((await customerAsk()).status,200);assert.deepEqual(await processDue(env,fetcher),{saved:false});assert.equal(logged.length,last);claimed=true;
outputs=[answer('দাম ১০ টাকা')];saved=false;assert.equal((await customerAsk()).status,200);assert.equal(logged.at(-1).p_mode,'customer_immediate');assert.equal(logged.at(-1).p_outcome,'not_saved');assert.equal(logged.at(-1).p_calls,1);
outputs=[answer('দাম ১০ টাকা')];saved=true;assert.deepEqual(await processDue(env,fetcher),{saved:true});assert.equal(logged.at(-1).p_mode,'customer_scheduled');assert.equal(logged.at(-1).p_outcome,'succeeded');
writeMode='fail';outputs=[answer('OK')];assert.equal((await ownerAsk()).status,200);
writeMode='slow';outputs=[answer('OK')];const t=Date.now();assert.equal((await ownerAsk()).status,200);assert(Date.now()-t<3500);
writeMode='success';outputs=[answer('OK')];let pending;assert.equal((await ownerAsk({waitUntil(p){pending=p}})).status,200);await pending;
assert.equal(logged.reduce((a,b)=>a+b.p_calls,0),apiCalls);
assert(!JSON.stringify(logged).includes('One private test'));assert(!JSON.stringify(logged).includes(owner));assert(!JSON.stringify(logged).includes('Private provider failure'));
env.AI_USAGE_ENABLED='false';outputs=[answer('OK')];const n=logged.length;assert.equal((await ownerAsk()).status,200);assert.equal(logged.length,n);
console.log('PASS AI usage Worker: scoped admissions only; multiple provider calls and response failures, customer not-saved and scheduler, rejection/unclaimed exclusion, separate secret-only RPC, bounded best-effort timeout and background write, no PII/prompt/error detail or changed reply.');
