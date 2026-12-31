import type {ControllerState} from './controller-state.js';
import type * as M from '../local/own-shop.js';
import type {paintOwnShop} from '../ui/own-shop.js';
type Port=Pick<typeof M,'idOf'|'productsFor'|'ordersFor'|'productRevision'|'orderRevision'|'productPayload'|'orderPayload'|'actionAllowed'>&{controllerState:ControllerState;subject:(v:unknown)=>string|null;paintOwnShop:typeof paintOwnShop};
export function createLocalDataRuntime(p:Port){
const {controllerState,subject,idOf,productsFor,ordersFor,productRevision,orderRevision,productPayload,orderPayload,actionAllowed,paintOwnShop}=p;
const localProducts=()=>'<div data-own-shop-react></div>';
const localOrders=localProducts;
function localScope(owner=false){
 const s=controllerState,role=s.dash?.role,sid=idOf(s.shop?.id),token=s.session?.access_token;
 if(!token||!sid||idOf(s.dash?.shop_id)!==sid||(role!=='owner'&&role!=='staff')||(owner&&role!=='owner'))return null;
 return JSON.stringify([subject(token)||token,sid,role]);
}
const productList=()=>productsFor(controllerState.dash?.products,controllerState.shop?.id);
const findLocalProduct=(id:unknown)=>productList().find(p=>p.id===idOf(id))??null;
const findOrder=(id:unknown)=>ordersFor(controllerState.dash?.orders).find(o=>o.id===idOf(id))??null;
function mountOwnShop(host:HTMLElement|null){
 const node=host?.querySelector<HTMLElement>('[data-own-shop-react]'),s=controllerState;
 if(node&&localScope()&&s.dash&&s.shop&&(s.page==='local-products'||s.page==='local-orders'))paintOwnShop(node,s.dash.products,s.dash.orders,s.shop.id,s.editing,s.dash.role,s.page);
}
function prepareLocalProduct(f:HTMLFormElement,d:FormData){
 const source=localScope(true),p=controllerState.editing===null?null:findLocalProduct(controllerState.editing);
 if(!source||!controllerState.shop||!f.isConnected||(controllerState.editing!==null&&!p)||f.dataset.localProductRevision!==productRevision(p))throw Error('পণ্য পরিবর্তিত হয়েছে। আবার দেখুন।');
 const params=productPayload(d,controllerState.shop.id,p);
 const guard=()=>localScope(true)===source&&controllerState.page==='local-products'&&controllerState.editing===params.p_product&&productRevision(p?findLocalProduct(p.id):null)===productRevision(p);
 return {source,params,guard};
}
function prepareLocalOrder(d:FormData){
 const source=localScope();if(!source||!controllerState.shop)throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
 const params=orderPayload(d,controllerState.shop.id,productList());
 const guard=()=>localScope()===source&&controllerState.page==='local-orders'&&!!findLocalProduct(params.p_items[0].product_id)?.active;
 return {source,params,guard};
}
function prepareLocalOrderAction(d:DOMStringMap){
 const source=localScope(),o=findOrder(d.order);
 if(!source||!controllerState.shop||!o||d.localOrderRevision!==orderRevision(o)||!actionAllowed(o,d.action))return null;
 const guard=()=>{const latest=findOrder(o.id);return localScope()===source&&controllerState.page==='local-orders'&&!!latest&&orderRevision(latest)===orderRevision(o)};
 return {source,params:{p_shop:controllerState.shop.id,p_order:o.id,p_action:d.action},guard};
}

return {localProducts,localOrders,localScope,findLocalProduct,mountOwnShop,prepareLocalProduct,prepareLocalOrder,prepareLocalOrderAction};
}
