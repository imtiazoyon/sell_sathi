import { BASE, KEY } from '../../../market-control/modules/config.js';
// Independent memory-only login: never read/copy Controller or customer tokens.
const $ = (id) => document.getElementById(id),
  login = $('staff-login'),
  data = $('staff-portal-data'),
  status = $('staff-portal-status');
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
let token = null,
  busy = false,
  generation = 0,
  snapshot = null,
  limit = 30,
  query = '';
const nf = new Intl.NumberFormat('bn-BD');
async function request(path, payload, access = null) {
  const r = await fetch(BASE + path, {
    method: 'POST',
    headers: {
      apikey: KEY,
      'Content-Type': 'application/json',
      ...(access ? { Authorization: 'Bearer ' + access } : {})
    },
    body: JSON.stringify(payload),
    cache: 'no-store'
  });
  if (!r.ok) {
    const e = new Error('Access denied');
    e.status = r.status;
    throw e;
  }
  return r.status === 204 ? null : r.json();
}
function setBusy(value) {
  busy = value;
  document.body.setAttribute('aria-busy', String(value));
  for (const btn of document.querySelectorAll('button')) btn.disabled = value;
}
function clear() {
  generation++;
  token = null;
  snapshot = null;
  data.replaceChildren();
  login.hidden = false;
  $('staff-session').hidden = true;
  query = '';
  limit = 30;
}
function renderProducts() {
  const target = $('staff-products');
  if (!target || !snapshot?.inventory_read) return;
  const needle = query.trim().toLowerCase(),
    rows = snapshot.products.filter((p) =>
      [p.id, p.title, p.category].some((x) => String(x).toLowerCase().includes(needle))
    );
  target.innerHTML =
    rows
      .slice(0, limit)
      .map(
        (p) =>
          '<article class="row"><strong>#' +
          esc(p.id) +
          ' · ' +
          esc(p.title) +
          '</strong><p>' +
          esc(p.category) +
          ' · স্টক ' +
          nf.format(p.stock) +
          ' · ' +
          (p.active ? 'দৃশ্যমান' : 'লুকানো') +
          '</p></article>'
      )
      .join('') +
    (rows.length > limit ? '<button id="staff-more">আরও দেখুন</button>' : '') +
    (!rows.length ? '<p>কোনো পণ্য নেই।</p>' : '');
}
function render() {
  if (!snapshot) return;
  data.innerHTML =
    (snapshot.inventory_read
      ? '<section class="panel"><h2>পণ্য ও স্টক (' +
        snapshot.products.length +
        ')</h2><label>পণ্য খুঁজুন<input id="staff-query" autocomplete="off" value="' +
        esc(query) +
        '"></label><div id="staff-products"></div></section>'
      : '') +
    (snapshot.orders_read
      ? '<section class="panel"><h2>অর্ডারের অবস্থা (সর্বশেষ ১০০)</h2><p class="muted">Customer-এর যোগাযোগ, নাম, ঠিকানা, লাভ বা পেমেন্ট তথ্য নেই।</p>' +
        (snapshot.orders.length
          ? snapshot.orders
              .map(
                (o) =>
                  '<article class="row"><strong>#' +
                  esc(o.id) +
                  ' · ' +
                  esc(o.status) +
                  '</strong><p>' +
                  esc(o.fulfillment_status) +
                  ' · মোট ' +
                  nf.format(o.item_quantity) +
                  'টি পণ্য</p><small>' +
                  esc(new Date(o.created_at).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka' })) +
                  '</small></article>'
              )
              .join('')
          : '<p>কোনো অর্ডার নেই।</p>') +
        '</section>'
      : '');
  renderProducts();
}
async function refresh() {
  const t = token,
    g = generation;
  if (!t) return;
  // Clear possibly revoked data before every authoritative read.
  snapshot = null;
  data.replaceChildren();
  status.textContent = 'অনুমতি যাচাই হচ্ছে…';
  try {
    const result = await request('/rest/v1/rpc/controller_staff_portal', {}, t);
    if (g !== generation || t !== token) return;
    if (
      !result ||
      (!result.inventory_read && !result.orders_read) ||
      !Array.isArray(result.products) ||
      !Array.isArray(result.orders)
    )
      throw Error('Access denied');
    snapshot = result;
    login.hidden = true;
    $('staff-session').hidden = false;
    status.textContent = 'অনুমোদিত তথ্য · Sample Market';
    render();
  } catch (e) {
    if (g === generation && t === token) {
      clear();
      status.textContent = 'অ্যাক্সেস নেই, মেয়াদ শেষ হয়েছে, অথবা সংযোগে সমস্যা। আবার লগইন করুন।';
    }
  }
}
login.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (busy) return;
  setBusy(true);
  status.textContent = 'লগইন হচ্ছে…';
  const d = new FormData(login);
  try {
    const res = await request('/auth/v1/token?grant_type=password', {
      email: String(d.get('email')).trim(),
      password: String(d.get('password'))
    });
    login.reset();
    if (!res?.access_token) throw Error('Access denied');
    token = res.access_token;
    generation++;
    await refresh();
  } catch {
    clear();
    status.textContent = 'লগইন করা যায়নি। Market ইমেইল ও পাসওয়ার্ড যাচাই করুন।';
  } finally {
    setBusy(false);
  }
});
$('staff-refresh').addEventListener('click', async () => {
  if (busy) return;
  setBusy(true);
  try {
    await refresh();
  } finally {
    setBusy(false);
  }
});
$('staff-logout').addEventListener('click', async () => {
  const old = token;
  clear();
  status.textContent = 'লগআউট হয়েছে।';
  if (old) await request('/auth/v1/logout?scope=local', {}, old).catch(() => null);
});
data.addEventListener('input', (ev) => {
  if (ev.target.id === 'staff-query') {
    query = ev.target.value;
    limit = 30;
    renderProducts();
  }
});
data.addEventListener('click', (ev) => {
  if (ev.target.id === 'staff-more') {
    limit += 30;
    renderProducts();
  }
});
const foregroundCheck = async () => {
  if (token && !busy && !document.hidden) {
    setBusy(true);
    try {
      await refresh();
    } finally {
      setBusy(false);
    }
  }
};
setInterval(foregroundCheck, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    snapshot = null;
    data.replaceChildren();
  } else void foregroundCheck();
});
window.addEventListener('pagehide', () => clear());
