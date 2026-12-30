import {unmountWebsiteSettings} from '../../market-control/modules/settings.js';
import {mountCouponAdmin,unmountCouponAdmin} from '../../market-control/modules/coupons.js';
import {calls} from '../../market-control/modules/voice/calling.js';
import {mountHomeSales,unmountHomeSales} from './home-sales-chart.js';
// Controller loading, rendering and serialized busy-state action execution.
import { esc, note, show, $ } from './ui.js';
import { access, rpc } from './session.js';
import { clearPhotos, loadPhotos } from './photos.js';
import { localProducts, localOrders,mountOwnShop,unmountOwnShop } from './local-data-views.js';
import {
  home, mountBusinessHome, unmountHome, mountBusinessAnalytics, unmountAnalytics,
  restock,mountBusinessRestock,unmountRestock,
  aiUsage,
  finance, mountBusinessFinance, unmountFinanceView,
  analytics,
  coupons,
  products,
  orders,mountBusinessOrders,unmountMarketOrders,
  settings,mountBusinessSettings,
  websites,mountBusinessWebsites,
  aiInstructions
} from './business-views.js';
import { inbox, mountInboxViews, unmountInboxViews } from './inbox-views.js';
import { initAgent, agent, mountOwnerAgent, unmountOwnerAgent } from './owner-agent.js';
import { writeRoute, drainRoute } from './router.js';
import { controllerState } from './state.js';
import { mountAiInstructions,resetAiInstructions } from '../../ai-instructions.js';
import { loadAiUsage,mountAiUsage,unmountAiSettings } from '../../ai-usage.js';
import { bindBackupSettings,disposeBackupSettings } from '../../backup-settings.js';
import { bindStaffSettings,disposeStaffSettings } from '../../staff-management.js';
import { bulkCatalogView,mountBulkCatalog,unmountBulk } from '../../bulk-catalog.js';
import { loadFinance } from '../../controller-finance.js';
import { mountStoreContext } from '../../market-control/modules/store-connections.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { activateChat, stopChat } from '../../market-control/modules/chat.js';
import { state as MarketState } from '../../market-control/modules/state.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';
import { NotificationCenter } from '../../notification-center.js?v=controller-phase2';

export async function run(job) {
  if (controllerState.busy) return;
  controllerState.busy = true;
  document.body.setAttribute('aria-busy', 'true');
  note();
  try {
    await job();
  } catch (err) {
    note(err.message || 'কাজটি হয়নি। আবার চেষ্টা করুন।');
  } finally {
    controllerState.busy = false;
    document.body.removeAttribute('aria-busy');
    drainRoute();
  }
}

export async function loadShops() {
  controllerState.shops = await rpc('ss_shops');
  if (!controllerState.shops.length) {
    controllerState.shop = null;
    controllerState.dash = null;
    show('shopgate');
    return;
  }
  let lastShop = null;
  try {
    lastShop = sessionStorage.getItem('ss-last-shop');
  } catch {}
  controllerState.shop =
    controllerState.shops.find((s) => s.id === controllerState.shop?.id) ||
    controllerState.shops.find((s) => String(s.id) === lastShop) ||
    controllerState.shops[0];
  $('shops').innerHTML = controllerState.shops
    .map((s) => '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>')
    .join('');
  $('shops').value = String(controllerState.shop.id);
  try {
    sessionStorage.setItem('ss-last-shop', String(controllerState.shop.id));
  } catch {}
  await refresh();
  show('layout');
  writeRoute(true);
}

export async function refresh() {
  controllerState.dash = await rpc('ss_dashboard', { p_shop: controllerState.shop.id });
  MarketProducts.setScope(controllerState.shop.id, controllerState.dash.role, access);
  if (controllerState.page === 'products') await MarketProducts.select('market');
  else await MarketProducts.load();
  if (controllerState.page === 'finance')
    await loadFinance(controllerState.dash.role === 'owner' && MarketProducts.connected());
  if (controllerState.page === 'ai-usage')
    await loadAiUsage(controllerState.dash.role === 'owner' && MarketProducts.connected());
  if (controllerState.page === 'agent') initAgent();
  if (controllerState.page === 'inbox' && controllerState.channel === 'meta')
    await MessengerInbox.load(controllerState.shop.id, rpc);
  $('shoplabel').textContent =
    controllerState.shop.name + ' · ' + (controllerState.dash.role === 'owner' ? 'মালিক' : 'কর্মী');
  render();
}

export const titles = {
  home: 'বিক্রির সারাংশ',
  agent: 'ব্যবসা এজেন্ট',
  products: 'পণ্য ও স্টক',
  orders: 'অর্ডার',
  analytics: 'বিক্রির রিপোর্ট',
  notifications: 'নোটিফিকেশন',
  coupons: 'Coupon management',
  finance: 'ব্যবসার হিসাব',
  'ai-usage': 'AI ব্যবহারের হিসাব',
  restock: 'Stock ও Restock',
  'bulk-catalog': 'Bulk edit / Excel',
  settings: 'সেটিংস',
  websites: 'ওয়েবসাইট সংযোগ',
  'ai-instructions': 'AI Instructions',
  inbox: 'Inbox',
  'local-products': 'পুরোনো নিজস্ব পণ্য',
  'local-orders': 'পুরোনো নিজস্ব অর্ডার'
};

export function disposeDashboardViews(){
 unmountOwnShop();unmountWebsiteSettings();unmountHomeSales();unmountHome();unmountMarketOrders();unmountCouponAdmin();unmountAnalytics();unmountFinanceView();unmountRestock();unmountBulk();disposeStaffSettings();disposeBackupSettings();unmountAiSettings();resetAiInstructions();MarketProducts.unmount();
 unmountOwnerAgent();unmountInboxViews();
}
export function render() {
  calls.listen();
  const storeContext = $('active-store-context');
  const chatting =
    controllerState.page === 'inbox' &&
    controllerState.channel === 'website' &&
    MarketProducts.connected();
  if (chatting) MarketState.page = 'chat';
  else {
    stopChat();
    MarketState.page = 'admin';
    MarketState.adminTab = controllerState.page === 'coupons' ? 'coupons' : 'products';
  }
  NotificationCenter.setOwner(controllerState.dash.role === 'owner', MarketProducts.connected);
  clearPhotos();
  $('heading').textContent = titles[controllerState.page];
  for (const b of $('nav').querySelectorAll('[data-page]'))
    b.setAttribute(
      'aria-current',
      String(
        b.dataset.page === controllerState.page ||
          ([
            'ai-usage',
            'ai-instructions',
            'websites',
            'local-products',
            'local-orders'
          ].includes(controllerState.page) &&
            b.dataset.page === 'settings') ||
          (['analytics','products','coupons','finance','restock','bulk-catalog'].includes(controllerState.page) && b.dataset.page === 'home')
          ? 'page'
          : 'false'
      )
    );
  disposeDashboardViews();
  if(storeContext){
   if(controllerState.dash.role==='owner'&&!controllerState.page.startsWith('local-')&&(controllerState.page!=='inbox'||controllerState.channel==='website'))mountStoreContext(storeContext,MarketProducts.connected());
   else storeContext.replaceChildren();
  }
  $('content').innerHTML = {
    home,
    agent,
    products,
    orders,
    analytics,
    notifications: NotificationCenter.view,
    coupons,
    finance,
    'ai-usage': aiUsage,
    restock,
    'bulk-catalog': bulkCatalogView,
    settings,
    websites,
    'ai-instructions': aiInstructions,
    inbox,
    'local-products': localProducts,
    'local-orders': localOrders
  }[controllerState.page]();
  if(controllerState.page==='home'){mountBusinessHome($('content'));mountHomeSales(MarketState.data);}
  if(controllerState.page==='analytics')mountBusinessAnalytics($('content'));
  if(controllerState.page==='local-products'||controllerState.page==='local-orders')mountOwnShop($('content'));
  if(controllerState.page==='websites')mountBusinessWebsites($('content'));
  if(controllerState.page==='coupons')mountCouponAdmin($('content'));
  if(controllerState.page==='orders')mountBusinessOrders($('content'));
  if(controllerState.page==='products')MarketProducts.mount($('content'));
  if(controllerState.page==='bulk-catalog')mountBulkCatalog($('content'));
  if(controllerState.page==='restock')mountBusinessRestock($('content'));
  if(controllerState.page==='ai-usage')mountAiUsage($('content'));
  if(controllerState.page==='ai-instructions')mountAiInstructions($('content'));
  if(controllerState.page==='finance')mountBusinessFinance($('content'));
  if (controllerState.page === 'inbox' || controllerState.page === 'settings') mountInboxViews();
  if (controllerState.page === 'agent') mountOwnerAgent();
  if (controllerState.page === 'settings') {
    mountBusinessSettings($('content'));
    bindStaffSettings();
    bindBackupSettings(() => controllerState.dash?.role === 'owner' && MarketProducts.connected());
  }
  if (chatting) activateChat();
  void loadPhotos();
  void NotificationCenter.refresh();
}
