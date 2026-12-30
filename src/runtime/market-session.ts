import {subject} from './auth-storage.js';
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const str=(v:unknown)=>typeof v==='string'?v:'';
export class AuthError extends Error{constructor(message:string,readonly code:string,readonly status:number){super(message);this.name='AuthError'}}
export type MarketSession={access_token:string;refresh_token:string;expires_at:number;recovery:boolean;store_id:string;store_fingerprint:string};
type Connector={id:string;base:string;key:string};
type Port={connector:()=>Connector;primary:()=>string;fingerprint:()=>string;epoch:()=>number;sameStore:(id:string,epoch:number)=>boolean;read:()=>unknown;write:(s:MarketSession|null)=>void;now:()=>number;redirect:()=>string;reload:()=>void;lock:<T>(job:()=>Promise<T>)=>Promise<T>;fetcher:typeof fetch;changed:(s:MarketSession|null,generation:number)=>void};
export function friendly(raw:unknown){
 const e=rec(raw);
 if(e?.code==='email_not_confirmed')return 'Verify your email first. Check your inbox and spam folder.';
 if(e?.code==='invalid_credentials')return 'Incorrect email or password.';
 if(e?.status===429)return 'Too many attempts. Please wait and try again.';
 if(e?.code==='email_address_not_authorized')return 'Email delivery is not enabled for this address yet. Contact support.';
 if(e?.code==='weak_password')return 'Use a stronger password.';
 return raw instanceof AuthError?'Could not complete authentication. Check your details and try again.':str(e?.message)||'Connection unavailable. Try again.';
}
export function createMarketSession(p:Port){
 let session:MarketSession|null=null,generation=0,refreshPromise:Promise<string>|null=null;
 const changed=(next:MarketSession|null,bump=false)=>{session=next;if(bump)generation++;p.changed(session,generation)};
 const scopeError=()=>new AuthError('Store connection changed.','invalid_session',401);
 function load(){
  try{
   const o=rec(p.read()),active=p.connector(),finger=p.fingerprint();
   if(!o||!str(o.access_token)||!str(o.refresh_token)||!Number.isFinite(o.expires_at))return null;
   if((o.store_id||p.primary())!==active.id||(o.store_fingerprint!==finger&&(o.store_fingerprint||active.id!==p.primary())))return null;
   return {access_token:str(o.access_token),refresh_token:str(o.refresh_token),expires_at:Number(o.expires_at),recovery:o.recovery===true,store_id:active.id,store_fingerprint:finger};
  }catch{return null}
 }
 function checked(value:MarketSession|null){
  const a=subject(session?.access_token??''),b=subject(value?.access_token??'');
  if(a&&b&&a!==b){p.reload();throw new AuthError('Account changed.','invalid_session',401)}return value;
 }
 function syncAccountSession(){
  const stored=checked(load());if(stored?.access_token!==session?.access_token||stored?.refresh_token!==session?.refresh_token||stored?.expires_at!==session?.expires_at)changed(stored,!!session!==!!stored);
  return session;
 }
 function storeChanged(){refreshPromise=null;changed(load(),true)}
 function cleanSession(raw:unknown,recovery=false):MarketSession{
  const o=rec(raw),access_token=str(o?.access_token),refresh_token=str(o?.refresh_token);
  if(!access_token||!refresh_token)throw new AuthError('Email verification required.','email_not_confirmed',400);
  const expires_at=Number(o?.expires_at)||Math.floor(p.now())+Number(o?.expires_in||3600);
  if(!Number.isFinite(expires_at))throw new AuthError('Invalid session.','invalid_session',400);
  return {access_token,refresh_token,expires_at,recovery,store_id:p.connector().id,store_fingerprint:p.fingerprint()};
 }
 function saveSession(value:MarketSession|null,refreshingSameAccount=false){
  if(value&&(value.store_id!==p.connector().id||value.store_fingerprint!==p.fingerprint()))throw scopeError();
  changed(value,!refreshingSameAccount);p.write(value);
 }
 async function authRequest(path:string,data:unknown,access:string|null=null,method='POST'){
  const connector=p.connector(),epoch=p.epoch();
  const r=await p.fetcher(connector.base+'/auth/v1/'+path,{method,cache:'no-store',headers:{apikey:connector.key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},...(data===null?{}:{body:JSON.stringify(data)})});
  const raw:unknown=await r.json().catch(()=>null);
  if(!p.sameStore(connector.id,epoch))throw scopeError();
  if(!r.ok){const o=rec(raw);throw new AuthError(str(o?.msg)||str(o?.message)||'Authentication unavailable. Try again.',str(o?.error_code)||str(o?.code),r.status)}return raw;
 }
 async function signIn(email:string,password:string){const gen=generation,j=await authRequest('token?grant_type=password',{email,password});if(gen!==generation)throw scopeError();saveSession(cleanSession(j))}
 async function signUp(name:string,email:string,password:string){
  const j=await authRequest('signup?redirect_to='+encodeURIComponent(p.redirect()),{email,password,data:{name}});
  if(rec(j)?.access_token)throw new AuthError('Email confirmation is not enabled in the project.','verification_disabled',409);
 }
 const recover=(email:string)=>authRequest('recover?redirect_to='+encodeURIComponent(p.redirect()),{email});
 const resend=(email:string)=>authRequest('resend?redirect_to='+encodeURIComponent(p.redirect()),{type:'signup',email});
 async function currentAccess():Promise<string>{
  const old=syncAccountSession();if(!old)throw new AuthError('Please log in.','invalid_session',401);
  if(old.expires_at>p.now()+60)return old.access_token;if(refreshPromise)return refreshPromise;
  const id=p.connector().id,epoch=p.epoch(),gen=generation,still=()=>p.sameStore(id,epoch)&&generation===gen;
  const task=Promise.resolve().then(()=>p.lock(async()=>{
   try{
    if(!still())throw scopeError();
    const before=checked(load());if(!before)throw new AuthError('Session ended.','invalid_session',401);
    if(before.refresh_token!==old.refresh_token){changed(before);return before.access_token}
    const j=await authRequest('token?grant_type=refresh_token',{refresh_token:old.refresh_token});
    if(!still())throw scopeError();
    const latest=checked(load());if(!latest)throw new AuthError('Session ended.','invalid_session',401);
    if(latest.refresh_token!==old.refresh_token){changed(latest);return latest.access_token}
    const next=cleanSession(j,old.recovery);saveSession(next,true);return next.access_token;
   }catch(e){
    if(!still())throw e;
    const latest=checked(load());if(latest?.refresh_token&&latest.refresh_token!==old.refresh_token){changed(latest);return latest.access_token}
    if(session===old&&e instanceof AuthError&&(['refresh_token_not_found','refresh_token_already_used','session_not_found','invalid_grant'].includes(e.code)||e.status===401))saveSession(null);
    throw e;
   }
  })).finally(()=>{if(refreshPromise===task)refreshPromise=null});
  refreshPromise=task;return task;
 }
 async function logoutAccount(){const old=syncAccountSession();if(!old){changed(null,true);return}saveSession(null);try{await authRequest('logout?scope=local',null,old.access_token)}catch{}}
 function handleRedirect(hash:string,searchRaw:string,strip:()=>void){
  const q=new URLSearchParams(hash.slice(1)),search=new URLSearchParams(searchRaw);
  if(!q.has('access_token')&&!q.has('error')&&!search.has('error'))return null;
  strip();if(q.has('error')||search.has('error'))return 'error';
  if(q.has('access_token')&&q.has('refresh_token')){
   try{const next=cleanSession({access_token:q.get('access_token'),refresh_token:q.get('refresh_token'),expires_at:q.get('expires_at'),expires_in:q.get('expires_in')},q.get('type')==='recovery');saveSession(next);return next.recovery?'recovery':'confirmed'}catch{return 'error'}
  }return 'error';
 }
 async function updatePassword(password:string){
  if(!session?.recovery)throw new AuthError('Request a fresh reset link.','invalid_session',401);
  const gen=generation,token=await currentAccess();if(gen!==generation)throw scopeError();
  await authRequest('user',{password},token,'PUT');if(gen!==generation)throw scopeError();await logoutAccount();
 }
 changed(load());
 return {syncAccountSession,storeChanged,saveSession,signIn,signUp,recover,resend,currentAccess,logoutAccount,handleRedirect,updatePassword};
}
