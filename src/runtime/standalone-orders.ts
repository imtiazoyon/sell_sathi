import type * as O from '../orders/market-orders.js';
import type {paintMarketOrders,unmountMarketOrders} from '../ui/market-orders.js';
type ContextPort={state:{role:string|null;data:{email?:unknown;products:unknown[];orders:unknown[];settings?:unknown;audit?:unknown}};session:()=>unknown;activeStore:()=>{id:string};storeGeneration:()=>number;accountGeneration:()=>number;binding:()=>{uid?:unknown;shop?:unknown;store_fingerprint?:unknown}|null};
export function standaloneScope(p:ContextPort){if(p.state.role!=='admin'||!p.session())return null;const owner=p.binding();if(!owner?.uid||!owner.shop)return null;return JSON.stringify([p.activeStore().id,p.storeGeneration(),p.accountGeneration(),owner.uid,owner.shop,owner.store_fingerprint,p.state.data.email]);}
type ActionPort={run:(fn:()=>Promise<unknown>)=>unknown;toast:(text:string)=>void;requestRender:()=>void;mutate:(action:string,params:unknown,key:string|null,guard:()=>boolean)=>Promise<unknown>;refresh:()=>Promise<unknown>};
type Port=ContextPort&ActionPort&Pick<typeof O,'parseOrders'|'orderId'|'orderRevision'|'invoiceMarkup'|'orderAction'|'pretty'>&{paintMarketOrders:typeof paintMarketOrders;unmountMarketOrders:typeof unmountMarketOrders};
export function createStandaloneOrders(p:Port){
const {state,parseOrders,orderId,orderRevision,invoiceMarkup,orderAction,pretty,run,toast,requestRender,mutate,refresh,paintMarketOrders,unmountMarketOrders}=p;
const orderScope=()=>standaloneScope(p);
function find(id:unknown){const matches=parseOrders(state.data.orders).filter(o=>o.id===orderId(id));return matches.length===1?matches[0]:null}
function downloadInvoice(o:O.Order){
 const url=URL.createObjectURL(new Blob([invoiceMarkup(o)],{type:'text/html;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='SalesSathi-demo-invoice-'+o.id+'.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function handleOrdersClick(_e:Event,d:DOMStringMap){
 if(!d.order)return false;
 const o=find(d.order),source=orderScope();
 if(!o||!source||d.orderRevision!==orderRevision(o))return true;
 if(d.action==='invoice'){downloadInvoice(o);toast('Demo invoice downloaded. Open it to print or save as PDF.');return true;}
 const request=orderAction(o,d.action,true);if(!request||!d.action)return true;
 if(!confirm(pretty(d.action.replace(/_/g,'-'))+' preview order #'+o.id+'? No real money or delivery.'))return true;
 const guard=()=>{const current=find(o.id);return orderScope()===source&&!!current&&orderRevision(current)===orderRevision(o)};
 run(async()=>{
  if(!guard())throw Error('Order changed; refresh and review.');
  await mutate(request.action,request.params,null,guard);
  if(orderScope()!==source)return;
  toast('Market updated. The storefront and both admin views use this same data.');
  try{await refresh();}catch{if(orderScope()===source)toast('Action completed; refresh the dashboard for latest data.');}
  if(orderScope()===source)requestRender();
 });
 return true;
}

return {orderScope,handleOrdersClick,paintMarketOrders,unmountMarketOrders};
}
