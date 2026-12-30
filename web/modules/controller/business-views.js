// Connected Market dashboard, finance, stock, order and Settings view composition.
import { esc, nf } from './ui.js';
import {paintHome,unmountHome} from './typed/controller-business-react.js';
import { channels } from './inbox-views.js';
import { controllerState } from './state.js';
import { aiUsageView } from '../../ai-usage.js';
import { backupSettings } from '../../backup-settings.js';
import { staffSettings } from '../../staff-management.js';
import { restockView,mountRestockView,unmountRestock } from '../../restock-analysis.js';
import { financeView,mountFinanceView,unmountFinanceView } from '../../controller-finance.js';
import { storeSettingsView } from '../../market-control/modules/store-connections.js';
import { maintenanceView } from '../../market-control/modules/settings.js';
import {subject} from '../../market-control/modules/auth-storage.js';
import { activeStore,storeGeneration } from '../../market-control/modules/config.js';
import { aiInstructionsView } from '../../ai-instructions.js';
import { couponAdminView as marketCouponView } from '../../market-control/modules/coupons.js';
import { analyticsView as marketAnalyticsView,mountAnalytics,unmountAnalytics } from '../../market-control/modules/analytics.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { state as MarketState } from '../../market-control/modules/state.js';
import { orderList as marketOrderList } from '../../market-control/modules/orders.js';
import { ORDER_TABS, partitionOrders, setOrderScope, activeOrderTab } from './order-tabs.js';

export function websites() {
  return controllerState.dash.role === 'owner'
    ? '<div class="stack"><button data-go="settings">← সেটিংস</button>' + storeSettingsView(MarketProducts.connected()) + (MarketProducts.connected() ? maintenanceView({embedded:true}) : '') + '</div>'
    : '<section class="panel">Website সংযোগ শুধু মালিকের জন্য।</section>';
}
export function aiInstructions() {
  if (controllerState.dash.role !== 'owner') return '<section class="panel">AI Instructions শুধু মালিকের জন্য।</section>';
  return '<div class="stack"><button data-go="settings">← সেটিংস</button>' +
    (activeStore().ownerAI ? aiInstructionsView(MarketProducts.connected()) : '<section class="panel"><h2>AI Instructions</h2><p>এই Website-এর AI সংযোগ বাকি।</p></section>') + '</div>';
}

export function home(){return '<div data-controller-home-react></div>';}
export function mountBusinessHome(host){
 const node=host?.querySelector('[data-controller-home-react]');
 if(node){const owner=controllerState.dash?.role==='owner';paintHome(node,owner?MarketProducts.metrics():null,owner);}
}
export {unmountHome,unmountAnalytics};

export function restock() {
  return controllerState.dash.role === 'owner' && MarketProducts.connected()
    ? restockView()
    : '<section class="panel"><h2>Restock বিশ্লেষণ</h2><p>সংযুক্ত Market পরিচালনার জন্য মালিকের যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।</p>' +
        (controllerState.dash.role === 'owner'
          ? '<button data-market-open>Connect Market</button>'
          : '') +
        '</section>';
}

export function mountBusinessRestock(host){
 if(controllerState.dash?.role==='owner'&&MarketProducts.connected()){
  mountRestockView(host,MarketState.data,JSON.stringify([controllerState.shop.id,activeStore().id,storeGeneration(),MarketState.data.email,subject(controllerState.session?.access_token||'')]));
 }
}
export {unmountRestock};

export function aiUsage() {
  return controllerState.dash.role === 'owner'
    ? aiUsageView(MarketProducts.connected())
    : '<section class="panel">এই হিসাব শুধু মালিকের জন্য।</section>';
}

export function finance(){return financeView();}
export function mountBusinessFinance(host){
 const owner=controllerState.dash?.role==='owner';
 mountFinanceView(host,owner&&MarketProducts.connected(),owner);
}
export {unmountFinanceView};

export function analytics(){return marketAnalyticsView();}
export function mountBusinessAnalytics(host){
 const owner=controllerState.dash?.role==='owner';
 const connected=owner&&MarketProducts.connected();
 mountAnalytics(host,connected?MarketState.data:null,connected,owner);
}

export function coupons() {
  return MarketProducts.connected()
    ? marketCouponView()
    : '<section class="panel"><h2>Market coupons</h2><p>ওয়েবসাইট সংযুক্ত করতে হবে।</p>' +
        (controllerState.dash.role === 'owner'
          ? '<button data-market-open>Connect Market</button>'
          : '') +
        '</section>';
}

export function products() {
  return (
    '<div class="stack"><button data-go="home">← Home</button>' +
    (controllerState.dash.role === 'owner'
      ? MarketProducts.view()
      : '<section class="panel">Market পণ্য পরিচালনা শুধু মালিকের জন্য।</section>') +
    '</div>'
  );
}

export function orders() {
  if (!MarketProducts.connected())
    return (
      '<section class="panel"><h2>Market অর্ডার</h2><p>Website connect করলে এখানেই connected অর্ডার দেখাবে।</p>' +
      (controllerState.dash.role === 'owner'
        ? '<button class="primary" data-market-open>Connect Market</button>'
        : '') +
      '</section>'
    );
  const rows=Array.isArray(MarketState.data.orders)?MarketState.data.orders:[];
  setOrderScope(String(controllerState.shop.id)+':'+activeStore().id+':'+String(MarketState.data.email||''));
  const groups=partitionOrders(rows), selected=activeOrderTab(rows);
  const tabs=ORDER_TABS.map(([key,label])=>'<button type="button" data-order-tab="'+key+'" aria-pressed="'+String(selected===key)+'">'+label+' <span>'+nf.format(groups[key].length)+'</span></button>').join('');
  return '<section class="panel market-order-tabs" aria-label="অর্ডারের অবস্থা"><div class="order-status-header">'+tabs+'</div></section>'+
    '<section class="panel"><h2>Market অর্ডার</h2><p class="muted">E-commerce-এর একই অর্ডার; Preview payment ও delivery।'+(selected==='confirmed'?' Confirmed, packed, shipped, delivered ও return requested-এর প্রকৃত status দেখানো হয়।':selected==='cancelled'?' Cancelled ও returned অর্ডার আলাদা status-সহ।':'')+'</p>'+
    marketOrderList(true,groups[selected])+'</section>';
}

export function settings() {
  return (
    '<div class="stack"><section class="panel"><h2>অ্যাকাউন্ট ও দোকান</h2><p>' +
    esc(controllerState.shop.name) +
    ' · ' +
    (controllerState.dash.role === 'owner' ? 'মালিক' : 'কর্মী') +
    '</p></section>' +
    (controllerState.dash.role === 'owner' ? '<section class="panel"><h2>Website Connections</h2><button data-go="websites">ওয়েবসাইট সংযোগ</button></section>' : '') +
    '<section class="panel"><details class="channel-details"><summary>পুরোনো নিজস্ব দোকানের ডেটা</summary><p class="muted">Market থেকে আলাদা। কোনো ডেটা মোছা হয়নি।</p><div class="actions"><button data-go="local-products">নিজস্ব পণ্য</button><button data-go="local-orders">নিজস্ব অর্ডার</button></div></details></section>' +
    (controllerState.dash.role === 'owner'
      ? activeStore().id === 'market'
        ? staffSettings(MarketProducts.connected())
        : '<section class="panel"><h2>কর্মী ও Activity Log</h2><p>এই Website-এর Staff Portal সংযোগ বাকি।</p></section>'
      : '<section class="panel"><h2>Market Staff Portal</h2><p><a class="link" href="./staff-portal.html" target="_blank" rel="noopener noreferrer">নিজস্ব Market staff account দিয়ে খুলুন ↗</a></p></section>') +
    (controllerState.dash.role === 'owner' ? '<section class="panel"><h2>AI Instructions</h2><button data-go="ai-instructions">AI-এর উত্তর দেওয়ার নিয়ম</button></section>' : '') +
    (controllerState.dash.role === 'owner' && activeStore().id === 'market'
      ? '<section class="panel"><h2>AI ব্যবহারের হিসাব</h2><button data-go="ai-usage">AI Usage</button></section>'
      : '') +
    (controllerState.dash.role === 'owner' ? backupSettings(MarketProducts.connected()) : '') +
    channels() +
    '<section class="panel"><button class="danger settings-logout" data-logout>লগআউট</button></section></div>'
  );
}
