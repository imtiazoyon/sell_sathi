import {normalSession} from './main-session.js';
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const str=(x:unknown)=>typeof x==='string'?x:'';
export type Owner={uid:string;shop:string;name:string;email:string;token:string};
export type Binding={uid:string;shop:string;store_id?:string;store_fingerprint?:string};
type Port={base:string;key:string;fetcher:typeof fetch;initialShop:string|null;recovery:()=>boolean;now:()=>number;readMain:()=>unknown;writeMain:(s:unknown)=>void;readBinding:()=>unknown;writeBinding:(s:Binding|null)=>void;activeStore:()=>string;primaryStore:()=>string;fingerprint:()=>string;lock:<T>(fn:()=>Promise<T>)=>Promise<T>};
export function createOwnerGate(p:Port){
 let shopId=p.initialShop,getMainAccess:(()=>Promise<unknown>)|null=null,generation=0,context:Owner|null=null,checkedAt=0,inFlight:Promise<Owner>|null=null;
 function reject():never{throw Error('মূল SalesSathi-তে দোকানের মালিক হিসেবে লগইন করে Market Control খুলুন।')}
 function configureMainScope(id:unknown,access:(()=>Promise<unknown>)|null){
  const next=id==null?null:String(id);if(shopId!==next||getMainAccess!==access){shopId=next;getMainAccess=access;context=null;checkedAt=0;generation++}
 }
 function clearBinding(){try{p.writeBinding(null)}catch{}context=null;checkedAt=0;generation++}
 function binding():Binding|null{
  const b=rec(p.readBinding());if(!b||!str(b.uid)||!str(b.shop))return null;
  return {uid:str(b.uid),shop:str(b.shop),store_id:str(b.store_id)||undefined,store_fingerprint:str(b.store_fingerprint)||undefined};
 }
 function bindOwner(c:Owner){p.writeBinding({uid:c.uid,shop:c.shop,store_id:p.activeStore(),store_fingerprint:p.fingerprint()})}
 function matches(c:Owner){const b=binding();return !!b&&b.uid===c.uid&&b.shop===c.shop&&(b.store_id||p.primaryStore())===p.activeStore()&&(b.store_fingerprint===p.fingerprint()||(!b.store_fingerprint&&p.activeStore()===p.primaryStore()))}
 async function call(path:string,method:string,body:unknown,token:string|null):Promise<unknown>{
  const r=await p.fetcher(p.base+path,{method,cache:'no-store',headers:{apikey:p.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===null?{}:{body:JSON.stringify(body)})});
  if(!r.ok)throw Object.assign(Error('SalesSathi permission check failed; আবার চেষ্টা করুন।'),{status:r.status});
  return r.json();
 }
 const read=()=>normalSession(p.readMain(),Math.floor(p.now()/1000),true);
 async function ensureMain(force=false):Promise<Owner>{
  if(!shopId||!/^\d{1,18}$/.test(shopId)||p.recovery())reject();
  const scope=shopId,gen=generation,access=getMainAccess;
  const valid=()=>gen===generation&&!p.recovery();
  if(access)await access();if(!valid())reject();
  const stored=read();if(!stored)reject();
  if(!force&&context?.token===stored.access_token&&p.now()-checkedAt<30000)return context;
  if(inFlight){await inFlight;if(!valid())reject();return ensureMain(force)}
  const task=(async()=>{
   let main=stored;
   if(!access&&main.expires_at<=p.now()/1000+60){
    if(!main.refresh_token)reject();
    main=await p.lock(async()=>{
     const current=read();if(!current||!valid())reject();
     if(current.refresh_token!==stored.refresh_token)return current;
     const raw=await call('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:current.refresh_token},null);
     if(!valid()||read()?.refresh_token!==current.refresh_token)reject();
     const fresh=normalSession(raw,Math.floor(p.now()/1000));if(!fresh?.refresh_token)reject();
     p.writeMain(fresh);return fresh;
    });
   }
   if(!valid())reject();
   const [u,shops]=await Promise.all([call('/auth/v1/user','GET',null,main.access_token),call('/rest/v1/rpc/ss_shops','POST',{},main.access_token)]);
   if(read()?.access_token!==main.access_token)reject();
   const user=rec(u),shop=Array.isArray(shops)?shops.map(rec).find(s=>s&&String(s.id)===scope&&s.role==='owner'):null;
   if(!valid()||!shop||!str(user?.id)||!str(user?.email)||!user?.email_confirmed_at)reject();
   const next={uid:str(user.id),shop:scope,name:str(shop.name),email:str(user.email).toLowerCase(),token:main.access_token};
   context=next;checkedAt=p.now();return next;
  })().finally(()=>{if(inFlight===task)inFlight=null});
  inFlight=task;return task;
 }
 return {configureMainScope,clearBinding,binding,bindOwner,matches,ensureMain};
}
