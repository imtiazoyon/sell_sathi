import React from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {actions,asTime,itemTitle,label,money,parseOrders,orderRevision,ORDER_TABS,partitionOrders,activeOrderTab,type Order} from '../orders/market-orders.js';
export {orderId,parseOrder,parseOrders,orderAction,orderRevision,invoiceMarkup,pretty,ORDER_TABS,partitionOrders,orderGroup,setOrderScope,selectOrderTab,focusOrder,activeOrderTab} from '../orders/market-orders.js';
const running=['pending','confirmed','packed','shipped','delivered'];
function Timeline({o}:{o:Order}){
 if(!o.events.length)return null;
 const end=running.indexOf(o.stage);
 return <>{end>=0&&<ol className="fulfillment-steps" aria-label="Order tracking">{running.map((s,i)=><li key={s} className={i<=end?'done':''} aria-current={i===end?'step':undefined}>{label(s)}</li>)}</ol>}<details className="order-delivery order-history"><summary>Order updates ({o.events.length})</summary><ol>{o.events.map((e,i)=><li key={i}><strong>{label(e.event)}</strong> <time>{asTime(e.at)}</time></li>)}</ol></details></>;
}
function Updates({rows,admin}:{rows:Order[];admin:boolean}){
 const entries=rows.flatMap(o=>o.events.map(e=>({id:o.id,...e}))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||b.id-a.id).slice(0,8);
 if(!entries.length)return null;
 return <section className="order-updates"><div className="order-updates-head"><h3>Order updates</h3>{admin&&<span className="pill">{rows.filter(o=>o.phase&&['pending','return_requested'].includes(o.stage)).length} need action</span>}</div><p className="muted">Updates appear here while viewing orders. No SMS, email or push is sent.</p><ul>{entries.map((e,i)=><li key={i}><span>Order #{e.id} · {label(e.event)}</span><time>{asTime(e.at)}</time></li>)}</ul></section>;
}
function List({rows,admin}:{rows:Order[];admin:boolean}){
 if(!rows.length)return <p className="muted">No orders yet.</p>;
 return <><Updates rows={rows} admin={admin}/>{rows.map(o=><article className="order fulfillment-order" key={o.id}><div><b>Order #{o.id}</b> <span className={'pill '+(['confirmed','delivered'].includes(o.stage)?'success':'')}>{o.phase?label(o.stage):o.stage}</span>{o.channel==='chat_ai'&&<small className="pill">AI-assisted order</small>}{admin&&o.buyer&&<p className="muted">Buyer: {o.buyer}</p>}<p className="muted">{o.items.map(i=>itemTitle(i)+' × '+i.quantity).join(', ')}</p>{o.phase&&<p>Subtotal {money(o.total)}{o.discount>0&&' · Coupon '+o.coupon+' −'+money(o.discount)} · Demo delivery {money(o.deliveryFee)}</p>}<p><strong>{money(o.due)}</strong> · {o.paid?'Payment recorded (preview)':'Not paid'}{o.refund==='pending_preview'?' · Demo refund pending':o.refund==='refunded_preview'?' · Demo refund recorded':''}</p>{o.tracking&&<p className="order-track"><strong>Demo tracking:</strong> {o.tracking} · {o.courier}</p>}{o.address&&<details className="order-delivery"><summary>Delivery details · {o.payment==='online_preview'?'Online payment simulation':'Cash on delivery preview'}</summary><p>{o.address.name} · {o.address.phone}</p><p>{o.address.full}</p>{o.address.notes&&<p>Notes: {o.address.notes}</p>}<small>No shipment or real payment.</small></details>}<Timeline o={o}/></div><div className="row order-actions">{actions(o,admin).map(a=><button key={a.action} type="button" data-order={o.id} data-order-revision={orderRevision(o)} data-action={a.action} className={a.danger?'danger':undefined}>{a.text}</button>)}</div></article>)}</>;
}
const nf=new Intl.NumberFormat('bn-BD');
function Connected({raw}:{raw:unknown}){
 const groups=partitionOrders(raw),selected=activeOrderTab(raw);
 return <><section className="panel market-order-tabs" aria-label="অর্ডারের অবস্থা"><div className="order-status-header">{ORDER_TABS.map(([key,l])=><button key={key} type="button" data-order-tab={key} aria-pressed={selected===key}>{l} <span>{nf.format(groups[key].length)}</span></button>)}</div></section><section className="panel"><h2>Market অর্ডার</h2><p className="muted">E-commerce-এর একই অর্ডার; Preview payment ও delivery।{selected==='confirmed'?' Confirmed, packed, shipped, delivered ও return requested-এর প্রকৃত status দেখানো হয়।':selected==='cancelled'?' Cancelled ও returned অর্ডার আলাদা status-সহ।':''}</p><List rows={parseOrders(groups[selected])} admin/></section></>;
}
let root:Root|null=null;
export function unmountMarketOrders(){root?.unmount();root=null}
export function paintMarketOrders(node:HTMLElement,raw:unknown,connected:boolean){
 unmountMarketOrders();const r=root=createRoot(node);flushSync(()=>r.render(connected?<Connected raw={raw}/>:<div className="panel"><h2>Orders</h2><List rows={parseOrders(raw)} admin/></div>));
}
