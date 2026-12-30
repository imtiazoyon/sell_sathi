// Private owner-only Finance route. The SQL report remains authoritative.
// Report, selection and retry keys exist only in this scoped view's memory.
import {rpc} from '../../../market-control/modules/api.js';
import {state as MarketState} from '../../../market-control/modules/state.js';
import {session,accountGeneration} from '../../../market-control/modules/account-session.js';
import {activeStore,storeGeneration,primaryStore} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {subject} from '../../../market-control/modules/auth-storage.js';
import {controllerState} from '../../controller/state.js';
import {decodeFinance,financePeriod,costRequest,costReceipt,expenseRequest,expenseReceipt,expenseVoidReceipt,paintFinance,unmountFinanceView} from '../../controller/typed/finance-react.js';
let report=null,reportScope=null,days=30,selected=null,pending=null,generation=0;
const scope=()=>{
 const b=binding();
 if(controllerState.page!=='finance'||controllerState.dash?.role!=='owner'||!controllerState.shop||controllerState.recoveryMode||!controllerState.session||!session||session.recovery||MarketState.role!=='admin'||!MarketState.data?.email||!b||String(b.shop)!==String(controllerState.shop.id)||(b.store_id||primaryStore())!==activeStore().id)return null;
 return JSON.stringify([String(controllerState.shop.id),b.uid,subject(controllerState.session.access_token),activeStore().id,storeGeneration(),accountGeneration,subject(session.access_token),MarketState.data.email,b.store_fingerprint||'']);
};
const current=(seq,key)=>!!key&&generation===seq&&scope()===key;
const eligible=()=>!!report&&reportScope===scope()&&!!reportScope;
export {unmountFinanceView};
export function resetFinance(){
 generation++;report=null;reportScope=null;days=30;selected=null;pending=null;
 unmountFinanceView();
}
export async function loadFinance(connected){
 const seq=++generation,key=connected?scope():null,period=days;
 report=null;reportScope=null;
 if(!key)return;
 const guard=()=>current(seq,key)&&days===period;
 try{
  const next=await rpc('controller_finance_report',{p_days:period},true,guard);
  if(!guard())return;
  const decoded=decodeFinance(next,period);
  if(decoded){report=decoded;reportScope=key;if(!decoded.products.some(p=>p.id===selected))selected=null;}
 }catch{/* Never leave another store's report visible after a failed load. */}
}
export function financeView(){return '<div data-controller-finance-react></div>';}
export function mountFinanceView(host,connected,owner){
 const node=host?.querySelector('[data-controller-finance-react]');if(!node)return;
 paintFinance(node,!owner?{kind:'denied'}:!connected||!scope()?{kind:'disconnected'}:!eligible()?{kind:'loading'}:{kind:'ready',report,selected,days});
}
export function changeFinance(input){
 if(input.id!=='finance-product'||!eligible())return false;
 const id=Number(input.value);selected=report.products.some(p=>p.id===id)?id:null;return true;
}
export async function financeClick(d,connected){
 const key=scope(),seq=generation;
 if(!connected()||!key)throw Error('Market Owner connection required.');
 const guard=()=>current(seq,key)&&connected();
 if(d.financeDays!==undefined){
  const n=financePeriod(d.financeDays);if(n===null)throw Error('Invalid period');
  days=n;
 }else if(d.financeVoid!==undefined){
  const item=eligible()?report.expense_rows.find(e=>e.id===d.financeVoid&&!e.voided):null;
  if(!item)throw Error('খরচটি আর পাওয়া যাচ্ছে না।');
  if(!confirm('এই খরচ হিসাব থেকে বাতিল করবেন? রেকর্ড ইতিহাসে থাকবে।'))return;
  if(!guard())throw Error('Market connection changed.');
  const receipt=await rpc('controller_expense_void',{p_id:item.id},true,guard);
  if(!expenseVoidReceipt(receipt,item.id))throw Error('Invalid expense receipt. Refresh and verify.');
 }else if(d.financeRefresh===undefined)return;
 if(guard())await loadFinance(true);
}
export async function financeSubmit(form,data,submitter,connected){
 const key=scope(),seq=generation;
 if(!connected()||!key||!eligible()||!form.isConnected)throw Error('Market Owner connection required.');
 const guard=()=>current(seq,key)&&connected();
 if(form.dataset.form==='finance-cost'){
  const clear=submitter?.value==='clear';
  const {request,previous}=costRequest(report,form.dataset.product,form.dataset.revision,data,clear);
  if(clear&&!confirm('ভবিষ্যতের অর্ডারের জন্য ক্রয়মূল্য অজানা করবেন? পুরোনো অর্ডারের হিসাব বদলাবে না।'))return;
  if(!guard())throw Error('Market connection changed.');
  const receipt=await rpc('controller_cost_save',request,true,guard);
  if(!costReceipt(receipt,request,previous))throw Error('Invalid purchase cost receipt. Refresh and verify.');
 }else if(form.dataset.form==='finance-expense'){
  const args=expenseRequest(report,data),finger=JSON.stringify([key,args]);
  if(pending?.finger!==finger)pending={finger,key:crypto.randomUUID()};
  const id=pending.key;
  const receipt=await rpc('controller_expense_add',{...args,p_key:id},true,guard);
  if(!expenseReceipt(receipt,id))throw Error('Invalid expense receipt. Refresh and verify.');
  if(guard()&&pending?.key===id)pending=null;
 }else throw Error('Invalid Finance request');
 if(guard())await loadFinance(true);
}
// Store changes invalidate all private projections and retry keys immediately.
if(typeof window!=='undefined')window.addEventListener('market-store-change',resetFinance);
