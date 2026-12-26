import {converse} from '../worker/brain.mjs';import assert from 'node:assert/strict';
const market={products:[{id:42,title:'Sample shirt',category:'clothes',variant_family:'Shirts',variant_size:'M',variant_color:'Red',active:true,stock:3,price:119}],orders:[{id:7,status:'confirmed',fulfillment_status:'delivered',fulfillment_version:1,paid:true,total:119,discount_amount:20,delivery_fee:120}]};
const main={products:[],orders:[]};
let n=0;
const r=await converse({mode:'owner',message:'এই নমুনা অর্ডারে মোট কত দিতে হবে?',market,main,provider:async p=>{
 if(n++===0)return {choices:[{message:{tool_calls:[{id:'one',function:{name:'list_orders',arguments:'{"source":"market","status":"all"}'}}]}}]};
 const facts=JSON.parse(p.messages.at(-1).content).orders[0];assert.equal(facts.item_subtotal_bdt,119);assert.equal(facts.coupon_discount_bdt,20);assert.equal(facts.net_merchandise_bdt,99);assert.equal(facts.delivery_fee_bdt,120);assert.equal(facts.total_due_bdt,219);assert(p.messages[0].content.includes('total_due_bdt'));
 return {choices:[{message:{content:'Demo total ৳219'}}]};
}});assert.equal(r.proposal,null);assert.equal(r.reply,'Demo total ৳219');
n=0;
await converse({mode:'owner',message:'বিক্রি?',market,main,provider:async p=>{
 if(n++===0)return {choices:[{message:{tool_calls:[{id:'two',function:{name:'business_summary',arguments:'{"source":"market"}'}}]}}]};
 assert.equal(JSON.parse(p.messages.at(-1).content).recorded_sales_bdt,99);return {choices:[{message:{content:'Demo net sales ৳99'}}]};
}});
n=0;
await converse({mode:'customer',message:'Red size M',market,main,provider:async p=>{
 assert.deepEqual(p.tools.map(x=>x.function.name),['search_products']);
 if(n++===0)return {choices:[{message:{tool_calls:[{id:'three',function:{name:'search_products',arguments:'{"query":"42"}'}}]}}]};
 const sku=JSON.parse(p.messages.at(-1).content).products[0];assert.equal(sku.variant_size,'M');assert.equal(sku.variant_color,'Red');assert.equal(sku.price_bdt,119);return {choices:[{message:{content:'Sample option, ৳119'}}]};
}});
console.log('PASS owner coupon subtotal/discount/shipping/due facts, net preview sales and read-only buyer variant lookup; mock provider only.');
