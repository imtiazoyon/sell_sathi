import assert from 'node:assert/strict';
import {createWorker} from '../worker/index.mjs';
const base='https://controller.invalid',market='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const mainHost='gkugkjjgjamxqbfmbfzn',marketHost='frbikbjrecggtztnohrg';
const mt='Bearer main.fixture.token',bt='Bearer market.fixture.token';
let calls=[],quotaKeys=[],verify=true,shopRole='owner',sharedLimit=true,modelCalls=0;
const worker=createWorker(async(url,o)=>{
 calls.push(url);
 if(url.includes(mainHost)||url.includes(marketHost)){
  assert.equal(o.headers.Authorization,url.includes(mainHost)?mt:bt);
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'same-id',email:'other-tester@example.invalid',email_confirmed_at:verify?'2026-01-01':null});
  assert(url.includes(mainHost)&&url.endsWith('/ss_shops'));return Response.json([{id:1,role:shopRole}]);
 }
 assert(url.endsWith('gemini-3.5-flash-lite:generateContent'));const b=JSON.parse(o.body);modelCalls++;
 for(const privateString of ['other-tester@example.invalid','same-id',mt,bt,'shopId'])assert(!JSON.stringify(b).includes(privateString));
 const parts=b.contents.at(-1).parts[0].functionResponse?[{text:'নমুনা খাতার দাম ১২০ টাকা।'}]:[{functionCall:{name:'search_products',args:{query:'2147483640'}}}];
 return Response.json({candidates:[{finishReason:'STOP',content:{parts}}]});
});
const env={GEMINI_TEXT_PILOT_ENABLED:'verified',GEMINI_TEXT_PILOT_OWNER:'different@example.invalid',GEMINI_API_KEY:'mock-key',AGENT_LIMITER:{limit:async({key})=>{quotaKeys.push(key);return {success:!key.endsWith(':shared')||sharedLimit}}}};
const body={scenario:'product',consent:'adult-synthetic-google-v1'};
function request(isMarket,b={...body,...(isMarket?{}:{shopId:1})},h={},method='POST'){
 return worker.fetch(new Request(base+'/api/agent/gemini-text-pilot'+(isMarket?'-market':''),{method,headers:{Origin:isMarket?market:base,Authorization:isMarket?bt:mt,'Content-Type':'application/json',...h},...(method==='POST'?{body:JSON.stringify(b)}:{})}),env);
}
let r=await request(true,undefined,{},'OPTIONS');assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Allow-Origin'),market);
for(const isMarket of [false,true]){
 r=await request(isMarket);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).model,'gemini-3.5-flash-lite');
}
assert(quotaKeys.includes('gemini-text-pilot:main:same-id'));assert(quotaKeys.includes('gemini-text-pilot:market:same-id'));assert.equal(quotaKeys.filter(x=>x==='gemini-text-pilot:shared').length,2);
let before=modelCalls;
verify=false;assert.equal((await request(true)).status,403);assert.equal((await request(false)).status,403);verify=true;
shopRole='staff';assert.equal((await request(false)).status,403);shopRole='owner';
sharedLimit=false;assert.equal((await request(true)).status,429);sharedLimit=true;
assert.equal((await request(true,{...body,shopId:1})).status,400);
assert.equal((await request(true,{...body,customerText:'private data'})).status,400);
assert.equal((await request(true,{...body,consent:'no'})).status,400);
assert.equal((await request(true,undefined,{Origin:base})).status,403);
assert.equal((await request(false,undefined,{Origin:market})).status,403);
assert.equal((await request(true,undefined,{Authorization:''})).status,401);
env.GEMINI_TEXT_PILOT_ENABLED='true';assert.equal((await request(true)).status,503);assert.equal((await request(false)).status,403);
assert.equal(modelCalls,before);assert(!calls.some(x=>x.includes('market_chat')||x.includes('dashboard')||x.includes('account_snapshot')));
console.log('PASS verified Controller owners and Market adult-consented testers; shared limiter, per-project bearer, CORS, verified email, owner role, fixed scenarios; no real customer data or changes.');
