import assert from 'node:assert/strict';
import {parseRows,prepareCoupon,validReceipt,sameDraft} from '../web/modules/controller/typed/admin-coupons-react.js';
const raw={code:'DEMO_1',kind:'fixed',value:50,min_subtotal:100,max_discount:null,starts_on:'2026-12-01',ends_on:'2027-01-01',max_uses:10,per_buyer_limit:2,active:true,revision:1,uses:2,created_at:'2026-12-01',private_field:'ignore'};
const [row]=parseRows([raw]);assert.equal(row.uses,2);assert(!Object.hasOwn(row,'private_field'));
assert.equal(parseRows([raw,raw]),null);assert.equal(parseRows([{...raw,revision:0}]),null);assert.equal(parseRows([{...raw,uses:-1}]),null);assert.equal(parseRows([{...raw,kind:'percent',value:101}]),null);assert.equal(parseRows([{...raw,starts_on:'2026-02-30'}]),null);assert.equal(parseRows([{...raw,ends_on:'2028-01-01'}]),null);assert.equal(parseRows([{...raw,per_buyer_limit:11}]),null);
function form(over={}){const f=new FormData();for(const [k,v] of Object.entries({...raw,...over}))if(!['uses','created_at','private_field'].includes(k)&&!(k==='active'&&!v))f.set(k,v??'');return f}
const p=prepareCoupon(form({value:60}),row,[row]);assert.equal(p.value,60);assert.equal(p.revision,1);assert(validReceipt({code:raw.code,revision:2},p));assert(!validReceipt({code:raw.code,revision:3},p));assert(!validReceipt({code:'OTHER',revision:2},p));
assert.throws(()=>prepareCoupon(form({revision:2}),row,[row]),/changed/);assert.throws(()=>prepareCoupon(form(),row,[{...row,revision:2}]),/changed/);assert.throws(()=>prepareCoupon(form({code:'OTHER'}),row,[row]),/changed/);
assert.throws(()=>prepareCoupon(form({revision:0}),null,[row]),/exists/);assert.throws(()=>prepareCoupon(form({revision:0,code:'OTHER',value:''}),null,[row]),/outside/);
assert.equal(prepareCoupon(form({code:' new-1 ',revision:0,active:false}),null,[row]).code,'NEW-1');
assert(sameDraft(row,{...row}));assert(!sameDraft(row,{...row,revision:2}));assert(!sameDraft(row,null));
console.log('PASS typed coupon schema, exact draft and receipt, cap/date/use limits, duplicate and stale revision, privacy-minimal list');
