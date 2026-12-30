import {activeStore} from './config.js';
import {handleCouponClick,handleCouponSubmit,clearCouponState,mountCouponAdmin,unmountCouponAdmin} from './coupons.js';
import {resetAnalytics,mountAnalytics,unmountAnalytics} from './analytics.js';
import {app,esc,toast,run,registerRenderer,requestRender,closeModal} from './ui.js';
import {state} from './state.js';
import {ensureMain,bindOwner,matches,clearBinding} from './main-owner.js';
import {session,signIn,logoutAccount,friendly} from './account-session.js';
import {establish,refresh} from './api.js';
import {adminView,handleAdminClick,handleAdminSubmit,mountStandaloneCatalog,unmountStandaloneCatalog,mountStandaloneOrders,unmountMarketOrders} from './admin.js';
import {handleProductsClick,handleProductsSubmit,resetProductEditor} from './products.js';
import {handleOrdersClick} from './orders.js';
import {handleAgentClick,handleAgentSubmit} from './agent.js';
import {handleSettingsSubmit,mountMaintenance,unmountWebsiteSettings} from './settings.js';
import {mountChat,activateChat,stopChat,handleChatClick,handleChatInput,handleChatSubmit} from './chat.js';
let mainOwner=null, error='', initialized=false;
const startView=new URLSearchParams(location.search).get('view')==='agent'?'agent':'products';
const returnPage=new URLSearchParams(location.search).get('return');
const backLink='../#page='+(['settings','home','agent','orders','inbox'].includes(returnPage)?returnPage:'settings');
function reset(){closeModal();resetProductEditor();unmountStandaloneCatalog();unmountMarketOrders();unmountWebsiteSettings();stopChat();clearCouponState();resetAnalytics();state.role=null;state.data={products:[],orders:[],audit:[]};state.pendingReq=null;state.chat=[];state.draft=null;state.page='admin';}
async function disconnect(){await logoutAccount();clearBinding();reset();requestRender();}
async function connect(email,password){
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
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.close!==undefined){closeModal();return;}
 if(state.busy||state.role!=='admin')return;
 if(d.logout!==undefined){if(confirm('আপনি কি Market থেকে বের হতে চান?'))run(disconnect);return;}
 if(d.controlRefresh!==undefined){run(async()=>{await refresh();requestRender();toast('Market refreshed');});return;}
 if(d.nav==='chat'){state.page='chat';requestRender();return;}
 if(handleCouponClick(e,d)||handleChatClick(d)||handleAdminClick(e,d)||handleProductsClick(e,d)||handleOrdersClick(e,d)||handleAgentClick(e,d))return;
});
document.addEventListener('submit',e=>{
 e.preventDefault();if(state.busy)return;const f=e.target,d=new FormData(f);
 if(f.dataset.form==='connect-market'){run(()=>connect(String(d.get('email')).trim(),String(d.get('password'))));return;}
 if(state.role!=='admin')return;
 handleCouponSubmit(f,d)||handleChatSubmit(f,d)||handleAdminSubmit(f,d)||handleProductsSubmit(f,d)||handleAgentSubmit(f,d)||handleSettingsSubmit(f,d);
});
document.addEventListener('input',handleChatInput);
run(async()=>{
 try{mainOwner=await ensureMain(true);}
 catch(e){mainOwner=null;error=e.message;reset();}
 initialized=true;
 if(mainOwner&&session){
  try{
   if(!matches(mainOwner))throw Error('Connection changed.');
   await establish(mainOwner);state.page='admin';state.adminTab=startView;
  }catch(e){reset();error=e.message;}
 }
 requestRender();
});
