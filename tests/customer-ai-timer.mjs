import assert from 'node:assert/strict';
import {createWorker,processDue} from './gemini-brain-fixture.mjs';
const calls=[],secret='a'.repeat(64),thread='00000000-0000-4000-8000-000000000001';
let ready=false,complete=true;
const fetcher=async(url,opts)=>{
 assert(!opts.headers.Authorization);assert(url.includes('frbikbjrecggtztnohrg'));const name=url.split('/').at(-1),data=JSON.parse(opts.body);calls.push(name);
 if(name==='market_ai_due_claim'){assert.equal(data.p_secret,secret);return Response.json(ready?{claimed:true,thread_id:thread,message_id:9,message:'দাম কত?',history:[]}:{claimed:false})}
 if(name==='market_text_reply_context'){assert.equal(data.p_thread,thread);return Response.json({products:[{id:1,title:'Synthetic item',price:10,stock:3,active:true}],context:{product_ids:[1],topic:'price'}});}
 if(name==='market_ai_due_complete'){assert.equal(data.p_secret,secret);assert.equal(data.p_thread,thread);assert.equal(data.p_message,9);assert.equal(data.p_reply,'১০ টাকা।');return Response.json({saved:complete})}
 throw Error('Unexpected RPC');
};
let inference=0;
const env={AI_DEMO_ENABLED:'true',GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:secret,TEST_PROVIDER:{run:async(_,p)=>{inference++;assert(!JSON.stringify(p).includes(secret));assert.deepEqual(p.tools.map(t=>t.function.name),['search_products']);return {choices:[{message:{content:'১০ টাকা।'}}]}}}};
assert.deepEqual(await processDue({...env,CUSTOMER_AI_WRITE_SECRET:''},fetcher),{saved:false});assert.deepEqual(calls,[]);
assert.deepEqual(await processDue(env,fetcher),{saved:false});assert.deepEqual(calls,['market_ai_due_claim']);assert.equal(inference,0);
ready=true;calls.length=0;assert.deepEqual(await processDue(env,fetcher),{saved:true});assert.deepEqual(calls,['market_ai_due_claim','market_text_reply_context','market_ai_due_complete']);assert.equal(inference,1);
complete=false;assert.deepEqual(await processDue(env,fetcher),{saved:false});
await createWorker(fetcher).scheduled({},env);
console.log('PASS: scheduled worker processes only a matured job, no customer token or private snapshots, no secret in model, no action tool, human suppression respected');
