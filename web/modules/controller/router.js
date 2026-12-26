// Hash navigation, session-aware browser history and guarded foreground polling.
import { note, $ } from './ui.js';
import { syncSession, rpc } from './session.js';
import { channelNames } from './inbox-views.js';
import { run, loadShops, titles, render } from './dashboard.js';
import { controllerState } from './state.js';
import { loadAiUsage, resetAiUsage } from '../../ai-usage.js';
import { resetBulkCatalog } from '../../bulk-catalog.js';
import { loadFinance, resetFinance } from '../../controller-finance.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { stopChat } from '../../market-control/modules/chat.js';
import { state as MarketState } from '../../market-control/modules/state.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';
import { NotificationCenter } from '../../notification-center.js?v=controller-phase2';

export function routeFromHash() {
  const params = new URLSearchParams(location.hash.slice(1)),
    p = params.get('page'),
    c = params.get('channel');
  return {
    page: Object.hasOwn(titles, p) ? p : 'home',
    channel: Object.hasOwn(channelNames, c) ? c : 'website'
  };
}

export function writeRoute(replace = false) {
  if (controllerState.recoveryMode) return;
  const params = new URLSearchParams();
  params.set('page', controllerState.page);
  if (controllerState.page === 'inbox') params.set('channel', controllerState.channel);
  const url = location.pathname + location.search + '#' + params.toString();
  if (location.pathname + location.search + location.hash === url && !replace) return;
  history[replace ? 'replaceState' : 'pushState'](
    { ssPage: controllerState.page, ssChannel: controllerState.channel },
    '',
    url
  );
}

export function drainRoute() {
  if (!controllerState.pendingRoute || controllerState.busy || MarketState.busy) return;
  const target = controllerState.pendingRoute;
  controllerState.pendingRoute = null;
  setTimeout(() => {
    if (controllerState.session && !controllerState.recoveryMode)
      run(() => navigate(target.page, { record: false, nextChannel: target.channel }));
  }, 0);
}

export async function navigate(
  next,
  { record = true, nextChannel = controllerState.channel } = {}
) {
  if (!Object.hasOwn(titles, next)) return;
  if (controllerState.page !== next || controllerState.channel !== nextChannel) {
    if (controllerState.page === 'finance') resetFinance();
    if (controllerState.page === 'ai-usage') resetAiUsage();
    resetBulkCatalog();
    MessengerInbox.reset();
    stopChat();
    controllerState.editing = null;
  }
  controllerState.page = next;
  controllerState.channel = Object.hasOwn(channelNames, nextChannel) ? nextChannel : 'website';
  note();
  if (record) writeRoute();
  if (next === 'products') {
    await MarketProducts.select('market');
  } else if (
    next === 'home' ||
    next === 'agent' ||
    next === 'orders' ||
    next === 'analytics' ||
    next === 'coupons' ||
    next === 'inbox' ||
    next === 'settings' ||
    next === 'websites' ||
    next === 'ai-instructions' ||
    next === 'notifications' ||
    next === 'finance' ||
    next === 'ai-usage' ||
    next === 'restock' ||
    next === 'bulk-catalog'
  )
    await MarketProducts.load();
  if (next === 'finance')
    await loadFinance(controllerState.dash.role === 'owner' && MarketProducts.connected());
  if (next === 'ai-usage')
    await loadAiUsage(controllerState.dash.role === 'owner' && MarketProducts.connected());
  if (next === 'inbox' && controllerState.channel === 'meta')
    await MessengerInbox.load(controllerState.shop.id, rpc);
  render();
  if (next === 'notifications') await NotificationCenter.refresh(true);
}

export function bindRouter() {
  window.addEventListener('popstate', () => {
    if (!syncSession() || controllerState.recoveryMode) return;
    controllerState.pendingRoute = routeFromHash();
    if (MarketState.busy) {
      const retry = () => {
        if (MarketState.busy) setTimeout(retry, 100);
        else drainRoute();
      };
      setTimeout(retry, 100);
    } else drainRoute();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && syncSession() && !controllerState.recoveryMode) {
      const r = routeFromHash();
      controllerState.page = r.page;
      controllerState.channel = r.channel;
      if (!controllerState.busy && !MarketState.busy) run(loadShops);
    }
  });
  $('nav').onclick = (ev) => {
    const b = ev.target.closest('[data-page]');
    if (b && !controllerState.busy && !MarketState.busy) run(() => navigate(b.dataset.page));
  };
}

export function startPolling() {
  // Only update live Market views while visible and idle; never overwrite editing input.
  setInterval(async () => {
    if (
      controllerState.busy ||
      MarketState.busy ||
      !controllerState.session ||
      !controllerState.shop ||
      document.hidden ||
      $('layout').hidden ||
      !MarketProducts.canPoll() ||
      document.activeElement?.matches('input,textarea,select')
    )
      return;
    void NotificationCenter.refresh();
    if (
      !(
        controllerState.page === 'home' ||
        controllerState.page === 'orders' ||
        controllerState.page === 'analytics' ||
        controllerState.page === 'restock' ||
        (controllerState.page === 'products' && MarketProducts.isSelected())
      )
    )
      return;
    controllerState.busy = true;
    try {
      if (await MarketProducts.poll()) render();
    } finally {
      controllerState.busy = false;
    }
  }, 20000);
}
