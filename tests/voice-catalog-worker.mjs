import assert from 'node:assert/strict';
import {createWorker} from '../worker/index.mjs';
const routeId=crypto.randomUUID(),deviceId=crypto.randomUUID(),auth='Bearer verified.synthetic.buyer',secret='a'.repeat(64);
const origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
let calls=[],setup,allow=true,claimed=true;
const env={VOICE_DEMO_ENABLED:'verified',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_WRITE_SECRET:secret,AGENT_LIMITER:{limit:async()=>({success:true})},VOICE_CATALOG_LIMITER:{limit:async({key})=>{assert.equal(key,'voice-catalog:buyer');return {success:allow}}}};
const worker=createWorker(async(url,opts)=>{
 calls.push(url);const b=opts.body?JSON.parse(opts.body):{};
 if(url.endsWith('/auth/v1/user'))return Response.json({id:'buyer',email:'fixture@example.invalid',email_confirmed_at:'yes'});
 if(url.endsWith('/market_human_call_ai'))return Response.json({claimed,instructions:{language:'bn'}});
 if(url.endsWith('/market_shared_voice_claim'))return Response.json({claimed,context:{product_ids:[42],topic:'price',raw:'PRIVATE'}});
 if(url.endsWith('/auth_tokens')){setup=b.bidiGenerateContentSetup;return Response.json({name:'auth_tokens/fixture-demo-token1234'});}
 if(url.endsWith('/market_voice_call_issue'))return Response.json({id:b.p_call});
 if(url.endsWith('/market_voice_catalog_search')){assert.equal(b.p_secret,secret);assert.equal(b.p_call,routeId);assert.equal(b.p_device,deviceId);assert.equal(b.p_query,'পানি');assert.equal(b.p_mode,'suggest');assert.equal(b.p_max_price,200);return Response.json([{id:42,name:'Water',category:'drinks',price_bdt:100,stock:3,description:'500 ml',variant_size:'500 ml',variant_color:'',image:'PRIVATE',workspace:'PRIVATE'},{id:43,price_bdt:100,stock:1}]);}
 throw Error('unexpected '+url);
});
const req=(path,body,ori=origin)=>worker.fetch(new Request('https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/'+path,{method:'POST',headers:{Origin:ori,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)}),env);
const body={consent:'sample-audio-google-v1',routeId,deviceId,idlePolicy:'silence-v1',catalogPolicy:'catalog-v2'};
assert.equal((await req('voice-demo',body)).status,200);
assert.deepEqual(setup.tools[0].functionDeclarations.map(x=>x.name),['end_demo_call','find_market_products','wait_demo_call']);
assert(!setup.systemInstruction.parts[0].text.includes('DEMO-101'));assert(setup.systemInstruction.parts[0].text.includes('maximum budget'));assert(setup.systemInstruction.parts[0].text.includes('No cross-call memory'));
assert.equal((await req('voice-demo',{...body,consent:'public-context-audio-google-v1'})).status,200);
assert(setup.tools[0].functionDeclarations.some(x=>x.name==='remember_public_context'));assert(!JSON.stringify(setup).includes('PRIVATE'));
assert.equal((await req('voice-demo',{...body,routeId:undefined})).status,400);
claimed=false;assert.equal((await req('voice-demo',body)).status,409);
const search={routeId,deviceId,action:'catalog',mode:'suggest',query:'পানি',maxPrice:200};
const r=await req('voice-context',search);assert.equal(r.status,200);
assert.deepEqual((await r.json()).products,[{id:42,name:'Water',category:'drinks',price_bdt:100,stock:3,description:'500 ml',variant_size:'500 ml',variant_color:''}]);
for(const patch of [{query:'OTP 123456'},{query:'person@example.invalid'},{query:'০১৭১২৩৪৫৬৭৮'},{maxPrice:-1},{maxPrice:'200'},{mode:'order'},{unexpected:true}])assert.equal((await req('voice-context',{...search,...patch})).status,400);
assert.equal((await req('voice-context',search,'https://evil.invalid')).status,403);
allow=false;assert.equal((await req('voice-context',search)).status,429);assert.equal(calls.filter(x=>x.endsWith('/market_voice_catalog_search')).length,1);
console.log('PASS routed AI catalog without memory, shared optional memory, prompt policy, exact consent, budget and query guard, separate lookup limiter and public facts only.');
