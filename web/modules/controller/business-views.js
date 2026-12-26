// Connected Market dashboard, finance, stock, order and Settings view composition.
import { esc, nf, money } from './ui.js';
import { homeSalesChart } from './home-sales-chart.js';
import { channels } from './inbox-views.js';
import { controllerState } from './state.js';
import { aiUsageView } from '../../ai-usage.js';
import { backupSettings } from '../../backup-settings.js';
import { staffSettings } from '../../staff-management.js';
import { restockView } from '../../restock-analysis.js';
import { financeView } from '../../controller-finance.js';
import { storeSettingsView } from '../../market-control/modules/store-connections.js';
import { maintenanceView } from '../../market-control/modules/settings.js';
import { activeStore } from '../../market-control/modules/config.js';
import { aiInstructionsView } from '../../ai-instructions.js';
import { couponAdminView as marketCouponView } from '../../market-control/modules/coupons.js';
import { analyticsView as marketAnalyticsView } from '../../market-control/modules/analytics.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { state as MarketState } from '../../market-control/modules/state.js';
import { orderList as marketOrderList } from '../../market-control/modules/orders.js';
import { ORDER_TABS, partitionOrders, setOrderScope, activeOrderTab } from './order-tabs.js';

// Owner management entry points belong on Home; editor forms keep their own routes.
function homeManagement() {
  if (controllerState.dash.role !== 'owner') return '';
  return '<section class="panel home-management"><h2>ব্যবসা পরিচালনা</h2><div class="home-management-grid">' +
    '<article class="management-card"><h3>পণ্য ও Market পরিচালনা</h3><button data-go="products">Market পণ্য ও স্টক</button><button data-go="coupons">Coupon management</button></article>' +
    '<article class="management-card"><h3>Business Management</h3><button data-go="finance">লাভ-ক্ষতি ও খরচ</button><button data-go="restock">Stock ও Restock বিশ্লেষণ</button><button data-go="bulk-catalog">Bulk edit / Excel</button></article></div></section>';
}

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

export function home() {
  const m = MarketProducts.metrics();
  if (!m)
    return (
      '<section class="panel"><h2>E-commerce Market Dashboard</h2><p class="muted">সংযুক্ত Market-এর তথ্য এখানে দেখাবে। সংযোগ না থাকলে নিজের পুরোনো দোকানের হিসাব ব্যবহার করা হবে না।</p>' +
      (controllerState.dash.role === 'owner'
        ? '<button class="primary" data-market-open>Connect Market</button>'
        : '<p>Market-এর হিসাব দেখতে মালিকের অনুমতি প্রয়োজন।</p>') +
      '</section>' + homeManagement()
    );
  return (
    '<section class="hero"><small>সংযুক্ত E-commerce Market</small><h2>মোট নথিভুক্ত বিক্রি</h2><p class="amount" data-market-home="sales">' +
    money(m.previewSales * 100) +
    '</p><small>Preview payment · বাস্তবে টাকা কাটা হয়নি</small></section><div class="grid">' +
    [
      ['products', 'মোট পণ্য', m.products],
      ['pending', 'অপেক্ষায় অর্ডার', m.pending],
      ['stock', 'মোট স্টক ইউনিট', m.stock],
      ['low-stock', 'কম স্টক (৫ বা কম)', m.lowStock],
      ['orders', 'মোট অর্ডার', m.totalOrders],
      ['visible', 'দৃশ্যমান পণ্য', m.active]
    ]
      .map(
        ([key, label, n]) =>
          '<div class="card"><p class="muted">' +
          label +
          '</p><p class="stat" data-market-home="' +
          key +
          '">' +
          nf.format(n) +
          '</p></div>'
      )
      .join('') +
    '</div>' + homeSalesChart(MarketState.data) + '<section class="panel"><button class="primary" data-go="analytics">বিস্তারিত বিক্রির রিপোর্ট</button></section>' + homeManagement()
  );
}

export function restock() {
  return controllerState.dash.role === 'owner' && MarketProducts.connected()
    ? restockView(MarketState.data, String(controllerState.shop.id) + ':' + MarketState.data.email)
    : '<section class="panel"><h2>Restock বিশ্লেষণ</h2><p>সংযুক্ত Market পরিচালনার জন্য মালিকের যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।</p>' +
        (controllerState.dash.role === 'owner'
          ? '<button data-market-open>Connect Market</button>'
          : '') +
        '</section>';
}

export function aiUsage() {
  return controllerState.dash.role === 'owner'
    ? aiUsageView(MarketProducts.connected())
    : '<section class="panel">এই হিসাব শুধু মালিকের জন্য।</section>';
}

export function finance() {
  return controllerState.dash.role === 'owner'
    ? financeView(MarketProducts.connected())
    : '<section class="panel">এই হিসাব শুধু মালিকের জন্য।</section>';
}

export function analytics() {
  return MarketProducts.connected()
    ? marketAnalyticsView(MarketState.data)
    : '<section class="panel"><h2>Market analytics</h2><p>সংযোগ প্রয়োজন।</p>' +
        (controllerState.dash.role === 'owner'
          ? '<button data-market-open>Connect Market</button>'
          : '') +
        '</section>';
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
