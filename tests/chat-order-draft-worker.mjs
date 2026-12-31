import assert from 'node:assert/strict';
import {converse} from '../worker/brain.mjs';
import {createWorker,processDue} from './gemini-brain-fixture.mjs';
const base='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const products=[{id:42,title:'Water',active:true,price:119,stock:5,category:'drink'},{id:43,title:'Red shirt M',active:true,price:350,stock:3,category:'shirt',variant_family:'Shirts',variant_size:'M',variant_color:'Red'},{id:99,title:'Hidden',active:false,price:100,stock:8}];
const final=content=>({choices:[{message:{content}}]});
const tools=ids=>({choices:[{message:{tool_calls:ids.map((id,i)=>({id:'search'+i,function:{name:'search_products',arguments:JSON.stringify({query:String(id)})}}))}}]});
const provider=(ids,reply)=>{let n=0;return async()=>n++===0?tools(ids):final(reply)};
const invoke=(message,ids,reply,history=[])=>converse({provider:provider(ids,reply),mode:'customer',message,history,market:{products},main:{products:[]}});
let d=await invoke('আমি দুইটি Water কিনতে চাই',[42],'[order:42:2] order confirmed https://evil.invalid');assert.equal(d.orderDraft[0].quantity,2);assert.equal(d.orderDraft[0].price,119);assert(d.reply.includes('৳238'));assert(d.reply.includes('এখনো অর্ডার তৈরি হয়নি'));assert(!d.reply.includes('evil.invalid'));assert.equal(d.proposal,null);
let r=await invoke('Buy 2 Water and 1 Red shirt M',[42,43],'[order:42:4][order:43:3]');assert.equal(r.orderDraft.length,2);assert.equal(r.orderDraft[1].variant_size,'M');assert(r.reply.includes('৳588'));
r=await invoke('আমি ২টা Water order করব',[42],'[product:42]');assert.equal(r.orderDraft[0].quantity,2);
r=await invoke('Water দুইটা দাও',[42],'[product:42]');assert.equal(r.orderDraft[0].quantity,2);
r=await invoke('Water ২টা order করব',[42],'[order:42:4]');assert.equal(r.orderDraft[0].quantity,2);
for(const [question,ids,reply] of [
 ['Buy 2 Water',[42],'[order:99:1]'],['Buy 6 Water',[42],'[order:42:6]'],['Buy 2 Water',[42],'[order:42:2][order:42:1]'],['Buy 2 Water',[42],'[order:42:0]'],['Water price?',[42],'[order:42:1]'],['Water link দাও',[42],'[order:42:1]'],['আমার পেন্ডিং অর্ডারটা কনফার্ম করো',[42],'[order:42:1]'],['আমার এই order-টা confirm করো',[42],'[order:42:1]'],['confirm order #42',[42],'[order:42:1]']
]){r=await invoke(question,ids,reply);assert.equal(r.orderDraft,undefined,question);assert(!r.reply.includes('[order:'));}
r=await invoke('Water 2 অর্ডার দিতে চাই',[42],'[order:42:4]');assert.equal(r.orderDraft[0].quantity,2);
r=await invoke('Water কিনতে চাই',[42],'[order:42:4]');assert.equal(r.orderDraft,undefined);assert(r.reply.includes('কতটি'));
r=await invoke('Water 2 অথবা 3টা কিনতে চাই',[42],'[order:42:4]');assert.equal(r.orderDraft,undefined);
for(const q of ['Water 0টা কিনতে চাই','Water -2টা কিনতে চাই','Water 2.5টা কিনতে চাই','Water 100টা কিনতে চাই','Product 42 কিনতে চাই']){r=await invoke(q,[42],'[order:42:4]');assert.equal(r.orderDraft,undefined,q);}

r=await invoke('Buy water and red shirt',[42,43],'[order:42:2][order:43:1]');assert.equal(r.orderDraft,undefined);
r=await invoke('Buy 2 Water and Red shirt M',[42],'[order:42:2]');assert.equal(r.orderDraft,undefined);
r=await invoke('Buy 2 Water and Red shirt M',[42,43],'[order:42:2][order:43:1]');assert.equal(r.orderDraft,undefined);
r=await invoke('Buy 2 Water and 1 Red shirt M',[42,43],'[order:43:2][order:42:1]');assert.equal(r.orderDraft.find(x=>x.id===42).quantity,2);assert.equal(r.orderDraft.find(x=>x.id===43).quantity,1);
r=await invoke('2',[42],'[order:42:4]',[{role:'user',text:'Water কিনতে চাই'},{role:'assistant',text:'কতটি Water চাও?'}]);assert.equal(r.orderDraft[0].quantity,2);
r=await invoke('আমার পেন্ডিং অর্ডারটা কনফার্ম করো',[42],'[product:42]');assert(r.reply.includes('My orders'));assert(!r.reply.includes('?product='));
r=await invoke('২টা',[42],'[order:42:2]',[{role:'user',text:'Water কিনতে চাই'},{role:'assistant',text:'কতটি Water চাও?'}]);assert.equal(r.orderDraft[0].quantity,2);
r=await invoke('হ্যাঁ',[42],'[order:42:2]',[{role:'assistant',text:d.reply}]);assert.equal(r.orderDraft,undefined);assert(r.reply.includes('Review order'));assert.equal(r.tools.length,0);
const env={AI_DEMO_ENABLED:'true',GEMINI_TEXT_ENABLED:'true',GEMINI_TEXT_PROCESSING_APPROVED:'true',GEMINI_API_KEY:'fixture-only',CUSTOMER_AI_ENABLED:'true',CUSTOMER_AI_WRITE_SECRET:'a'.repeat(64),AGENT_LIMITER:{limit:async()=>({success:true})},TEST_PROVIDER:{run:provider([42],'[order:42:2]')}};
const thread='00000000-0000-4000-8000-000000000042';let saved=[];
const fetcher=async(path,opts)=>{const name=path.split('/').at(-1),body=JSON.parse(opts.body);if(name==='market_ai_claim'||name==='market_ai_due_claim')return Response.json({claimed:true,message:name==='market_ai_claim'?'Buy 2 Water':'Buy 1 Red shirt M',history:[],thread_id:thread,message_id:1});if(name==='market_text_reply_context')return Response.json({products,context:null});if(name==='market_ai_complete_order'||name==='market_ai_due_complete_order'){saved.push({name,body});return Response.json({saved:true,id:2,draft:true})}throw Error('unexpected RPC '+name)};
const req=new Request('https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/customer',{method:'POST',headers:{Origin:base,Authorization:'Bearer synthetic-token-123','Content-Type':'application/json'},body:JSON.stringify({threadId:thread,messageId:1})});
const res=await createWorker(fetcher).fetch(req,env);assert.equal(res.status,200);assert((await res.json()).saved);assert.equal(saved[0].name,'market_ai_complete_order');assert.equal(saved[0].body.p_items[0].quantity,2);
env.TEST_PROVIDER.run=provider([43],'[order:43:1]');assert((await processDue(env,fetcher)).saved);assert.equal(saved[1].name,'market_ai_due_complete_order');assert.equal(saved[1].body.p_items[0].variant_size,'M');assert.equal(saved.length,2);
console.log('PASS AI draft worker: exact active SKU/price/quantity/variant, multi-item, Bangla quantity, context, existing order precedence, forged marker guarded, confirmation reminder, immediate and scheduled completion only.');
