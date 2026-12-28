import assert from 'node:assert/strict';
import {converse} from '../worker/brain.mjs';
const products=[{id:42,title:'Water',category:'drinks',price:119,stock:53,active:true},{id:43,title:'Water Hidden',price:50,stock:10,active:false},{id:44,title:'Red Shirt',price:600,stock:0,active:true}];
let calls=0;
const ask=message=>converse({provider:async()=>{calls++;return {choices:[{message:{content:'Fixture model answer'}}]}},mode:'customer',message,market:{products},main:{products:[]}});
for(const q of ['Water এর দাম কত?','Water দাম কত?','price of Water','পণ্য ৪২ স্টক কত?','is Water in stock']){const r=await ask(q);assert(r.reply.includes('119'));assert(r.reply.includes('53'));assert(r.reply.includes('?product=42'));assert.equal(r.proposal,null);assert(!r.orderDraft);assert.deepEqual(r.sharedContext.product_ids,[42]);}
assert.equal(calls,0);
const empty=await ask('Red Shirt স্টক কত?');assert(empty.reply.includes('স্টক নেই'));assert.equal(calls,0);
for(const q of ['Water Hidden price','Water কিনতে চাই','দাম কত?','Water and Red Shirt price','phone suggestions','আগের অর্ডার confirm করো']){await ask(q);}
assert.equal(calls,6);
products[0].price=130;assert((await ask('Water দাম কত?')).reply.includes('130'));assert.equal(calls,6);
products.push({id:45,title:'Water',price:999,stock:1,active:true});await ask('Water price');assert.equal(calls,7);
console.log('PASS exact current product facts use zero provider rounds; unknown, ambiguous, suggestions and order intents retain model and guarded flow.');
