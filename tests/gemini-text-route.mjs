import assert from 'node:assert/strict';
import {createWorker} from '../worker/index.mjs';
import {BrainAgent} from '../web/modules/features/ai/brain-agent.js';
const origin='https://fixture.invalid';
const bearer='Bearer fixture.owner.token';
const owner='fixture@example.invalid';
const key='synthetic-not-real';
let calls=[],ownerOK=true,permission=true,limitOK=true,providerStatus=200;
let currentScenario='product',counter=0;
const fake=async(url,opts)=>{
 calls.push({url,opts:structuredClone({headers:opts.headers,body:opts.body})});
 if(url.endsWith('/auth/v1/user')){
  assert.equal(opts.headers.Authorization,bearer);
  return Response.json({id:'fixture-owner',email:ownerOK?owner:'wrong@example.invalid',email_confirmed_at:'2026-01-01'});
 }
 if(url.endsWith('/ss_shops'))return Response.json([{id:1,role:permission?'owner':'staff'}]);
 assert(url.endsWith('gemini-3.5-flash-lite:generateContent'));
 const body=JSON.parse(opts.body);
 assert(!JSON.stringify(body).includes(owner)&&!JSON.stringify(body).includes(bearer)&&!JSON.stringify(body).includes(key));
 assert.equal(opts.headers['x-goog-api-key'],key);assert.equal(opts.headers.Authorization,undefined);
 assert.equal(body.tools[0].functionDeclarations.length,1);
 if(providerStatus!==200)return new Response('',{status:providerStatus});
 const parts=counter++%2===0?[{functionCall:{name:'search_products',args:{query:currentScenario==='suggestion'?'stationery':'2147483640'}}}]:[{text:'নমুনা খাতার দাম ১২০ টাকা। [product:2147483640]'}];
 return Response.json({candidates:[{finishReason:'STOP',content:{parts}}]});
};
const app=createWorker(fake);
let env={GEMINI_TEXT_PILOT_OWNER:owner,GEMINI_API_KEY:key,GEMINI_TEXT_PILOT_ENABLED:'true',AGENT_LIMITER:{limit:async()=>({success:limitOK})}};
const body={shopId:1,consent:'adult-synthetic-google-v1',scenario:'product'};
const make=(b=body,headers={})=>new Request(origin+'/api/agent/gemini-text-pilot',{method:'POST',headers:{Origin:origin,Authorization:bearer,'Content-Type':'application/json',...headers},body:JSON.stringify(b)});
async function status(b=body,h={}){const r=await app.fetch(make(b,h),env);return [r.status,await r.json()]}
delete env.GEMINI_TEXT_PILOT_ENABLED;assert.equal((await status())[0],503);assert.equal(calls.length,0);env.GEMINI_TEXT_PILOT_ENABLED='true';
assert.equal((await status(body,{Origin:'https://other.invalid'}))[0],403);
assert.equal((await status({...body,message:'secret customer data'}))[0],400);
assert.equal((await status({...body,scenario:'hello'}))[0],400);
assert.equal((await status({...body,consent:'no'}))[0],400);
assert.equal((await status(body,{Authorization:''}))[0],401);
ownerOK=false;assert.equal((await status())[0],403);ownerOK=true;permission=false;assert.equal((await status())[0],403);permission=true;limitOK=false;assert.equal((await status())[0],429);limitOK=true;
for(const scenario of ['product','suggestion','followup']){
 currentScenario=scenario;counter=0;
 const [code,j]=await status({...body,scenario});assert.equal(code,200,JSON.stringify(j));assert.equal(j.model,'gemini-3.5-flash-lite');assert.equal(j.voiceModel,'gemini-live-1');assert.equal(j.calls,2);assert(j.synthetic);assert(!j.reply.includes('https://'));
}
providerStatus=429;assert.equal((await status())[0],429);providerStatus=403;assert.equal((await status())[0],503);providerStatus=200;
assert(calls.every(c=>c.url.endsWith('/auth/v1/user')||c.url.endsWith('/ss_shops')||c.url.endsWith(':generateContent')));
const oldFetch=globalThis.fetch;
try{
 BrainAgent.configure(1);
 assert(BrainAgent.view(true).includes('Gemini Text'));
 let sent=[];
 globalThis.fetch=async(url,req)=>{sent.push({url,req});return Response.json({model:'gemini-3.5-flash-lite',synthetic:true,reply:'<img src=x>',elapsedMs:100,calls:2})};
 await BrainAgent.testGemini('product',false,async()=>{throw Error('must not reach')});assert.equal(sent.length,0);
 await BrainAgent.testGemini('product',true,async()=>({mainToken:'fixture.owner.token',marketToken:'never-send',shop:1}));
 assert.equal(sent.length,1);assert(!JSON.stringify(sent).includes('never-send'));assert(BrainAgent.view(true).includes('&lt;img src=x&gt;'));assert(!BrainAgent.view(true).includes('<img src=x>'));
 BrainAgent.reset();assert(!BrainAgent.view(true).includes('&lt;img src=x&gt;'));
}finally{globalThis.fetch=oldFetch}
console.log('PASS Gemini fixture route: default-off, same-origin, preset-only, verified allowlisted owner, owner role, quota, no real DB snapshot, masked synthetic links, UI consent, escaped result, session clear.');
