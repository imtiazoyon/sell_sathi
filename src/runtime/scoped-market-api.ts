import type {Connector} from './connector-runtime.js';
import type {Owner} from './main-owner.js';
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const email=(x:unknown)=>typeof x==='string'?x.toLowerCase():'';
const allowed=new Set(['ss_controller_template_catalog_v1','ss_controller_template_summary_v1','market_human_call_create','market_human_call_poll','market_human_call_action','market_human_call_history','market_voice_call_records','account_snapshot','account_action','market_chat_list','market_chat_history','market_chat_send','account_product_variant','account_coupons','account_coupon_save','account_agent_order','market_ai_instructions_save','market_chat_mark_read','market_chat_customer_history','market_notification_feed','controller_finance_report','controller_ai_usage_report','controller_backup_snapshot','controller_cost_save','controller_expense_add','controller_expense_void','account_bulk_catalog','controller_staff_owner_list','controller_staff_save','controller_staff_revoke']);
const forceOwner=new Set(['ss_controller_template_catalog_v1','ss_controller_template_summary_v1','account_action','market_chat_send','account_product_variant','account_coupon_save','account_agent_order','market_ai_instructions_save','market_chat_mark_read','controller_cost_save','controller_expense_add','controller_expense_void','account_bulk_catalog','controller_staff_owner_list','controller_staff_save','controller_staff_revoke','controller_backup_snapshot','controller_ai_usage_report']);
type Snapshot=R&{role:'admin';email:string;products:unknown[];orders:unknown[]};
function snapshot(raw:unknown):Snapshot|null{
 const x=rec(raw);if(!x||x.role!=='admin'||typeof x.email!=='string'||!Array.isArray(x.products)||!Array.isArray(x.orders))return null;
 return {...x,role:'admin',email:x.email,products:x.products,orders:x.orders};
}
type State={role:string|null;data:R;pendingReq:{finger:string;key:string}|null};
type Scope={source:string;epoch:number;account:number};
type Guard=(()=>boolean)|null;
type Port={connector:()=>Connector;epoch:()=>number;accountGeneration:()=>number;primaryStore:()=>string;sameStore:(id:string,epoch:number)=>boolean;state:()=>State;hasSession:()=>boolean;currentAccess:()=>Promise<string>;logoutAccount:()=>Promise<unknown>;ensureMain:(force?:boolean)=>Promise<Owner>;matches:(owner:Owner)=>boolean;clearBinding:()=>void;fetcher:typeof fetch;requestKey:()=>string;toast:(s:string)=>void;render:()=>void};
export function createScopedMarketApi(p:Port){
 const capture=():Scope=>({source:p.connector().id,epoch:p.epoch(),account:p.accountGeneration()});
 const same=(s:Scope)=>p.sameStore(s.source,s.epoch)&&p.accountGeneration()===s.account;
 const changed=()=>Error('Website connection changed.');
 async function marketRequest(n:string,args:unknown,scope:Scope,guard:Guard=null){
  if(!same(scope)||(guard&&!guard()))throw changed();
  const token=await p.currentAccess();if(!same(scope)||(guard&&!guard()))throw changed();
  const c=p.connector();
  const r=await p.fetcher(c.base+'/rest/v1/rpc/'+n,{method:'POST',headers:{apikey:c.key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});
  const raw:unknown=await r.json().catch(()=>null);
  if(!same(scope)||(guard&&!guard()))throw changed();
  if(!r.ok){const msg=rec(raw)?.message;throw Object.assign(Error(typeof msg==='string'?msg:'Market connection unavailable.'),{code:rec(raw)?.code})}
  return raw;
 }
 async function verifyStoreContract(scope:Scope){
  if(scope.source===p.primaryStore())return;
  try{
   const c=p.connector();
   if(!same(scope)||c.ownerAI!==false||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c.workspaceId??''))throw Error('Website configuration review required.');
   const info=rec(await marketRequest('controller_connector_identity',{},scope));
   if(!same(scope)||info?.protocol!=='salessathi-market-controller'||info.version!==1||info.workspace_id!==c.workspaceId)throw Error('Website identity or compatibility check failed. Reconnect after backend review.');
  }catch(e){
   if(same(scope)){const s=p.state();s.role=null;s.data={products:[],orders:[],audit:[]};s.pendingReq=null;p.clearBinding();await p.logoutAccount()}
   throw e;
  }
 }
 async function rpc(n:string,args:unknown={},_account=true,guard:Guard=null){
  const s=p.state();if(!allowed.has(n)||!p.hasSession()||s.role!=='admin')throw Error('Market admin login required.');
  const scope=capture();if((n==='ss_controller_template_summary_v1'||n==='ss_controller_template_catalog_v1')&&scope.source!==p.primaryStore())throw Error('Hosted templates require the configured primary Market.');if(n==='controller_ai_usage_report'&&scope.source!==p.primaryStore())throw Error('AI usage is only available for the configured primary Market.');
  const owner=await p.ensureMain(forceOwner.has(n));
  const verified=()=>same(scope)&&p.matches(owner)&&p.hasSession()&&p.state().role==='admin'&&email(p.state().data.email)===owner.email;
  if(!verified())throw Error('Market connection changed. Reconnect the admin account.');
  if(scope.source!==p.primaryStore())await verifyStoreContract(scope);
  return marketRequest(n,args,scope,()=>verified()&&(!guard||guard()));
 }
 async function establish(owner:Owner){
  const scope=capture(),current=await p.ensureMain(true);
  if(!same(scope)||current.uid!==owner.uid||current.shop!==owner.shop)throw Error('Owner changed.');
  await verifyStoreContract(scope);
  const next=snapshot(await marketRequest('account_snapshot',{},scope));
  if(!same(scope)||!next||email(next.email)!==current.email)throw Error('Use the verified Market administrator with the same owner email.');
  const s=p.state();s.role='admin';s.data=next;return next;
 }
 async function refresh(){
  const scope=capture(),next=snapshot(await rpc('account_snapshot'));if(!next)throw Error('Market administrator access required.');
  const main=await p.ensureMain();if(!same(scope)||!p.matches(main)||email(next.email)!==main.email)throw Error('Market owner mismatch.');
  const s=p.state();s.role='admin';s.data=next;return next;
 }
 async function mutate(action:string,params:unknown,key:string|null=null,guard:Guard=null){
  if(guard&&!guard())throw changed();const scope=capture(),s=p.state(),finger=JSON.stringify([scope.source,s.role,action,params]);
  if(!key){if(s.pendingReq?.finger!==finger)s.pendingReq={finger,key:p.requestKey()};key=s.pendingReq.key}
  const result=await rpc('account_action',{p_action:action,p_data:params,p_key:key},true,guard);
  if(same(scope)&&(!guard||guard())&&s.pendingReq?.key===key)s.pendingReq=null;return result;
 }
 async function doAction(action:string,params:unknown,key:string|null=null){
  const scope=capture(),result=await mutate(action,params,key);
  if(same(scope)){p.toast('Market updated. The storefront and both admin views use this same data.');try{await refresh();if(same(scope))p.render()}catch{if(same(scope))p.toast('Action completed; refresh the dashboard for latest data.')}}
  return result;
 }
 return {rpc,establish,refresh,mutate,doAction};
}
