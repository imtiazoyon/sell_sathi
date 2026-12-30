import {amountDue} from '../business/market-analytics.js';
type RecordValue=Record<string,unknown>;
const rec=(x:unknown):RecordValue|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as RecordValue:null;
const str=(x:unknown)=>typeof x==='string'?x:'';
const number=(x:unknown)=>{const n=typeof x==='number'||typeof x==='string'&&x.trim()!==''?Number(x):NaN;return Number.isFinite(n)&&n>=0?n:0};
export const orderId=(x:unknown):number|null=>{const n=typeof x==='number'?x:typeof x==='string'&&/^[1-9]\d*$/.test(x)?Number(x):NaN;return Number.isSafeInteger(n)&&n>0?n:null};
export type Tab='pending'|'confirmed'|'cancelled';
export const ORDER_TABS:ReadonlyArray<readonly [Tab,string]>=Object.freeze([['pending','Pending'],['confirmed','Confirmed'],['cancelled','Cancelled']]);
export function orderGroup(raw:unknown):Tab {
 const o=rec(raw),stage=o?.fulfillment_version===1?o.fulfillment_status:o?.status;
 if(stage==='cancelled'||stage==='returned'||o?.status==='cancelled')return 'cancelled';
 if(['confirmed','packed','shipped','delivered','return_requested'].includes(str(stage))||o?.status==='confirmed')return 'confirmed';
 return 'pending';
}
export function partitionOrders(raw:unknown):Record<Tab,RecordValue[]>{
 const groups:Record<Tab,RecordValue[]>={pending:[],confirmed:[],cancelled:[]};
 if(Array.isArray(raw))for(const v of raw){const o=rec(v);if(o)groups[orderGroup(o)].push(o)}
 return groups;
}
let scope:string|null=null,tab:Tab|null=null,focus:number|null=null;
export function setOrderScope(next:string|null){if(next!==scope){scope=next;tab=null;focus=null}}
export function selectOrderTab(value:unknown){const next=ORDER_TABS.find(([id])=>id===value);if(!next)return false;tab=next[0];focus=null;return true}
export function focusOrder(value:unknown){const id=orderId(value);if(id!==null)focus=id}
export function activeOrderTab(rows:unknown):Tab{
 const match=focus!==null&&Array.isArray(rows)?rows.find(o=>orderId(rec(o)?.id)===focus):null;
 if(match)tab=orderGroup(match);
 if(!tab){const g=partitionOrders(rows);tab=ORDER_TABS.find(([key])=>g[key].length)?.[0]??'pending'}
 return tab;
}
const stages:Record<string,string>=Object.freeze({pending:'Pending',confirmed:'Confirmed',packed:'Packed',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled',return_requested:'Return requested',returned:'Returned',cod_recorded_preview:'COD collection recorded (demo)',refund_recorded_preview:'Refund recorded (demo)'});
export const pretty=(s:string)=>s.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export const label=(s:string)=>Object.hasOwn(stages,s)?stages[s]:pretty(s||'Pending');
export const money=(n:number)=>'৳'+n.toLocaleString('en-BD');
export const asTime=(s:string)=>{const d=new Date(s);return Number.isNaN(d.getTime())?'':d.toLocaleString('en-BD',{timeZone:'Asia/Dhaka',dateStyle:'medium',timeStyle:'short'})};
export type Item={title:string;product_id:number|null;quantity:number;price:number;variant_family:string;variant_size:string;variant_color:string};
export type Event={event:string;at:string};
export type Order={id:number;status:string;stage:string;phase:boolean;paid:boolean;total:number;discount:number;due:number;deliveryFee:number;coupon:string;refund:string;payment:string;tracking:string;courier:string;created:string;buyer:string;channel:string;address:{name:string;phone:string;full:string;notes:string}|null;items:Item[];events:Event[]};
export function parseOrder(raw:unknown):Order|null{
 const o=rec(raw),id=orderId(o?.id);if(!o||id===null)return null;
 const a=rec(o.delivery_address),phase=o.fulfillment_version===1,status=str(o.status),stage=phase?str(o.fulfillment_status):status;
 const items:Item[]=Array.isArray(o.items)?o.items.flatMap(x=>{const i=rec(x);return i?[{title:str(i.title),product_id:orderId(i.product_id),quantity:number(i.quantity),price:number(i.price),variant_family:str(i.variant_family),variant_size:str(i.variant_size),variant_color:str(i.variant_color)}]:[]}):[];
 const events:Event[]=Array.isArray(o.fulfillment_events)?o.fulfillment_events.flatMap(x=>{const e=rec(x);return e?[{event:str(e.event),at:str(e.at)}]:[]}):[];
 return {id,status,stage,phase,paid:o.paid===true,total:number(o.total),discount:number(o.discount_amount),due:amountDue(o),deliveryFee:number(o.delivery_fee),coupon:str(o.coupon_code),refund:str(o.refund_status),payment:str(o.payment_method),tracking:str(o.tracking_number),courier:str(o.courier_name),created:str(o.created_at),buyer:str(o.buyer_name),channel:str(o.source_channel),address:a?{name:str(a.name),phone:str(a.phone),full:[a.street,a.area,a.district,a.postal].map(str).filter(Boolean).join(', '),notes:str(a.notes)}:null,items,events};
}
export function parseOrders(raw:unknown):Order[]{return Array.isArray(raw)?raw.flatMap(x=>{const o=parseOrder(x);return o?[o]:[]}):[]}
export function itemTitle(i:Item){const v=i.variant_family?[i.variant_family,i.variant_size?'Size: '+i.variant_size:'',i.variant_color?'Color: '+i.variant_color:''].filter(Boolean).join(' · '):'';return i.title+(v?' · '+v:'')+' · SKU #'+(i.product_id??'')}
export type Action='invoice'|'confirm'|'cancel'|'pay'|'pack'|'ship'|'deliver'|'buyer_cancel'|'request_return'|'receive_return'|'receive_return_damaged'|'refund_preview';
type Button={action:Action;text:string;danger?:boolean};
export function actions(o:Order,admin:boolean):Button[]{
 const out:Button[]=[{action:'invoice',text:'Download demo invoice'}],add=(action:Action,text:string,danger=false)=>out.push({action,text,danger});const s=o.stage;
 if(!o.phase){if(admin){if(o.status==='pending')add('confirm','Confirm');else if(o.status==='confirmed'&&!o.paid)add('pay','Record preview payment');if(o.status!=='cancelled')add('cancel','Cancel',true)}return out}
 if(admin){
  if(s==='pending')add('confirm','Confirm');
  if(s==='confirmed')add('pack','Mark packed');
  if(s==='packed')add('ship','Dispatch demo courier');
  if(s==='shipped')add('deliver','Mark delivered');
  if(s==='delivered'&&!o.paid)add('pay','Record COD (demo)');
  if(['pending','confirmed','packed'].includes(s))add('cancel','Cancel',true);
  if(['return_requested','shipped'].includes(s)){add('receive_return','Receive return + restock');add('receive_return_damaged','Receive return (no restock)')}
  if(s==='returned'&&o.refund==='pending_preview')add('refund_preview','Record demo refund');
 }else{if(['pending','confirmed'].includes(s))add('buyer_cancel','Cancel order',true);if(s==='delivered')add('request_return','Request return')}
 return out;
}
export function orderAction(o:Order,raw:unknown,admin:boolean){
 const allowed=actions(o,admin).find(x=>x.action===raw)?.action;
 if(!allowed||allowed==='invoice')return null;
 const action=allowed==='receive_return_damaged'?'receive_return':allowed;
 return {action,params:{order_id:o.id,...(action==='receive_return'?{restock:allowed==='receive_return'}:{})}};
}
export const orderRevision=(o:Order)=>JSON.stringify([o.id,o.status,o.stage,o.phase,o.paid,o.refund,o.events]);
const esc=(v:string|number)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
// Standalone, inert, scoped preview document; never contains address or buyer identity.
export function invoiceMarkup(o:Order):string{
 const ref='SS-DEMO-'+o.id,items=o.items.map(i=>'<tr><td>'+esc(itemTitle(i))+'</td><td>'+i.quantity+'</td><td>'+money(i.price)+'</td><td>'+money(i.quantity*i.price)+'</td></tr>').join('');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SalesSathi demo invoice '+ref+'</title><style>body{font:16px system-ui,sans-serif;max-width:720px;margin:40px auto;padding:20px;color:#123a31}table{border-collapse:collapse;width:100%}th,td{padding:10px;border-bottom:1px solid #ddd;text-align:left}aside{background:#f2f6f3;padding:16px;margin:16px 0}h1{font-size:24px}@media print{body{margin:0;padding:0}}</style></head><body><h1>SalesSathi Market · Demo invoice'+(o.paid?' / receipt':'')+'</h1><p><b>'+ref+'</b> · Order #'+o.id+' · '+esc(asTime(o.created))+'</p><aside>Preview document only. Not a tax invoice. No real payment or shipment. Use your browser print command to save PDF.</aside><p>Order: '+esc(label(o.stage))+'<br>Payment: '+(o.paid?'Recorded (demo)':'Not paid')+'<br>Refund: '+esc(o.refund||'none')+'</p><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>'+items+'</tbody></table><p>Item subtotal: '+money(o.total)+(o.discount>0?'<br>Demo coupon '+esc(o.coupon)+': −'+money(o.discount):'')+'<br>Demo delivery fee: '+money(o.deliveryFee)+'<br><strong>Demo total: '+money(o.due)+'</strong>'+(o.paid?'<br>Demo collection recorded: '+money(o.due):'')+(o.refund==='refunded_preview'?'<br>Demo refund recorded: '+money(o.due):'')+'</p>'+(o.tracking?'<p>Demo tracking: '+esc(o.tracking)+'</p>':'')+'</body></html>';
}
