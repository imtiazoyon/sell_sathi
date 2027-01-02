import React,{useEffect,useMemo,useRef,useState} from 'react';
import {TemplateOwnerDesk} from './template-owner-desk.js';
import type {AdminStore,TemplateAdminPort} from '../runtime/template-admin-connection.js';
import {fmt,label as title} from '../settings/template-owner-billing.js';
type R=Record<string,unknown>;
const obj=(v:unknown):v is R=>!!v&&typeof v==='object'&&!Array.isArray(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const str=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max;
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const slugOK=(s:unknown):s is string=>typeof s==='string'&&s.length<=40&&/^ss-shop-[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(s);
const templates=['boutique-edit','editorial-fashion','seasonal-grocery','recipe-hub','premium-dining','daily-grocery','personal-stylist','artisan-collection'];
export type ManagedSite={id:string;slug:string;name:string;templateId:string;customerCheckoutEnabled:boolean;humanInboxEnabled:boolean};
const siteOK=(v:unknown):v is ManagedSite=>obj(v)&&uuid(v.id)&&slugOK(v.slug)&&str(v.name,100)&&v.name.trim().length>=2&&typeof v.templateId==='string'&&templates.includes(v.templateId)&&typeof v.customerCheckoutEnabled==='boolean'&&typeof v.humanInboxEnabled==='boolean';
const toMinor=(v:string)=>/^\d{1,9}(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):NaN;
const text=(f:FormData,k:string)=>String(f.get(k)??'').trim();
const err=(e:unknown)=>obj(e)&&e.code==='40001'?'ডেটা বদলে গেছে। Refresh করুন।':obj(e)&&e.code==='42501'?'এই নতুন Website-এর বর্তমান owner access বা feature permission নেই।':'Launched Website operation অপ্রাপ্য। আবার Refresh করুন।';
type Category={id:string;name:string;revision:number};
type Variant={id:string;label:string;priceMinor:number;stock:number;revision:number};
type Product={id:string;name:string;description:string;category_id:string;category:string;price_minor:number;stock:number;revision:number;status:'draft'|'published'|'hidden';variants:Variant[]};
type Catalog={categories:Category[];products:Product[]};
const categoryOK=(v:unknown):v is Category=>obj(v)&&uuid(v.id)&&str(v.name,100)&&positive(v.revision);
const variantOK=(v:unknown):v is Variant=>obj(v)&&uuid(v.id)&&str(v.label,80)&&positive(v.priceMinor)&&v.priceMinor<=10000000000&&nonnegative(v.stock)&&v.stock<=1000000&&positive(v.revision);
const productOK=(v:unknown):v is Product=>obj(v)&&uuid(v.id)&&uuid(v.category_id)&&str(v.name,160)&&str(v.description,2000)&&str(v.category,100)&&nonnegative(v.price_minor)&&nonnegative(v.stock)&&positive(v.revision)&&['draft','published','hidden'].includes(String(v.status))&&Array.isArray(v.variants)&&v.variants.length<=20&&v.variants.every(variantOK);
const catalogOK=(v:unknown):v is Catalog=>obj(v)&&Array.isArray(v.categories)&&v.categories.length<=50&&v.categories.every(categoryOK)&&Array.isArray(v.products)&&v.products.length<=50&&v.products.every(productOK);
type CatalogMutation='category_create'|'category_edit'|'category_remove'|'product_create'|'product_edit'|'variant_edit'|'variant_add'|'visibility';
type Draft={action:CatalogMutation;data:R;summary:string;expectedRevision?:number};
export type ManagedSelection={source:AdminStore;site:ManagedSite;port:TemplateAdminPort;guard:()=>boolean};

function DynamicCatalog({source,site,port,guard}:ManagedSelection){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[draft,setDraft]=useState<Draft|null>(null);
 const live=useRef(false),lock=useRef(false),seq=useRef(0),replay=useRef(new Map<string,{id:string;requestId:string}>());
 useEffect(()=>{live.current=true;return()=>{live.current=false;seq.current++}},[]);
 const run=async(job:(g:()=>boolean)=>Promise<void>)=>{if(lock.current||!guard())return;lock.current=true;const n=++seq.current,g=()=>live.current&&guard()&&seq.current===n;setBusy(true);setError('');setNotice('');try{await job(g)}catch(e){if(g())setError(err(e))}finally{lock.current=false;if(g())setBusy(false)}};
 const load=async(g:()=>boolean)=>{const r=await port.dynamicAction(source,site.slug,'seller_catalog',{},g);if(!catalogOK(r))throw Error('Catalog unavailable');if(g())setCatalog(r)};
 const ids=(key:string)=>{let v=replay.current.get(key);if(!v){v={id:crypto.randomUUID(),requestId:crypto.randomUUID()};replay.current.set(key,v)}return v};
 const propose=(action:CatalogMutation,data:R,summary:string,expectedRevision?:number)=>{if(!busy&&!draft&&guard()){setError('');setNotice('');setDraft({action,data,summary,expectedRevision})}};
 const submitCategory=(e:React.FormEvent<HTMLFormElement>,category?:Category)=>{e.preventDefault();e.stopPropagation();const name=text(new FormData(e.currentTarget),'name');if(!name||name.length>100)return setError('সঠিক category name দিন।');
  if(category){if(category.name===name)return setNotice('Category পরিবর্তন নেই।');propose('category_edit',{id:category.id,revision:category.revision,name},category.name+' → '+name,category.revision+1)}
  else{const v=ids('category:'+name);propose('category_create',{id:v.id,name},'New category: '+name,1)}
 };
 const submitProduct=(e:React.FormEvent<HTMLFormElement>,product?:Product)=>{e.preventDefault();e.stopPropagation();const f=new FormData(e.currentTarget),name=text(f,'name'),categoryId=text(f,'categoryId'),description=text(f,'description');
  if(!name||name.length>160||!uuid(categoryId)||!catalog?.categories.some(c=>c.id===categoryId)||description.length>2000)return setError('সঠিক product details দিন।');
  if(product){if(name===product.name&&categoryId===product.category_id&&description===product.description)return setNotice('Product details পরিবর্তন নেই।');propose('product_edit',{productId:product.id,revision:product.revision,name,categoryId,description},'Edit '+product.name+' → '+name,product.revision+1);return}
  const variantLabel=text(f,'variant'),priceMinor=toMinor(text(f,'price')),stock=Number(text(f,'stock'));
  if(!variantLabel||variantLabel.length>80||!positive(priceMinor)||priceMinor>10000000000||!nonnegative(stock)||stock>1000000||!text(f,'stock'))return setError('সঠিক variant price/stock দিন।');
  const fields={categoryId,name,description,variants:[{label:variantLabel,priceMinor,stock}]},v=ids('product:'+JSON.stringify(fields));
  propose('product_create',{productId:v.id,requestId:v.requestId,...fields},'Save new draft product: '+name+' · '+variantLabel+' · '+fmt(priceMinor)+' · stock '+stock)
 };
 const submitVariant=(e:React.FormEvent<HTMLFormElement>,product:Product,v?:Variant)=>{e.preventDefault();e.stopPropagation();const f=new FormData(e.currentTarget),priceMinor=toMinor(text(f,'price')),stock=Number(text(f,'stock'));
  if(!positive(priceMinor)||priceMinor>10000000000||!nonnegative(stock)||!text(f,'stock')||stock>1000000)return setError('সঠিক variant price/stock দিন।');
  if(v){if(v.priceMinor===priceMinor&&v.stock===stock)return setNotice('Variant পরিবর্তন নেই।');propose('variant_edit',{productId:product.id,variantId:v.id,revision:v.revision,expectedStock:v.stock,priceMinor,stock},product.name+' · '+v.label+' · '+fmt(v.priceMinor)+' → '+fmt(priceMinor)+' · stock '+v.stock+' → '+stock,v.revision+1);return}
  const variantLabel=text(f,'label');if(!variantLabel||variantLabel.length>80)return setError('সঠিক variant label দিন।');
  const d={productId:product.id,revision:product.revision,label:variantLabel,priceMinor,stock},i=ids('variant:'+JSON.stringify(d));
  propose('variant_add',{...d,variantId:i.id},'New variant: '+product.name+' · '+variantLabel+' · '+fmt(priceMinor)+' · stock '+stock)
 };
 const confirm=()=>{if(!draft)return;const d=draft;void run(async g=>{const r=await port.dynamicAction(source,site.slug,d.action,d.data,g);
  if(!obj(r)||(d.action==='product_create'?r.id!==d.data.productId:!positive(r.revision)||d.expectedRevision!==undefined&&r.revision!==d.expectedRevision))throw Error('Catalog change unconfirmed');
  if(!g())return;setDraft(null);replay.current.clear();setNotice('Launched website catalog saved.');await load(g)
 })};
 const disabled=busy||!!draft;
 return <section className="tod-panel" data-dynamic-catalog=""><h4>Catalog · {site.name}</h4><p className="muted">নতুন Website-এর catalog শুরুতে খালি থাকে। Controller থেকেই category, draft product, visibility এবং variant price/stock প্রস্তুত করুন। Product photo এবং template-specific tools পূর্ণ Admin-এ রয়েছে।</p>
 <div className="actions"><button type="button" disabled={busy} onClick={()=>{if(open){setOpen(false);setDraft(null)}else{setOpen(true);void run(load)}}}>{open?'Close launched catalog':'Manage launched catalog'}</button>{open&&<button type="button" disabled={busy||!!draft} onClick={()=>void run(load)}>Refresh launched catalog</button>}</div>
 {open&&<>{error&&<p role="alert" className="tod-error">{error}</p>}{notice&&<p role="status" className="tod-ok">{notice}</p>}{busy&&<p role="status">Loading catalog…</p>}
 {catalog&&<><form className="tod-form" onSubmit={e=>submitCategory(e)}><label>New category name<input name="name" maxLength={100} required disabled={disabled}/></label><button type="submit" disabled={disabled}>Review new category</button></form>
 {catalog.categories.map(c=><form className="tod-form" key={c.id+':'+c.revision} onSubmit={e=>submitCategory(e,c)}><label>Edit category {c.name}<input name="name" defaultValue={c.name} required maxLength={100} disabled={disabled}/></label><div className="actions"><button type="submit" disabled={disabled}>Review category edit</button><button type="button" disabled={disabled||catalog.products.some(p=>p.category_id===c.id)} onClick={()=>propose('category_remove',{id:c.id,revision:c.revision},'Remove empty category '+c.name,c.revision+1)}>Review empty category removal</button></div></form>)}
 <h5>Create draft product</h5>{!catalog.categories.length&&<p>Create a category first.</p>}
 <form className="tod-form" onSubmit={e=>submitProduct(e)}><label>New product name<input name="name" maxLength={160} required disabled={disabled}/></label><label>New product category<select name="categoryId" required disabled={disabled||!catalog.categories.length}>{catalog.categories.map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></label><label>New product description<textarea name="description" maxLength={2000} disabled={disabled}/></label><label>First variant<input name="variant" defaultValue="Standard" maxLength={80} required disabled={disabled}/></label><label>Initial price (৳)<input name="price" inputMode="decimal" required disabled={disabled}/></label><label>Initial stock<input name="stock" inputMode="numeric" required defaultValue="0" disabled={disabled}/></label><button type="submit" disabled={disabled||!catalog.categories.length}>Review draft product</button></form>
 <h5>Products</h5>{catalog.products.length===0&&<p>No products yet.</p>}{catalog.products.map(p=><details key={p.id} className="tod-record"><summary>{p.name} · {title(p.status)} · {fmt(p.price_minor)} · stock {p.stock}</summary><button type="button" disabled={disabled} onClick={()=>propose('visibility',{productId:p.id,revision:p.revision,status:p.status==='published'?'hidden':'published'},(p.status==='published'?'Hide ':'Publish ')+p.name,p.revision+1)}>{p.status==='published'?'Review hide product':'Review publish product'}</button><form className="tod-form" key={p.id+':'+p.revision} onSubmit={e=>submitProduct(e,p)}><label>Product name<input name="name" defaultValue={p.name} required maxLength={160} disabled={disabled}/></label><label>Product category<select name="categoryId" defaultValue={p.category_id} required disabled={disabled}>{catalog.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Product description<textarea name="description" defaultValue={p.description} maxLength={2000} disabled={disabled}/></label><button type="submit" disabled={disabled}>Review product edit</button></form>
 {p.variants.map(v=><form className="tod-form" key={v.id+':'+v.revision} onSubmit={e=>submitVariant(e,p,v)}><strong>{v.label}</strong><label>Variant price (৳)<input name="price" inputMode="decimal" defaultValue={v.priceMinor/100} required disabled={disabled}/></label><label>Variant stock<input name="stock" inputMode="numeric" defaultValue={v.stock} required disabled={disabled}/></label><button type="submit" disabled={disabled}>Review variant edit</button></form>)}
 <form className="tod-form" onSubmit={e=>submitVariant(e,p)}><label>Additional variant label<input name="label" required maxLength={80} disabled={disabled}/></label><label>Additional variant price (৳)<input name="price" inputMode="decimal" required disabled={disabled}/></label><label>Additional variant stock<input name="stock" inputMode="numeric" required disabled={disabled}/></label><button type="submit" disabled={disabled||p.variants.length>=20}>Review additional variant</button></form></details>)}
 </>}
 {draft&&<section role="group" aria-label="Confirm launched catalog change" className="callout"><strong>{site.name} · {site.slug}</strong><p>{draft.summary}</p><button type="button" className="primary" disabled={busy} onClick={confirm}>Confirm launched catalog change</button><button type="button" disabled={busy} onClick={()=>setDraft(null)}>Reject</button></section>}
 </>}
 </section>;
}

function SelectedSite({source,site,port,guard,renderExtra}:ManagedSelection&{renderExtra?:(selection:ManagedSelection)=>React.ReactNode}){
 const bridge=useMemo<Pick<TemplateAdminPort,'action'|'ownerOps'>>(()=>({
  action:(s,a,d,g)=>{if(s!==source)throw Error('Source changed');return port.dynamicAction(source,site.slug,a,d,()=>g()&&guard())},
  ownerOps:(s,a,d,g)=>{if(s!==source)throw Error('Source changed');return port.dynamicOwnerOps(source,site.slug,a,d,()=>g()&&guard())}
 }),[source,site.slug,port,guard]);
 const selection={source,site,port,guard};
 return <div data-selected-launched-website=""><h4>Managing launched website: {site.name}</h4><p><code>{site.slug}</code> · {title(site.templateId.replaceAll('-',' '))}</p><div className="actions"><span className="pill" role="status">Sample COD: {site.customerCheckoutEnabled?'Enabled':'Disabled'}</span><span className="pill" role="status">Human Inbox: {site.humanInboxEnabled?'Enabled':'Disabled'}</span></div><p className="muted">নতুন Website-এর এই feature status Setup Wizard-এর অনুমোদন অনুযায়ী। এখানে পৃথক confirmation ছাড়া চালু/বন্ধ হয় না; AI, actual payment, courier, social সব বন্ধ।</p>
 <TemplateOwnerDesk store={source} label={site.name+' · '+site.slug} port={bridge} dynamic={{checkoutEnabled:site.customerCheckoutEnabled,inboxEnabled:site.humanInboxEnabled}}/>
 <DynamicCatalog {...selection}/>
 {renderExtra?.(selection)}
 </div>;
}

export function LaunchedWebsiteControl({source,port,renderExtra}:{source:AdminStore;port:TemplateAdminPort;renderExtra?:(selection:ManagedSelection)=>React.ReactNode}){
 const [sites,setSites]=useState<ManagedSite[]|null>(null),[selectedId,setSelectedId]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const live=useRef(false),seq=useRef(0),lock=useRef(false),identity=useRef('');
 useEffect(()=>{live.current=true;return()=>{live.current=false;identity.current='';seq.current++}},[]);
 const load=async()=>{if(lock.current)return;lock.current=true;const n=++seq.current,g=()=>live.current&&seq.current===n;setBusy(true);setError('');
  // A failed or revoked source verification must not leave a target panel accessible.
  try{const raw=await port.dynamicSites(source,g);if(!Array.isArray(raw)||raw.length>8||!raw.every(siteOK)||new Set(raw.map(s=>s.id)).size!==raw.length||new Set(raw.map(s=>s.slug)).size!==raw.length)throw Error('Invalid launched site list');if(g()){setSites(raw);const next=raw.find(s=>s.id===selectedId);if(!next||identity.current!==next.id+':'+next.slug){identity.current='';setSelectedId('')}}}
  catch(e){if(g()){identity.current='';setSelectedId('');setSites(null);setError(err(e))}}
  finally{lock.current=false;if(g())setBusy(false)}
 };
 const select=(id:string)=>{const s=sites?.find(x=>x.id===id);identity.current=s?s.id+':'+s.slug:'';setSelectedId(s?.id??'')};
 const site=sites?.find(x=>x.id===selectedId);
 // Closure captures exact id+slug; switching sites invalidates old operation guards.
 const selectedGuard=useMemo(()=>{const key=site?site.id+':'+site.slug:'';return ()=>live.current&&!lock.current&&!!key&&identity.current===key},[site?.id,site?.slug]);
 return <section className="template-owner-desk" data-launched-website-control=""><h3>Launched Website Management</h3><p className="muted">বর্তমান verified source admin থেকে তৈরি ও প্রকাশিত Website-গুলো পরিচালনা করুন। অন্য Website URL বা account অনুমান করে connect করা হয় না।</p><button type="button" disabled={busy} onClick={()=>void load()}>{sites?'Refresh launched websites':'Load launched websites'}</button>{busy&&<p role="status">Verifying launched websites…</p>}{error&&<p role="alert" className="tod-error">{error}</p>}
 {sites&&(!sites.length?<p>No published website from this verified source.</p>:<label>Manage launched website<select aria-label="Manage launched website" value={selectedId} disabled={busy} onChange={e=>select(e.target.value)}><option value="">Select website</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name} · {s.slug}</option>)}</select></label>)}
 {site&&!busy&&<SelectedSite key={site.id+':'+site.slug} source={source} site={site} port={port} guard={selectedGuard} renderExtra={renderExtra}/>}
 </section>
}
