import type {ControllerState} from './controller-state.js';
import type {paintHome} from '../ui/controller-business.js';
import type {paintSettingsShell} from '../ui/website-settings.js';
import type {paintMarketOrders} from '../ui/market-orders.js';
type Host=HTMLElement|null;type View=()=>string;type ConnectedView=(connected:boolean)=>string;
type Port={controllerState:ControllerState;MarketProducts:{connected:()=>boolean;view:()=>string;metrics:()=>Parameters<typeof paintHome>[1]};MarketState:{data:{orders:unknown[];email?:unknown}};paintHome:typeof paintHome;paintSettingsShell:typeof paintSettingsShell;paintMarketOrders:typeof paintMarketOrders;channels:View;aiUsageView:ConnectedView;backupSettings:ConnectedView;staffSettings:ConnectedView;restockView:View;mountRestockView:(host:Host,snapshot:unknown,scope:string)=>void;financeView:View;mountFinanceView:(host:Host,connected:boolean,owner:boolean)=>void;storeSettingsView:ConnectedView;mountStoreSettings:(host:Host,connected:boolean)=>void;maintenanceView:(opts?:{embedded:boolean})=>string;mountMaintenance:(host:Host)=>void;subject:(v:unknown)=>string|null;activeStore:()=>{id:string;ownerAI:boolean};storeGeneration:()=>number;aiInstructionsView:ConnectedView;marketCouponView:View;marketAnalyticsView:View;mountAnalytics:(host:Host,snapshot:unknown,connected:boolean,owner:boolean)=>void;orderScope:()=>string|null;setOrderScope:(s:string|null)=>void};
export function createBusinessViews(p:Port){
const {controllerState,MarketProducts,MarketState,paintHome,paintSettingsShell,paintMarketOrders,channels,aiUsageView,backupSettings,staffSettings,restockView,mountRestockView,financeView,mountFinanceView,storeSettingsView,mountStoreSettings,maintenanceView,mountMaintenance,subject,activeStore,storeGeneration,aiInstructionsView,marketCouponView,marketAnalyticsView,mountAnalytics,orderScope,setOrderScope}=p;
function websites() {
  return controllerState.dash?.role === 'owner'
    ? '<div class="stack"><button data-go="settings">← সেটিংস</button>' + storeSettingsView(MarketProducts.connected()) + (MarketProducts.connected() ? maintenanceView({embedded:true}) : '') + '</div>'
    : '<section class="panel">Website সংযোগ শুধু মালিকের জন্য।</section>';
}
function aiInstructions() {
  if (controllerState.dash?.role !== 'owner') return '<section class="panel">AI Instructions শুধু মালিকের জন্য।</section>';
  return '<div class="stack"><button data-go="settings">← সেটিংস</button>' +
    (activeStore().ownerAI ? aiInstructionsView(MarketProducts.connected()) : '<section class="panel"><h2>AI Instructions</h2><p>এই Website-এর AI সংযোগ বাকি।</p></section>') + '</div>';
}

function home(){return '<div data-controller-home-react></div>';}
function mountBusinessHome(host:HTMLElement|null){
 const node=host?.querySelector<HTMLElement>('[data-controller-home-react]');
 if(node){const owner=controllerState.dash?.role==='owner';paintHome(node,owner?MarketProducts.metrics():null,owner);}
}


function restock() {
  return controllerState.dash?.role === 'owner' && MarketProducts.connected()
    ? restockView()
    : '<section class="panel"><h2>Restock বিশ্লেষণ</h2><p>সংযুক্ত Market পরিচালনার জন্য মালিকের যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।</p>' +
        (controllerState.dash?.role === 'owner'
          ? '<button data-market-open>Connect Market</button>'
          : '') +
        '</section>';
}

function mountBusinessRestock(host:HTMLElement|null){
 if(controllerState.dash?.role==='owner'&&MarketProducts.connected()){
  mountRestockView(host,MarketState.data,JSON.stringify([controllerState.shop?.id,activeStore().id,storeGeneration(),MarketState.data.email,subject(controllerState.session?.access_token||'')]));
 }
}


function aiUsage() {
  return controllerState.dash?.role === 'owner'
    ? aiUsageView(MarketProducts.connected())
    : '<section class="panel">এই হিসাব শুধু মালিকের জন্য।</section>';
}

function finance(){return financeView();}
function mountBusinessFinance(host:HTMLElement|null){
 const owner=controllerState.dash?.role==='owner';
 mountFinanceView(host,owner&&MarketProducts.connected(),owner);
}


function analytics(){return marketAnalyticsView();}
function mountBusinessAnalytics(host:HTMLElement|null){
 const owner=controllerState.dash?.role==='owner';
 const connected=owner&&MarketProducts.connected();
 mountAnalytics(host,connected?MarketState.data:null,connected,owner);
}

function coupons() {
  return MarketProducts.connected()
    ? marketCouponView()
    : '<section class="panel"><h2>Market coupons</h2><p>ওয়েবসাইট সংযুক্ত করতে হবে।</p>' +
        (controllerState.dash?.role === 'owner'
          ? '<button data-market-open>Connect Market</button>'
          : '') +
        '</section>';
}

function products() {
  return (
    '<div class="stack"><button data-go="home">← Home</button>' +
    (controllerState.dash?.role === 'owner'
      ? MarketProducts.view()
      : '<section class="panel">Market পণ্য পরিচালনা শুধু মালিকের জন্য।</section>') +
    '</div>'
  );
}

function orders() {
  if (!MarketProducts.connected())
    return (
      '<section class="panel"><h2>Market অর্ডার</h2><p>Website connect করলে এখানেই connected অর্ডার দেখাবে।</p>' +
      (controllerState.dash?.role === 'owner'
        ? '<button class="primary" data-market-open>Connect Market</button>'
        : '') +
      '</section>'
    );
  return '<div data-market-orders-react></div>';
}

function mountBusinessOrders(host:HTMLElement|null){
 const node=host?.querySelector<HTMLElement>('[data-market-orders-react]'),scope=orderScope();
 if(node&&scope&&controllerState.dash?.role==='owner'&&MarketProducts.connected()){
  setOrderScope(scope);paintMarketOrders(node,MarketState.data.orders,true);
 }
}


function mountBusinessWebsites(host:HTMLElement|null){
 if(controllerState.dash?.role==='owner'){mountStoreSettings(host,MarketProducts.connected());if(MarketProducts.connected())mountMaintenance(host);}
}
function settings(){
 const owner=controllerState.dash?.role==='owner';
 return '<div class="stack"><div data-settings-shell="head" style="display:contents"></div>'+
  (owner&&activeStore().id==='market'?staffSettings(MarketProducts.connected()):'')+
  '<div data-settings-shell="middle" style="display:contents"></div>'+
  (owner?backupSettings(MarketProducts.connected()):'')+channels()+
  '<div data-settings-shell="footer" style="display:contents"></div></div>';
}
function mountBusinessSettings(host:HTMLElement|null){
 for(const part of ['head','middle','footer'] as const){
  const node=host?.querySelector<HTMLElement>('[data-settings-shell="'+part+'"]');
  if(node)paintSettingsShell(node,part,controllerState.shop?.name??'',controllerState.dash?.role==='owner',activeStore().id==='market');
 }
}

return {websites,aiInstructions,home,mountBusinessHome,restock,mountBusinessRestock,aiUsage,finance,mountBusinessFinance,analytics,mountBusinessAnalytics,coupons,products,orders,mountBusinessOrders,mountBusinessWebsites,settings,mountBusinessSettings};
}
