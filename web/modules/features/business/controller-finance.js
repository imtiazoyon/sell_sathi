// Private owner-only Finance view. No local storage, customer/LLM data, or inference.
import { rpc } from '../../../market-control/modules/api.js';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const fmt = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 });
const money = (n) => '৳' + fmt.format(Number(n));
const categories = {
  rent: 'ভাড়া',
  shipping: 'ডেলিভারি',
  marketing: 'মার্কেটিং',
  salary: 'বেতন',
  utilities: 'বিদ্যুৎ ও সেবা',
  other: 'অন্যান্য'
};
let report = null,
  days = 30,
  selected = null,
  pending = null,
  generation = 0;
export function resetFinance() {
  generation++;
  report = null;
  days = 30;
  selected = null;
  pending = null;
}
const valid = (v) =>
  v &&
  v.days === days &&
  Array.isArray(v.products) &&
  Array.isArray(v.expense_rows) &&
  /^\d{4}-\d{2}-\d{2}$/.test(v.to);
export async function loadFinance(connected) {
  const seq = ++generation;
  report = null;
  if (!connected) return;
  try {
    const next = await rpc('controller_finance_report', { p_days: days });
    if (seq === generation && valid(next)) {
      report = next;
      if (!next.products.some((p) => p.id === selected)) selected = null;
    }
  } catch {
    /* Never leave another store's report visible after a failed load. */
  }
}
export function financeView(connected) {
  if (!connected)
    return '<section class="panel"><h2>লাভ-ক্ষতি ও খরচ</h2><p>এই অংশ দেখতে Market-এ Owner হিসেবে Connect করুন।</p><button data-market-open>Connect Market</button></section>';
  if (!report)
    return '<section class="panel"><h2>লাভ-ক্ষতি ও খরচ</h2><p class="muted">Finance ডেটা এখনও লোড হয়নি।</p><button data-finance-refresh>আবার চেষ্টা করুন</button></section>';
  const a = report,
    p = a.products.find((x) => x.id === selected);
  const stats = [
    ['নথিভুক্ত নিট পণ্য বিক্রি', money(a.net_sales)],
    ['ডেলিভারি চার্জ', money(a.delivery_fees)],
    ['জানা পণ্য ক্রয়মূল্য', money(a.known_cogs)],
    ['নথিভুক্ত ব্যবসার খরচ', money(a.expenses)],
    [
      'নমুনা লাভ / ক্ষতি (নথিভুক্ত হিসাব)',
      a.net_result === null ? 'অসম্পূর্ণ' : money(a.net_result)
    ],
    ['নথিভুক্ত paid orders', fmt.format(a.paid_orders)]
  ];
  const issues = [];
  if (a.missing_cost_lines)
    issues.push(fmt.format(a.missing_cost_units) + 'টি ইউনিটের অর্ডারকালীন ক্রয়মূল্য অজানা।');
  if (a.undated_paid)
    issues.push(fmt.format(a.undated_paid) + 'টি পুরোনো paid order-এর পেমেন্টের তারিখ অজানা।');
  if (a.return_orders)
    issues.push(
      fmt.format(a.return_orders) + 'টি return/refund order-এর চূড়ান্ত খরচ সমন্বয় বাকি।'
    );
  const costed = a.products.filter((x) => x.unit_cost !== null).length;
  const costForm = p
    ? '<form class="form vertical" data-form="finance-cost" data-product="' +
      p.id +
      '" data-revision="' +
      p.revision +
      '"><label>এক ইউনিটের ক্রয়মূল্য (৳)<input name="cost" type="number" min="0" max="100000000" step=".01" required value="' +
      esc(p.unit_cost ?? '') +
      '"></label><p class="muted">বিক্রয় মূল্য ' +
      money(p.selling_price) +
      ' · ' +
      (p.unit_cost === null ? 'ক্রয়মূল্য এখনও অজানা' : 'বর্তমানে ' + money(p.unit_cost)) +
      '</p><div class="actions"><button type="submit" class="primary" value="save">ক্রয়মূল্য সেভ</button>' +
      (p.unit_cost !== null
        ? '<button type="submit" value="clear" formnovalidate>ক্রয়মূল্য অজানা করুন</button>'
        : '') +
      '</div></form>'
    : '<p class="muted">একটি পণ্য নির্বাচন করুন।</p>';
  const products = a.products
    .map(
      (x) =>
        '<option value="' +
        x.id +
        '"' +
        (p?.id === x.id ? ' selected' : '') +
        '>#' +
        x.id +
        ' · ' +
        esc(x.title) +
        ' · ' +
        (x.unit_cost === null ? 'অজানা' : money(x.unit_cost)) +
        '</option>'
    )
    .join('');
  const expenses =
    a.expense_rows
      .map(
        (x) =>
          '<div class="finance-expense-row"><div><strong>' +
          esc(x.description) +
          '</strong><small>' +
          esc(x.expense_date) +
          ' · ' +
          esc(categories[x.category] ?? x.category) +
          (x.voided ? ' · বাতিল' : '') +
          '</small></div><div><strong>' +
          money(x.amount) +
          '</strong>' +
          (!x.voided
            ? '<button type="button" data-finance-void="' +
              esc(x.id) +
              '" class="danger">বাতিল</button>'
            : '') +
          '</div></div>'
      )
      .join('') || '<p class="muted">এই সময়ে কোনো খরচ নথিভুক্ত নেই।</p>';
  return (
    '<div class="stack finance-view"><button type="button" data-go="settings">← সেটিংস</button><section class="panel stack"><h2>লাভ-ক্ষতি ও খরচ</h2><p class="muted">নমুনা Market-এর হিসাব • ' +
    esc(a.from) +
    ' থেকে ' +
    esc(a.to) +
    ' (ঢাকা সময়)। বাস্তব টাকা বা ডেলিভারি নয়।</p><div class="actions">' +
    [7, 30, 90]
      .map(
        (n) =>
          '<button type="button" data-finance-days="' +
          n +
          '" aria-pressed="' +
          (days === n) +
          '" class="' +
          (days === n ? 'primary' : '') +
          '">' +
          fmt.format(n) +
          ' দিন</button>'
      )
      .join('') +
    '<button type="button" data-finance-refresh>রিফ্রেশ</button></div><div class="finance-grid">' +
    stats
      .map(
        ([label, value], i) =>
          '<div class="finance-card"><small>' +
          esc(label) +
          '</small><strong' +
          (i === 4 ? ' data-finance-result' : '') +
          '>' +
          esc(value) +
          '</strong></div>'
      )
      .join('') +
    '</div>' +
    (issues.length
      ? '<div class="warning"><strong>পূর্ণ লাভ-ক্ষতি এখনও জানা যায়নি।</strong><ul>' +
        issues.map((s) => '<li>' + esc(s) + '</li>').join('') +
        '</ul></div>'
      : '') +
    '<p class="muted">হিসাব = এখনও paid থাকা অর্ডারের নিট পণ্য বিক্রি + ডেলিভারি চার্জ − অর্ডারের সময়ের ক্রয়মূল্য − নথিভুক্ত খরচ। সব বাস্তব খরচ নথিভুক্ত না করলে এই ফল প্রকৃত লাভ নয়। অজানা ক্রয়মূল্য ধরে নেওয়া হয় না। এটি পূর্ণাঙ্গ হিসাবরক্ষণ বা cash-flow নয়।</p><p class="muted">নথিভুক্ত refund ' +
    money(a.refunds_recorded) +
    ' · অপেক্ষমাণ refund ' +
    money(a.pending_refunds) +
    ' (সব সময়ের)।</p></section><section class="panel stack"><h2>পণ্যের ক্রয়মূল্য</h2><p class="muted">' +
    fmt.format(costed) +
    ' / ' +
    fmt.format(a.products.length) +
    ' পণ্যের ক্রয়মূল্য জানা। নতুন খরচ শুধু পরবর্তী অর্ডারে সংরক্ষণ হবে; পুরোনো অর্ডারে অনুমান করে বসানো হবে না। শূন্য মূল্য হলে স্পষ্টভাবে 0 লিখুন।</p><label>পণ্য নির্বাচন<select id="finance-product" class="finance-select"><option value="">পণ্য বেছে নিন</option>' +
    products +
    '</select></label>' +
    costForm +
    '</section><section class="panel stack"><h2>ব্যবসার খরচ যোগ করুন</h2><p class="muted">ভাড়া, বিজ্ঞাপন, বেতন, ডেলিভারি ইত্যাদি নথিভুক্ত করুন। পণ্যের ক্রয়মূল্য আবার এখানে যোগ করবেন না।</p><form class="form vertical" data-form="finance-expense"><label>তারিখ<input name="date" type="date" required value="' +
    esc(a.to) +
    '" min="' +
    esc(a.from) +
    '" max="' +
    esc(a.to) +
    '"></label><label>খরচের ধরন<select name="category" required>' +
    Object.entries(categories)
      .map(([id, label]) => '<option value="' + id + '">' + label + '</option>')
      .join('') +
    '</select></label><label>বিবরণ<input name="description" required maxlength="160" placeholder="যেমন: নমুনা প্যাকেজিং খরচ"></label><label>টাকা (৳)<input name="amount" type="number" min=".01" max="100000000" step=".01" required></label><button class="primary" type="submit">খরচ নথিভুক্ত করুন</button></form><h3>নথিভুক্ত খরচ (' +
    fmt.format(a.expense_count) +
    ')</h3>' +
    (a.expense_count > 100
      ? '<p class="muted">সর্বশেষ ১০০টি রেকর্ড দেখানো হয়েছে; মোট হিসাব সব রেকর্ড থেকে।</p>'
      : '') +
    '<div class="finance-expense-list">' +
    expenses +
    '</div><p class="muted">ভুল খরচ বাতিল করুন এবং সঠিক খরচ নতুন করে যোগ করুন। বাতিল রেকর্ড ইতিহাসে থাকবে।</p></section></div>'
  );
}
export function changeFinance(input) {
  if (input.id !== 'finance-product' || !report) return false;
  const id = Number(input.value);
  selected = report.products.some((p) => p.id === id) ? id : null;
  return true;
}
export async function financeClick(d, connected) {
  if (!connected()) throw Error('Market Owner connection required.');
  const seq = generation;
  if (d.financeDays !== undefined) {
    const n = Number(d.financeDays);
    if (![7, 30, 90].includes(n)) throw Error('Invalid period');
    days = n;
  } else if (d.financeVoid !== undefined) {
    const item = report?.expense_rows.find((e) => e.id === d.financeVoid && !e.voided);
    if (!item) throw Error('খরচটি আর পাওয়া যাচ্ছে না।');
    if (!confirm('এই খরচ হিসাব থেকে বাতিল করবেন? রেকর্ড ইতিহাসে থাকবে।')) return;
    await rpc('controller_expense_void', { p_id: item.id });
  } else if (d.financeRefresh === undefined) return;
  if (seq === generation) await loadFinance(connected());
}
export async function financeSubmit(form, data, submitter, connected) {
  if (!connected() || !report) throw Error('Market Owner connection required.');
  const seq = generation;
  if (form.dataset.form === 'finance-cost') {
    const p = report.products.find(
      (x) => String(x.id) === form.dataset.product && String(x.revision) === form.dataset.revision
    );
    const raw = String(data.get('cost') ?? '').trim(),
      clear = submitter?.value === 'clear';
    if (!p || (!clear && (!raw || !/^(?:\d+)(?:\.\d{1,2})?$/.test(raw) || Number(raw) > 100000000)))
      throw Error('সঠিক ক্রয়মূল্য নির্বাচন করুন।');
    if (
      clear &&
      !confirm('ভবিষ্যতের অর্ডারের জন্য ক্রয়মূল্য অজানা করবেন? পুরোনো অর্ডারের হিসাব বদলাবে না।')
    )
      return;
    await rpc('controller_cost_save', {
      p_product: p.id,
      p_revision: p.revision,
      p_cost: clear ? null : Number(raw)
    });
  } else if (form.dataset.form === 'finance-expense') {
    const raw = String(data.get('amount') ?? '').trim(),
      desc = String(data.get('description') ?? '').trim(),
      category = String(data.get('category') ?? ''),
      date = String(data.get('date') ?? '');
    if (
      !raw ||
      !/^(?:\d+)(?:\.\d{1,2})?$/.test(raw) ||
      Number(raw) <= 0 ||
      Number(raw) > 100000000 ||
      !desc ||
      desc.length > 160 ||
      !Object.hasOwn(categories, category) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date > report.to ||
      date < report.from
    )
      throw Error('খরচের তথ্য সঠিক নয়।');
    const args = { p_date: date, p_category: category, p_description: desc, p_amount: Number(raw) },
      finger = JSON.stringify(args);
    if (pending?.finger !== finger) pending = { finger, key: crypto.randomUUID() };
    await rpc('controller_expense_add', { ...args, p_key: pending.key });
    if (seq === generation) pending = null;
  } else throw Error('Invalid Finance request');
  if (seq === generation) await loadFinance(connected());
}
// The store selector is authoritative; a store change invalidates old views
// and idempotency keys even if the old request returns after switching.
if (typeof window !== 'undefined') window.addEventListener('market-store-change', resetFinance);
