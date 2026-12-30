import {authMessage,parseAuthCallback,normalSession,type Session} from './main-session.js';
import type {Route,Page,Channel} from './controller-router.js';
type State={busy:boolean;session:Session|null;recoveryMode:boolean;shop:unknown;dash:unknown;shops:unknown[];page:Page;channel:Channel;pendingRoute:Route|null;editing:unknown;requestKey:unknown;requestFingerprint:unknown};
type Port={state:()=>State;note:(text?:string)=>void;show:(view:string)=>void;setSession:(data:unknown)=>void;http:(path:string,body?:unknown,token?:string|null,method?:string)=>Promise<unknown>;access:()=>Promise<string>;markRecovery:(v:boolean)=>void;clearAuth:()=>void;run:(fn:()=>Promise<unknown>)=>Promise<unknown>|void;loadShops:()=>Promise<unknown>;disposeDashboardViews:()=>void;resetAnalytics:()=>void;routeFromHash:()=>Route;writeRoute:(replace?:boolean)=>void};
const element=(id:string)=>{const node=document.getElementById(id);if(!node)throw Error('Missing authentication element');return node};
const form=(id:string)=>{const e=element(id);if(!(e instanceof HTMLFormElement))throw Error('Missing authentication form');return e};
const input=(f:HTMLFormElement,name:string)=>{const e=f.elements.namedItem(name);if(!(e instanceof HTMLInputElement))throw Error('Missing authentication field');return e};
const submit=()=>{const e=element('auth-submit');if(!(e instanceof HTMLButtonElement))throw Error('Missing authentication submit');return e};
const status=(x:unknown)=>x!==null&&typeof x==='object'&&'status' in x?x.status:undefined;
export function createControllerAuthUI(p:Port){
 function switchMode(signingUp:boolean){
  const button=submit(),pass=input(form('auth-form'),'password'),check=input(form('auth-form'),'confirm');
  button.value=signingUp?'signup':'signin';button.textContent=signingUp?'ভেরিফিকেশন ইমেইল পাঠান':'লগইন করুন';
  element('password-label').textContent=signingUp?'নতুন পাসওয়ার্ড তৈরি করুন':'সেলসাথীর পাসওয়ার্ড';
  element('password-hint').textContent=signingUp?'কমপক্ষে ৮টি অক্ষর দিয়ে নতুন পাসওয়ার্ড বানান। Gmail-এর পাসওয়ার্ড নয়।':'';
  element('password-hint').hidden=!signingUp;element('auth-switch').textContent=signingUp?'আগেই অ্যাকাউন্ট আছে? লগইন করুন':'নতুন অ্যাকাউন্ট খুলুন';
  element('confirm-label').hidden=!signingUp;check.disabled=!signingUp;check.required=signingUp;element('forgot').hidden=signingUp;
  pass.autocomplete=signingUp?'new-password':'current-password';pass.value='';check.value='';pass.type='password';check.type='password';p.note();
 }
 function logout(){
  if(!confirm('আপনি কি নিশ্চিতভাবে লগআউট করতে চান?'))return;
  return p.run(async()=>{
   p.disposeDashboardViews();p.resetAnalytics();const s=p.state(),old=s.session?.access_token;
   p.setSession(null);p.markRecovery(false);s.shop=null;s.dash=null;s.shops=[];s.page='home';s.channel='website';s.pendingRoute=null;
   try{sessionStorage.removeItem('ss-last-shop')}catch{}p.writeRoute(true);
   s.editing=null;s.requestKey=null;s.requestFingerprint=null;element('content').replaceChildren();p.show('auth');
   if(old)await p.http('/auth/v1/logout?scope=local',{},old).catch(()=>null);
  });
 }
 function bindAuthUI(){
  const authForm=form('auth-form'),recoverForm=form('recover-form'),resetForm=form('reset-form');
  element('auth-switch').onclick=()=>{if(!p.state().busy)switchMode(submit().value!=='signup')};
  authForm.onsubmit=ev=>{
   ev.preventDefault();const d=new FormData(authForm),email=String(d.get('email')).trim(),password=String(d.get('password')),mode=submit().value==='signup'?'signup':'signin';
   if(mode==='signup'&&password!==String(d.get('confirm'))){p.note('দুইবার দেওয়া পাসওয়ার্ড একই হতে হবে।');return}
   p.run(async()=>{
    let data:unknown;
    try{
     if(mode==='signup'){
      data=await p.http('/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+'/live.html'),{email,password});authForm.reset();
      const leaked=normalSession(data,Math.floor(Date.now()/1000));
      if(!leaked){p.note('যদি এই ইমেইল যোগ করা যায়, ভেরিফিকেশন লিংক যাবে। ইনবক্স ও Spam দেখুন। লিংকে চাপলে সেলসাথীতে ফিরবেন।');return}
      p.note('ইমেইল যাচাই না করে লগইন করা যায় না। অ্যাডমিনকে ইমেইল যাচাই চালু রাখতে বলুন।');await p.http('/auth/v1/logout?scope=local',{},leaked.access_token).catch(()=>null);return;
     }
     data=await p.http('/auth/v1/token?grant_type=password',{email,password});authForm.reset();
    }catch(err){p.note(authMessage(err,mode));return}
    p.markRecovery(false);const s=p.state();s.page='home';s.channel='website';p.setSession(data);p.writeRoute(true);await p.loadShops();
   });
  };
  element('forgot').onclick=()=>{if(p.state().busy)return;input(recoverForm,'email').value=input(authForm,'email').value;p.show('recovergate');p.note()};
  element('recover-back').onclick=()=>{p.show('auth');p.note()};
  recoverForm.onsubmit=ev=>{ev.preventDefault();const email=input(recoverForm,'email').value.trim();p.run(async()=>{
   try{await p.http('/auth/v1/recover?redirect_to='+encodeURIComponent(location.origin+'/live.html'),{email});p.note('অ্যাকাউন্ট থাকলে ও অনুমোদন থাকলে রিসেট লিংক ইমেইলে পাঠানো হবে। Spam-ও দেখুন।')}
   catch(err){p.note(status(err)===429?authMessage(err,'recover'):'এখন রিসেট অনুরোধ করা যাচ্ছে না। পরে আবার চেষ্টা করুন।')}
  })};
  resetForm.onsubmit=ev=>{ev.preventDefault();const password=input(resetForm,'password').value,check=input(resetForm,'confirm').value;
   if(password!==check){p.note('দুইবার দেওয়া পাসওয়ার্ড একই হতে হবে।');return}
   p.run(async()=>{
    if(!p.state().recoveryMode||!p.state().session){p.clearAuth();p.note('রিসেট লিংক মেয়াদোত্তীর্ণ। আবার অনুরোধ করুন।');return}
    let token:string;try{token=await p.access();await p.http('/auth/v1/user',{password},token,'PUT')}catch(err){p.note(authMessage(err,'reset'));return}
    await p.http('/auth/v1/logout?scope=global',{},token).catch(()=>null);resetForm.reset();p.clearAuth();switchMode(false);p.note('পাসওয়ার্ড পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।');
   });
  };
  element('reset-back').onclick=()=>{p.clearAuth();p.note()};
  for(const b of Array.from(document.querySelectorAll<HTMLElement>('[data-logout]')))b.onclick=()=>{void logout()};
 }
 function bootstrapAuth(){
  const s=p.state(),callback=parseAuthCallback(location.hash);
  if(callback.kind==='error'){if(s.recoveryMode||!s.session)p.clearAuth();history.replaceState(null,'',location.pathname+location.search);p.note('লিংকটি মেয়াদোত্তীর্ণ বা ব্যবহার করা হয়েছে। আবার অনুরোধ করুন।')}
  else if(callback.kind==='session'){p.markRecovery(callback.recovery);p.setSession(callback.data);s.page='home';s.channel='website';history.replaceState(null,'',location.pathname+location.search)}
  else if(s.session){const route=p.routeFromHash();s.page=route.page;s.channel=route.channel}
  if(s.session&&s.recoveryMode)p.show('resetgate');
  else if(s.session)p.run(async()=>{try{await p.loadShops()}catch(e){if(p.state().session){p.note('সংযোগ পাওয়া যায়নি। আপনার লগইন সংরক্ষিত আছে। আবার চেষ্টা করুন।');const b=document.createElement('button');b.textContent='আবার চেষ্টা করুন';b.onclick=()=>{b.remove();bootstrapAuth()};form('auth-form').after(b)}else throw e}});
 }
 return {switchMode,logout,bindAuthUI,bootstrapAuth};
}
