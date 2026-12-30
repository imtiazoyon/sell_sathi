import assert from 'node:assert/strict';
import {buildHomeSales,homeSalesChart,setHomeSalesDays} from '../web/modules/controller/home-sales-chart.js';
const now=new Date('2026-12-26T15:00:00Z');
const products=Array.from({length:8},(_,i)=>({id:i+1,active:true,title:'SKU '+(i+1)}));
const o=(id,sku,qty,{paid=true,status='confirmed',stage='delivered',at='2026-12-24T04:00:00Z'}={})=>({id,status,paid,fulfillment_version:1,fulfillment_status:stage,fulfillment_events:at?[{event:'cod_recorded_preview',at}]:[],total:qty*100,items:[{product_id:sku,title:'SKU '+sku,quantity:qty,price:100}]});
const orders=[o(1,1,10),o(2,2,7),o(3,3,1),o(4,4,2),o(5,5,30,{paid:false}),o(6,6,50,{stage:'returned'}),o(7,7,100,{at:'2026-10-02T00:00:00Z'}),o(8,8,12,{at:null})];
const a=buildHomeSales({products,orders},30,now);
assert.deepEqual(a.high.map(x=>x.id),[1,2]);assert.deepEqual(a.low.map(x=>x.id),[3,4]);assert.equal(a.unrecorded,4);assert.equal(a.max,10);assert.equal(a.analytics.undatedPaid,1);
assert.equal(new Set([...a.high,...a.low].map(x=>x.id)).size,4);
assert.equal(buildHomeSales({products,orders:[]},30,now).high.length,0);
assert(homeSalesChart().includes('data-home-sales-react'));
// The React populated and empty-state DOM and interactive period controls are checked in the browser fixture.
assert(setHomeSalesDays(7));assert(!setHomeSalesDays(4));
console.log('PASS Home sales: dated paid units only, no unpaid/returned/out-of-window; distinct highest/lowest; no-data state; 7/30/90');
// Controller uses the full ranking, not the Market top-eight seller slice.
const eleven=Array.from({length:11},(_,i)=>({id:i+1,active:true,stock:8,title:'SKU '+(i+1)}));
const ten=Array.from({length:10},(_,i)=>o(i+1,i+1,10-i));
const full=buildHomeSales({products:eleven,orders:ten},30,now);
assert.deepEqual(full.analytics.soldSkus.map(x=>x.id),[1,2,3,4,5,6,7,8,9,10]);
assert.deepEqual(full.analytics.top.map(x=>x.id),[1,2,3,4,5,6,7,8]);
assert.deepEqual(full.high.map(x=>x.id),[1,2,3,4,5]);
assert.deepEqual(full.low.map(x=>x.id),[10,9,8,7,6]);
assert.equal(full.unrecorded,1);
assert.equal(full.analytics.net,5500);assert.equal(full.max,10);
console.log('PASS Controller full ranked paid SKU list: highest/lowest, no-record SKU and seller-only top-eight slice.');
