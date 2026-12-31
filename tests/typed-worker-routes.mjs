import assert from 'node:assert/strict';
import {createWorker,processDue} from './gemini-brain-fixture.mjs';

// All network operations are intercepted: IDs, tokens, products, AI response
// and authorization claims are synthetic. No real service is contacted.
const origin='https://controller.fixture.invalid';
const marketOrigin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const bearer='Bearer market.fixture.token',mainBearer='Bearer main.fixture.token';
const secret='a'.repeat(64);
const id='00000000-0000-4000-8000-000000000001';
const routeId='00000000-0000-4000-8000-000000000002';
const deviceId='00000000-0000-4000-8000-000000000003';
const user={id,email:'sample@example.invalid',email_confirmed_at:'2026-12-26'};
const calls=[],keys=[];
let authUser=user,claim={claimed:true,message:'price?',history:[]},products=[{id:1,title:'Synthetic item',price:10,stock:4,active:true}],done={saved:true,id:9},responseError=null;
let inference=0,minted=0,assets=0;
const env={
 AI_DEMO_ENABLED:'true',GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:secret,
 NATIVE_PILOT_USER_IDS:id,VOICE_DEMO_ENABLED:'verified',GEMINI_API_KEY:'synthetic-key',
 AGENT_LIMITER:{limit:async({key})=>{keys.push(key);return {success:true}}},
 VOICE_CATALOG_LIMITER:{limit:async()=>({success:true})},
 TEST_PROVIDER:{run:async()=>{inference++;if(responseError)throw responseError;return {choices:[{message:{content:'Synthetic answer'}}]}}},
 ASSETS:{fetch:async()=>{assets++;return new Response('preview asset')}}
};
const fetcher=async(url,opts)=>{
 calls.push(url);
 if(url.includes('generativelanguage.googleapis.com')){
  assert(url.endsWith('/auth_tokens'));assert.equal(opts.headers['x-goog-api-key'],'synthetic-key');
  assert(!JSON.stringify(opts.body).includes(secret));minted++;
  return Response.json({name:'auth_tokens/synthetic-voice-123456'});
 }
 assert(url.includes('frbikbjrecggtztnohrg')||url.includes('gkugkjjgjamxqbfmbfzn'));
 const main=url.includes('gkugkjjgjamxqbfmbfzn');
 const endpoint=url.split('/').at(-1);
 const b=opts.body?JSON.parse(opts.body):null;
 if(opts.headers.Authorization)assert.equal(opts.headers.Authorization,main?mainBearer:bearer);
 if(endpoint==='user')return Response.json(authUser);
 if(endpoint==='ss_shops')return Response.json([{id:1,role:'owner'}]);
 if(endpoint==='account_snapshot')return Response.json({role:'admin',email:user.email,products,orders:[]});
 if(endpoint==='ss_dashboard')return Response.json({role:'owner',shop_id:1,products:[],orders:[]});
 if(endpoint==='account_coupons')return Response.json([]);
 if(endpoint==='market_human_call_ai'){assert.equal(b.p_id,routeId);assert.equal(b.p_device,deviceId);assert.equal(b.p_secret,secret);return Response.json({claimed:true});}
 if(endpoint==='market_voice_call_issue')return Response.json({id:b.p_call});
 if(endpoint==='market_voice_catalog_search'){assert.equal(b.p_call,routeId);return Response.json([{id:1,name:'Synthetic',price_bdt:10,stock:4}]);}
 if(endpoint==='market_ai_claim')return Response.json(claim);
 if(endpoint==='market_ai_due_claim')return Response.json({...claim,thread_id:id,message_id:1});
 if(endpoint==='market_text_reply_context')return Response.json({products,context:{product_ids:[],topic:null}});
 if(endpoint==='market_ai_complete'||endpoint==='market_ai_due_complete')return Response.json(done);
 throw Error('Unexpected synthetic endpoint '+endpoint);
};
const worker=createWorker(fetcher);
function request(path,body,extra={},mode='POST',e=env){
 return worker.fetch(new Request(origin+path,{method:mode,headers:{Authorization:bearer,...extra},...(mode==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}),e);
}
const api='/api/agent/';
assert.equal(await (await request('/',null,{},'GET')).text(),'preview asset');
assert.equal(assets,1);
for(const name of ['native-capabilities','voice-demo-native','voice-context-native','customer-native'])assert.equal((await request(api+name,{})).status,503);
assert.equal(calls.length,0);assert.equal(inference,0);assert.equal(minted,0);
const nativeEnv={...env,NATIVE_CUSTOMER_AI_ENABLED:'true',NATIVE_VOICE_ENABLED:'true'};
for(const field of ['Origin','Cookie','Sec-Fetch-Site','Sec-Fetch-Mode','Sec-Fetch-Dest','Sec-Fetch-User','X-Market-Authorization']){
 assert.equal((await request(api+'native-capabilities',{version:1},{[field]:origin},'POST',nativeEnv)).status,403);
}
assert.equal((await request(api+'native-capabilities',{version:1},{},'GET',nativeEnv)).status,405);
assert.equal((await request(api+'native-capabilities',{version:1,extra:true},{},'POST',nativeEnv)).status,400);
assert.equal((await request(api+'native-capabilities',JSON.stringify({version:1,pad:'x'.repeat(130)}),{},'POST',nativeEnv)).status,413);
assert.equal(calls.length,0);
let r=await request(api+'native-capabilities',{version:1},{},'POST',nativeEnv);
assert.equal(r.status,200);assert.deepEqual(await r.json(),{version:1,text:true,voice:true});assert.equal(r.headers.get('Access-Control-Allow-Origin'),null);
authUser={...user,id:deviceId};
assert.equal((await request(api+'native-capabilities',{version:1},{},'POST',nativeEnv)).status,403);
authUser={...user,email_confirmed_at:true};assert.equal((await request(api+'native-capabilities',{version:1},{},'POST',nativeEnv)).status,403);
authUser=user;
const voice={adult:true,consent:'sample-audio-google-v1',routeId,deviceId,catalogPolicy:'catalog-v2',idlePolicy:'silence-v1'};
assert.equal((await request(api+'voice-demo-native',{...voice,adult:false},{},'POST',nativeEnv)).status,400);
assert.equal(minted,0);
r=await request(api+'voice-demo-native',voice,{},'POST',nativeEnv);assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).callId,routeId);assert.equal(minted,1);
r=await request(api+'voice-context-native',{routeId,deviceId,action:'catalog',query:'notebook',mode:'search'},{},'POST',nativeEnv);
assert.equal(r.status,200);assert.equal(r.headers.get('Access-Control-Allow-Origin'),null);
const body={threadId:id,messageId:1};
claim={claimed:'false',message:'must not be used'};
r=await request(api+'customer-native',body,{},'POST',nativeEnv);assert.deepEqual(await r.json(),{saved:false,reason:'already-handled'});assert.equal(inference,0);
assert.deepEqual(await processDue(env,fetcher),{saved:false});assert.equal(inference,0);
claim={claimed:true,message:'price?',history:[]};products=[null];
r=await request(api+'customer',{...body},{Origin:marketOrigin});assert.equal(r.status,503);assert.equal(inference,0);
assert.deepEqual(await processDue(env,fetcher),{saved:false});assert.equal(inference,0);
const ownerRequest=()=>request(api+'chat',{mode:'owner',message:'Read stock',shopId:1},{Origin:origin,Authorization:mainBearer,'X-Market-Authorization':bearer});
assert.equal((await ownerRequest()).status,403);assert.equal(inference,0);
products=[{id:1,title:'Synthetic item',price:10,stock:4,active:true}];
done={saved:'false',id:9};r=await request(api+'customer',body,{Origin:marketOrigin});assert.equal(r.status,200);assert.equal((await r.json()).saved,false);assert.equal(inference,1);
assert.deepEqual(await processDue(env,fetcher),{saved:false});
done={saved:true,id:9};r=await request(api+'customer-native',body,{},'POST',nativeEnv);assert.equal(r.status,200);assert.equal((await r.json()).saved,true);
assert(keys.includes('native-customer:'+id));
r=await ownerRequest();assert.equal(r.status,200,await r.clone().text());
responseError=Object.assign(Error("provider private secret "+secret),{status:400});
r=await ownerRequest();assert.equal(r.status,503);assert(!(await r.text()).includes(secret));
responseError=null;
console.log('PASS typed Worker entry: native default-off, browser header denial, verified allowlist, consent, exact route, CORS, token separation, malformed claim/catalog/receipt fail closed, scheduled and owner paths.');
