import {readStored,writeStored,lockRefresh} from './auth-storage.js';
import {activeStore,primaryStore,connectorFingerprint} from './config.js';
// Market credentials never go to the main SalesSathi project. This gate reads only
// the signed-in main owner identity and memberships, not main-shop orders or products.
const BASE='https://gkugkjjgjamxqbfmbfzn.supabase.co',KEY='sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu';
const MAIN='ss-cloud-session-v1', BIND='ss-market-control-bind-v1';
let SHOP_ID=new URLSearchParams(location.search).get('shop'), getMainAccess=null, generation=0;
let context=null, checkedAt=0, inFlight=null;
const read=key=>readStored(key);
function reject(){throw new Error('মূল SalesSathi-তে দোকানের মালিক হিসেবে লগইন করে Market Control খুলুন।')}
// The full controller uses the URL scope. The main dashboard supplies the active
// shop and its canonical refresh function, preventing competing token refreshes.
export function configureMainScope(shopId,access){
 const next=shopId==null?null:String(shopId);
 if(SHOP_ID!==next||getMainAccess!==access){SHOP_ID=next;getMainAccess=access;context=null;checkedAt=0;generation++;}
}
export function clearBinding(){try{writeStored(BIND,null)}catch{}context=null;checkedAt=0}
export function binding(){return read(BIND)}
export function bindOwner(c){writeStored(BIND,{uid:c.uid,shop:c.shop,store_id:activeStore().id,store_fingerprint:connectorFingerprint()});}
export function matches(c){const b=binding();return !!b&&b.uid===c.uid&&b.shop===c.shop&&(b.store_id||primaryStore())===activeStore().id&&(b.store_fingerprint===connectorFingerprint()||(!b.store_fingerprint&&activeStore().id===primaryStore()))}
async function call(path,method,body,token){
 const r=await fetch(BASE+path,{method,cache:'no-store',headers:{apikey:KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===null?{}:{body:JSON.stringify(body)})});
 if(!r.ok){const e=new Error('SalesSathi permission check failed; আবার চেষ্টা করুন।');e.status=r.status;throw e;}
 return r.json();
}
export async function ensureMain(force=false){
 if(!SHOP_ID||!/^\d{1,18}$/.test(SHOP_ID)||sessionStorage.getItem('ss-recovery')==='1')reject();
 const scope=SHOP_ID, gen=generation;
 if(getMainAccess)await getMainAccess();
 if(gen!==generation)reject();
 const stored=read(MAIN);if(!stored?.access_token)reject();
 // Only reuse a short read cache if the primary token and owner context are unchanged.
 if(!force&&context&&context.token===stored.access_token&&Date.now()-checkedAt<30000)return context;
 if(inFlight){await inFlight;if(gen!==generation)reject();return ensureMain(force);}
 inFlight=(async()=>{
  let main=stored;
  if(!getMainAccess&&Number(main.expires_at)<=Date.now()/1000+60){
   if(!main.refresh_token)reject();
   main=await lockRefresh(MAIN,async()=>{
    const current=read(MAIN);if(!current?.access_token)reject();
    if(current.refresh_token!==stored.refresh_token)return current;
    const next=await call('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:current.refresh_token},null);
    if(read(MAIN)?.refresh_token!==current.refresh_token)reject();
    const fresh={access_token:next.access_token,refresh_token:next.refresh_token,expires_at:next.expires_at??Math.floor(Date.now()/1000)+(next.expires_in??3600)};
    if(!fresh.access_token||!fresh.refresh_token)reject();writeStored(MAIN,fresh);return fresh;
   });
  }
  const [user,shops]=await Promise.all([call('/auth/v1/user','GET',null,main.access_token),call('/rest/v1/rpc/ss_shops','POST',{},main.access_token)]);
  if(read(MAIN)?.access_token!==main.access_token)reject();
  const shop=Array.isArray(shops)&&shops.find(s=>String(s.id)===scope&&s.role==='owner');
  if(gen!==generation||!shop||!user?.id||!user?.email||!user.email_confirmed_at)reject();
  const next={uid:user.id,shop:scope,name:shop.name,email:user.email.toLowerCase(),token:main.access_token};
  context=next;checkedAt=Date.now();return next;
 })().finally(()=>{inFlight=null});
 return inFlight;
}
