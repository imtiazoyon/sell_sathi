import assert from 'node:assert/strict';
import {mintVoiceDemo} from '../worker/voice-demo.mjs';
const routeId=crypto.randomUUID(),deviceId=crypto.randomUUID();
const env={VOICE_DEMO_ENABLED:'verified',GEMINI_API_KEY:'synthetic-local-key',AGENT_LIMITER:{limit:async()=>({success:true})}};
let minted=0,called=0,issued=0,settings;
const base={env,authorization:'Bearer fake_verified_customer_token',body:{consent:'sample-audio-google-v1',routeId,deviceId},
 verifyUser:async()=>({id:crypto.randomUUID(),email:'buyer@example.invalid',email_confirmed_at:'2026-12-26'}),
 issueCall:async id=>{assert.equal(id,routeId);issued++;return {id};},
 fetcher:async(url,options)=>{minted++;settings=JSON.parse(options.body).bidiGenerateContentSetup;return Response.json({name:'auth_tokens/synthetic-fixture-token-1234'});}};
const denied=await mintVoiceDemo({...base,claimRoute:async()=>({claimed:false})});assert.equal(denied.status,409);assert.equal(minted,0);
const accepted=await mintVoiceDemo({...base,claimRoute:async(id,device)=>{called++;assert.equal(id,routeId);assert.equal(device,deviceId);return {claimed:true,instructions:{language:'bn',tone:'friendly',detail:'brief',layout:'spacious',next_step:'suggest',unsafe:'private data'}};}});
assert.equal(accepted.status,200);assert.equal(accepted.body.callId,routeId);assert.equal(minted,1);assert.equal(called,1);assert.equal(issued,1);
const prompt=settings.systemInstruction.parts[0].text;assert(prompt.includes('Reply in Bangla'));assert(prompt.includes('friendly'));assert(prompt.includes('sample-only demo'));assert(!prompt.includes('private data'));
assert.equal((await mintVoiceDemo({...base,body:{consent:'sample-audio-google-v1',routeId}})).status,400);
console.log('PASS routed AI claim must succeed before token mint, only safe enum instructions, shared call ID, no customer data.');
import {expireHumanCalls} from '../worker/index.mjs';
let cleanups=0;
await expireHumanCalls({CUSTOMER_AI_WRITE_SECRET:'b'.repeat(64)},async(url,o)=>{assert(url.endsWith('/market_human_call_expire'));assert.equal(JSON.parse(o.body).p_secret,'b'.repeat(64));cleanups++;return Response.json({ok:true});});
await expireHumanCalls({},async()=>{throw Error('must not call');});assert.equal(cleanups,1);
console.log('PASS scheduled expiry is secret-guarded and independent of text AI queue.');
