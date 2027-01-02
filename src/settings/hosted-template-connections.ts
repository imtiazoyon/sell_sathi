// Typed projections for hosted path-based storefronts. Never relax the existing
// independent Market origin contract or accept a URL supplied by the server.
const templates=[
 ['ss-demo-boutique','boutique-edit'],['ss-demo-editorial','editorial-fashion'],['ss-demo-seasonal','seasonal-grocery'],['ss-demo-recipe','recipe-hub'],['ss-demo-dining','premium-dining'],['ss-demo-daily','daily-grocery'],['ss-demo-stylist','personal-stylist'],['ss-demo-artisan','artisan-collection']
] as const;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const rec=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const origin='https://salessathi-template-storefront.imtiazahmedoyon.workers.dev';
export type HostedBinding={storeId:string;businessId:string;linkId:string;workspaceId:string;slug:string;templateId:string;label:string};
export type HostedSummary=HostedBinding&{productCount:number;stockCount:number;orderCount:number;pendingCount:number};
export type HostedTemplatePort={list:(guard:()=>boolean)=>Promise<unknown>;summary:(binding:HostedBinding,guard:()=>boolean)=>Promise<unknown>;catalog:(binding:HostedBinding,guard:()=>boolean)=>Promise<unknown>;edit:(binding:HostedBinding,change:VariantChange,guard:()=>boolean)=>Promise<unknown>};
export const storefrontUrl=(b:HostedBinding)=>origin+'/store/'+b.slug;
export function binding(raw:unknown):HostedBinding|null{
 const x=rec(raw);if(!x||!uuid(x.storeId)||!uuid(x.businessId)||!uuid(x.linkId)||!uuid(x.workspaceId)||typeof x.slug!=='string'||typeof x.templateId!=='string'||!templates.some(([s,t])=>s===x.slug&&t===x.templateId)||typeof x.label!=='string'||!x.label.trim()||x.label.length>100)return null;
 return {storeId:x.storeId,businessId:x.businessId,linkId:x.linkId,workspaceId:x.workspaceId,slug:x.slug,templateId:x.templateId,label:x.label};
}
export function projectBindings(raw:unknown):HostedBinding[]{
 if(!Array.isArray(raw)||raw.length>8)throw Error('Hosted website mapping unavailable.');
 const rows=raw.map(binding);
 if(rows.some(x=>!x))throw Error('Hosted website mapping unavailable.');
 const valid=rows as HostedBinding[];
 if(new Set(valid.map(x=>x.storeId)).size!==valid.length||new Set(valid.map(x=>x.slug)).size!==valid.length)throw Error('Hosted website mapping conflict.');
 return valid.sort((a,b)=>templates.findIndex(x=>x[0]===a.slug)-templates.findIndex(x=>x[0]===b.slug));
}
export function sameBinding(a:HostedBinding,b:HostedBinding){return a.storeId===b.storeId&&a.businessId===b.businessId&&a.linkId===b.linkId&&a.workspaceId===b.workspaceId&&a.slug===b.slug&&a.templateId===b.templateId}
export function projectSummary(raw:unknown,expected:HostedBinding):HostedSummary{
 const b=binding(raw),x=rec(raw);
 if(!b||!sameBinding(b,expected)||!x||!count(x.productCount)||!count(x.stockCount)||!count(x.orderCount)||!count(x.pendingCount)||x.pendingCount>x.orderCount)throw Error('Hosted website response did not match the selected store.');
 return {...b,productCount:x.productCount,stockCount:x.stockCount,orderCount:x.orderCount,pendingCount:x.pendingCount};
}

export type HostedVariant={id:string;label:string;priceMinor:number;stock:number;revision:number};
export type HostedProduct={id:string;name:string;category:string;status:'draft'|'published'|'hidden';variants:HostedVariant[]};
export type VariantChange={productId:string;variantId:string;revision:number;expectedStock:number;priceMinor:number;stock:number};
const positive=(v:unknown):v is number=>count(v)&&v>0;
const bounded=(v:unknown,max:number):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max;
export function projectCatalog(raw:unknown,expected:HostedBinding):{summary:HostedSummary;products:HostedProduct[]}{
 const x=rec(raw);if(!x||!Array.isArray(x.products)||x.products.length>50)throw Error('Invalid catalog.');
 const summary=projectSummary(x.scope,expected);
 return {summary,products:projectProducts(x.products)};
}
export function projectProducts(raw:unknown):HostedProduct[]{
 if(!Array.isArray(raw)||raw.length>50)throw Error('Invalid catalog.');
 const products=raw.map(v=>{
  const p=rec(v);if(!p||!uuid(p.id)||!bounded(p.name,160)||!bounded(p.category,100)||!['draft','published','hidden'].includes(String(p.status))||!Array.isArray(p.variants)||p.variants.length>20)throw Error('Invalid product.');
  const variants=p.variants.map(v=>{
   const a=rec(v);if(!a||!uuid(a.id)||!bounded(a.label,80)||!positive(a.priceMinor)||a.priceMinor>10000000000||!count(a.stock)||a.stock>1000000||!positive(a.revision))throw Error('Invalid variant.');
   return {id:a.id,label:a.label,priceMinor:a.priceMinor,stock:a.stock,revision:a.revision};
  });
  if(new Set(variants.map(a=>a.id)).size!==variants.length)throw Error('Duplicate variant.');
  return {id:p.id,name:p.name,category:p.category,status:p.status as HostedProduct['status'],variants};
 });
 if(new Set(products.map(p=>p.id)).size!==products.length)throw Error('Duplicate product.');
 return products;
}
export function prepareVariantChange(product:HostedProduct,variant:HostedVariant,price:string,stock:string):VariantChange{
 if(!product.variants.some(v=>v.id===variant.id&&v.revision===variant.revision)||!/^\d{1,9}(?:\.\d{1,2})?$/.test(price.trim())||!/^\d{1,7}$/.test(stock.trim()))throw Error('সঠিক মূল্য ও স্টক দিন।');
 const priceMinor=Math.round(Number(price)*100),quantity=Number(stock);
 if(!positive(priceMinor)||priceMinor>10000000000||!count(quantity)||quantity>1000000)throw Error('সঠিক মূল্য ও স্টক দিন।');
 if(priceMinor===variant.priceMinor&&quantity===variant.stock)throw Error('কোনো পরিবর্তন নেই।');
 return {productId:product.id,variantId:variant.id,revision:variant.revision,expectedStock:variant.stock,priceMinor,stock:quantity};
}
export function projectEditReceipt(raw:unknown,expected:HostedBinding,change:VariantChange){
 const x=rec(raw);if(!x||x.revision!==change.revision+1)throw Error('Change not verified. Refresh catalog.');
 return {summary:projectSummary(x.scope,expected),revision:x.revision as number};
}
