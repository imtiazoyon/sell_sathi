import type {Product} from '../catalog/product-model.js';
import type * as M from '../catalog/product-model.js';
import type * as E from '../catalog/standalone-editor.js';
import type * as V from '../ui/standalone-catalog.js';
type Port=Pick<typeof M,'findProduct'|'sameRevision'|'photo'>&Pick<typeof E,'createStandaloneEditor'|'displayProduct'|'displayProducts'>&Pick<typeof V,'paintStandaloneForm'|'paintStandaloneDetail'|'unmountProductModal'>&{state:{role:string|null;data:{products:unknown[]};pendingReq:{finger:string;key:string}|null};context:()=>string|null;modal:HTMLDialogElement|null;showModal:(html:string,mount:(host:HTMLElement)=>()=>void)=>void;closeModal:()=>void;run:(fn:()=>Promise<unknown>)=>unknown;toast:(s:string)=>void;requestRender:()=>void;mutate:(action:string,params:unknown,key:null,guard:()=>boolean)=>Promise<unknown>;refresh:()=>Promise<unknown>;rpc:(name:string,args:unknown,auth:boolean,guard:()=>boolean)=>Promise<unknown>};
export function createStandaloneProducts(p:Port){
const {state,context,modal,showModal,closeModal,run,toast,requestRender,mutate,refresh,rpc,createStandaloneEditor,displayProduct,displayProducts,findProduct,sameRevision,photo,paintStandaloneForm,paintStandaloneDetail,unmountProductModal}=p;
function product(id:unknown){return state.data.products.find((row):row is Record<string,unknown>=>!!row&&typeof row==='object'&&Number((row as Record<string,unknown>).id)===Number(id))}
const editor=createStandaloneEditor({context,products:()=>state.data.products,modalOpen:()=>!!modal?.open});
function cleanup(){editor.reset();unmountProductModal()}
function resetProductEditor(){cleanup()}
function detail(raw:unknown){
 const p=displayProduct(raw),all=displayProducts(state.data.products);
 if(!p||!all)return;
 showModal('<div data-standalone-product-modal></div>',host=>{
  paintStandaloneDetail(host.querySelector<HTMLElement>('[data-standalone-product-modal]')!,p,all,state.role==='buyer');return cleanup;
 });
}
function productForm(p:Product|null=null){
 const all=displayProducts(state.data.products);if(!all)throw Error('Product data could not be verified.');
 if(!context())throw Error('Market administrator required.');
 showModal('<div data-standalone-product-modal></div>',host=>{
  const selected=editor.open(p?.id??null);
  paintStandaloneForm(host.querySelector<HTMLElement>('[data-standalone-product-modal]')!,selected.product,all);return cleanup;
 });
}
async function after(status:string,source:string){
 if(context()!==source)return;
 closeModal();toast(status);
 try{await refresh();}catch{if(context()===source)toast('Change saved. Refresh to view it.');}
 if(context()===source)requestRender();
}
function handleProductsClick(_e:Event,d:DOMStringMap){
 if(d.variantSku){const p=product(d.variantSku);if(p&&p.active===true&&p.variant_family)detail(p);return true}
 if(d.newProduct!==undefined){productForm();return true}
 if(d.edit){const p=findProduct(state.data.products,d.edit);if(p)productForm(p);return true}
 if(d.visibility||d.delete){
  const p=findProduct(state.data.products,d.visibility||d.delete),source=context(),del=!!d.delete;
  if(!p||!source)return true;
  if(!confirm(del?'Delete '+p.title+' from the store and admin catalog? Existing order history will be preserved.':(p.active?'Hide ':'Show ')+p.title+' in this test store?'))return true;
  const guard=()=>context()===source&&sameRevision(findProduct(state.data.products,p.id),p);
  run(async()=>{if(!guard())throw Error('Product changed; refresh and review.');await mutate(del?'product_delete':'product_hide',{id:p.id,revision:p.revision,...(del?{}:{active:!p.active})},null,guard);await after('Market updated. The storefront and both admin views use this same data.',source)});
  return true;
 }
 return false;
}
function handleProductsSubmit(f:HTMLFormElement,d:FormData){
 if(f.dataset.form!=='product'&&f.dataset.form!=='product-variant')return false;
 run(async()=>{
  const source=context(),request=editor.prepare(f.dataset.id,f.dataset.revision,d,f.dataset.form==='product-variant');
  if(!source||!request.guard())throw Error('Product changed; refresh and review.');
  if(request.kind==='variant'){
   const finger=JSON.stringify(['product_variant',request.args]);
   if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};
   const key=state.pendingReq.key;
   await rpc('account_product_variant',{...request.args,p_key:key},true,request.guard);
   if(state.pendingReq?.key===key)state.pendingReq=null;
   await after('Variant details saved.',source);
  }else{
   const img=await photo(d.get('photo'));if(!request.guard())throw Error('Product changed; refresh and review.');
   if(img)request.params.image=img;
   await mutate(request.action,request.params,null,request.guard);
   await after('Product saved.',source);
  }
 });
 return true;
}

return {product,detail,productForm,resetProductEditor,handleProductsClick,handleProductsSubmit};
}
