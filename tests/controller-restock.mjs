import assert from 'node:assert/strict';
import {buildRestock} from '../web/restock-analysis.js';
import {initialRestock,scopeRestock,filterRestock,restockClick,restockSearch} from '../web/modules/controller/typed/restock-react.js';
const now='2026-12-26T01:00:00Z';
const products=[
 {id:1,title:'<Dangerous SKU>',category:'sample',stock:3,active:true},
 {id:2,title:'No history',stock:2,active:true},
 {id:3,title:'Enough stock',stock:150,active:true},
 {id:4,title:'Unknown stock',stock:null,active:true},
 {id:5,title:'Hidden',stock:0,active:false},
 {id:6,title:'Deleted',stock:0,active:true,deleted_at:now},
 {id:7,title:'High pace',stock:9,active:true}
];
const mk=(id,pid,qty,at,extra={})=>({id,status:'confirmed',paid:true,fulfillment_version:1,fulfillment_status:'delivered',refund_status:'none',created_at:'2026-10-12T00:00:00Z',fulfillment_events:[{event:'cod_recorded_preview',at}],items:[{product_id:pid,quantity:qty}],...extra});
const orders=[
 mk(1,1,7,'2026-12-18T18:00:00Z'), // 19th in Dhaka, first complete day
 mk(2,1,4,'2026-12-23T12:00:00Z'),
 mk(3,1,2,'2026-12-25T17:59:00Z'), // 25th in Dhaka
 mk(4,1,8,'2026-12-25T18:00:00Z'), // today partial
 mk(5,1,5,'2026-12-18T17:59:00Z'), // prev window
 mk(6,1,99,'2026-12-25T19:00:00Z',{status:'cancelled',paid:false,fulfillment_status:'returned'}),
 mk(7,1,99,'2026-12-25T17:00:00Z',{refund_status:'pending_preview',fulfillment_status:'return_requested'}),
 mk(8,1,99,'2026-12-25T17:00:00Z',{paid:false,fulfillment_status:'delivered'}),
 mk(9,1,99,'2026-12-25T17:00:00Z',{fulfillment_status:'shipped'}),
 mk(10,1,2,'2026-12-25T17:00:00Z',{fulfillment_version:0,fulfillment_status:null,fulfillment_events:[]}),
 mk(11,1,6,'2026-12-25T17:00:00Z',{fulfillment_version:0,fulfillment_status:null,fulfillment_events:[]}),
 mk(12,1,7,'2026-12-26T12:00:00Z'), // future event, not counted
 mk(13,1,3,'2026-12-25T17:00:00Z',{fulfillment_events:[{event:'cod_recorded_preview',at:'2026-12-25T15:00:00Z'},{event:'cod_recorded_preview',at:'2026-12-25T17:00:00Z'}]}),
 mk(14,3,1,'2026-12-18T18:00:00Z'),mk(15,3,1,'2026-12-21T18:00:00Z'),mk(16,3,1,'2026-12-24T18:00:00Z'),
 mk(17,7,10,'2026-12-18T18:00:00Z'),mk(18,7,10,'2026-12-21T18:00:00Z'),mk(19,7,10,'2026-12-24T18:00:00Z'),
 mk(20,5,99,'2026-12-24T18:00:00Z'),mk(21,6,99,'2026-12-24T18:00:00Z'),mk(22,3,-1,'2026-12-24T18:00:00Z'),
 mk(23,7,99,'2026-12-25T18:00:00Z',{status:'pending',paid:true})
];
const audit=[{kind:'pay',created_at:'2026-12-24T11:00:00Z',result:{order_id:10}},{kind:'cancel',created_at:'2026-12-25T11:00:00Z',result:{order_id:11}}];
const a=buildRestock({products,orders,audit},7,now);
assert.equal(a.from,'2026-12-19');assert.equal(a.to,'2026-12-25');assert.equal(a.today,'2026-12-26');
assert.equal(a.previousFrom,'2026-12-12');assert.equal(a.previousTo,'2026-12-18');
assert.equal(a.totalUnits,48);assert.equal(a.todayUnits,8);assert.equal(a.previousUnits,5);
const p=id=>a.products.find(p=>p.id===id);
assert.equal(a.products.length,5);
assert.equal(p(1).units,15);assert.equal(p(1).previous,5);assert.equal(p(1).today,8);assert.equal(p(1).undated,16);
assert.equal(a.undatedOrders,3);assert.equal(a.invalidItems,1);assert.equal(a.excludedUnresolved,2);
assert.equal(p(1).code,'review');assert.equal(p(1).pace,null);assert.equal(p(2).code,'low');assert.equal(p(3).code,'monitor');assert.equal(p(4).code,'unknown');assert.equal(p(7).code,'review');
assert.equal(a.series.length,7);assert.equal(a.series[0].units,18);assert.equal(a.series.at(-1).units,13);
assert.equal(buildRestock({products,orders,audit},30,now).totalUnits,53);
assert.equal(buildRestock({},90,now).series.length,90);
assert.equal(buildRestock({products:[],orders:[]},7,now).products.length,0);
let ui=initialRestock('first');
ui=restockClick(ui,{restockFilter:'low'});
assert.deepEqual(filterRestock(a,ui).map(p=>p.id),[2]);
ui=restockSearch(ui,'Nothing');assert.equal(filterRestock(a,ui).length,0);
ui=scopeRestock(ui,'other');assert.equal(ui.query,'');assert.equal(ui.days,30);assert.equal(ui.selected,null);assert.equal(ui.limit,20);assert.equal(filterRestock(a,ui).length,5);
assert.equal(restockClick(ui,{restockProduct:'-1'}),null);
assert.equal(restockClick(ui,{restockDays:'15'}),null);
ui=restockClick(ui,{restockProduct:'7'});assert.equal(ui.selected,7);
ui=restockClick(ui,{restockMore:''});assert.equal(ui.limit,40);
ui=restockClick(ui,{restockDays:'90'});assert.equal(ui.limit,20);assert.equal(ui.days,90);
assert.equal(restockSearch(ui,'a'.repeat(200)).query.length,120);
assert.throws(()=>buildRestock({},7,'invalid'),/Invalid analysis date/);
console.log('PASS restock: Dhaka closed days & partial today, prior window, true payment dates, legacy audit only, unknown/future/ambiguous, refunds/returns/unpaid, SKU scope, invalid units, review-only signals, scoped filters. Actual React DOM covered in controller-restock-browser.');
