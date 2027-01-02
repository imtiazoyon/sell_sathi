import React,{useEffect,useRef,useState} from 'react';
import {LaunchedWebsiteControl} from './launched-website-control.js';
import {DynamicDeveloperPanel} from './dynamic-developer-panel.js';
import {TemplateOwnerDesk} from './template-owner-desk.js';
import {WebsiteLaunchPanel} from './website-launch-panel.js';
import {OwnerDeveloperPanel} from './owner-developer-panel.js';
import {adminStores,adminStoreURL,type AdminStore,type TemplateAdminPort} from '../runtime/template-admin-connection.js';
import {projectProducts,prepareVariantChange,type HostedProduct,type HostedVariant,type VariantChange} from '../settings/hosted-template-connections.js';
const rec=(v:unknown):Record<string,unknown>|null=>typeof v==='object'&&v!==null&&!Array.isArray(v)?v as Record<string,unknown>:null;
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
type Edit={p:HostedProduct;v:HostedVariant;price:string;stock:string;proposal:VariantChange|null};
export function TemplateAdminConnections({port}:{port:TemplateAdminPort}){
 const [store,setStore]=useState<AdminStore>('boutique'),[connected,setConnected]=useState<AdminStore[]>([]),[products,setProducts]=useState<HostedProduct[]|null>(null),[orders,setOrders]=useState<number|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[edit,setEdit]=useState<Edit|null>(null),[query,setQuery]=useState(''),[passwordVisible,setPasswordVisible]=useState(false);
 const live=useRef(false),seq=useRef(0),writing=useRef(false),password=useRef<HTMLInputElement>(null);
 const begin=()=>{const g=++seq.current;return()=>live.current&&seq.current===g};
 const label=adminStores.find(([id])=>id===store)![1];
 const reset=()=>{setProducts(null);setOrders(null);setEdit(null);setQuery('');setError('');setNotice('');setPasswordVisible(false);if(password.current)password.current.value=''};
 useEffect(()=>{live.current=true;return()=>{live.current=false;seq.current++}},[]);
 async function refresh(id:AdminStore,guard:()=>boolean){
  const rows=await port.list(guard);if(!guard())return;setConnected(rows);
  if(!rows.includes(id)){setProducts(null);setOrders(null);return}
  const r=rec(await port.action(id,'seller_catalog',{},guard));const list=projectProducts(r?.products);
  if(guard())setProducts(list);
  // This is only the last 30 days, not an all-time order total.
  const stats=rec(await port.action(id,'analytics',{days:30},guard));if(guard()&&stats&&count(stats.orders))setOrders(stats.orders as number);
 }
 useEffect(()=>{reset();const guard=begin();setBusy(true);void refresh(store,guard).catch(()=>{if(guard()){setProducts(null);setError('সংযোগ যাচাই করা যায়নি। আবার Connect করুন।')}}).finally(()=>{if(guard())setBusy(false)});return()=>{seq.current++}},[store,port]);
 async function connect(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();e.stopPropagation();if(busy||writing.current)return;const form=e.currentTarget,fd=new FormData(form),username=String(fd.get('adminUsername')||''),secret=String(fd.get('adminPassword')||'');form.reset();setPasswordVisible(false);const guard=begin();setBusy(true);setError('');setNotice('');setProducts(null);
  try{await port.connect(store,username,secret,guard);await refresh(store,guard);if(guard())setNotice(label+' সংযুক্ত হয়েছে।')}
  catch(e){if(guard()){setError(rec(e)?.code==='42501'?'এই Website-এর Admin account ব্যবহার করুন।':rec(e)?.status===429?'অনেকবার চেষ্টা হয়েছে। পরে চেষ্টা করুন।':'Login বা সংযোগ যাচাই হয়নি। সঠিক username/password দিয়ে আবার চেষ্টা করুন।');try{setConnected(await port.list(guard))}catch{}}}
  finally{if(guard())setBusy(false)}
 }
 async function disconnect(){if(busy||writing.current)return;const guard=begin();setBusy(true);try{await port.disconnect(store,guard);if(guard()){reset();setConnected(rows=>rows.filter(id=>id!==store));setNotice('সংযোগ বন্ধ হয়েছে।')}}catch{if(guard())setError('সংযোগ বন্ধ করা যায়নি। আবার চেষ্টা করুন।')}finally{if(guard())setBusy(false)}}
 async function save(){if(!edit?.proposal||busy||writing.current)return;const change=edit.proposal,guard=begin();writing.current=true;setBusy(true);setError('');setNotice('');
  try{const r=rec(await port.action(store,'variant_edit',{...change},guard));if(r?.revision!==change.revision+1)throw Error('unconfirmed');if(guard()){setEdit(null);setNotice('পরিবর্তন সংরক্ষিত।');await refresh(store,guard)}}
  catch(e){if(guard()){setProducts(null);setEdit(null);setError(rec(e)?.code==='40001'?'মূল্য বা স্টক বদলে গেছে। Refresh করে চেষ্টা করুন।':'পরিবর্তন নিশ্চিত করা যায়নি। Refresh করুন।')}}
  finally{writing.current=false;if(guard())setBusy(false)}
 }
 const reload=()=>{if(busy)return;const guard=begin();setBusy(true);setError('');setEdit(null);setProducts(null);setOrders(null);void refresh(store,guard).catch(()=>{if(guard())setError('সংযোগ যাচাই হয়নি। আবার Connect করুন।')}).finally(()=>{if(guard())setBusy(false)})};
 return <section className="hosted-template-panel" data-direct-template-admin=""><h3>Website Admin Connect</h3><p className="muted">Website নির্বাচন করে সেই দোকানের Admin username বা email ও password দিন। প্রতিটি দোকানের access আলাদা। Password সংরক্ষণ করা হয় না।</p>
 <label>Website<select aria-label="Connect website" value={store} disabled={busy} onChange={e=>setStore(e.target.value as AdminStore)}>{adminStores.map(([id,name])=><option key={id} value={id}>{name}{connected.includes(id)?' · সেভ করা সংযোগ':''}</option>)}</select></label>
 <div className="row"><strong>{label}</strong><span className="pill">{products?'সংযুক্ত · যাচাইকৃত':connected.includes(store)?'সংযোগ পুনরায় যাচাই করুন':'Connect বাকি'}</span></div>
 {busy&&<p role="status">যাচাই হচ্ছে…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="callout">{error}</p>}
 <details open={!products||undefined}><summary>{products?'অন্য Admin account দিয়ে Connect':'Admin username / email দিয়ে Connect'}</summary><form className="form vertical" onSubmit={connect} autoComplete="off" data-template-admin-form=""><label>Admin username / email<input name="adminUsername" type="text" placeholder="Admin username / email" autoComplete="username" required maxLength={254} disabled={busy}/></label><label>Admin password<input ref={password} name="adminPassword" type={passwordVisible?'text':'password'} autoComplete="current-password" required maxLength={1024} disabled={busy}/></label><button type="button" onClick={()=>setPasswordVisible(x=>!x)} disabled={busy}>{passwordVisible?'Password লুকান':'Password দেখুন'}</button><button className="primary" type="submit" disabled={busy}>Connect</button></form></details>
 {connected.includes(store)&&<div className="actions"><button type="button" disabled={busy} onClick={reload}>Refresh</button><button type="button" disabled={busy} onClick={disconnect}>Disconnect</button></div>}
 {products&&<div className="hosted-template-detail"><WebsiteLaunchPanel key={"wizard-"+store} store={store} port={port}/><OwnerDeveloperPanel key={"developer-"+store} store={store} port={port}/><TemplateOwnerDesk key={"desk:"+store} store={store} label={label} port={port}/><LaunchedWebsiteControl key={"launched:"+store} source={store} port={port} renderExtra={({source,site,port,guard})=><DynamicDeveloperPanel key={site.slug} source={source} target={site.slug} port={port} guard={guard}/>}/><div className="hosted-template-metrics"><div>পণ্য<strong>{products.length}</strong></div><div>স্টক / slots<strong>{products.reduce((n,p)=>n+p.variants.reduce((a,v)=>a+v.stock,0),0)}</strong></div><div>অর্ডার (৩০ দিন)<strong>{orders??'—'}</strong></div></div><div className="actions"><a href={adminStoreURL(store)} target="_blank" rel="noopener noreferrer">Website ↗</a><a href={adminStoreURL(store)+'#manage-orders'} target="_blank" rel="noopener noreferrer">Admin Panel / Inbox ↗</a></div><p className="muted">পূর্ণ Admin Panel আলাদা করে লগইন চাইতে পারে। নিচে সরাসরি এই Website-এর মূল্য ও স্টক পরিচালনা করুন।</p><label>পণ্য খুঁজুন<input type="search" value={query} disabled={busy} onChange={e=>{setQuery(e.target.value);setEdit(null)}}/></label>{products.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).map(p=><details key={p.id}><summary>{p.name} · {p.status}</summary>{p.variants.map(v=><div className="hosted-variant-row" key={v.id}><span>{v.label} · ৳{v.priceMinor/100} · {v.stock}</span><button type="button" disabled={busy} onClick={()=>{setEdit({p,v,price:String(v.priceMinor/100),stock:String(v.stock),proposal:null});setError('');setNotice('')}}>Edit</button></div>)}</details>)}
 {edit&&<div className="hosted-variant-editor"><h4>{label} · {edit.p.name} · {edit.v.label}</h4>{!edit.proposal?<form onSubmit={e=>{e.preventDefault();e.stopPropagation();try{setEdit({...edit,proposal:prepareVariantChange(edit.p,edit.v,edit.price,edit.stock)})}catch(err){setError(err instanceof Error?err.message:'সঠিক তথ্য দিন।')}}}><label>মূল্য (৳)<input aria-label="Direct variant price" value={edit.price} onChange={e=>setEdit({...edit,price:e.target.value})} inputMode="decimal" required/></label><label>স্টক<input aria-label="Direct variant stock" value={edit.stock} onChange={e=>setEdit({...edit,stock:e.target.value})} inputMode="numeric" required/></label><button type="submit" disabled={busy}>পরিবর্তন যাচাই</button><button type="button" onClick={()=>setEdit(null)}>বাতিল</button></form>:<div className="callout"><p>মূল্য ৳{edit.v.priceMinor/100} → ৳{edit.proposal.priceMinor/100}<br/>স্টক {edit.v.stock} → {edit.proposal.stock}</p><button type="button" disabled={busy} onClick={save}>নিশ্চিত করে Save</button><button type="button" disabled={busy} onClick={()=>setEdit(null)}>বাতিল</button></div>}</div>}
 </div>}</section>
}
