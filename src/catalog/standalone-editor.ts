import {findProduct,sameRevision,productRequest,variantRequest,type Product} from './product-model';
export type DisplayProduct=Product&{rating:number;discount:number};
export function displayProduct(raw:unknown):DisplayProduct|null{
 if(!raw||typeof raw!=='object')return null;
 const row=raw as Record<string,unknown>,p=findProduct([raw],row.id);
 if(!p||typeof row.rating!=='number'||!Number.isFinite(row.rating)||row.rating<0||typeof row.discount!=='number'||!Number.isFinite(row.discount)||row.discount<0)return null;
 return {...p,rating:row.rating,discount:row.discount};
}
export function displayProducts(raw:unknown):DisplayProduct[]|null{
 if(!Array.isArray(raw))return null;
 const result:DisplayProduct[]=[],ids=new Set<number>();
 for(const v of raw){const p=displayProduct(v);if(!p||ids.has(p.id))return null;ids.add(p.id);result.push(p)}
 return result;
}
export const related=(p:DisplayProduct,all:DisplayProduct[])=>all.filter(x=>x.active&&x.id!==p.id&&x.category===p.category).sort((a,b)=>b.rating-a.rating).slice(0,4);
export const choices=(p:DisplayProduct,all:DisplayProduct[])=>p.active&&p.variant_family?all.filter(x=>x.active&&x.variant_family&&x.variant_family.toLowerCase()===p.variant_family!.toLowerCase()).sort((a,b)=>a.id-b.id):[];
export function createStandaloneEditor(deps:{context:()=>string|null;products:()=>unknown;modalOpen:()=>boolean}){
 type Draft={scope:string;product:Product|null};
 let draft:Draft|null=null;
 const reset=()=>{draft=null};
 function open(id:string|number|null){
  const scope=deps.context();if(!scope)throw Error('Market administrator required.');
  const p=id===null?null:findProduct(deps.products(),id);
  if(id!==null&&!p)throw Error('Product not found. Refresh and review.');
  draft={scope,product:p};return draft;
 }
 function current(editor:Draft|null){return !!editor&&draft===editor&&deps.modalOpen()&&deps.context()===editor.scope&&(!editor.product||sameRevision(findProduct(deps.products(),editor.product.id),editor.product))}
 function prepare(id:string|undefined,revision:string|undefined,data:FormData,variant=false){
  const editor=draft;
  if(!editor||!current(editor))throw Error('Product changed; refresh and review.');
  const p=editor.product;
  if(p?(String(p.id)!==id||String(p.revision)!==revision):(id!==''||revision!==undefined))throw Error('Product editor changed; refresh and review.');
  if(variant&&!p)throw Error('Market admin and product revision required.');
  const guard=()=>current(editor);
  return variant&&p?{kind:'variant' as const,args:variantRequest(p,data,id,revision),guard}:{kind:'product' as const,action:p?'product_edit':'product_add',params:productRequest(data,p),guard};
 }
 return {open,reset,prepare};
}
