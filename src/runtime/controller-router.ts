// Controller history and foreground polling. No cross-origin navigation or credential storage.
export const pages=['home','agent','products','orders','analytics','notifications','coupons','finance','ai-usage','restock','bulk-catalog','settings','websites','ai-instructions','inbox','local-products','local-orders'] as const;
export const channels=['website','whatsapp','meta','instagram'] as const;
export type Page=typeof pages[number];export type Channel=typeof channels[number];
const isPage=(x:unknown):x is Page=>typeof x==='string'&&(pages as readonly string[]).includes(x);
const isChannel=(x:unknown):x is Channel=>typeof x==='string'&&(channels as readonly string[]).includes(x);
export type Route={page:Page;channel:Channel};
export function routeForHash(hash:string):Route{const q=new URLSearchParams(hash.slice(1)),p=q.get('page'),c=q.get('channel');return {page:isPage(p)?p:'home',channel:isChannel(c)?c:'website'}}
export function hashForRoute(page:unknown,channel:unknown){const q=new URLSearchParams();q.set('page',isPage(page)?page:'home');if(page==='inbox')q.set('channel',isChannel(channel)?channel:'website');return '#'+q.toString()}
type State={page:Page;channel:Channel;recoveryMode:boolean;session:unknown;shop:{id:number|string}|null;dash:{role:string}|null;busy:boolean;editing:unknown;pendingRoute:Route|null};
type Port={
 state:()=>State;marketBusy:()=>boolean;syncSession:()=>boolean;run:(job:()=>Promise<unknown>)=>Promise<unknown>|void;
 note:()=>void;render:()=>void;loadShops:()=>Promise<unknown>;resetFinance:()=>void;resetAiUsage:()=>void;resetBulkCatalog:()=>void;
 resetMessenger:()=>void;stopChat:()=>void;selectMarket:()=>Promise<unknown>;loadMarket:()=>Promise<unknown>;marketConnected:()=>boolean;
 loadFinance:(connected:boolean)=>Promise<unknown>;loadAiUsage:(connected:boolean)=>Promise<unknown>;loadMeta:(shop:number|string)=>Promise<unknown>;
 refreshNotifications:(force?:boolean)=>Promise<unknown>|void;canPoll:()=>boolean;isSelected:()=>boolean;poll:()=>Promise<boolean>;
};
export function createControllerRouter(p:Port){
 const routeFromHash=()=>routeForHash(location.hash);
 function writeRoute(replace=false){
  const s=p.state();if(s.recoveryMode)return;
  const url=location.pathname+location.search+hashForRoute(s.page,s.channel);
  if(location.pathname+location.search+location.hash===url&&!replace)return;
  history[replace?'replaceState':'pushState']({ssPage:s.page,ssChannel:s.channel},'',url);
 }
 function drainRoute(){
  const s=p.state();if(!s.pendingRoute||s.busy||p.marketBusy())return;
  const target=s.pendingRoute;s.pendingRoute=null;
  setTimeout(()=>{const now=p.state();if(now.session&&!now.recoveryMode)p.run(()=>navigate(target.page,{record:false,nextChannel:target.channel}))},0);
 }
 async function navigate(next:unknown,{record=true,nextChannel=p.state().channel}: {record?:boolean;nextChannel?:unknown}={}){
  if(!isPage(next))return;
  const s=p.state();
  if(s.page!==next||s.channel!==nextChannel){
   if(s.page==='finance')p.resetFinance();if(s.page==='ai-usage')p.resetAiUsage();p.resetBulkCatalog();p.resetMessenger();p.stopChat();s.editing=null;
  }
  s.page=next;s.channel=isChannel(nextChannel)?nextChannel:'website';
  p.note();if(record)writeRoute();
  if(next==='products')await p.selectMarket();
  else if(next!=='local-products'&&next!=='local-orders')await p.loadMarket();
  if(next==='finance')await p.loadFinance(s.dash?.role==='owner'&&p.marketConnected());
  if(next==='ai-usage')await p.loadAiUsage(s.dash?.role==='owner'&&p.marketConnected());
  if(next==='inbox'&&s.channel==='meta'&&s.shop)await p.loadMeta(s.shop.id);
  p.render();if(next==='notifications')await p.refreshNotifications(true);
 }
 function bindRouter(){
  window.addEventListener('popstate',()=>{
   if(!p.syncSession()||p.state().recoveryMode)return;
   p.state().pendingRoute=routeFromHash();
   if(p.marketBusy()){const retry=()=>{if(p.marketBusy())setTimeout(retry,100);else drainRoute()};setTimeout(retry,100)}else drainRoute();
  });
  window.addEventListener('pageshow',e=>{
   if(e.persisted&&p.syncSession()&&!p.state().recoveryMode){const s=p.state(),r=routeFromHash();s.page=r.page;s.channel=r.channel;if(!s.busy&&!p.marketBusy())p.run(p.loadShops)}
  });
  const nav=document.getElementById('nav');
  if(nav)nav.onclick=ev=>{const b=ev.target instanceof Element?ev.target.closest<HTMLElement>('[data-page]'):null;if(b&&!p.state().busy&&!p.marketBusy())p.run(()=>navigate(b.dataset.page))};
 }
 async function pollOnce(){
  const s=p.state();
  if(s.busy||p.marketBusy()||!s.session||!s.shop||document.hidden||document.getElementById('layout')?.hidden||!p.canPoll()||document.activeElement?.matches('input,textarea,select'))return;
  void p.refreshNotifications();
  if(!(['home','orders','analytics','restock'] as Page[]).includes(s.page)&&!(s.page==='products'&&p.isSelected()))return;
  s.busy=true;
  try{if(await p.poll())p.render()}finally{s.busy=false;drainRoute()}
 }
 function startPolling(){setInterval(()=>{void pollOnce()},20000)}
 return {routeFromHash,writeRoute,drainRoute,navigate,bindRouter,startPolling,pollOnce};
}
