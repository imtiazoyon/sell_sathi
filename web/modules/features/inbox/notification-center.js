import { activeStore } from '../../../market-control/modules/config.js';
// Owner-only in-app Market notification center. The server provides only a
// bounded, read-only feed; acknowledgements are local to this browser/scope.
import { binding } from '../../../market-control/modules/main-owner.js';
import { syncAccountSession } from '../../../market-control/modules/account-session.js';
import { rpc } from '../../../market-control/modules/api.js';

const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const fmt = new Intl.NumberFormat('bn-BD');
const clock = new Intl.DateTimeFormat('bn-BD', {
  timeZone: 'Asia/Dhaka',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit'
});
const date = (v) => {
  const n = Date.parse(v);
  return Number.isFinite(n) ? clock.format(n) : '';
};
const id = (v) => Number.isSafeInteger(v) && v > 0;
const thread = (v) =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const validKey = (k) => /^(?:o:[1-9]\d*|m:[1-9]\d*|s:[1-9]\d*:[0-9]+)$/.test(k);
const statusLabel = { pending: 'অপেক্ষায়', confirmed: 'নিশ্চিত', cancelled: 'বাতিল' };
const types = { all: 'সব', order: 'অর্ডার', message: 'বার্তা', stock: 'কম স্টক' };
const statuses = { all: 'সক্রিয়', unread: 'অপঠিত', read: 'পঠিত', dismissed: 'সরানো' };
const byId = (v) => document.getElementById(v);
let ownerAllowed = false,
  connected = () => false,
  context = null,
  epoch = 0;
let feed = [],
  receipts = new Map(),
  storageKey = null,
  storageOk = true,
  lastAttempt = 0,
  asOf = null,
  loading = false,
  error = false;
let type = 'all',
  status = 'all',
  limit = 20;
function currentContext() {
  if (!ownerAllowed || !syncAccountSession() || !connected()) return null;
  const b = binding();
  return b && typeof b.uid === 'string' && typeof b.shop === 'string'
    ? b.uid + ':' + b.shop + (activeStore().id === 'market' ? '' : ':' + activeStore().id)
    : null;
}
function clear() {
  feed = [];
  receipts = new Map();
  storageKey = null;
  storageOk = true;
  lastAttempt = 0;
  asOf = null;
  loading = false;
  error = false;
  type = 'all';
  status = 'all';
  limit = 20;
  epoch++;
}
function sync() {
  const next = currentContext();
  if (next !== context) {
    context = next;
    clear();
  }
  return !!next;
}
function reset() {
  ownerAllowed = false;
  context = null;
  clear();
  paintBadge();
}
function setOwner(value, connection) {
  ownerAllowed = !!value;
  connected = typeof connection === 'function' ? connection : () => false;
  sync();
  paintBadge();
}
function readReceipts() {
  if (!storageKey || !storageOk) return;
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || '[]');
    receipts = new Map(
      Array.isArray(raw)
        ? raw
            .filter(
              (x) => Array.isArray(x) && validKey(x[0]) && ['read', 'dismissed'].includes(x[1])
            )
            .slice(-1500)
        : []
    );
  } catch {
    storageOk = false;
  }
}
function persist() {
  if (!storageKey || !storageOk) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify([...receipts].slice(-1500)));
  } catch {
    storageOk = false;
  }
}
async function receiptScope(serverScope, clientScope) {
  const bytes = new TextEncoder().encode(serverScope + ':' + clientScope);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return (
    'ss-market-notices-v1:' +
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
  );
}
// Strictly use server-provided IDs, statuses, stock, and dates, never a chat
// preview, buyer name/contact, addresses, auth credentials or model output.
function parseFeed(value, conversations) {
  if (
    !value ||
    typeof value.scope !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(value.scope) ||
    !Number.isFinite(Date.parse(value.as_of)) ||
    !['orders', 'messages', 'low_stock'].every((k) => Array.isArray(value[k])) ||
    !Array.isArray(conversations)
  )
    throw Error('Invalid notice feed');
  const rows = [];
  for (const o of value.orders.slice(0, 50))
    if (
      id(o.id) &&
      Object.hasOwn(statusLabel, o.status) &&
      Number.isFinite(Date.parse(o.created_at))
    )
      rows.push({
        key: 'o:' + o.id,
        kind: 'order',
        id: o.id,
        date: o.created_at,
        status: o.status,
        ai: o.source === 'chat_ai'
      });
  // The verified admin Inbox list has exact per-thread unread totals, even when
  // >50 individual messages exist. Never render or persist buyer names or previews.
  const recentThreads = new Set(value.messages.filter(m => thread(m.thread_id)).map(m => m.thread_id));
  for (const t of conversations) {
    const count = Number(t.unread_count), latest = Number(t.last_buyer_message_id);
    if (!thread(t.id) || !id(latest) || !Number.isSafeInteger(count) || count < 0 ||
        !Number.isFinite(Date.parse(t.last_message_at)) || (!count && !recentThreads.has(t.id))) continue;
    rows.push({ key:'m:' + latest, kind:'message', id:latest, thread:t.id,
      date:t.last_message_at, count, seen:count===0 });
  }
  for (const p of value.low_stock.slice(0, 550))
    if (
      id(p.id) &&
      Number.isSafeInteger(p.stock) &&
      p.stock >= 0 &&
      p.stock <= 5 &&
      Number.isSafeInteger(p.revision) &&
      p.revision >= 0
    )
      rows.push({ key: 's:' + p.id + ':' + p.revision, kind: 'stock', id: p.id, stock: p.stock });
  // Recent orders/messages interleaved, then current lowest stock first.
  rows.sort((a, b) =>
    a.kind === 'stock' && b.kind === 'stock'
      ? a.stock - b.stock || a.id - b.id
      : a.kind === 'stock'
        ? 1
        : b.kind === 'stock'
          ? -1
          : Date.parse(b.date) - Date.parse(a.date) || b.id - a.id
  );
  return [...new Map(rows.map((r) => [r.key, r])).values()];
}
function receiptFor(row) {
  return receipts.get(row.key) || (row.seen || row.kind === 'stock' ? 'read' : null);
}
function isUnread(row) {
  return row.kind !== 'stock' && !receiptFor(row);
}
function unread() {
  return feed.filter(isUnread).length;
}
function paintBadge() {
  const b = byId('notification-bell'),
    badge = byId('notification-badge');
  if (!b || !badge) return;
  b.hidden = !ownerAllowed;
  const n = context && asOf && !error ? unread() : 0;
  badge.hidden = !n;
  badge.textContent = n > 99 ? '99+' : fmt.format(n);
  b.setAttribute('aria-label', n ? 'নোটিফিকেশন · ' + fmt.format(n) + ' অপঠিত' : 'নোটিফিকেশন');
}
function rowHtml(row) {
  const receipt = receiptFor(row),
    kind = row.kind;
  const icon = kind === 'order' ? '▤' : kind === 'message' ? '✉' : '▣';
  const title =
    kind === 'order'
      ? 'নমুনা অর্ডার #' + row.id
      : kind === 'message'
        ? 'কাস্টমারের কথোপকথন'
        : 'SKU #' + row.id + ' — ' + (row.stock === 0 ? 'স্টক শেষ' : 'কম স্টক');
  const detail =
    kind === 'order'
      ? statusLabel[row.status] + (row.ai ? ' · AI chat order' : ' · Website order')
      : kind === 'message'
        ? 'Website Inbox · Chat ' + row.thread.slice(0, 6) + ' · Inbox-এ ' + fmt.format(row.count) + 'টি অপঠিত বার্তা'
        : 'বর্তমান স্টক: ' + fmt.format(row.stock) + ' ইউনিট';
  const buttonText =
    kind === 'order' ? 'অর্ডার খুলুন' : kind === 'message' ? 'Inbox খুলুন' : 'পণ্য দেখুন';
  const time = row.date
    ? '<time datetime="' + esc(row.date) + '">' + esc(date(row.date)) + '</time>'
    : '<small>বর্তমান অবস্থা</small>';
  const btn = (action, label, cls = '') =>
    '<button type="button" class="notice-action ' +
    cls +
    '" data-notice-' +
    action +
    '="' +
    esc(row.key) +
    '">' +
    label +
    '</button>';
  return (
    '<article class="notice-item' +
    (!receipt ? ' notice-unread' : '') +
    '" data-notice-row="' +
    esc(row.key) +
    '"><span class="notice-icon notice-' +
    kind +
    '" aria-hidden="true">' +
    icon +
    '</span><div class="notice-body"><div class="notice-headline"><h3>' +
    esc(title) +
    '</h3>' +
    (!receipt ? '<span class="notice-dot" aria-label="অপঠিত"></span>' : '') +
    '</div><p>' +
    esc(detail) +
    '</p>' +
    time +
    '<div class="notice-actions">' +
    (receipt === 'dismissed'
      ? btn('restore', 'ফিরিয়ে আনুন')
      : btn('open', buttonText, 'notice-open') +
        (receipt ? '' : btn('read', 'পড়া হয়েছে')) +
        btn('dismiss', 'সরান')) +
    '</div></div></article>'
  );
}
function content() {
  if (!ownerAllowed)
    return '<section class="panel"><h2>Notification Center</h2><p class="muted">শুধু দোকানের মালিকের জন্য।</p></section>';
  if (!context)
    return '<section class="panel"><h2>Notification Center</h2><p class="muted">সংযুক্ত E-commerce Market-এর নোটিফিকেশন এখানে দেখা যাবে।</p><button class="primary" data-market-open>Connect Market</button></section>';
  if (error)
    return '<section class="panel"><h2>Notification Center</h2><p class="warning" role="status">নোটিফিকেশন আনা যায়নি। সংযোগ যাচাই করে আবার চেষ্টা করুন।</p><button data-notice-refresh>আবার চেষ্টা করুন</button></section>';
  if (!asOf)
    return '<section class="panel" role="status"><h2>Notification Center</h2><p class="muted">Market-এর নোটিফিকেশন লোড হচ্ছে…</p></section>';
  const stockCount=feed.filter(r=>r.kind==='stock').length;
  const filtered = feed.filter((r) =>
      status === 'all'
        ? receiptFor(r) !== 'dismissed'
        : status === 'unread'
          ? isUnread(r)
          : receiptFor(r) === status
    ),
    shown = filtered.filter((r) => type === 'all' ? r.kind !== 'stock' : r.kind === type);
  const tabs = Object.entries(types)
    .map(
      ([k, label]) =>
        '<button type="button" data-notice-type="' +
        k +
        '" aria-pressed="' +
        (type === k) +
        '">' +
        label +
        ' <b>' +
        fmt.format(filtered.filter((r) => k === 'all' ? r.kind !== 'stock' : r.kind === k).length) +
        '</b></button>'
    )
    .join('');
  const filters = Object.entries(statuses)
    .map(
      ([k, label]) =>
        '<button type="button" data-notice-status="' +
        k +
        '" aria-pressed="' +
        (status === k) +
        '">' +
        label +
        '</button>'
    )
    .join('');
  const empty = feed.length
    ? 'এই ফিল্টারে কোনো নোটিফিকেশন নেই।'
    : 'এখন কোনো সাম্প্রতিক অর্ডার, বার্তা বা কম স্টক নেই।';
  const visible = shown.slice(0, limit);
  return (
    '<section class="panel notice-overview"><div class="notice-toolbar"><div><h2>Notification Center</h2><p>' +
    fmt.format(unread()) +
    'টি অপঠিত · সংযুক্ত Market</p></div><button data-notice-refresh aria-label="নোটিফিকেশন রিফ্রেশ">↻ রিফ্রেশ</button></div><small>শেষ আপডেট: ' +
    esc(date(asOf)) +
    ' · প্রতি কথোপকথনে একটি notification; গত ৭ দিনের অর্ডার (পুরোনো অপেক্ষমাণ অর্ডারসহ)।</small><p class="notice-stock-summary">কম স্টক: ' + fmt.format(stockCount) + 'টি পণ্য (bell count-এর বাইরে)</p><small>' +
    (storageOk
      ? 'Inbox-এ পড়া বার্তা পরের রিফ্রেশে এখানে পঠিত হবে। অন্য নোটিফিকেশন পড়া/সরানো শুধু এই ব্রাউজারে সেভ হয়।'
      : 'ব্রাউজারে পড়া/সরানো অবস্থা স্থায়ীভাবে সেভ করা যাচ্ছে না।') +
    '</small><div class="notice-tabs" aria-label="নোটিফিকেশনের ধরন">' +
    tabs +
    '</div><div class="notice-filters" aria-label="নোটিফিকেশন ফিল্টার">' +
    filters +
    '</div>' +
    (unread()
      ? '<button class="notice-all-read" data-notice-read-all>সব পড়া হয়েছে</button>'
      : '') +
    '</section><section class="panel notice-list" aria-label="নোটিফিকেশন তালিকা">' +
    (visible.length
      ? visible.map(rowHtml).join('')
      : '<div class="notice-empty"><span aria-hidden="true">✓</span><p>' + empty + '</p></div>') +
    (shown.length > visible.length
      ? '<button data-notice-more class="notice-more">আরও দেখুন (' +
        fmt.format(shown.length - visible.length) +
        ')</button>'
      : '') +
    '</section>'
  );
}
function view() {
  sync();
  return '<div class="stack" id="notification-center">' + content() + '</div>';
}
function paint() {
  paintBadge();
  const el = byId('notification-center');
  if (el) {
    const html = content();
    if (el.innerHTML !== html) el.innerHTML = html;
  }
}
async function refresh(force = false) {
  if (!sync()) {
    paint();
    return false;
  }
  if (document.hidden || loading || (!force && Date.now() - lastAttempt < 60000)) return false;
  const generation = epoch,
    key = context;
  loading = true;
  lastAttempt = Date.now();
  try {
    const [result, conversations] = await Promise.all([rpc('market_notification_feed'),rpc('market_chat_list')]);
    if (!sync() || epoch !== generation || context !== key) return false;
    const next = parseFeed(result, conversations);
    let scoped = null;
    try {
      scoped = await receiptScope(result.scope, key);
    } catch {
      storageOk = false;
    }
    if (!sync() || epoch !== generation || context !== key) return false;
    if (storageKey !== scoped) {
      storageKey = scoped;
      receipts = new Map();
    }
    if (!scoped) storageOk = false;
    readReceipts();
    feed = next;
    asOf = result.as_of;
    error = false;
    return true;
  } catch {
    if (epoch === generation) {
      feed = [];
      asOf = null;
      error = true;
    }
    return false;
  } finally {
    if (epoch === generation) {
      loading = false;
      paint();
    }
  }
}
function mark(key, value) {
  if (!feed.some((r) => r.key === key)) return;
  readReceipts();
  receipts.delete(key);
  if (value) receipts.set(key, value);
  persist();
}
function click(d) {
  if (!sync()) return false;
  if (d.noticeRefresh !== undefined) {
    void refresh(true);
    return true;
  }
  if (d.noticeType && Object.hasOwn(types, d.noticeType)) {
    type = d.noticeType;
    limit = 20;
    paint();
    return true;
  }
  if (d.noticeStatus && Object.hasOwn(statuses, d.noticeStatus)) {
    status = d.noticeStatus;
    limit = 20;
    paint();
    return true;
  }
  if (d.noticeMore !== undefined) {
    limit += 20;
    paint();
    return true;
  }
  if (d.noticeReadAll !== undefined) {
    readReceipts();
    for (const r of feed) if (isUnread(r)) receipts.set(r.key, 'read');
    persist();
    paint();
    return true;
  }
  if (d.noticeRead || d.noticeDismiss || d.noticeRestore) {
    mark(
      d.noticeRead || d.noticeDismiss || d.noticeRestore,
      d.noticeRead ? 'read' : d.noticeDismiss ? 'dismissed' : null
    );
    paint();
    return true;
  }
  if (d.noticeOpen) {
    const r = feed.find((x) => x.key === d.noticeOpen);
    if (!r) return true;
    mark(r.key, 'read');
    paint();
    return {
      page: r.kind === 'order' ? 'orders' : r.kind === 'message' ? 'inbox' : 'products',
      thread: r.thread ?? null,
      order: r.kind === 'order' ? r.id : null,
      product: r.kind === 'stock' ? r.id : null
    };
  }
  return false;
}
export const NotificationCenter = { reset, setOwner, view, refresh, click };
