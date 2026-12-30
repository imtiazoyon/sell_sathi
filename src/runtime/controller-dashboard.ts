import {subject} from './auth-storage.js';
import {parseShops,parseDashboard,type ControllerState,type ShopId,type Role} from './controller-state.js';
import type {Page} from './controller-router.js';
export const titles:Record<Page,string>={home:'বিক্রির সারাংশ',agent:'ব্যবসা এজেন্ট',products:'পণ্য ও স্টক',orders:'অর্ডার',analytics:'বিক্রির রিপোর্ট',notifications:'নোটিফিকেশন',coupons:'Coupon management',finance:'ব্যবসার হিসাব','ai-usage':'AI ব্যবহারের হিসাব',restock:'Stock ও Restock','bulk-catalog':'Bulk edit / Excel',settings:'সেটিংস',websites:'ওয়েবসাইট সংযোগ','ai-instructions':'AI Instructions',inbox:'Inbox','local-products':'পুরোনো নিজস্ব পণ্য','local-orders':'পুরোনো নিজস্ব অর্ডার'};
type Port={
 state:()=>ControllerState;rpc:(name:string,args?:unknown,guard?:()=>boolean)=>Promise<unknown>;access:()=>Promise<string>;
 note:(s?:string)=>void;show:(view:string)=>void;writeRoute:(replace?:boolean)=>void;drainRoute:()=>void;
 setMarketScope:(shop:ShopId,role:Role,access:()=>Promise<string>)=>void;selectMarket:()=>Promise<unknown>;loadMarket:()=>Promise<unknown>;connected:()=>boolean;
 loadFinance:(connected:boolean)=>Promise<unknown>;loadAiUsage:(connected:boolean)=>Promise<unknown>;initAgent:()=>void;loadMeta:(shop:ShopId)=>Promise<unknown>;
 listenCalls:()=>void;setMarketPage:(page:'chat'|'admin',tab?:'coupons'|'products')=>void;stopChat:()=>void;activateChat:()=>void;setNotificationOwner:(owner:boolean,connected:()=>boolean)=>void;
 clearPhotos:()=>void;loadPhotos:()=>Promise<unknown>;refreshNotifications:()=>Promise<unknown>|void;unmounts:ReadonlyArray<()=>void>;
 mountStoreContext:(node:HTMLElement,connected:boolean)=>void;views:Record<Page,()=>string>;mounts:Partial<Record<Page,(node:HTMLElement)=>void>>;
};
const el=(id:string)=>{const node=document.getElementById(id);if(!node)throw Error('Missing controller element: '+id);return node};
export function navCurrent(active:Page,button:unknown){
 return active===button||(['ai-usage','ai-instructions','websites','local-products','local-orders'].includes(active)&&button==='settings')||(['analytics','products','coupons','finance','restock','bulk-catalog'].includes(active)&&button==='home')?'page':'false';
}
export function createDashboard(p:Port){
 async function run(job:()=>Promise<unknown>){
  const s=p.state();if(s.busy)return;
  s.busy=true;document.body.setAttribute('aria-busy','true');p.note();
  try{await job()}catch(err){p.note(err instanceof Error?err.message:'কাজটি হয়নি। আবার চেষ্টা করুন।')}
  finally{s.busy=false;document.body.removeAttribute('aria-busy');p.drainRoute()}
 }
 function authenticatedScope(shop?:ShopId){
  const before=p.state(),token=before.session?.access_token,uid=subject(token);
  return ()=>{const s=p.state(),current=s.session?.access_token,now=subject(current);return !!token&&!!current&&!s.recoveryMode&&(!uid||uid===now)&&(shop===undefined||String(s.shop?.id)===String(shop))};
 }
 async function loadShops(){
  const s=p.state(),guard=authenticatedScope();
  const rows=parseShops(await p.rpc('ss_shops',{},guard));if(!guard())throw Error('অ্যাকাউন্ট পরিবর্তন হয়েছে।');s.shops=rows;
  if(!rows.length){s.shop=null;s.dash=null;p.show('shopgate');return}
  let lastShop:string|null=null;try{lastShop=sessionStorage.getItem('ss-last-shop')}catch{}
  const chosen=rows.find(x=>x.id===s.shop?.id)??rows.find(x=>String(x.id)===lastShop)??rows[0];s.shop=chosen;
  const select=el('shops');if(!(select instanceof HTMLSelectElement))throw Error('দোকানের তালিকা পাওয়া যায়নি।');
  select.replaceChildren(...rows.map(x=>{const option=document.createElement('option');option.value=String(x.id);option.textContent=x.name;return option}));
  select.value=String(chosen.id);
  try{sessionStorage.setItem('ss-last-shop',String(chosen.id))}catch{}
  await refresh();if(!guard())return;p.show('layout');p.writeRoute(true);
 }
 async function refresh(){
  const s=p.state(),shop=s.shop;if(!shop)throw Error('দোকান নির্বাচন করুন।');
  const guard=authenticatedScope(shop.id);
  const dash=parseDashboard(await p.rpc('ss_dashboard',{p_shop:shop.id},guard),shop.id);
  if(!guard())throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
  s.dash=dash;p.setMarketScope(shop.id,dash.role,p.access);
  if(s.page==='products')await p.selectMarket();else await p.loadMarket();
  if(!guard())return;
  if(s.page==='finance')await p.loadFinance(dash.role==='owner'&&p.connected());
  if(s.page==='ai-usage')await p.loadAiUsage(dash.role==='owner'&&p.connected());
  if(s.page==='agent')p.initAgent();
  if(s.page==='inbox'&&s.channel==='meta')await p.loadMeta(shop.id);
  if(!guard())return;
  el('shoplabel').textContent=shop.name+' · '+(dash.role==='owner'?'মালিক':'কর্মী');render();
 }
 function disposeDashboardViews(){for(const unmount of p.unmounts)unmount()}
 function render(){
  const s=p.state();if(!s.dash)return;
  p.listenCalls();
  const chatting=s.page==='inbox'&&s.channel==='website'&&p.connected();
  if(chatting)p.setMarketPage('chat');else{p.stopChat();p.setMarketPage('admin',s.page==='coupons'?'coupons':'products')}
  p.setNotificationOwner(s.dash.role==='owner',p.connected);
  p.clearPhotos();el('heading').textContent=titles[s.page];
  for(const b of Array.from(el('nav').querySelectorAll<HTMLElement>('[data-page]')))b.setAttribute('aria-current',navCurrent(s.page,b.dataset.page));
  disposeDashboardViews();const context=document.getElementById('active-store-context');
  if(context){if(s.dash.role==='owner'&&!s.page.startsWith('local-')&&(s.page!=='inbox'||s.channel==='website'))p.mountStoreContext(context,p.connected());else context.replaceChildren()}
  const content=el('content');content.innerHTML=p.views[s.page]();p.mounts[s.page]?.(content);
  if(chatting)p.activateChat();
  void p.loadPhotos();void p.refreshNotifications();
 }
 return {run,loadShops,refresh,disposeDashboardViews,render};
}
