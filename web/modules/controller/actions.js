// DOM event delegation. Order of matching action branches preserves existing behavior.
import { note, $ } from './ui.js';
import { rpc } from './session.js';
import { uploadPhoto } from './photos.js';
import { channelNames } from './inbox-views.js';
import { resetAgent, askAgent, confirmAgent } from './owner-agent.js';
import { run, loadShops, refresh, render } from './dashboard.js';
import { navigate } from './router.js';
import { logout } from './auth-ui.js';
import { controllerState } from './state.js';
import { setHomeSalesDays } from './home-sales-chart.js';
import { selectOrderTab, focusOrder, setOrderScope } from './order-tabs.js';
import { resetAiUsage, aiUsageClick } from '../../ai-usage.js';
import {
  bulkCatalogInput,
  bulkCatalogClick,
  bulkCatalogSubmit,
  resetBulkCatalog
} from '../../bulk-catalog.js';
import { handleRestockClick, handleRestockSearch, resetRestock } from '../../restock-analysis.js';
import {
  resetFinance,
  changeFinance,
  financeClick,
  financeSubmit
} from '../../controller-finance.js';
import { availableStores, activeStore } from '../../market-control/modules/config.js';
import { mutate as marketMutate } from '../../market-control/modules/api.js';
import {
  makeStoreSetup,
  downloadStoreSetup,
  resetStoreSetup
} from '../../market-control/modules/store-onboarding.js';
import { saveAiInstructions } from '../../ai-instructions.js';
import {
  handleCouponClick as handleMarketCouponClick,
  handleCouponSubmit as handleMarketCouponSubmit
} from '../../market-control/modules/coupons.js';
import { handleAnalyticsClick as handleMarketAnalyticsClick } from '../../market-control/modules/analytics.js';
import { BrainAgent } from '../../brain-agent.js?v=controller-phase1';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import {
  stopChat,
  handleChatClick,
  handleChatInput,
  handleChatSubmit
} from '../../market-control/modules/chat.js';
import { state as MarketState } from '../../market-control/modules/state.js';
import { handleOrdersClick as handleMarketOrderClick } from '../../market-control/modules/orders.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';
import { NotificationCenter } from '../../notification-center.js?v=controller-phase2';

export function bindActions() {
  $('shop-form').onsubmit = (ev) => {
    ev.preventDefault();
    const name = String(new FormData(ev.target).get('name')).trim();
    run(async () => {
      await rpc('ss_create_shop', { p_name: name });
      await loadShops();
    });
  };
  $('reload').onclick = () =>
    run(async () => {
      await refresh();
      await NotificationCenter.refresh(true);
    });
  $('notification-bell').onclick = () => {
    if (!controllerState.busy && !MarketState.busy && controllerState.dash?.role === 'owner')
      run(() => navigate('notifications'));
  };
  $('shops').onchange = () =>
    run(async () => {
      resetStoreSetup();
      resetFinance();
      resetRestock();
      resetBulkCatalog();
      resetAiUsage();
      MessengerInbox.reset();
      controllerState.shop = controllerState.shops.find((s) => String(s.id) === $('shops').value);
      try {
        sessionStorage.setItem('ss-last-shop', String(controllerState.shop.id));
      } catch {}
      controllerState.editing = null;
      stopChat();
      if (controllerState.page === 'inbox') render();
      await refresh();
    });
  $('content').onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b || controllerState.busy || MarketState.busy) return;
    const d = b.dataset;
    if (
      controllerState.page === 'websites' &&
      controllerState.dash.role === 'owner' &&
      d.storeDownload !== undefined
    ) {
      downloadStoreSetup();
      return;
    }
    if (
      controllerState.page === 'websites' &&
      controllerState.dash.role === 'owner' &&
      d.storeClear !== undefined
    ) {
      resetStoreSetup();
      render();
      return;
    }
    if (
      controllerState.page === 'websites' &&
      controllerState.dash.role === 'owner' &&
      d.storeRevoke !== undefined
    ) {
      if (
        !confirm(
          'এই Controller-এর Website session বন্ধ হবে; Website-এর ডেটা বা admin account মুছবে না। আবার সংযোগের জন্য লগইন করতে হবে।'
        )
      )
        return;
      run(async () => {
        stopChat();
        NotificationCenter.reset();
        resetAgent();
        resetFinance();
        resetRestock();
        resetBulkCatalog();
        resetAiUsage();
        await MarketProducts.revokeStore();
        render();
      });
      return;
    }
    if (controllerState.page === 'websites' && controllerState.dash.role === 'owner' && d.storeSelect) {
      if (
        !confirm(
          'Website বদলালে চলতি Market সংযোগ ও খসড়া বন্ধ হবে। নতুন Website-এ আলাদা করে Connect করতে হবে।'
        )
      )
        return;
      run(async () => {
        stopChat();
        NotificationCenter.reset();
        resetAgent();
        await MarketProducts.switchStore(d.storeSelect);
        render();
      });
      return;
    }
    if (
      controllerState.page === 'ai-usage' &&
      Object.keys(d).some((k) => k.startsWith('aiUsage'))
    ) {
      run(async () => {
        await aiUsageClick(d, controllerState.dash.role === 'owner' && MarketProducts.connected());
        render();
      });
      return;
    }
    if (controllerState.page === 'finance' && Object.keys(d).some((k) => k.startsWith('finance'))) {
      run(async () => {
        try {
          await financeClick(
            d,
            () => controllerState.dash.role === 'owner' && MarketProducts.connected()
          );
        } finally {
          render();
        }
      });
      return;
    }
    if (
      controllerState.page === 'bulk-catalog' &&
      Object.keys(d).some((k) => k.startsWith('bulk'))
    ) {
      run(async () => {
        try {
          await bulkCatalogClick(d);
        } finally {
          render();
        }
      });
      return;
    }
    if (controllerState.page === 'notifications') {
      const action = NotificationCenter.click(d);
      if (action) {
        if (action.page) {
          if (action.page==='orders' && action.order) {setOrderScope(String(controllerState.shop.id)+':'+activeStore().id+':'+String(MarketState.data.email||''));focusOrder(action.order);}
          run(() => navigate(action.page, { nextChannel: 'website' }));
        }
        return;
      }
    }
    if (
      controllerState.page === 'coupons' &&
      MarketProducts.connected() &&
      handleMarketCouponClick(ev, d)
    )
      return;
    if (
      controllerState.page === 'analytics' &&
      MarketProducts.connected() &&
      handleMarketAnalyticsClick(d, render)
    )
      return;
    if (
      controllerState.page === 'restock' &&
      controllerState.dash.role === 'owner' &&
      MarketProducts.connected() &&
      handleRestockClick(d, render)
    )
      return;
    if(controllerState.page==='home' && MarketProducts.connected() && d.homeSalesDays){if(setHomeSalesDays(d.homeSalesDays))render();return;}
    if (d.go) {
      run(() => navigate(d.go));
      return;
    }
    if (d.inboxChannel) {
      if (
        !Object.hasOwn(channelNames, d.inboxChannel) ||
        controllerState.channel === d.inboxChannel
      )
        return;
      run(() => navigate('inbox', { nextChannel: d.inboxChannel }));
      return;
    }
    if (
      controllerState.page === 'inbox' &&
      controllerState.channel === 'website' &&
      MarketProducts.connected()
    ) {
      if (d.chatExit !== undefined) {
        run(() => navigate('home'));
        return;
      }
      if (handleChatClick(d)) return;
    }
    if (controllerState.page === 'orders' && MarketProducts.connected() && d.orderTab) {selectOrderTab(d.orderTab);render();return;}
    if (controllerState.page === 'orders' && MarketProducts.connected() && d.order) {
      focusOrder(d.order);
      handleMarketOrderClick(ev, d);
      return;
    }
    if (d.brainClear !== undefined) {
      BrainAgent.clear();
      render();
      return;
    }
    if (d.brainDiscard !== undefined) {
      BrainAgent.discard();
      render();
      return;
    }
    if (d.brainApprove !== undefined) {
      run(async () => {
        await BrainAgent.approve(MarketProducts.approveAgent);
        render();
      });
      return;
    }
    if (d.marketOpen !== undefined) {
      run(() => navigate('products'));
      return;
    }
    if (Object.keys(d).some((k) => k.startsWith('market'))) {
      run(async () => {
        try {
          await MarketProducts.click(d);
        } finally {
          render();
          if (d.marketEdit || d.marketAdd !== undefined)
            $('market-editor')?.scrollIntoView({ block: 'start' });
        }
      });
      return;
    }
    if (d.inboxOpen !== undefined) {
      run(() => navigate('inbox', { nextChannel: 'meta' }));
      return;
    }
    if (d.inboxRefresh !== undefined) {
      run(async () => {
        MessengerInbox.reset();
        render();
        await MessengerInbox.load(controllerState.shop.id, rpc);
        render();
      });
      return;
    }
    if (d.inboxThread !== undefined) {
      run(async () => {
        await MessengerInbox.open(controllerState.shop.id, Number(d.inboxThread), rpc);
        render();
      });
      return;
    }
    if (d.inboxBack !== undefined) {
      MessengerInbox.back();
      render();
      return;
    }
    if (d.logout !== undefined) {
      logout();
      return;
    }
    if (d.agentQuery) {
      run(() => askAgent(d.agentQuery));
      return;
    }
    if (d.agentConfirm) {
      if (d.agentConfirm === 'yes') run(confirmAgent);
      else {
        controllerState.agentDraft = null;
        render();
      }
      return;
    }
    if (d.agentRun !== undefined) {
      run(async () => {
        controllerState.agentSnapshot = await rpc('ss_agent_run', {
          p_shop: controllerState.shop.id
        });
        render();
        note('অটোমেশন পরীক্ষা হয়েছে।');
      });
      return;
    }
    if (d.edit) {
      controllerState.editing = Number(d.edit) || null;
      render();
      return;
    }
    if (d.order && controllerState.page === 'local-orders')
      run(async () => {
        await rpc('ss_change_order', {
          p_shop: controllerState.shop.id,
          p_order: Number(d.order),
          p_action: d.action
        });
        await refresh();
        note('অর্ডার আপডেট হয়েছে। পেমেন্ট নথিভুক্ত করা শুধু হিসাবের জন্য।');
      });
  };
  $('content').addEventListener('input', handleChatInput);
  $('content').onchange = (ev) => {
    const input = ev.target;
    if (controllerState.page === 'finance' && !controllerState.busy && changeFinance(input)) {
      render();
      return;
    }
    if (!input.matches('[data-photo-upload]') || !input.files?.length || controllerState.busy)
      return;
    const id = Number(input.dataset.photoUpload),
      file = input.files[0];
    run(async () => {
      await uploadPhoto(id, file);
      await refresh();
      note('পণ্যের ছবি সেভ হয়েছে।');
    });
  };
  $('content').addEventListener('change', (ev) => {
    if (controllerState.page === 'bulk-catalog') bulkCatalogInput(ev);
  });
  $('content').onsubmit = (ev) => {
    ev.preventDefault();
    const f = ev.target,
      d = new FormData(f);
    if (
      controllerState.page === 'websites' &&
      controllerState.dash.role === 'owner' &&
      f.dataset.form === 'store-setup'
    ) {
      run(async () => {
        makeStoreSetup(d, availableStores());
        render();
      });
      return;
    }
    if (controllerState.page === 'websites' && f.dataset.form === 'site-settings') {
      if (controllerState.dash.role !== 'owner' || !MarketProducts.connected()) return;
      const params = {
        hero_title: String(d.get('hero_title') || '').trim(),
        hero_subtitle: String(d.get('hero_subtitle') || '').trim(),
        announcement: String(d.get('announcement') || '').trim(),
        maintenance: d.has('maintenance')
      };
      if (!params.hero_title || !params.hero_subtitle || !params.announcement ||
          params.hero_title.length > 80 || params.hero_subtitle.length > 160 ||
          params.announcement.length > 100) { note('Website-এর তথ্য সঠিকভাবে পূরণ করুন।'); return; }
      if (!confirm('Website banner, announcement এবং checkout setting সেভ করবেন?')) return;
      run(async () => {
        await marketMutate('site_update', params);
        await MarketProducts.load();
        render();
        note(MarketProducts.connected() ? 'Website settings সেভ হয়েছে।' : 'পরিবর্তন সেভ হয়েছে। নতুন তথ্য দেখতে আবার Connect করুন।');
      });
      return;
    }
    if (controllerState.page === 'finance' && f.dataset.form?.startsWith('finance-')) {
      run(async () => {
        try {
          await financeSubmit(
            f,
            d,
            ev.submitter,
            () => controllerState.dash.role === 'owner' && MarketProducts.connected()
          );
          note('হিসাব আপডেট হয়েছে।');
        } finally {
          render();
        }
      });
      return;
    }
    if (controllerState.page === 'bulk-catalog' && f.dataset.form?.startsWith('bulk-catalog-')) {
      run(async () => {
        try {
          await bulkCatalogSubmit(f, d);
        } finally {
          render();
          document.querySelector('.bulk-catalog-preview')?.scrollIntoView({ block: 'start' });
        }
      });
      return;
    }
    if (
      controllerState.page === 'restock' &&
      controllerState.dash.role === 'owner' &&
      MarketProducts.connected() &&
      handleRestockSearch(f, d, render)
    )
      return;
    if (controllerState.page === 'ai-instructions' && controllerState.dash.role === 'owner' && f.dataset.form === 'ai-instructions') {
      run(async () => {
        try {
          await saveAiInstructions(f, d, ev.submitter?.value === 'defaults');
          note('AI Instructions সেভ হয়েছে।');
        } finally {
          render();
        }
      });
      return;
    }
    if (
      controllerState.page === 'coupons' &&
      MarketProducts.connected() &&
      handleMarketCouponSubmit(f, d)
    )
      return;
    if (
      controllerState.page === 'inbox' &&
      controllerState.channel === 'website' &&
      MarketProducts.connected() &&
      f.dataset.form === 'market-chat'
    ) {
      handleChatSubmit(f, d);
      return;
    }
    if (f.dataset.form === 'gemini-text-pilot') {
      run(async () => {
        await BrainAgent.testGemini(String(d.get('scenario')), d.get('consent') === 'yes', MarketProducts.agentCredential);
        render();
      });
      return;
    }
    if (f.dataset.form === 'brain-query') {
      run(async () => {
        await BrainAgent.ask(d.get('question'), MarketProducts.agentCredential);
        render();
      });
      return;
    }
    if (f.dataset.form?.startsWith('market-')) {
      run(async () => {
        try {
          await MarketProducts.submit(f, d);
        } finally {
          render();
        }
      });
      return;
    }
    if (f.dataset.form === 'agent') {
      const q = String(d.get('ask')).trim();
      if (q) run(() => askAgent(q));
      return;
    }
    if (f.dataset.form === 'agent-rules') {
      run(async () => {
        controllerState.agentSnapshot = await rpc('ss_agent_set_rules', {
          p_shop: controllerState.shop.id,
          p_enabled: d.has('enabled'),
          p_threshold: Number(d.get('threshold'))
        });
        render();
        note('অটোমেশন নিয়ম সেভ হয়েছে।');
      });
      return;
    }
    if (f.dataset.form === 'product' && controllerState.page === 'local-products')
      run(async () => {
        const id = await rpc('ss_save_product', {
          p_shop: controllerState.shop.id,
          p_name: String(d.get('name')).trim(),
          p_price_paisa: Math.round(Number(d.get('price')) * 100),
          p_stock: Number(d.get('stock')),
          p_product: controllerState.editing
        });
        const file = d.get('photo');
        controllerState.editing = null;
        let error = '';
        if (file?.size) {
          try {
            await uploadPhoto(id, file);
          } catch (e) {
            error = 'পণ্য সেভ হয়েছে, কিন্তু ছবি আপলোড হয়নি। তালিকা থেকে আবার ছবি যোগ করুন।';
          }
        }
        await refresh();
        note(error || 'পণ্য সেভ হয়েছে।');
      });
    if (f.dataset.form === 'order' && controllerState.page === 'local-orders')
      run(async () => {
        const finger = JSON.stringify([
          controllerState.shop.id,
          d.get('name'),
          d.get('product'),
          d.get('qty')
        ]);
        if (controllerState.requestFingerprint !== finger) {
          controllerState.requestFingerprint = finger;
          controllerState.requestKey = crypto.randomUUID();
        }
        await rpc('ss_create_order', {
          p_shop: controllerState.shop.id,
          p_customer: String(d.get('name')).trim(),
          p_items: [{ product_id: Number(d.get('product')), quantity: Number(d.get('qty')) }],
          p_request_key: controllerState.requestKey
        });
        controllerState.requestKey = null;
        controllerState.requestFingerprint = null;
        await refresh();
        note('অর্ডার যোগ হয়েছে।');
      });
  };
}
