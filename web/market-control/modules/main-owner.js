// Main identity only; Market tokens never go to Main.
import {readStored,writeStored,lockRefresh} from './auth-storage.js';
import {activeStore,primaryStore,connectorFingerprint} from './config.js';
import {createOwnerGate} from '../../modules/controller/typed/main-owner-runtime.js';
const BASE='https://gkugkjjgjamxqbfmbfzn.supabase.co',KEY='sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu';
const MAIN='ss-cloud-session-v1',BIND='ss-market-control-bind-v1';
const gate=createOwnerGate({base:BASE,key:KEY,fetcher:(...args)=>fetch(...args),initialShop:new URLSearchParams(location.search).get('shop'),
 recovery:()=>sessionStorage.getItem('ss-recovery')==='1',now:()=>Date.now(),readMain:()=>readStored(MAIN),writeMain:s=>writeStored(MAIN,s),
 readBinding:()=>readStored(BIND),writeBinding:s=>writeStored(BIND,s),activeStore:()=>activeStore().id,primaryStore:()=>primaryStore(),
 fingerprint:()=>connectorFingerprint(),lock:fn=>lockRefresh(MAIN,fn)});
export const {configureMainScope,clearBinding,binding,bindOwner,matches,ensureMain}=gate;

// Only this Main origin receives the existing Main access token. Authorization
// is repeated in the exact shop-scoped RPC on every read.
export async function readHostedTemplateBindings(owner,guard){
 if(!guard()||!matches(owner))throw Error('Controller connection changed.');
 const r=await fetch(BASE+'/rest/v1/rpc/ss_controller_template_connections_v1',{method:'POST',cache:'no-store',headers:{apikey:KEY,Authorization:'Bearer '+owner.token,'Content-Type':'application/json'},body:JSON.stringify({p_shop:owner.shop})});
 const data=await r.json().catch(()=>null);
 if(!guard()||!matches(owner))throw Error('Controller connection changed.');
 if(!r.ok)throw Error('Hosted website mapping unavailable. Reconnect or refresh.');
 return data;
}
