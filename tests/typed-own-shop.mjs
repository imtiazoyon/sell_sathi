import assert from 'node:assert/strict';
import {idOf,productsFor,ordersFor,productPayload,orderPayload,productRevision,orderRevision,actionAllowed,photoPath} from '../web/modules/controller/typed/own-shop-react.js';
const p={id:1,name:'Sample',price_paisa:12345,stock:12,active:true,photo_path:'7/1.jpg'},q={...p,id:2,photo_path:'8/2.jpg',active:false};
const rows=productsFor([p,q],7);assert.equal(rows[0].photo_path,'7/1.jpg');assert.equal(rows[1].photo_path,null);assert.equal(photoPath(7,1),'7/1.jpg');assert.equal(productsFor([p],'bad').length,0);
assert.equal(idOf('01'),null);assert.equal(idOf('1e2'),null);assert.equal(idOf(1.5),null);assert.notEqual(productRevision(p),productRevision({...p,stock:10}));
function form(x){const f=new FormData();for(const [k,v] of Object.entries(x))f.set(k,v);return f}
assert.deepEqual(productPayload(form({name:' Sample ',price:'123.45',stock:'12'}),7,p),{p_shop:7,p_name:'Sample',p_price_paisa:12345,p_stock:12,p_product:1});
assert.throws(()=>productPayload(form({name:'Sample',price:'123.456',stock:'12'}),7,p));assert.throws(()=>productPayload(form({name:'Sample',price:'-1',stock:'12'}),7,p));assert.throws(()=>productPayload(form({name:'Sample',price:'1',stock:'1.5'}),7,p));
assert.deepEqual(orderPayload(form({name:'Buyer',product:'1',qty:'2'}),7,rows),{p_shop:7,p_customer:'Buyer',p_items:[{product_id:1,quantity:2}]});
assert.throws(()=>orderPayload(form({name:'Buyer',product:'2',qty:'2'}),7,rows));assert.throws(()=>orderPayload(form({name:'Buyer',product:'1',qty:'1001'}),7,rows));
const [o]=ordersFor([{id:1,customer_name:'Buyer',status:'pending',paid:false,items:[{product_id:1,product_name:'Sample',qty:2,unit_price_paisa:12345}]}]);assert(actionAllowed(o,'confirm'));assert(!actionAllowed(o,'record_payment'));assert(actionAllowed({...o,status:'confirmed'},'record_payment'));assert(!actionAllowed({...o,status:'cancelled'},'cancel'));assert.notEqual(orderRevision(o),orderRevision({...o,status:'confirmed'}));
console.log('PASS local own-shop model, exact paisa, scoped photo path, active product and quantity, local lifecycle guards');
