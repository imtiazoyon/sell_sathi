// Browser integration only; actual parsing, validation, state machine and view are typed.
import {state} from '../../../market-control/modules/state.js';
import {rpc,refresh} from '../../../market-control/modules/api.js';
import {MarketProducts} from '../../../market-products.js?v=controller-phase4';
import {activeStore,storeGeneration} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {controllerState} from '../../controller/state.js';
import {makeWorkbook,readCatalog} from '../../../catalog-sheet.js';
import {createBulkRuntime,paintBulk,unmountBulk} from '../../controller/typed/bulk-catalog-react.js';
function context(){
 if(controllerState.dash?.role!=='owner'||!MarketProducts.connected())return null;
 const owner=binding();if(!owner?.uid||!owner?.shop)return null;
 return JSON.stringify([activeStore().id,storeGeneration(),owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
}
function download(rows,name){
 const url=URL.createObjectURL(makeWorkbook(rows)),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const runtime=createBulkRuntime({context,products:()=>state.data.products,refresh,apply:(rows,key,guard)=>rpc('account_bulk_catalog',{p_rows:rows,p_key:key},true,guard),read:readCatalog,download,uuid:()=>crypto.randomUUID()});
export function resetBulkCatalog(){runtime.reset();unmountBulk();}
window.addEventListener('market-store-change',resetBulkCatalog);
export {unmountBulk};
export function bulkCatalogView(){return '<div data-bulk-catalog-react></div>';}
export function mountBulkCatalog(host){
 const node=host?.querySelector('[data-bulk-catalog-react]');if(!node)return;
 function paint(){
  try{paintBulk(node,runtime.view(),(id,checked)=>{runtime.select(id,checked);paint()});}
  catch(e){runtime.reset();paintBulk(node,null,()=>{},e instanceof Error?e.message:'Market product data unavailable.');}
 }
 paint();
}
export const bulkCatalogClick=d=>runtime.click(d);
export const bulkCatalogSubmit=(f,d)=>runtime.submit(f.dataset.form,d);
