import assert from 'node:assert/strict';
import {converse} from '../worker/brain.mjs';
const products=[{id:1,title:'Fixture shirt',category:'Clothes',description:'Fixture description',price:600,stock:7,active:true,revision:2},{id:2,title:'Variant sibling',category:'Clothes',price:600,stock:5,active:true,revision:1,variant_family:'Shirt',variant_size:'XL',variant_color:'Red'}];
const coupon={code:'SAMPLE',kind:'percent',value:10,min_subtotal:500,max_discount:100,starts_on:'2026-01-01',ends_on:'2026-01-31',max_uses:20,per_buyer_limit:2,active:true,revision:4,uses:1};
const orders=['pending','confirmed','packed','shipped','delivered','return_requested','returned'].map((fulfillment_status,i)=>({id:i+1,status:fulfillment_status==='pending'?'pending':fulfillment_status==='returned'?'cancelled':'confirmed',paid:false,fulfillment_version:1,fulfillment_status,refund_status:fulfillment_status==='returned'?'pending_preview':'none',fulfillment_events:[{event:fulfillment_status,at:'2026-01-01T00:00:00+00:00'}],total:650,buyer_name:'Synthetic private name',delivery_address:{phone:'01700000000',street:'Synthetic private street'}}));
const market={products,orders,coupons:[coupon]},main={products:[],orders:[]};
const tool=(name,args,id='call')=>({id,type:'function',function:{name,arguments:JSON.stringify(args)}});
async function invoke(name,args,opts={}){
 let turn=0;
 const r=await converse({mode:opts.mode||'owner',message:opts.message||'নমুনা পরিবর্তনের প্রস্তাব দাও',market:opts.market||market,main,provider:async params=>{
  if(turn++===0){
   if(opts.mode==='customer')assert.deepEqual(params.tools.map(t=>t.function.name),['search_products']);
   return {choices:[{message:{tool_calls:[tool(name,args),...(opts.second?[tool(...opts.second,'second')]:[])]}}]};
  }
  if(opts.inspect)opts.inspect(params);
  assert(!JSON.stringify(params).includes('Synthetic private name'));assert(!JSON.stringify(params).includes('01700000000'));
  return {choices:[{message:{content:'Requires approval.'}}]};
 }});
 return r;
}
let r=await invoke('propose_market_product',{id:1,operation:'rename',text_value:'New title'});assert.equal(r.proposal.data.title,'New title');assert.equal(r.proposal.data.stock,7);assert.equal(r.proposal.data.revision,2);assert.match(r.reply,/অনুমোদন/);
r=await invoke('propose_market_product',{id:1,operation:'category',text_value:'New clothes'});assert.equal(r.proposal.data.category,'New clothes');assert.equal(r.proposal.data.title,'Fixture shirt');
r=await invoke('propose_market_product',{id:1,operation:'description',text_value:''});assert.equal(r.proposal.data.description,'');
r=await invoke('propose_market_variant',{id:1,operation:'set',family:'Shirt',size:'M'});assert.deepEqual(r.proposal.data,{id:1,revision:2,family:'Shirt',size:'M',color:null});
assert.equal((await invoke('propose_market_variant',{id:1,operation:'set',family:'Shirt',size:'XL',color:'Red'})).proposal,null);
assert.equal((await invoke('propose_market_variant',{id:1,operation:'set',family:'Shirt'})).proposal,null);
assert.equal((await invoke('propose_market_product',{id:1,operation:'rename',text_value:'x',value:3})).proposal,null);
assert.equal((await invoke('propose_market_product',{id:1,operation:'stock',value:7})).proposal,null);
r=await invoke('list_orders',{source:'market',order_id:4},{inspect:p=>{const result=JSON.parse(p.messages.at(-1).content);assert.equal(result.count,1);assert.equal(result.orders[0].id,4);assert.equal(result.orders[0].fulfillment_status,'shipped')}});assert.equal(r.proposal,null);
r=await invoke('list_orders',{source:'market',status:'refund_pending'},{inspect:p=>{const result=JSON.parse(p.messages.at(-1).content);assert.equal(result.count,1);assert.equal(result.orders[0].id,7)}});assert.equal(r.proposal,null);
r=await invoke('list_market_coupons',{code:'sample'},{inspect:p=>{const result=JSON.parse(p.messages.at(-1).content);assert.equal(result.count,1);assert.equal(result.coupons[0].revision,4);assert.equal(result.coupons[0].uses,1)}});assert.equal(r.proposal,null);
const create={code:'NEWDEMO',operation:'create',kind:'fixed',value:20,starts_on:'2026-01-01',ends_on:'2026-12-31',max_uses:5,per_buyer_limit:1};
r=await invoke('propose_market_coupon',create);assert.equal(r.proposal.action,'coupon_save');assert.equal(r.proposal.data.revision,0);assert.equal(r.proposal.data.max_discount,null);assert.equal(r.proposal.data.min_subtotal,0);assert.match(r.proposal.description,/NEWDEMO/);
r=await invoke('propose_market_coupon',{code:'sample',operation:'edit',value:25,clear_max_discount:true});assert.equal(r.proposal.data.revision,4);assert.equal(r.proposal.data.kind,'percent');assert.equal(r.proposal.data.value,25);assert.equal(r.proposal.data.max_discount,null);assert.equal(r.proposal.data.min_subtotal,500);
r=await invoke('propose_market_coupon',{code:'sample',operation:'disable'});assert.equal(r.proposal.data.active,false);assert.equal(r.proposal.data.value,10);
for(const args of [{...create,code:'SAMPLE'}, {...create,kind:'percent',value:101}, {...create,ends_on:'2026-02-30'}, {...create,per_buyer_limit:6}, {...create,starts_on:undefined}, {code:'sample',operation:'disable',value:99}, {code:'sample',operation:'edit',value:-1}, {code:'sample',operation:'edit',revision:99}, {code:'sample',operation:'edit',clear_max_discount:true,max_discount:50}])assert.equal((await invoke('propose_market_coupon',args)).proposal,null,JSON.stringify(args));
assert.equal((await invoke('propose_market_coupon',create,{market:{...market,coupons:null}})).proposal,null);
for(const [id,op] of [[1,'confirm'],[1,'cancel'],[2,'pack'],[3,'ship'],[4,'deliver'],[5,'pay'],[7,'refund_preview']]){
 r=await invoke('propose_market_order',{order_id:id,operation:op});assert.equal(r.proposal.action,op);assert.equal(r.proposal.old.fulfillment_status,orders[id-1].fulfillment_status);assert.deepEqual(r.proposal.old.fulfillment_events,orders[id-1].fulfillment_events);assert.match(r.proposal.description,/Sample order/);assert.match(r.proposal.description,/কোনো আসল/);
}
r=await invoke('propose_market_order',{order_id:6,operation:'receive_return',restock:false});assert.equal(r.proposal.data.restock,false);
for(const args of [{order_id:1,operation:'pack'},{order_id:1,operation:'pay'},{order_id:5,operation:'cancel'},{order_id:6,operation:'receive_return'},{order_id:4,operation:'deliver',restock:true},{order_id:7,operation:'refund_preview',restock:true}])assert.equal((await invoke('propose_market_order',args)).proposal,null);
r=await invoke('propose_market_product',{id:1,operation:'stock',value:9},{second:['propose_market_order',{order_id:1,operation:'confirm'}]});assert.equal(r.proposal.action,'product_edit');assert.equal(r.proposal.data.stock,9);
await assert.rejects(()=>invoke('propose_market_order',{order_id:1,operation:'confirm'},{mode:'customer'}),/Disallowed model tool request/);
await assert.rejects(()=>invoke('list_market_coupons',{}, {mode:'customer'}),/Disallowed model tool request/);
console.log('PASS Owner tools: exact SKU revision, rename/category/description/variant, coupon create/edit/disable/list validation, all sample delivery/return/refund transitions and explicit restock, one proposal only, customer denied, no writes/PII.');
