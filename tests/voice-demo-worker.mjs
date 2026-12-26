import assert from 'node:assert/strict';
import {createWorker} from '../worker/index.mjs';
import {VOICE_MODEL,VOICE_MS} from '../worker/voice-demo.mjs';
const origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev', url='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/voice-demo';
const token='Bearer synthetic.market.fixture.token', key='private-fixture-only', email='demo@example.invalid';
let confirmed=true,who=email,allow=true,providerStatus=200,fetches=[],weight=[];
const env={VOICE_DEMO_ENABLED:'true',GEMINI_API_KEY:key,CUSTOMER_AI_WRITE_SECRET:'a'.repeat(64),VOICE_DEMO_TEST_EMAIL:email,AGENT_LIMITER:{limit:async({key,delta})=>{assert.equal(key,'voice-demo:fixture-id');weight.push(delta??1);return {success:allow};}}};
const worker=createWorker(async(url,opts)=>{
 fetches.push(url);
 if(url.endsWith('/auth/v1/user')){assert(url.includes('frbikbjrecggtztnohrg'));assert.equal(opts.headers.Authorization,token);return Response.json({id:'fixture-id',email:who,email_confirmed_at:confirmed?'yes':null});}
 if(url.endsWith('/rest/v1/rpc/market_voice_call_issue')){
  assert(url.includes('frbikbjrecggtztnohrg'));assert.equal(opts.headers.Authorization,token);
  const p=JSON.parse(opts.body);assert.equal(p.p_secret,'a'.repeat(64));assert.match(p.p_call,/^[0-9a-f-]{36}$/);return Response.json({id:p.p_call});
 }
 assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/auth_tokens');
 assert.equal(opts.headers['x-goog-api-key'],key);assert.equal(opts.headers.Authorization,undefined);
 const body=JSON.parse(opts.body);
 assert.equal(body.uses,1);assert(Date.parse(body.expireTime)-Date.now()<=VOICE_MS);assert(Date.parse(body.newSessionExpireTime)-Date.now()<=30_000);
 assert.equal(body.bidiGenerateContentSetup.model,VOICE_MODEL);
 assert.deepEqual(body.bidiGenerateContentSetup.generationConfig.responseModalities,['AUDIO']);
 assert(!JSON.stringify(body).includes(email));assert(!JSON.stringify(body).includes(token));assert.equal(body.bidiGenerateContentSetup.tools.length,1);assert.deepEqual(body.bidiGenerateContentSetup.tools[0].functionDeclarations.map(x=>x.name),['end_demo_call']);assert.equal(body.bidiGenerateContentSetup.tools[0].functionDeclarations[0].behavior,'BLOCKING');assert(body.bidiGenerateContentSetup.systemInstruction.parts[0].text.includes('NOT an end request'));
 return Response.json(providerStatus===200?{name:'auth_tokens/synthetic-token-12345678'}:{error:'do-not-leak'},{status:providerStatus});
});
const req=(over={})=>worker.fetch(new Request(url,{method:over.method??'POST',headers:{Origin:over.origin??origin,Authorization:over.auth??token,'Content-Type':'application/json'},...(over.method!=='OPTIONS'?{body:JSON.stringify(over.body??{consent:'sample-audio-google-v1'})}:{})}),over.env??env);
assert.equal((await req({origin:'https://evil.invalid'})).status,403);
assert.equal((await req({method:'OPTIONS'})).status,204);
assert.equal((await req({env:{...env,VOICE_DEMO_ENABLED:'false'}})).status,503);
assert.equal((await req({body:{consent:'no'}})).status,400);
assert.equal((await req({body:{consent:'sample-audio-google-v1',prompt:'not allowed'}})).status,400);
assert.equal((await req({auth:'malformed'})).status,401);
assert.equal(fetches.length,0);
confirmed=false;assert.equal((await req()).status,403);confirmed=true;who='other@example.invalid';assert.equal((await req()).status,403);who=email;
allow=false;assert.equal((await req()).status,429);allow=true;
assert.equal(fetches.filter(x=>x.includes('googleapis')).length,0);
const ok=await req();assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'no-store');assert.equal(ok.headers.get('access-control-allow-origin'),origin);const result=await ok.json();
assert.equal(result.token,'auth_tokens/synthetic-token-12345678');assert.match(result.callId,/^[0-9a-f-]{36}$/);assert(!JSON.stringify(result).includes(key));assert(!JSON.stringify(result).includes(email));
const publicEnv={...env,VOICE_DEMO_ENABLED:'verified',VOICE_DEMO_TEST_EMAIL:undefined};
who='another-verified@example.invalid';confirmed=false;assert.equal((await req({env:publicEnv})).status,403);
confirmed=true;assert.equal((await req({env:publicEnv})).status,200);assert.equal(weight.at(-1),4);
allow=false;assert.equal((await req({env:publicEnv})).status,429);allow=true;
who=email;
providerStatus=429;assert.equal((await req()).status,429);
providerStatus=500;const failure=await req();assert.equal(failure.status,503);assert(!JSON.stringify(await failure.json()).includes('do-not-leak'));
assert(fetches.every(x=>x.endsWith('/auth/v1/user')||x.endsWith('/auth_tokens')||x.endsWith('/rest/v1/rpc/market_voice_call_issue')));
console.log('PASS private voice token: verified allowlist, exact CORS, consent, disabled default, rate limit, single-use 5-minute token, no customer snapshots, no secrets in response or provider error.');
