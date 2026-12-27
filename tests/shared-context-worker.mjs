import assert from 'node:assert/strict';
import {createWorker,processDue} from '../worker/index.mjs';
const origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const base='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/';
const threadId=crypto.randomUUID(),routeId=crypto.randomUUID(),deviceId=crypto.randomUUID(),token='Bearer token.for.synthetic.buyer',secret='a'.repeat(64);
let calls=[],memoryWrites=0,mints=0,voiceClaim=true,saveReply=true;
const env={VOICE_DEMO_ENABLED:'verified',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_WRITE_SECRET:secret,AI_DEMO_ENABLED:'true',CUSTOMER_AI_ENABLED:'true',
 AGENT_LIMITER:{limit:async()=>({success:true})},AI:{run:async(_,p)=>{assert(JSON.stringify(p.messages[0]).includes('"product_ids":[42]'.replaceAll('"','\\"'))||p.messages[0].content.includes('"product_ids":[42]'));assert(!JSON.stringify(p).includes('NOT_ALLOWED_PRIVATE'));return {choices:[{message:{content:'দাম জানতে পণ্যের তথ্য দেখুন।'}}]};}}};
const worker=createWorker(async(url,o)=>{
 calls.push(url);
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'fixture-user',email:'tester@example.invalid',email_confirmed_at:'yes'});
 const b=o.body?JSON.parse(o.body):{};
 if(url.endsWith('/market_shared_voice_claim')){assert.equal(b.p_call,routeId);assert.equal(b.p_device,deviceId);assert.equal(b.p_secret,secret);return Response.json({claimed:voiceClaim,context:{product_ids:[42],topic:'price',raw:'NOT_ALLOWED_PRIVATE'}});}
 if(url.endsWith('/market_human_call_ai'))return Response.json({claimed:true});
 if(url.endsWith('/auth_tokens')){
  mints++;const setup=b.bidiGenerateContentSetup;
  if(setup.tools[0].functionDeclarations.length>1){assert(setup.systemInstruction.parts[0].text.includes('"product_ids":[42]'));assert(!JSON.stringify(setup).includes('NOT_ALLOWED_PRIVATE'));assert.deepEqual(setup.tools[0].functionDeclarations.map(x=>x.name),['end_demo_call','search_public_catalog','remember_public_context']);}
  return Response.json({name:'auth_tokens/test-shared-token-1234'});
 }
 if(url.endsWith('/market_voice_call_issue'))return Response.json({id:b.p_call});
 if(url.endsWith('/market_shared_voice_search')){assert.equal(b.p_query,'42');return Response.json([{id:42,name:'Synthetic product',price_bdt:120,stock:3,private:'NOT_ALLOWED_PRIVATE'}]);}
 if(url.endsWith('/market_shared_voice_remember')){assert.deepEqual(b.p_ids,[42]);assert.equal(b.p_topic,'price');return Response.json({saved:true});}
 if(url.endsWith('/market_ai_claim'))return Response.json({claimed:true,message:'দাম কত?',history:[]});
 if(url.endsWith('/market_ai_due_claim'))return Response.json({claimed:true,thread_id:threadId,message_id:10,message:'দাম কত?',history:[]});
 if(url.endsWith('/lab_public_catalog'))return Response.json([{id:42,title:'Synthetic product',price:120,stock:3,active:true}]);
 if(url.endsWith('/market_shared_text_read'))return Response.json({product_ids:[42],topic:'price',raw:'NOT_ALLOWED_PRIVATE'});
 if(url.endsWith('/market_ai_complete')||url.endsWith('/market_ai_due_complete'))return Response.json({saved:saveReply,id:12});
 if(url.endsWith('/market_shared_text_save')){memoryWrites++;assert.equal(b.p_reply,12);assert.equal(b.p_topic,'price');assert.deepEqual(b.p_ids,[]);assert.equal(b.p_secret,secret);return Response.json({saved:true});}
 if(url.endsWith('/controller_ai_usage_record'))return Response.json({ok:true});
 throw Error('Unexpected RPC '+url);
});
const req=(path,body,auth=token,ori=origin)=>worker.fetch(new Request(base+path,{method:'POST',headers:{Origin:ori,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
const consent='public-context-audio-google-v1';
assert.equal((await req('voice-demo',{consent})).status,400);
voiceClaim=false;assert.equal((await req('voice-demo',{consent,routeId,deviceId})).status,409);assert.equal(mints,0);
voiceClaim=true;assert.equal((await req('voice-demo',{consent,routeId,deviceId})).status,200);assert.equal(mints,1);
const search={routeId,deviceId,action:'search',query:'42'};
assert.equal((await req('voice-context',{...search,query:'OTP 123456'})).status,400);
assert.equal((await req('voice-context',{...search,query:'person@example.invalid'})).status,400);
assert.equal((await req('voice-context',search,token,'https://evil.invalid')).status,403);
const result=await (await req('voice-context',search)).json();assert.deepEqual(result.products,[{id:42,name:'Synthetic product',category:'',price_bdt:120,stock:3}]);
assert.equal((await req('voice-context',{routeId,deviceId,action:'remember',productIds:[42],topic:'PRIVATE'})).status,400);
assert.equal((await req('voice-context',{routeId,deviceId,action:'remember',productIds:[42],topic:'price'})).status,200);
assert.equal((await req('customer',{threadId,messageId:10})).status,200);assert.equal(memoryWrites,1);
saveReply=false;assert.equal((await req('customer',{threadId,messageId:10})).status,200);assert.equal(memoryWrites,1);
saveReply=true;await worker.scheduled({},env);assert.equal(memoryWrites,2);
assert(calls.every(u=>!u.includes('/account_snapshot')));
console.log('PASS actual Worker routes: consent-gated Gemini setup, structured tools, no private payload, same-thread text read/save after persisted reply, rejects unknown/personal inputs and no context snapshot.');
