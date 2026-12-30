import React from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {productsFor,ordersFor,format,money,productRevision,orderRevision,orderTotal,actionAllowed,type Product,type Order,type OrderAction} from '../local/own-shop.js';
export {idOf,productsFor,ordersFor,productRevision,orderRevision,productPayload,orderPayload,actionAllowed,photoPath} from '../local/own-shop.js';
function Products({rows,editing,owner}:{rows:Product[];editing:number|null;owner:boolean}){
 const p=rows.find(x=>x.id===editing)??null;
 return <div className="stack"><button data-go="settings">← সেটিংস</button>{owner&&<section className="panel"><h2>{p?'পণ্য সম্পাদনা':'পণ্য যোগ করুন'}</h2><form data-form="product" data-local-product-revision={productRevision(p)} className="form"><label>নাম<input name="name" required maxLength={160} defaultValue={p?.name??''}/></label><label>দাম (৳)<input name="price" type="number" required min={0} max={1000000} step="0.01" defaultValue={p?p.price_paisa/100:''}/></label><label>স্টক<input name="stock" type="number" required min={0} max={1000000} step={1} defaultValue={p?.stock??''}/></label>{!p&&<label>পণ্যের ছবি (ঐচ্ছিক)<input name="photo" type="file" accept="image/*"/><small>ছবি স্বয়ংক্রিয়ভাবে ছোট হবে।</small></label>}<button type="submit" className="primary">সেভ করুন</button>{p&&<button type="button" data-edit="0">বাতিল</button>}</form></section>}<section className="panel"><h2>পণ্যের তালিকা</h2>{rows.length?rows.map(p=><div className="row" key={p.id}><div className="product"><span className="emoji" data-photo={p.photo_path??undefined}>📦</span><div><strong>{p.name}</strong><p>{money(p.price_paisa)} · স্টক {format(p.stock)}</p></div></div>{owner&&<div className="actions"><button data-edit={p.id}>সম্পাদনা</button><label className="photo-pick">{p.photo_path?'ছবি পরিবর্তন':'ছবি যোগ করুন'}<input type="file" accept="image/*" data-photo-upload={p.id} aria-label="পণ্যের ছবি বাছুন"/></label></div>}</div>):<p className="muted">এখনও কোনো পণ্য নেই।</p>}</section></div>;
}
const labels:Record<Order['status'],string>={pending:'অপেক্ষায়',confirmed:'নিশ্চিত',cancelled:'বাতিল'};
const buttons:ReadonlyArray<readonly [OrderAction,string]>=[['confirm','কনফার্ম'],['record_payment','পেমেন্ট পাওয়া গেছে'],['cancel','বাতিল']];
function Orders({products,orders}:{products:Product[];orders:Order[]}){
 const active=products.filter(p=>p.active);
 return <div className="stack"><section className="panel"><h2>নতুন অর্ডার</h2>{active.length?<form className="form" data-form="order"><label>ক্রেতার নাম<input name="name" required maxLength={160}/></label><label>পণ্য<select name="product">{active.map(p=><option key={p.id} value={p.id}>{p.name} ({format(p.stock)})</option>)}</select></label><label>পরিমাণ<input name="qty" type="number" required min={1} max={1000} step={1} defaultValue={1}/></label><button type="submit" className="primary">অর্ডার যোগ করুন</button></form>:<p>আগে পণ্য যোগ করুন।</p>}</section><section className="panel"><h2>অর্ডারের তালিকা</h2>{orders.map(o=><div className="row" key={o.id}><div><strong>#{format(o.id)} · {o.customer_name}</strong><p>{o.items.map(i=>i.product_name+' × '+format(i.qty)).join(', ')}</p><small>{labels[o.status]} · {money(orderTotal(o))}{o.paid?' · পেমেন্ট পাওয়া':''}</small></div><div className="actions">{buttons.filter(([a])=>actionAllowed(o,a)).map(([a,t])=><button key={a} data-order={o.id} data-local-order-revision={orderRevision(o)} data-action={a} className={a==='cancel'?'danger':undefined}>{t}</button>)}</div></div>)}</section></div>;
}
let root:Root|null=null;
export function unmountOwnShop(){root?.unmount();root=null}
export function paintOwnShop(node:HTMLElement,rawProducts:unknown,rawOrders:unknown,shop:unknown,editing:number|null,role:unknown,view:'local-products'|'local-orders'){
 unmountOwnShop();if(role!=='owner'&&role!=='staff')return;
 const products=productsFor(rawProducts,shop),orders=ordersFor(rawOrders);
 const r=root=createRoot(node);flushSync(()=>r.render(view==='local-products'?<Products rows={products} editing={editing} owner={role==='owner'}/>:<Orders products={products} orders={orders}/>));
}
