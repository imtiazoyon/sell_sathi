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
export type HostedTemplatePort={list:(guard:()=>boolean)=>Promise<unknown>;summary:(binding:HostedBinding,guard:()=>boolean)=>Promise<unknown>};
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
