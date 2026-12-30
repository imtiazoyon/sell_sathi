import {subject} from './auth-storage.js';
type R=Record<string,unknown>;
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
const errorText=(x:unknown)=>typeof x==='string'?x:undefined;
export type Session={access_token:string;refresh_token:string|null;expires_at:number};
export class HttpError extends Error{
 constructor(message:string,readonly status:number,readonly code?:string){super(message);this.name='HttpError'}
}
export function normalSession(raw:unknown,now:number,stored=false):Session|null{
 const o=rec(raw);if(typeof o?.access_token!=='string'||!o.access_token)return null;
 const refresh=typeof o.refresh_token==='string'&&o.refresh_token?o.refresh_token:null;
 const exp=typeof o.expires_at==='number'&&Number.isFinite(o.expires_at)?o.expires_at:stored?0:now+(typeof o.expires_in==='number'&&Number.isFinite(o.expires_in)?o.expires_in:3600);
 return {access_token:o.access_token,refresh_token:refresh,expires_at:exp};
}
export const invalidRefresh=(e:unknown)=>{
 const o=rec(e),code=errorText(o?.code),status=o?.status;
 return ['refresh_token_not_found','refresh_token_already_used','invalid_grant','session_not_found','invalid_refresh_token','bad_jwt'].includes(code??'')||status===401||(status===400&&/refresh token|invalid grant|session not found/i.test(errorText(o?.message)??''));
};
export function createHttp(base:string,key:string,fetcher:typeof fetch=fetch){
 return async(path:string,body:unknown={},token?:string|null,method='POST'):Promise<unknown>=>{
  const headers:Record<string,string>={apikey:key,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;
  const r=await fetcher(base+path,{method,headers,body:JSON.stringify(body??{}),cache:'no-store'}),raw:unknown=await r.json().catch(()=>null);
  if(!r.ok){const o=rec(raw);throw new HttpError(errorText(o?.msg)??errorText(o?.message)??errorText(o?.error_description)??'Request failed',r.status,errorText(o?.code)??errorText(o?.error_code))}
  return raw;
 };
}
type SessionPort={
 now:()=>number;read:()=>unknown;current:()=>unknown;assign:(s:Session|null)=>void;persist:(s:Session|null)=>void;onClear:()=>void;
 showAuth:()=>void;clearAuth:()=>void;reload:()=>void;lock:<T>(fn:()=>Promise<T>)=>Promise<T>;
 http:(path:string,body?:unknown,token?:string|null,method?:string)=>Promise<unknown>;
};
const changedSubject=(old:string,newer:string)=>{const a=subject(old),b=subject(newer);return !!a&&!!b&&a!==b};
export function createMainSession(p:SessionPort){
 let refreshing:Promise<string>|null=null;
 function setSession(raw:unknown){
  const next=normalSession(raw,p.now());if(raw!==null&&!next)throw Error('সঠিক সেশন পাওয়া যায়নি।');
  if(!next)p.onClear();p.assign(next);p.persist(next);
 }
 function storedSession(){try{return normalSession(p.read(),p.now(),true)}catch{return null}}
 function syncSession(){
  const saved=storedSession(),current=normalSession(p.current(),p.now(),true);
  if(saved){
   if(changedSubject(current?.access_token??'',saved.access_token)){p.reload();return false}
   if(saved.access_token!==current?.access_token||saved.refresh_token!==current?.refresh_token||saved.expires_at!==current?.expires_at)p.assign(saved);
   return true;
  }
  if(current){setSession(null);p.showAuth()}return false;
 }
 async function access(force=false):Promise<string>{
  if(!syncSession())throw Error('লগইন করুন।');
  const current=normalSession(p.current(),p.now(),true);if(!current)throw Error('লগইন করুন।');
  if(!force&&current.expires_at>p.now()+45)return current.access_token;
  if(!current.refresh_token){p.clearAuth();throw Error('সেশন শেষ হয়েছে। আবার লগইন করুন।')}
  if(refreshing)return refreshing;
  const old=current;
  const checkedLatest=()=>{const latest=storedSession();if(changedSubject(old.access_token,latest?.access_token??'')){p.reload();throw Error('অ্যাকাউন্ট পরিবর্তন হয়েছে।')}return latest};
  refreshing=p.lock(async()=>{
   const latest=checkedLatest();if(!latest)throw Error('সেশন শেষ হয়েছে।');
   if(latest.refresh_token!==old.refresh_token){p.assign(latest);return latest.access_token}
   const raw=await p.http('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token});
   const after=checkedLatest();if(!after){setSession(null);throw Error('সেশন শেষ হয়েছে।')}
   if(after.refresh_token!==old.refresh_token){p.assign(after);return after.access_token}
   const next=normalSession(raw,p.now());if(!next)throw Error('সঠিক সেশন পাওয়া যায়নি।');
   setSession(next);return next.access_token;
  }).catch((err:unknown)=>{
   const latest=checkedLatest();
   if(latest?.refresh_token&&latest.refresh_token!==old.refresh_token){p.assign(latest);return latest.access_token}
   if(invalidRefresh(err)){p.clearAuth();throw Error('সেশন শেষ হয়েছে। আবার লগইন করুন।')}
   throw err;
  }).finally(()=>{refreshing=null});
  return refreshing;
 }
 async function rpc(name:string,args:unknown={},guard:(()=>boolean)|null=null):Promise<unknown>{
  const token=await access();if(guard&&!guard())throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
  try{return await p.http('/rest/v1/rpc/'+name,args,token)}catch(err){
   const e=rec(err);if(e?.status!==401||e.code==='42501')throw err;
   const fresh=await access(true);if(guard&&!guard())throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
   return p.http('/rest/v1/rpc/'+name,args,fresh);
  }
 }
 return {setSession,storedSession,syncSession,access,rpc};
}
export type AuthMode='signup'|'signin'|'recover'|'reset';
export function authMessage(err:unknown,mode:AuthMode){
 const e=rec(err);
 if(e?.status===429||e?.code==='over_email_send_rate_limit')return 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';
 if(e?.code==='email_not_confirmed')return 'ইমেইল এখনো যাচাই হয়নি। ইনবক্সে যাচাই লিংক দেখুন।';
 if(e?.code==='email_address_not_authorized')return 'এই ফ্রি পরীক্ষায় শুধু অনুমোদিত প্রজেক্ট ইমেইলে বার্তা পাঠানো যায়।';
 if(mode==='signin'&&(e?.status===400||e?.status===401))return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।';
 if(e?.code==='weak_password')return 'আরও শক্তিশালী পাসওয়ার্ড দিন।';
 return 'কাজটি করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।';
}
export function parseAuthCallback(hash:string){
 const q=new URLSearchParams(hash.slice(1));
 if(q.get('error'))return {kind:'error'} as const;
 const access_token=q.get('access_token'),refresh_token=q.get('refresh_token');
 if(access_token&&refresh_token)return {kind:'session',recovery:q.get('type')==='recovery',data:{access_token,refresh_token,expires_in:Number(q.get('expires_in'))||3600}} as const;
 return {kind:'none'} as const;
}
