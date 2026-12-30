// Compatibility bridge; financial arithmetic and actual view are in strict TS/React.
import {buildRestock,initialRestock,scopeRestock,restockClick,restockSearch,paintRestock,unmountRestock} from '../../controller/typed/restock-react.js';
export {buildRestock,unmountRestock};
let ui=initialRestock();
export function resetRestock(){unmountRestock();ui=initialRestock();}
export function restockView(){return '<div data-restock-react></div>';}
export function mountRestockView(host,snapshot,scope){
 const node=host?.querySelector('[data-restock-react]');if(!node)return;
 ui=scopeRestock(ui,scope);
 const complete=Array.isArray(snapshot?.products)&&Array.isArray(snapshot?.orders);
 paintRestock(node,complete?buildRestock(snapshot,ui.days):null,ui,complete?snapshot.orders.length:0);
}
if(typeof window!=='undefined')window.addEventListener('market-store-change',resetRestock);
export function handleRestockClick(d,render){
 const next=restockClick(ui,d);if(!next)return false;
 ui=next;render();
 if(d.restockProduct!==undefined)document.getElementById('restock-detail')?.scrollIntoView({block:'start'});
 return true;
}
export function handleRestockSearch(form,data,render){
 if(form.dataset.form!=='restock-search')return false;
 ui=restockSearch(ui,data.get('q'));render();return true;
}
