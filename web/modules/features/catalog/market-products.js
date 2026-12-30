import {BrainAgent} from '../../../brain-agent.js?v=controller-phase1';
import {
  activeStore,
  availableStores,
  setActiveStore,
  primaryStore,
  storeGeneration,
  sameStore
} from '../../../market-control/modules/config.js';
import { clearCouponState } from '../../../market-control/modules/coupons.js';
import { resetAnalytics } from '../../../market-control/modules/analytics.js';
// Native Products view for the connected Market. Market DB is the single source
// of truth; its administrator RPC and independent session remain authoritative.
import { state } from '../../../market-control/modules/state.js';
import {
  session,
  signIn,
  logoutAccount,
  saveSession,
  friendly,
  currentAccess,
  syncAccountSession
} from '../../../market-control/modules/account-session.js';
import {
  configureMainScope,
  ensureMain,
  bindOwner,
  binding,
  matches,
  clearBinding
} from '../../../market-control/modules/main-owner.js';
import { establish, refresh, mutate, rpc } from '../../../market-control/modules/api.js';
import {
  pic,
  photo,
  variantEditor,
  saveVariant,
  variantLabel
} from '../../../market-control/modules/products.js';
import { itemNet } from '../../../market-control/modules/analytics.js';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const fmt = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });
let scope = null,
  allowed = false,
  selection = 'local',
  owner = null,
  problem = '',
  query = '',
  limit = 20,
  draft = null;
function clearData() {
  BrainAgent.reset();
  BrainAgent.unmount();
  clearCouponState();
  resetAnalytics();
  state.role = null;
  state.data = { products: [], orders: [], audit: [] };
  state.pendingReq = null;
  state.chat = [];
  state.draft = null;
  state.saved = {};
  state.cart = {};
  owner = null;
  draft = null;
  problem = '';
  query = '';
  limit = 20;
}
const connected = () => allowed && state.role === 'admin' && !!owner && matches(owner) && !!session;
function setScope(shopId, role, access) {
  syncAccountSession();
  const next = shopId == null ? null : String(shopId);
  if (next !== scope || allowed !== (role === 'owner')) {
    clearData();
    scope = next;
    allowed = role === 'owner';
    selection = allowed && session && binding()?.shop === scope ? 'market' : 'local';
  }
  configureMainScope(allowed ? scope : null, access);
}
async function load() {
  if (!allowed) return;
  const source = activeStore().id,
    epoch = storeGeneration();
  syncAccountSession();
  if (!session || binding()?.shop !== scope || (binding()?.store_id || primaryStore()) !== source) {
    state.role = null;
    state.data = { products: [], orders: [], audit: [] };
    if (selection === 'market') {
      try {
        const next = await ensureMain(true);
        if (sameStore(source, epoch)) {
          owner = next;
          problem = '';
        }
      } catch (e) {
        if (sameStore(source, epoch)) {
          owner = null;
          problem = e.message;
        }
      }
    }
    return;
  }
  try {
    const next = await ensureMain(true);
    if (!sameStore(source, epoch)) return;
    owner = next;
    if (!matches(owner)) throw Error('সংযোগটি অন্য অ্যাকাউন্টের। আবার Connect করুন।');
    await establish(owner);
    if (sameStore(source, epoch)) problem = '';
  } catch (e) {
    if (!sameStore(source, epoch)) return;
    state.role = null;
    state.data = { products: [], orders: [], audit: [] };
    draft = null;
    problem = e.message;
  }
}
async function select(source) {
  if (!allowed) return;
  selection = source === 'market' ? 'market' : 'local';
  draft = null;
  if (selection === 'market') await load();
}
function resetAuth() {
  clearData();
  saveSession(null);
  clearBinding();
  scope = null;
  allowed = false;
  selection = 'local';
  configureMainScope(null, null);
  setActiveStore(primaryStore());
}
async function revokeStore() {
  if (!allowed) throw Error('Website connection revocation requires the owner.');
  await ensureMain(true);
  await logoutAccount();
  clearBinding();
  clearData();
  // Return to primary selection, with no credentials or data loaded.
  setActiveStore(primaryStore());
  selection = 'local';
}
async function switchStore(id) {
  if (!allowed || !availableStores().some((s) => s.id === id))
    throw Error('এই Website নির্বাচন অনুমোদিত নয়।');
  if (id === activeStore().id) return;
  await ensureMain(true);
  await logoutAccount();
  clearBinding();
  clearData();
  setActiveStore(id);
  selection = 'market';
  await load();
}
function tabs() {
  return allowed
    ? '<section class="panel controller-source"><h2>পণ্যের উৎস</h2><div class="actions"><button class="' +
        (selection === 'market' ? 'primary' : '') +
        '" data-market-source="market">E-commerce Market' +
        (connected() ? ' · সংযুক্ত' : '') +
        '</button><button class="' +
        (selection === 'local' ? 'primary' : '') +
        '" data-market-source="local">নিজস্ব তালিকা</button></div><small>প্রতিটি উৎসের ডেটা আলাদা; Market থেকে পণ্য কপি করা হয় না।</small></section>'
    : '';
}
const btn = (attr, label, cl = '') =>
  '<button type="button" ' + attr + (cl ? ' class="' + cl + '"' : '') + '>' + label + '</button>';
function field(n, label, v, type = 'text', extra = '') {
  return (
    '<label>' +
    label +
    '<input name="' +
    n +
    '" type="' +
    type +
    '" value="' +
    esc(v ?? '') +
    '" ' +
    extra +
    ' required></label>'
  );
}
function editor() {
  if (!draft) return '';
  const p = draft.product;
  return (
    '<section class="panel" id="market-editor"><h2>' +
    (p ? 'Market পণ্য সম্পাদনা' : 'Market পণ্য যোগ করুন') +
    '</h2><form data-form="market-product" class="form">' +
    field('title', 'নাম', p?.title, 'text', 'maxlength="120"') +
    field('category', 'ক্যাটাগরি', p?.category, 'text', 'maxlength="60"') +
    field('price', 'দাম (৳)', p?.price, 'number', 'min="1" max="100000000" step="1"') +
    field('stock', 'স্টক', p?.stock, 'number', 'min="0" max="100000" step="1"') +
    '<label>বিবরণ<textarea name="description" maxlength="500">' +
    esc(p?.description ?? '') +
    '</textarea></label><label>ছবি (ঐচ্ছিক)<input type="file" name="photo" accept="image/*"><small>JPEG, সর্বোচ্চ 80 KB (স্বয়ংক্রিয় কম্প্রেশন)</small></label><button class="primary">Market-এ সেভ</button>' +
    btn('data-market-cancel', 'বাতিল') +
    '</form>' +
    variantEditor(p, 'market-product-variant') +
    '</section>'
  );
}
function view() {
  if (!allowed || selection !== 'market') return '';
  if (!connected())
    return (
      '<section class="panel"><h2>E-commerce Market Connect</h2><p><b>' +
      esc(activeStore().label) +
      '</b></p><p class="muted">সংযুক্ত হলে এখানে Market-এর সমস্ত পণ্য দেখা ও পরিবর্তন করা যাবে।</p>' +
      (problem ? '<p class="warning">' + esc(problem) + '</p>' : '') +
      (owner
        ? '<form data-form="market-connect" class="form vertical"><label>Market admin email<input name="email" type="email" autocomplete="username" readonly value="' +
          esc(owner.email) +
          '"></label><label>Market admin password<input name="password" type="password" autocomplete="current-password" required></label><button class="primary">Connect Market</button></form>'
        : btn('data-market-reload', 'আবার চেষ্টা করুন')) +
      '</section>'
    );
  const all = state.data.products,
    needle = query.trim().toLowerCase(),
    rows = all.filter(
      (p) =>
        !needle ||
        [p.title, p.category, String(p.id), variantLabel(p)].some((x) =>
          String(x).toLowerCase().includes(needle)
        )
    );
  return (
    '<section class="panel controller-market"><div class="row"><div><h2>E-commerce পণ্য</h2><p>' +
    esc(activeStore().label) +
    '</p><p class="muted">Market-এর নিজস্ব ডেটাবেজ · ' +
    fmt.format(all.length) +
    'টি পণ্য (দৃশ্যমান ও লুকানো) · সক্রিয় অবস্থায় প্রতি ২০ সেকেন্ডে আপডেট</p></div><div class="actions">' +
    btn('data-market-reload', 'রিফ্রেশ') +
    btn('data-market-add', '+ পণ্য যোগ', 'primary') +
    btn('data-market-disconnect', 'Disconnect') +
    '</div></div><form data-form="market-search" class="form"><label>পণ্য খুঁজুন<input name="q" placeholder="নাম / ক্যাটাগরি / SKU" value="' +
    esc(query) +
    '"></label><button>খুঁজুন</button></form><small>' +
    fmt.format(rows.length) +
    'টি ফলাফল</small></section>' +
    editor() +
    '<section class="panel">' +
    (rows.length
      ? rows
          .slice(0, limit)
          .map(
            (p) =>
              '<div class="row market-product-row"><div class="product"><span class="emoji market-thumb">' +
              pic(p) +
              '</span><div><strong>' +
              esc(p.title) +
              '</strong><p>' +
              esc(p.category) +
              ' · #' +
              p.id +
              (variantLabel(p) ? ' · ' + esc(variantLabel(p)) : '') +
              '</p><small>৳' +
              fmt.format(p.price) +
              ' · স্টক ' +
              fmt.format(p.stock) +
              ' · ' +
              (p.active ? 'দৃশ্যমান' : 'লুকানো') +
              '</small></div></div><div class="actions">' +
              btn('data-market-edit="' + p.id + '"', 'সম্পাদনা') +
              btn('data-market-visibility="' + p.id + '"', p.active ? 'লুকান' : 'দেখান') +
              btn('data-market-delete="' + p.id + '"', 'মুছুন', 'danger') +
              '</div></div>'
          )
          .join('')
      : '<p class="muted">কোনো পণ্য পাওয়া যায়নি।</p>') +
    (rows.length > limit ? btn('data-market-more', 'আরও দেখুন') : '') +
    '</section>'
  );
}
function metrics() {
  if (!connected()) return null;
  const products = Array.isArray(state.data.products) ? state.data.products : [],
    orders = Array.isArray(state.data.orders) ? state.data.orders : [];
  const active = products.filter((p) => p.active === true);
  return {
    products: products.length,
    active: active.length,
    stock: active.reduce((a, p) => a + Number(p.stock || 0), 0),
    lowStock: active.filter((p) => Number(p.stock) <= 5).length,
    pending: orders.filter((o) => o.status === 'pending').length,
    totalOrders: orders.length,
    previewSales: orders
      .filter((o) => o.status === 'confirmed' && o.paid === true)
      .reduce((a, o) => a + itemNet(o), 0)
  };
}
function summary() {
  const m = metrics();
  if (!m) return '';
  return (
    '<section class="panel"><div class="row"><div><h2>সংযুক্ত E-commerce Market</h2><p class="muted">Market-এর live ডেটা · কোনো কপি নয়</p></div>' +
    btn('data-market-open', 'পণ্য পরিচালনা', 'primary') +
    '</div></section>'
  );
}
async function click(d) {
  if (d.marketSource) {
    await select(d.marketSource);
    return true;
  }
  if (d.marketReload !== undefined) {
    draft = null;
    await load();
    return true;
  }
  if (!connected()) return false;
  const p = (id) => state.data.products.find((x) => String(x.id) === String(id));
  if (d.marketAdd !== undefined) {
    draft = { product: null };
    return true;
  }
  if (d.marketEdit) {
    const x = p(d.marketEdit);
    if (x) draft = { product: { ...x } };
    return true;
  }
  if (d.marketCancel !== undefined) {
    draft = null;
    return true;
  }
  if (d.marketMore !== undefined) {
    limit += 20;
    return true;
  }
  if (d.marketDisconnect !== undefined) {
    await logoutAccount();
    clearBinding();
    clearData();
    selection = 'local';
    return true;
  }
  if (d.marketVisibility || d.marketDelete) {
    const x = p(d.marketVisibility || d.marketDelete);
    if (!x) return true;
    const del = !!d.marketDelete;
    if (
      !confirm(
        del
          ? 'Market থেকে ' + x.title + ' মুছে ফেলবেন? পুরনো অর্ডার থাকবে।'
          : (x.active ? 'লুকাবেন ' : 'দেখাবেন ') + x.title + '?'
      )
    )
      return true;
    await mutate(del ? 'product_delete' : 'product_hide', {
      id: x.id,
      revision: x.revision,
      ...(del ? {} : { active: !x.active })
    });
    draft = null;
    await afterMutation();
    return true;
  }
  return false;
}
async function afterMutation() {
  try {
    await refresh();
    problem = '';
  } catch (e) {
    state.role = null;
    state.data = { products: [], orders: [], audit: [] };
    problem = 'পরিবর্তন সেভ হয়েছে। নতুন তথ্য আনতে আবার রিফ্রেশ করুন। ' + e.message;
  }
}
async function submit(f, d) {
  if (!allowed) return false;
  if (f.dataset.form === 'market-connect') {
    try {
      owner = await ensureMain(true);
      if (String(d.get('email')).toLowerCase() !== owner.email)
        throw Error('Owner email changed. Reconnect.');
      await signIn(owner.email, String(d.get('password')));
      await establish(owner);
      bindOwner(owner);
      problem = '';
      selection = 'market';
      draft = null;
    } catch (e) {
      await logoutAccount();
      clearBinding();
      state.role = null;
      state.data = { products: [], orders: [], audit: [] };
      problem = friendly(e);
    }
    return true;
  }
  if (!connected()) return false;
  if (f.dataset.form === 'market-product-variant' && draft?.product) {
    await saveVariant({ id: Number(f.dataset.id), revision: Number(f.dataset.revision) }, d);
    draft = null;
    await afterMutation();
    return true;
  }
  if (f.dataset.form === 'market-search') {
    query = String(d.get('q'));
    limit = 20;
    draft = null;
    return true;
  }
  if (f.dataset.form === 'market-product' && draft) {
    const p = draft.product,
      params = {
        title: String(d.get('title')).trim(),
        category: String(d.get('category')).trim(),
        description: String(d.get('description')),
        price: Number(d.get('price')),
        stock: Number(d.get('stock'))
      };
    const img = await photo(d.get('photo'));
    if (img) params.image = img;
    if (p) {
      params.id = p.id;
      params.revision = p.revision;
    }
    try {
      await mutate(p ? 'product_edit' : 'product_add', params);
    } catch (e) {
      if (/Product changed/.test(e.message)) {
        draft = null;
        await load();
        throw Error('পণ্য অন্য জায়গায় পরিবর্তিত হয়েছে। নতুন তথ্য দেখে আবার সম্পাদনা করুন।');
      }
      throw e;
    }
    draft = null;
    await afterMutation();
    return true;
  }
  return false;
}
// Only poll while a connected Market view is in the foreground, never while
// an edit is open. Product revisions also change on stock/order mutations.
function canPoll() {
  return connected() && !draft;
}
function snapshotFingerprint() {
  return connected()
    ? JSON.stringify([
        state.data.products.map((p) => [p.id, p.revision, p.active, p.stock, p.price]),
        state.data.orders.map((o) => [
          o.id,
          o.status,
          o.paid,
          o.total,
          o.fulfillment_status,
          o.delivery_fee,
          o.discount_amount,
          o.coupon_code,
          o.refund_status,
          o.tracking_number,
          o.fulfillment_events
        ])
      ])
    : '';
}
async function poll() {
  if (!canPoll()) return false;
  const before = snapshotFingerprint();
  await load();
  return snapshotFingerprint() !== before || !connected();
}
// Agent requests use both verified project sessions, without passing either
// password or refresh token. Existing RPC is the only mutation entry point.
async function agentCredential() {
  if (!connected()) throw Error('E-commerce Market আগে Connect করুন।');
  if (!activeStore().ownerAI) throw Error('এই Website-এর Owner AI এখনও সংযুক্ত নয়।');
  const source = activeStore().id,
    epoch = storeGeneration();
  const verified = await ensureMain(true);
  if (
    !sameStore(source, epoch) ||
    !matches(verified) ||
    String(state.data.email || '').toLowerCase() !== verified.email
  )
    throw Error('Market owner connection changed.');
  const marketToken = await currentAccess();
  if (!sameStore(source, epoch)) throw Error('Website connection changed.');
  return {
    mainToken: verified.token,
    marketToken,
    shop: verified.shop,
    ownerUid: verified.uid,
    ownerEmail: verified.email,
    storeId: source
  };
}
async function approveAgent(proposal,guard) {
  const before = await agentCredential();
  const allowed = [
    'product_add',
    'product_edit',
    'product_hide',
    'product_delete',
    'product_variant',
    'coupon_save',
    'confirm',
    'cancel',
    'pay',
    'pack',
    'ship',
    'deliver',
    'receive_return',
    'refund_preview'
  ];
  if (
    !proposal ||
    !allowed.includes(proposal.action) ||
    !proposal.data ||
    typeof proposal.key !== 'string' ||
    !/^[-0-9a-f]{36}$/.test(proposal.key)
  )
    throw Error('Invalid Agent proposal');
  // Revalidate the matched owner AND the exact source account before executing.
  // All writes carry a server-side revision or exact expected snapshot. This
  // permits idempotent retry even if a successful response was interrupted.
  await refresh();
  const current = await agentCredential();
  if (
    current.shop !== before.shop ||
    current.ownerUid !== before.ownerUid ||
    current.ownerEmail !== before.ownerEmail ||
    current.storeId !== before.storeId ||
    scope !== String(current.shop) ||
    (guard && (!guard.isCurrent() || guard.identity.shop !== String(current.shop) || guard.identity.ownerUid !== current.ownerUid || guard.identity.ownerEmail !== current.ownerEmail || guard.identity.storeId !== current.storeId))
  )
    throw Error('Market owner connection changed.');
  const { action, key, data, old } = proposal;
  try {
    if (action === 'coupon_save') {
      await rpc('account_coupon_save', { p_data: data, p_key: key });
      clearCouponState();
    } else if (action === 'product_variant') {
      await rpc('account_product_variant', {
        p_id: data.id,
        p_revision: data.revision,
        p_family: data.family,
        p_size: data.size,
        p_color: data.color,
        p_key: key
      });
    } else if (
      [
        'confirm',
        'cancel',
        'pay',
        'pack',
        'ship',
        'deliver',
        'receive_return',
        'refund_preview'
      ].includes(action)
    ) {
      if (
        !old ||
        typeof old.status !== 'string' ||
        typeof old.paid !== 'boolean' ||
        !Number.isInteger(old.fulfillment_version) ||
        !Array.isArray(old.fulfillment_events)
      )
        throw Error('Invalid Agent order snapshot');
      await rpc('account_agent_order', {
        p_action: action,
        p_data: data,
        p_expected: old,
        p_key: key
      });
    } else await mutate(action, data, key);
  } catch (e) {
    if (
      /Product changed|Product not found|Coupon changed|Coupon already exists|Order changed|Order unavailable|state does not allow/i.test(
        String(e.message)
      )
    )
      throw Error('Market তথ্য বদলে গেছে। নতুন প্রস্তাব নিন।');
    throw e;
  }
  await afterMutation();
}
export const MarketProducts = {
  switchStore,
  revokeStore,
  setScope,
  load,
  select,
  resetAuth,
  connected,
  agentCredential,
  approveAgent,
  tabs,
  view,
  summary,
  metrics,
  click,
  submit,
  canPoll,
  poll,
  isSelected: () => allowed && selection === 'market'
};
