import { rpc } from '../../../market-control/modules/api.js';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const date = (v) =>
  new Date(v).toLocaleString('bn-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka'
  });
const perms = (a, b) =>
  [a ? 'পণ্য ও স্টক' : null, b ? 'অর্ডারের অবস্থা' : null].filter(Boolean).join(' · ') ||
  'কোনোটিই নয়';
const check = (name, label, checked = false) =>
  '<label style="display:flex;align-items:center;gap:.6rem"><input style="width:auto" type="checkbox" name="' +
  name +
  '" ' +
  (checked ? 'checked' : '') +
  '>' +
  label +
  '</label>';
const form = (m = null) =>
  '<form data-staff-form class="form" ' +
  (m ? 'data-user="' + esc(m.user_id) + '" data-revision="' + esc(m.revision) + '"' : '') +
  '><label>যাচাইকৃত কর্মীর Market ইমেইল<input name="email" type="email" maxlength="254" required autocomplete="off" value="' +
  esc(m?.email ?? '') +
  '"></label>' +
  check('inventory', 'পণ্য ও স্টক (শুধু দেখা)', m?.inventory_read) +
  check('orders', 'অর্ডারের অবস্থা ও পরিমাণ (শুধু দেখা)', m?.orders_read) +
  '<div class="actions"><button class="primary" type="submit">' +
  (m ? (m.active ? 'অনুমতি আপডেট' : 'পুনরায় অনুমতি দিন') : 'অ্যাক্সেস দিন') +
  '</button>' +
  (m?.active
    ? '<button type="button" class="danger" data-staff-revoke="' +
      esc(m.user_id) +
      '" data-revision="' +
      esc(m.revision) +
      '">অ্যাক্সেস বন্ধ করুন</button>'
    : '') +
  '</div></form>';
export function staffSettings(connected) {
  return (
    '<section class="panel" id="staff-management"><h2>কর্মী ও Activity Log</h2><p class="muted">শুধু SalesSathi Market-এর বিদ্যমান যাচাইকৃত অ্যাকাউন্টের জন্য। পণ্য/স্টক এবং অর্ডারের সংক্ষিপ্ত তথ্যের পৃথক read-only অনুমতি। কোনো দাম, অর্ডার, Inbox বা Customer-এর ব্যক্তিগত তথ্য পরিবর্তন বা ব্যবহারের অনুমতি নয়।</p><p><a class="link" href="./staff-portal.html" target="_blank" rel="noopener noreferrer">Staff Portal খুলুন ↗</a></p>' +
    (!connected
      ? '<p class="muted">কর্মী পরিচালনার জন্য মূল E-commerce Market সংযোগ প্রয়োজন।</p>'
      : '<button type="button" data-staff-load>কর্মী ও লগ দেখুন</button><p data-staff-status role="status" aria-live="polite"></p><div data-staff-body></div>') +
    '</section>'
  );
}
const kinds = {
  grant: 'অ্যাক্সেস দেওয়া',
  update: 'অনুমতি পরিবর্তন',
  revoke: 'অ্যাক্সেস বন্ধ',
  portal_read: 'Staff Portal দেখা'
};
function contents(snapshot) {
  const members = Array.isArray(snapshot.members) ? snapshot.members : [],
    staff = Array.isArray(snapshot.staff_events) ? snapshot.staff_events : [],
    actions = Array.isArray(snapshot.commerce_actions) ? snapshot.commerce_actions : [];
  return (
    '<h3>নতুন কর্মী</h3><p class="muted">কর্মীকে আগে Market-এ অ্যাকাউন্ট খুলে ইমেইল যাচাই করতে হবে। এখানে কোনো আমন্ত্রণ পাঠানো হয় না।</p>' +
    form() +
    '<h3>কর্মীর তালিকা (' +
    members.filter((m) => m.active).length +
    ' সক্রিয়)</h3>' +
    (members.length
      ? members
          .map(
            (m) =>
              '<details class="channel-details"><summary style="overflow-wrap:anywhere">' +
              esc(m.email) +
              ' · ' +
              (m.active ? (m.account_eligible ? 'সক্রিয়' : 'অ্যাকাউন্ট যাচাই প্রয়োজন') : 'বন্ধ') +
              '</summary><p>' +
              esc(perms(m.inventory_read, m.orders_read)) +
              ' · ' +
              esc(date(m.changed_at)) +
              '</p>' +
              form(m) +
              '</details>'
          )
          .join('')
      : '<p class="muted">কোনো কর্মী নেই।</p>') +
    '<details class="channel-details"><summary>Staff Activity Log (শেষ ১০০)</summary><small>সফল portal read একই অনুমতিতে ঘণ্টায় সর্বোচ্চ একবার নথিভুক্ত হয়।</small>' +
    (staff.length
      ? staff
          .map(
            (a) =>
              '<div class="row" style="overflow-wrap:anywhere"><div><strong>' +
              esc(kinds[a.kind] || a.kind) +
              '</strong><p>' +
              esc(a.actor) +
              ' → ' +
              esc(a.target) +
              '</p><small>' +
              esc(perms(a.inventory_read, a.orders_read)) +
              ' · ' +
              esc(date(a.created_at)) +
              '</small></div></div>'
          )
          .join('')
      : '<p class="muted">এখনও activity নেই।</p>') +
    '</details>' +
    '<details class="channel-details"><summary>Market action log (শেষ ১০০)</summary><small>বিদ্যমান Market action-এর সময় ও ধরন। Customer-এর নাম বা যোগাযোগের তথ্য দেখানো হয় না।</small>' +
    (actions.length
      ? actions
          .map(
            (a) =>
              '<div class="row"><div><strong>' +
              esc(a.kind) +
              '</strong><p style="overflow-wrap:anywhere">' +
              esc(a.actor) +
              ' · ' +
              esc(date(a.created_at)) +
              '</p></div></div>'
          )
          .join('')
      : '<p class="muted">এখনও action নেই।</p>') +
    '</details>'
  );
}
let invalidateMounted = null;
for (const target of [document, window])
  target.addEventListener('market-store-change', () => invalidateMounted?.());
export function bindStaffSettings() {
  invalidateMounted = null;
  const el = document.getElementById('staff-management');
  if (!el) return;
  const body = el.querySelector('[data-staff-body]'),
    status = el.querySelector('[data-staff-status]');
  if (!body || !status) return;
  let busy = false,
    invalidated = false;
  function invalidate() {
    invalidated = true;
    body.replaceChildren();
    status.textContent = 'Market সংযোগ বদলেছে। Settings আবার খুলুন।';
  }
  // Main renderer replaces this element on logout/shop switch; asynchronous
  // responses must never reconstruct a detached section.
  const isCurrent = () => el.isConnected && !invalidated;
  async function load() {
    const result = await rpc('controller_staff_owner_list');
    if (isCurrent()) body.innerHTML = contents(result);
  }
  async function run(job) {
    if (busy || !isCurrent()) return;
    busy = true;
    el.setAttribute('aria-busy', 'true');
    status.textContent = 'অপেক্ষা করুন…';
    try {
      await job();
      if (isCurrent()) status.textContent = 'সর্বশেষ তথ্য দেখাচ্ছে।';
    } catch (e) {
      if (isCurrent()) {
        status.textContent = e.message || 'কাজটি করা যায়নি।';
        body.replaceChildren();
      }
    } finally {
      busy = false;
      if (isCurrent()) el.removeAttribute('aria-busy');
    }
  }
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-staff-load')) {
      ev.stopPropagation();
      void run(load);
      return;
    }
    if (b.dataset.staffRevoke) {
      ev.stopPropagation();
      if (
        !confirm(
          'কর্মীর Market staff access বন্ধ করবেন? আগের অনুমতি দিয়ে আর নতুন তথ্য নেওয়া যাবে না।'
        )
      )
        return;
      void run(async () => {
        await rpc('controller_staff_revoke', {
          p_user: b.dataset.staffRevoke,
          p_revision: Number(b.dataset.revision)
        });
        await load();
      });
    }
  });
  el.addEventListener('submit', (ev) => {
    const f = ev.target.closest('form[data-staff-form]');
    if (!f) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (busy) return;
    const d = new FormData(f),
      email = String(d.get('email')).trim().toLowerCase(),
      inventory = d.has('inventory'),
      orders = d.has('orders');
    if (!inventory && !orders) {
      status.textContent = 'অন্তত একটি অনুমতি নির্বাচন করুন।';
      return;
    }
    if (!confirm(email + ' অ্যাকাউন্টকে এই read-only অনুমতি দেবেন?\n' + perms(inventory, orders)))
      return;
    void run(async () => {
      await rpc('controller_staff_save', {
        p_email: email,
        p_inventory: inventory,
        p_orders: orders,
        p_revision: f.dataset.revision ? Number(f.dataset.revision) : null,
        p_user: f.dataset.user || null
      });
      await load();
    });
  });
  // Multi-store controller dispatches an event on selection changes. Once
  // invalidated this mounted panel cannot reuse another store's session.
  invalidateMounted = invalidate;
}
