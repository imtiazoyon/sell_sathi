import type {Owner} from './main-owner.js';
import type {StandaloneState} from './standalone-state.js';
type Click=(e:Event,d:DOMStringMap)=>boolean;
type Submit=(f:HTMLFormElement,d:FormData)=>boolean;
type Port={state:StandaloneState;app:HTMLElement;activeStore:()=>{label:string};session:()=>unknown;ensureMain:(force?:boolean)=>Promise<Owner>;bindOwner:(o:Owner)=>void;matches:(o:Owner)=>boolean;clearBinding:()=>void;signIn:(e:string,p:string)=>Promise<unknown>;logoutAccount:()=>Promise<unknown>;friendly:(e:unknown)=>string;establish:(o:Owner)=>Promise<unknown>;refresh:()=>Promise<unknown>;esc:(v:unknown)=>string;toast:(s:string)=>void;run:(fn:()=>unknown)=>unknown;registerRenderer:(fn:()=>unknown)=>void;requestRender:()=>void;closeModal:()=>void;handleCouponClick:Click;handleCouponSubmit:Submit;clearCouponState:()=>void;mountCouponAdmin:(host:HTMLElement)=>void;unmountCouponAdmin:()=>void;resetAnalytics:()=>void;mountAnalytics:(host:HTMLElement,raw:unknown)=>void;unmountAnalytics:()=>void;adminView:()=>string;handleAdminClick:Click;handleAdminSubmit:Submit;mountStandaloneCatalog:(host:HTMLElement)=>void;unmountStandaloneCatalog:()=>void;mountStandaloneOrders:(host:HTMLElement)=>void;unmountMarketOrders:()=>void;handleProductsClick:Click;handleProductsSubmit:Submit;resetProductEditor:()=>void;handleOrdersClick:Click;handleAgentClick:Click;handleAgentSubmit:Submit;handleSettingsSubmit:Submit;mountMaintenance:(host:HTMLElement)=>void;unmountWebsiteSettings:()=>void;mountChat:(host:HTMLElement)=>void;activateChat:()=>void;stopChat:()=>void;handleChatClick:(d:DOMStringMap)=>boolean;handleChatInput:(e:Event)=>unknown;handleChatSubmit:Submit};
export function startStandaloneMain(p:Port){
const {state,app,activeStore,ensureMain,bindOwner,matches,clearBinding,signIn,logoutAccount,friendly,establish,refresh,esc,toast,run,registerRenderer,requestRender,closeModal,handleCouponClick,handleCouponSubmit,clearCouponState,mountCouponAdmin,unmountCouponAdmin,resetAnalytics,mountAnalytics,unmountAnalytics,adminView,handleAdminClick,handleAdminSubmit,mountStandaloneCatalog,unmountStandaloneCatalog,mountStandaloneOrders,unmountMarketOrders,handleProductsClick,handleProductsSubmit,resetProductEditor,handleOrdersClick,handleAgentClick,handleAgentSubmit,handleSettingsSubmit,mountMaintenance,unmountWebsiteSettings,mountChat,activateChat,stopChat,handleChatClick,handleChatInput,handleChatSubmit}=p;
let mainOwner:Owner|null=null,error='',initialized=false;
const startView=new URLSearchParams(location.search).get('view')==='agent'?'agent':'products';
const returnPage=new URLSearchParams(location.search).get('return');
const backLink='../#page='+(returnPage!==null&&['settings','home','agent','orders','inbox'].includes(returnPage)?returnPage:'settings');
function reset(){closeModal();resetProductEditor();unmountStandaloneCatalog();unmountMarketOrders();unmountWebsiteSettings();stopChat();clearCouponState();resetAnalytics();state.role=null;state.data={products:[],orders:[],audit:[]};state.pendingReq=null;state.chat=[];state.draft=null;state.page='admin';}
async function disconnect(){await logoutAccount();clearBinding();reset();requestRender();}
async function connect(email:string,password:string){
 try{
  const owner=await ensureMain(true);
  if(email.trim().toLowerCase()!==owner.email)throw Error('মূল SalesSathi মালিকের একই ইমেইলের Market admin ব্যবহার করুন।');
  await signIn(email,password);
  await establish(owner);
  bindOwner(owner);
  mainOwner=owner;error='';state.page='admin';state.adminTab=startView;requestRender();
 }catch(e){await logoutAccount();clearBinding();reset();throw Error(friendly(e));}
}
function render(){
 unmountAnalytics();unmountStandaloneCatalog();unmountMarketOrders();unmountWebsiteSettings();unmountCouponAdmin();
 if(state.role!=='admin')closeModal();
 const chatting=state.role==='admin'&&state.page==='chat';
 document.body.classList.toggle('chat-active',chatting);
 if(!chatting)stopChat();
 if(!initialized){app.innerHTML='<div class="panel portal">SalesSathi owner যাচাই হচ্ছে…</div>';return;}
 if(!mainOwner){
  app.innerHTML='<div class="panel portal"><h1>Market Control</h1><p class="callout">'+esc(error||'SalesSathi মালিক হিসেবে আগে লগইন করুন।')+'</p><a class="control-link" href="'+backLink+'">SalesSathi-তে ফিরুন</a></div>';return;
 }
 if(state.role!=='admin'){
  app.innerHTML='<div class="portal panel"><h1>SalesSathi · Market Control</h1><p class="muted">Owner: '+esc(mainOwner.name)+'</p><p>Website: '+esc(activeStore().label)+'</p><div class="callout">Market-এর পণ্য, স্টক, অর্ডার, Inbox ও Agent একই ডেটা থেকে চলবে। মূল দোকানের ডেটার সঙ্গে মিশবে না। Market-এর admin পাসওয়ার্ড দিয়ে সংযোগ করুন।</div><form class="form panel" data-form="connect-market"><label>Market admin email<input name="email" type="email" required autocomplete="username" value="'+esc(mainOwner.email)+'" readonly></label><label>Market admin password<input name="password" type="password" required autocomplete="current-password"></label><button class="primary">Connect Market</button></form><a class="control-link" href="'+backLink+'">SalesSathi-তে ফিরুন</a></div>';return;
 }
 if(chatting){mountChat(app);activateChat();return;}
 app.innerHTML='<div class="control-context"><b>Market connected · '+esc(activeStore().label)+'</b><small>Live shared E-commerce catalog · Main shop: '+esc(mainOwner.name)+' · No data copy</small></div>'+adminView();
 if(state.adminTab==='analytics')mountAnalytics(app,state.data);
 if(state.adminTab==='products')mountStandaloneCatalog(app);
 if(state.adminTab==='orders')mountStandaloneOrders(app);
 if(state.adminTab==='coupons')mountCouponAdmin(app);
 if(state.adminTab==='maintenance')mountMaintenance(app);
}
registerRenderer(render);
document.addEventListener('click',e=>{
 const b=e.target instanceof Element?e.target.closest<HTMLButtonElement>('button'):null;if(!b||!b.isConnected||b.disabled)return;const d=b.dataset;
 if(d.close!==undefined){closeModal();return;}
 if(state.busy||state.role!=='admin')return;
 if(d.logout!==undefined){if(confirm('আপনি কি Market থেকে বের হতে চান?'))run(disconnect);return;}
 if(d.controlRefresh!==undefined){run(async()=>{await refresh();requestRender();toast('Market refreshed');});return;}
 if(d.nav==='chat'){state.page='chat';requestRender();return;}
 if(handleCouponClick(e,d)||handleChatClick(d)||handleAdminClick(e,d)||handleProductsClick(e,d)||handleOrdersClick(e,d)||handleAgentClick(e,d))return;
});
document.addEventListener('submit',e=>{
 e.preventDefault();if(state.busy)return;const f=e.target;if(!(f instanceof HTMLFormElement)||!f.isConnected)return;const d=new FormData(f);
 if(f.dataset.form==='connect-market'){run(()=>connect(String(d.get('email')).trim(),String(d.get('password'))));return;}
 if(state.role!=='admin')return;
 handleCouponSubmit(f,d)||handleChatSubmit(f,d)||handleAdminSubmit(f,d)||handleProductsSubmit(f,d)||handleAgentSubmit(f,d)||handleSettingsSubmit(f,d);
});
document.addEventListener('input',handleChatInput);
run(async()=>{
 try{mainOwner=await ensureMain(true);}
 catch(e){mainOwner=null;error=e instanceof Error?e.message:String(e);reset();}
 initialized=true;
 if(mainOwner&&p.session()){
  try{
   if(!matches(mainOwner))throw Error('Connection changed.');
   await establish(mainOwner);state.page='admin';state.adminTab=startView;
  }catch(e){reset();error=e instanceof Error?e.message:String(e);}
 }
 requestRender();
});

}
