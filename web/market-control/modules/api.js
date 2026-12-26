import {BASE,KEY} from './config.js';
import {state} from './state.js';
import {session,currentAccess} from './account-session.js';
import {ensureMain,matches} from './main-owner.js';
import {toast,requestRender} from './ui.js';
const allowed=new Set(['account_snapshot','account_action','market_chat_list','market_chat_history','market_chat_send','account_product_variant','account_coupons','account_coupon_save','account_agent_order','market_ai_instructions_save','market_chat_mark_read','market_chat_customer_history','market_notification_feed']);
// Source of truth is always Market. The two Supabase projects never receive
// each other's tokens. SalesSathi owner and verified Market admin must match.
export async function rpc(n,args={}){
 if(!allowed.has(n)||!session||state.role!=='admin')throw new Error('Market admin login required.');
 const owner=await ensureMain(['account_action','market_chat_send','account_product_variant','account_coupon_save','account_agent_order','market_ai_instructions_save','market_chat_mark_read'].includes(n));
 if(!matches(owner)||state.data.email?.toLowerCase()!==owner.email)throw new Error('Market connection changed. Reconnect the admin account.');
 return marketRequest(n,args);
}
async function marketRequest(n,args){
 const token=await currentAccess();
 const r=await fetch(BASE+'/rest/v1/rpc/'+n,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});
 const j=await r.json().catch(()=>null);if(!r.ok)throw new Error(j?.message||'Market connection unavailable.');return j;
}
export async function establish(owner){
 const current=await ensureMain(true);
 if(current.uid!==owner.uid||current.shop!==owner.shop)throw Error('Owner changed.');
 const next=await marketRequest('account_snapshot',{});
 if(next?.role!=='admin'||next.email?.toLowerCase()!==current.email||!Array.isArray(next.products))throw Error('Use the verified Market administrator with the same owner email.');
 state.role='admin';state.data=next;return next;
}
export async function refresh(){
 const next=await rpc('account_snapshot');
 if(next?.role!=='admin'||!Array.isArray(next.products))throw Error('Market administrator access required.');
 const main=await ensureMain();
 if(next.email?.toLowerCase()!==main.email)throw Error('Market owner mismatch.');
 state.role='admin';state.data=next;return next;
}
export async function mutate(action,params,key=null){
 const finger=JSON.stringify([state.role,action,params]);
 if(!key){if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};key=state.pendingReq.key;}
 const result=await rpc('account_action',{p_action:action,p_data:params,p_key:key});
 state.pendingReq=null;return result;
}
export async function doAction(action,params,key=null){
 const result=await mutate(action,params,key);
 toast('Market updated. The storefront and both admin views use this same data.');
 try{await refresh();requestRender();}catch{toast('Action completed; refresh the dashboard for latest data.');}
 return result;
}
