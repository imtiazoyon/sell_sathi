// Standalone admin product views use React and the shared strict catalog model.
import {state} from './state.js';
import {showModal,run,closeModal,toast,requestRender,modal} from './ui.js';
import {mutate,refresh,rpc} from './api.js';
import {activeStore,storeGeneration} from './config.js';
import {session,accountGeneration} from './account-session.js';
import {binding} from './main-owner.js';
import {createStandaloneEditor,displayProduct,displayProducts,findProduct,sameRevision,photo,safeImg,variantLabel,paintStandaloneForm,paintStandaloneDetail,unmountProductModal} from '../../modules/controller/typed/standalone-catalog-react.js';
export {safeImg,photo,variantLabel};
export function product(id){return state.data.products.find(p=>Number(p.id)===Number(id))}
function context(){
 if(state.role!=='admin'||!session)return null;
 const owner=binding();if(!owner?.uid||!owner.shop)return null;
 return JSON.stringify([activeStore().id,storeGeneration(),accountGeneration,owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
}
const editor=createStandaloneEditor({context,products:()=>state.data.products,modalOpen:()=>!!modal?.open});
function cleanup(){editor.reset();unmountProductModal()}
export function resetProductEditor(){cleanup()}
export function detail(raw){
 const p=displayProduct(raw),all=displayProducts(state.data.products);
 if(!p||!all)return;
 showModal('<div data-standalone-product-modal></div>',host=>{
  paintStandaloneDetail(host.querySelector('[data-standalone-product-modal]'),p,all,state.role==='buyer');return cleanup;
 });
}
export function productForm(p=null){
 const all=displayProducts(state.data.products);if(!all)throw Error('Product data could not be verified.');
 if(!context())throw Error('Market administrator required.');
 showModal('<div data-standalone-product-modal></div>',host=>{
  const selected=editor.open(p?.id??null);
  paintStandaloneForm(host.querySelector('[data-standalone-product-modal]'),selected.product,all);return cleanup;
 });
}
async function after(status,source){
 if(context()!==source)return;
 closeModal();toast(status);
 try{await refresh();}catch{if(context()===source)toast('Change saved. Refresh to view it.');}
 if(context()===source)requestRender();
}
export function handleProductsClick(e,d){
 if(d.variantSku){const p=product(d.variantSku);if(p?.active===true&&p.variant_family)detail(p);return true}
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
export function handleProductsSubmit(f,d){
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
