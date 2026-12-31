import type * as M from '../business/finance.js';
import type {ControllerState} from './controller-state.js';
import type {paintFinance} from '../ui/finance.js';
type Port=Pick<typeof M,'decodeFinance'|'financePeriod'|'costRequest'|'costReceipt'|'expenseRequest'|'expenseReceipt'|'expenseVoidReceipt'>&{rpc:(name:string,args:unknown,auth:boolean,guard:()=>boolean)=>Promise<unknown>;MarketState:{role:string|null;data:{email?:unknown}};session:()=>{access_token:string;recovery?:boolean}|null;generation:()=>number;activeStore:()=>{id:string};storeGeneration:()=>number;primaryStore:()=>string;binding:()=>{shop:string;uid:string;store_id?:string;store_fingerprint?:string}|null;subject:(v:unknown)=>string|null;controllerState:ControllerState;paintFinance:typeof paintFinance;unmountFinanceView:()=>void};
export function createFinanceRuntime(p:Port){
const {rpc,MarketState,activeStore,storeGeneration,primaryStore,binding,subject,controllerState,decodeFinance,financePeriod,costRequest,costReceipt,expenseRequest,expenseReceipt,expenseVoidReceipt,paintFinance,unmountFinanceView}=p;
let report:M.FinanceReport|null=null,reportScope:string|null=null,days:M.Period=30,selected:number|null=null,pending:{finger:string;key:string}|null=null,generation=0;
const scope=()=>{
 const b=binding(),session=p.session();
 if(controllerState.page!=='finance'||controllerState.dash?.role!=='owner'||!controllerState.shop||controllerState.recoveryMode||!controllerState.session||!session||session.recovery||MarketState.role!=='admin'||!MarketState.data?.email||!b||String(b.shop)!==String(controllerState.shop.id)||(b.store_id||primaryStore())!==activeStore().id)return null;
 return JSON.stringify([String(controllerState.shop.id),b.uid,subject(controllerState.session.access_token),activeStore().id,storeGeneration(),p.generation(),subject(session.access_token),MarketState.data.email,b.store_fingerprint||'']);
};
const current=(seq:number,key:string|null)=>!!key&&generation===seq&&scope()===key;
const eligible=()=>!!report&&reportScope===scope()&&!!reportScope;

function resetFinance(){
 generation++;report=null;reportScope=null;days=30;selected=null;pending=null;
 unmountFinanceView();
}
async function loadFinance(connected:boolean){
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
function financeView(){return '<div data-controller-finance-react></div>';}
function mountFinanceView(host:HTMLElement|null,connected:boolean,owner:boolean){
 const node=host?.querySelector<HTMLElement>('[data-controller-finance-react]');if(!node)return;
 paintFinance(node,!owner?{kind:'denied'}:!connected||!scope()?{kind:'disconnected'}:!eligible()||!report?{kind:'loading'}:{kind:'ready',report,selected,days});
}
function changeFinance(input:HTMLInputElement|HTMLSelectElement){
 if(input.id!=='finance-product'||!eligible()||!report)return false;
 const id=Number(input.value);selected=report.products.some(p=>p.id===id)?id:null;return true;
}
async function financeClick(d:DOMStringMap,connected:()=>boolean){
 const key=scope(),seq=generation;
 if(!connected()||!key)throw Error('Market Owner connection required.');
 const guard=()=>current(seq,key)&&connected();
 if(d.financeDays!==undefined){
  const n=financePeriod(d.financeDays);if(n===null)throw Error('Invalid period');
  days=n;
 }else if(d.financeVoid!==undefined){
  const item=eligible()&&report?report.expense_rows.find(e=>e.id===d.financeVoid&&!e.voided):null;
  if(!item)throw Error('খরচটি আর পাওয়া যাচ্ছে না।');
  if(!confirm('এই খরচ হিসাব থেকে বাতিল করবেন? রেকর্ড ইতিহাসে থাকবে।'))return;
  if(!guard())throw Error('Market connection changed.');
  const receipt=await rpc('controller_expense_void',{p_id:item.id},true,guard);
  if(!expenseVoidReceipt(receipt,item.id))throw Error('Invalid expense receipt. Refresh and verify.');
 }else if(d.financeRefresh===undefined)return;
 if(guard())await loadFinance(true);
}
async function financeSubmit(form:HTMLFormElement,data:FormData,submitter:HTMLButtonElement|HTMLInputElement|null,connected:()=>boolean){
 const key=scope(),seq=generation;
 if(!connected()||!key||!eligible()||!report||!form.isConnected)throw Error('Market Owner connection required.');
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

return {resetFinance,loadFinance,financeView,mountFinanceView,changeFinance,financeClick,financeSubmit};
}
