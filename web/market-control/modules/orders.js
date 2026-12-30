import {state} from './state.js';
import {run,toast,requestRender} from './ui.js';
import {mutate,refresh} from './api.js';
import {activeStore,storeGeneration} from './config.js';
import {session,accountGeneration} from './account-session.js';
import {binding} from './main-owner.js';
import {parseOrders,orderId,orderRevision,invoiceMarkup,orderAction,pretty,paintMarketOrders,unmountMarketOrders} from '../../modules/controller/typed/market-orders-react.js';
export {paintMarketOrders,unmountMarketOrders};
export function orderScope(){
 if(state.role!=='admin'||!session)return null;
 const owner=binding();if(!owner?.uid||!owner.shop)return null;
 return JSON.stringify([activeStore().id,storeGeneration(),accountGeneration,owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
}
function find(id){const matches=parseOrders(state.data.orders).filter(o=>o.id===orderId(id));return matches.length===1?matches[0]:null}
function downloadInvoice(o){
 const url=URL.createObjectURL(new Blob([invoiceMarkup(o)],{type:'text/html;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='SalesSathi-demo-invoice-'+o.id+'.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export function handleOrdersClick(e,d){
 if(!d.order)return false;
 const o=find(d.order),source=orderScope();
 if(!o||!source||d.orderRevision!==orderRevision(o))return true;
 if(d.action==='invoice'){downloadInvoice(o);toast('Demo invoice downloaded. Open it to print or save as PDF.');return true;}
 const request=orderAction(o,d.action,true);if(!request)return true;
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
