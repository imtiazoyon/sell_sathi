// Main own-shop views remain separate from the connected Market.
import {controllerState} from './state.js';
import {subject} from '../../market-control/modules/auth-storage.js';
import {idOf,productsFor,ordersFor,productRevision,orderRevision,productPayload,orderPayload,actionAllowed,paintOwnShop,unmountOwnShop} from './typed/own-shop-react.js';
export {unmountOwnShop,idOf};
export const localProducts=()=>'<div data-own-shop-react></div>';
export const localOrders=localProducts;
export function localScope(owner=false){
 const s=controllerState,role=s.dash?.role,sid=idOf(s.shop?.id),token=s.session?.access_token;
 if(!token||!sid||idOf(s.dash?.shop_id)!==sid||(role!=='owner'&&role!=='staff')||(owner&&role!=='owner'))return null;
 return JSON.stringify([subject(token)||token,sid,role]);
}
const productList=()=>productsFor(controllerState.dash?.products,controllerState.shop?.id);
export const findLocalProduct=id=>productList().find(p=>p.id===idOf(id))??null;
const findOrder=id=>ordersFor(controllerState.dash?.orders).find(o=>o.id===idOf(id))??null;
export function mountOwnShop(host){
 const node=host?.querySelector('[data-own-shop-react]'),s=controllerState;
 if(node&&localScope())paintOwnShop(node,s.dash.products,s.dash.orders,s.shop.id,s.editing,s.dash.role,s.page);
}
export function prepareLocalProduct(f,d){
 const source=localScope(true),p=controllerState.editing===null?null:findLocalProduct(controllerState.editing);
 if(!source||!f.isConnected||(controllerState.editing!==null&&!p)||f.dataset.localProductRevision!==productRevision(p))throw Error('পণ্য পরিবর্তিত হয়েছে। আবার দেখুন।');
 const params=productPayload(d,controllerState.shop.id,p);
 const guard=()=>localScope(true)===source&&controllerState.page==='local-products'&&controllerState.editing===params.p_product&&productRevision(p?findLocalProduct(p.id):null)===productRevision(p);
 return {source,params,guard};
}
export function prepareLocalOrder(d){
 const source=localScope();if(!source)throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
 const params=orderPayload(d,controllerState.shop.id,productList());
 const guard=()=>localScope()===source&&controllerState.page==='local-orders'&&!!findLocalProduct(params.p_items[0].product_id)?.active;
 return {source,params,guard};
}
export function prepareLocalOrderAction(d){
 const source=localScope(),o=findOrder(d.order);
 if(!source||!o||d.localOrderRevision!==orderRevision(o)||!actionAllowed(o,d.action))return null;
 const guard=()=>{const latest=findOrder(o.id);return localScope()===source&&controllerState.page==='local-orders'&&!!latest&&orderRevision(latest)===orderRevision(o)};
 return {source,params:{p_shop:controllerState.shop.id,p_order:o.id,p_action:d.action},guard};
}
