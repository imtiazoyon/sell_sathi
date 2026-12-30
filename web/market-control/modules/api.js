import {BASE,KEY,activeStore,storeGeneration,sameStore,primaryStore} from './config.js';
import {state} from './state.js';
import {session,currentAccess,logoutAccount} from './account-session.js';
import {ensureMain,matches,clearBinding} from './main-owner.js';
import {toast,requestRender} from './ui.js';
const allowed=new Set(['market_human_call_create','market_human_call_poll','market_human_call_action','market_human_call_history','market_voice_call_records','account_snapshot','account_action','market_chat_list','market_chat_history','market_chat_send','account_product_variant','account_coupons','account_coupon_save','account_agent_order','market_ai_instructions_save','market_chat_mark_read','market_chat_customer_history','market_notification_feed','controller_finance_report','controller_ai_usage_report','controller_backup_snapshot','controller_cost_save','controller_expense_add','controller_expense_void','account_bulk_catalog','controller_staff_owner_list','controller_staff_save','controller_staff_revoke']);
// Source of truth is always Market. The two Supabase projects never receive
// each other's tokens. SalesSathi owner and verified Market admin must match.
export async function rpc(n,args={},_account=true,guard=null){
 if(!allowed.has(n)||!session||state.role!=='admin')throw new Error('Market admin login required.');
 const source=activeStore().id,epoch=storeGeneration();
 if(n==='controller_ai_usage_report'&&source!==primaryStore())throw new Error('AI usage is only available for the configured primary Market.');
 const owner=await ensureMain(['account_action','market_chat_send','account_product_variant','account_coupon_save','account_agent_order','market_ai_instructions_save','market_chat_mark_read','controller_cost_save','controller_expense_add','controller_expense_void','account_bulk_catalog','controller_staff_owner_list','controller_staff_save','controller_staff_revoke','controller_backup_snapshot','controller_ai_usage_report'].includes(n));
 if(!sameStore(source,epoch)||!matches(owner)||state.data.email?.toLowerCase()!==owner.email)throw new Error('Market connection changed. Reconnect the admin account.');
 if(source!==primaryStore())await verifyStoreContract(source,epoch);
 return marketRequest(n,args,source,epoch,guard);
}
async function marketRequest(n,args,source=activeStore().id,epoch=storeGeneration(),guard=null){
 const token=await currentAccess();
 if(!sameStore(source,epoch)||(guard&&!guard()))throw Error('Website connection changed.');
 const r=await fetch(BASE+'/rest/v1/rpc/'+n,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});
 const j=await r.json().catch(()=>null);if(!sameStore(source,epoch)||(guard&&!guard()))throw Error('Website connection changed.');if(!r.ok)throw new Error(j?.message||'Market connection unavailable.');return j;
}
// Primary installed Market retains its current protocol. For a newly reviewed
// connector, require the pinned workspace and exact compatibility contract.
// Read-only check is repeated before secondary operations and on reconnect.
async function verifyStoreContract(source,epoch){
 if(source===primaryStore())return;
 try{
  const store=activeStore();
  if(!sameStore(source,epoch)||store.ownerAI!==false||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(store.workspaceId??''))throw Error('Website configuration review required.');
  const info=await marketRequest('controller_connector_identity',{},source,epoch);
  if(!sameStore(source,epoch)||info?.protocol!=='salessathi-market-controller'||info.version!==1||info.workspace_id!==store.workspaceId)throw Error('Website identity or compatibility check failed. Reconnect after backend review.');
 }catch(e){
  // No stale admin snapshot or credential may survive a failed secondary proof.
  // Never clear another connector after switching while a request was in flight.
  if(sameStore(source,epoch)){state.role=null;state.data={products:[],orders:[],audit:[]};state.pendingReq=null;clearBinding();await logoutAccount();}
  throw e;
 }
}
export async function establish(owner){
 const source=activeStore().id,epoch=storeGeneration();
 const current=await ensureMain(true);
 if(current.uid!==owner.uid||current.shop!==owner.shop)throw Error('Owner changed.');
 await verifyStoreContract(source,epoch);
 const next=await marketRequest('account_snapshot',{},source,epoch);
 if(!sameStore(source,epoch)||next?.role!=='admin'||next.email?.toLowerCase()!==current.email||!Array.isArray(next.products)||!Array.isArray(next.orders))throw Error('Use the verified Market administrator with the same owner email.');
 state.role='admin';state.data=next;return next;
}
export async function refresh(){
 const source=activeStore().id,epoch=storeGeneration();
 const next=await rpc('account_snapshot');
 if(next?.role!=='admin'||!Array.isArray(next.products)||!Array.isArray(next.orders))throw Error('Market administrator access required.');
 const main=await ensureMain();
 if(!sameStore(source,epoch)||next.email?.toLowerCase()!==main.email)throw Error('Market owner mismatch.');
 state.role='admin';state.data=next;return next;
}
export async function mutate(action,params,key=null,guard=null){
 if(guard&&!guard())throw Error('Website connection changed.');
 const source=activeStore().id,epoch=storeGeneration(),finger=JSON.stringify([source,state.role,action,params]);
 if(!key){if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};key=state.pendingReq.key;}
 const result=await rpc('account_action',{p_action:action,p_data:params,p_key:key},true,guard);
 if(sameStore(source,epoch)&&(!guard||guard())&&state.pendingReq?.key===key)state.pendingReq=null;return result;
}
export async function doAction(action,params,key=null){
 const result=await mutate(action,params,key);
 toast('Market updated. The storefront and both admin views use this same data.');
 try{await refresh();requestRender();}catch{toast('Action completed; refresh the dashboard for latest data.');}
 return result;
}
