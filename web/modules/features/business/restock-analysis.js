// Read-only analysis of the complete, already authorized Market snapshot.
// Calendar dates are Asia/Dhaka; no customer identity or purchase mutation is used.
const PERIODS = [7, 30, 90];
const fmt = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 1 });
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});
const day = 86400000;
function dateKey(input) {
  const d = new Date(input);
  if (input === null || input === undefined || input === '' || !Number.isFinite(d.getTime()))
    return null;
  const p = Object.fromEntries(dateFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return p.year + '-' + p.month + '-' + p.day;
}
const offset = (key, n) =>
  new Date(Date.parse(key + 'T00:00:00Z') + n * day).toISOString().slice(0, 10);
const validId = (id) => Number.isSafeInteger(id) && id > 0;
function classify(row, days) {
  // This is a stock review flag, not a forecast or automated buying suggestion.
  // Sale counts cover calendar dates, not verified days in stock.
  const demand = row.units + row.today;
  const observed = row.saleDays >= 3 && row.undated === 0;
  const pace = observed ? row.units / days : null;
  const scenario = pace > 0 ? 7 * pace : null;
  if (row.stock === null) return { code: 'unknown', label: 'স্টক তথ্য অজানা', rank: 2, pace: null };
  if ((row.stock <= 5 && demand > 0) || (scenario !== null && row.stock < scenario))
    return { code: 'review', label: 'কেনার আগে স্টক পর্যালোচনা', rank: 0, pace };
  if (row.stock <= 5) return { code: 'low', label: 'কম স্টক, চাহিদা যাচাই করুন', rank: 1, pace };
  if (!observed)
    return { code: 'unknown', label: 'পর্যাপ্ত বিক্রির ইতিহাস নেই', rank: 2, pace: null };
  return { code: 'monitor', label: 'বর্তমান স্টক পর্যবেক্ষণ', rank: 3, pace };
}
export function buildRestock(snapshot = {}, days = 30, now = new Date()) {
  if (!PERIODS.includes(days)) days = 30;
  const today = dateKey(now);
  if (!today) throw Error('Invalid analysis date');
  const keys = Array.from({ length: days }, (_, i) => offset(today, i - days));
  const previousFrom = offset(today, -2 * days),
    from = keys[0],
    to = keys.at(-1);
  const nowMs = new Date(now).getTime();
  const products = Array.isArray(snapshot.products) ? snapshot.products : [],
    orders = Array.isArray(snapshot.orders) ? snapshot.orders : [],
    audit = Array.isArray(snapshot.audit) ? snapshot.audit : [];
  const rows = new Map(
    products
      .filter((p) => p && p.active === true && !p.deleted_at && validId(p.id))
      .map((p) => [
        p.id,
        {
          id: p.id,
          title: String(p.title ?? 'Product'),
          category: String(p.category ?? ''),
          stock: Number.isSafeInteger(p.stock) && p.stock >= 0 ? p.stock : null,
          units: 0,
          previous: 0,
          today: 0,
          undated: 0,
          series: new Map(keys.map((k) => [k, 0]))
        }
      ])
  );
  // Audit contains only recent history. Use an exact legacy payment record if present;
  // never infer payment date using creation time, another order, or missing audit.
  const legacyDates = new Map();
  for (const entry of audit) {
    if (entry?.kind !== 'pay' || !validId(entry.result?.order_id) || !dateKey(entry.created_at))
      continue;
    const old = legacyDates.get(entry.result.order_id);
    if (old === undefined) legacyDates.set(entry.result.order_id, entry.created_at);
    else if (new Date(old).getTime() !== new Date(entry.created_at).getTime())
      legacyDates.set(entry.result.order_id, null);
  }
  const totalSeries = new Map(keys.map((k) => [k, 0]));
  let undatedOrders = 0,
    invalidItems = 0,
    todayUnits = 0,
    previousUnits = 0,
    recordedOrders = 0,
    excludedUnresolved = 0;
  for (const o of orders) {
    if (!o || o.paid !== true || o.status !== 'confirmed') continue;
    if (o.refund_status && o.refund_status !== 'none') {
      excludedUnresolved++;
      continue;
    }
    if (o.fulfillment_version === 1 && o.fulfillment_status !== 'delivered') {
      excludedUnresolved++;
      continue;
    }
    if (o.fulfillment_version !== 0 && o.fulfillment_version !== 1) continue;
    let payment;
    if (o.fulfillment_version === 1) {
      const payments = Array.isArray(o.fulfillment_events)
        ? o.fulfillment_events.filter((e) => e?.event === 'cod_recorded_preview')
        : [];
      // Multiple events mean the source date cannot be trusted for time-series.
      if (payments.length === 1) payment = payments[0].at;
    } else payment = legacyDates.get(o.id);
    const k = dateKey(payment);
    const known = k && new Date(payment).getTime() <= nowMs;
    if (!known) undatedOrders++;
    if (known && k >= from && k <= to) recordedOrders++;
    if (!Array.isArray(o.items)) {
      invalidItems++;
      continue;
    }
    for (const item of o.items) {
      if (
        !item ||
        !validId(item.product_id) ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      ) {
        invalidItems++;
        continue;
      }
      const row = rows.get(item.product_id);
      if (!row) continue; // Active current catalog scope only; deleted/hidden SKU quantities excluded.
      if (!known) {
        row.undated += item.quantity;
        continue;
      }
      if (k === today) {
        row.today += item.quantity;
        todayUnits += item.quantity;
      } else if (k >= from && k <= to) {
        row.units += item.quantity;
        row.series.set(k, row.series.get(k) + item.quantity);
        totalSeries.set(k, totalSeries.get(k) + item.quantity);
      } else if (k >= previousFrom && k < from) {
        row.previous += item.quantity;
        previousUnits += item.quantity;
      }
    }
  }
  const productsList = [...rows.values()]
    .map((row) => {
      const series = [...row.series].map(([date, units]) => ({ date, units }));
      const result = { ...row, series, saleDays: series.filter((d) => d.units > 0).length };
      return { ...result, ...classify(result, days) };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        b.units + b.today - (a.units + a.today) ||
        (a.stock ?? Infinity) - (b.stock ?? Infinity) ||
        a.id - b.id
    );
  const totalUnits = [...totalSeries.values()].reduce((a, b) => a + b, 0);
  return {
    days,
    from,
    to,
    today,
    previousFrom,
    previousTo: offset(from, -1),
    products: productsList,
    series: [...totalSeries].map(([date, units]) => ({ date, units })),
    totalUnits,
    previousUnits,
    todayUnits,
    recordedOrders,
    undatedOrders,
    invalidItems,
    excludedUnresolved
  };
}
let ui = { scope: null, days: 30, filter: 'all', query: '', selected: null, limit: 20 };
export function resetRestock() {
  ui = { scope: null, days: 30, filter: 'all', query: '', selected: null, limit: 20 };
}
const n = (v) => (v === null ? 'অজানা' : fmt.format(v));
const card = (label, v) =>
  '<div class="analytics-card"><small>' +
  esc(label) +
  '</small><strong>' +
  esc(v) +
  '</strong></div>';
const button = (data, value, label, selected = false) =>
  '<button type="button" data-' +
  data +
  '="' +
  esc(value) +
  '" aria-pressed="' +
  selected +
  '"' +
  (selected ? ' class="primary"' : '') +
  '>' +
  esc(label) +
  '</button>';
function chart(series, from, to) {
  const max = Math.max(1, ...series.map((d) => d.units));
  return (
    '<div class="analytics-chart" role="img" aria-label="তারিখ অনুযায়ী নথিভুক্ত বিক্রির পরিমাণ; দৈনিক হিসাব নিচে">' +
    series
      .map(
        (d) =>
          '<div class="analytics-bar" title="' +
          esc(d.date + ' · ' + n(d.units)) +
          '"><span style="height:' +
          Math.round((d.units / max) * 100) +
          '%"></span></div>'
      )
      .join('') +
    '</div><div class="analytics-axis"><small>' +
    esc(from) +
    '</small><small>' +
    esc(to) +
    '</small></div><details class="analytics-data"><summary>দৈনিক বিস্তারিত</summary><div class="analytics-scroll"><table><thead><tr><th>তারিখ (ঢাকা)</th><th>নথিভুক্ত ইউনিট</th></tr></thead><tbody>' +
    series
      .slice()
      .reverse()
      .map((d) => '<tr><td>' + esc(d.date) + '</td><td>' + n(d.units) + '</td></tr>')
      .join('') +
    '</tbody></table></div></details>'
  );
}
export function restockView(snapshot, scope) {
  if (!snapshot || !Array.isArray(snapshot.products) || !Array.isArray(snapshot.orders))
    return '<section class="panel"><h2>Restock বিশ্লেষণ</h2><p>Market-এর পূর্ণ ডেটা পাওয়া যায়নি। রিফ্রেশ করে চেষ্টা করুন।</p></section>';
  if (ui.scope !== scope) {
    resetRestock();
    ui.scope = scope;
  }
  const a = buildRestock(snapshot, ui.days),
    query = ui.query.trim().toLowerCase(),
    selected = a.products.find((p) => p.id === ui.selected);
  const rows = a.products.filter(
    (p) =>
      (ui.filter === 'all' || p.code === ui.filter) &&
      (!query || [p.title, p.category, String(p.id)].some((s) => s.toLowerCase().includes(query)))
  );
  const labels = {
    all: 'সব',
    review: 'পর্যালোচনা',
    low: 'কম স্টক',
    unknown: 'ইতিহাস কম',
    monitor: 'পর্যবেক্ষণ'
  };
  return (
    '<section class="panel analytics-panel restock-panel"><div class="analytics-head"><div><h2>Stock ও Restock বিশ্লেষণ</h2><p class="muted">সংযুক্ত E-commerce Market-এর সক্রিয় পণ্যের নমুনা বিক্রি · Asia/Dhaka</p><p>' +
    esc(a.from) +
    ' থেকে ' +
    esc(a.to) +
    ' (পূর্ণ দিন)</p></div><div class="analytics-period" aria-label="সময়সীমা">' +
    PERIODS.map((d) => button('restock-days', d, n(d) + ' দিন', ui.days === d)).join('') +
    '</div></div>' +
    '<p class="analytics-note">আগের স্টক-আউট, পণ্য কত দিন বিক্রির জন্য ছিল, সরবরাহের সময় ও পূর্ণ চাহিদার ইতিহাস জানা নেই। বিক্রি না হওয়া মানেই চাহিদা নেই নয়। এটি ক্রয়ের পূর্বে পর্যালোচনার সহায়তা, কোনো চাহিদার পূর্বাভাস বা স্বয়ংক্রিয় কেনার পরামর্শ নয়।</p>' +
    '<div class="analytics-grid">' +
    card('পূর্ণ সময়ে নথিভুক্ত ইউনিট', n(a.totalUnits)) +
    card('আগের সমান সময়ে ইউনিট', n(a.previousUnits)) +
    card('আজ (অসম্পূর্ণ দিন)', n(a.todayUnits)) +
    card('স্টক পর্যালোচনা দরকার', n(a.products.filter((p) => p.code === 'review').length)) +
    card('কম স্টক, চাহিদা যাচাই', n(a.products.filter((p) => p.code === 'low').length)) +
    card('নথিভুক্ত পেমেন্টের তারিখ অজানা (অর্ডার)', n(a.undatedOrders)) +
    '</div>' +
    '<p class="muted">Market snapshot-এ ' +
    n(snapshot.orders.length) +
    'টি অর্ডার পাওয়া গেছে; legacy payment audit সীমিত। আজকের ' +
    esc(a.today) +
    ' বিক্রি আলাদাভাবে দেখানো হয়। আগের সমান সময়: ' +
    esc(a.previousFrom) +
    ' থেকে ' +
    esc(a.previousTo) +
    '। নিশ্চিত, পেমেন্ট নথিভুক্ত এবং নতুন অর্ডারে Delivered অবস্থা গণনা হয়েছে। অজানা পেমেন্ট তারিখ, ফেরত বা বাতিল অর্ডার পূর্ণ দিনের বিক্রিতে ধরা হয়নি।' +
    (a.undatedOrders
      ? ' পুরোনো পেমেন্ট রেকর্ডের আংশিক audit থেকে শনাক্ত করা না গেলে তারিখ অজানা থাকে।'
      : '') +
    (a.invalidItems ? ' ' + n(a.invalidItems) + 'টি অসঙ্গত আইটেম বাদ গেছে।' : '') +
    (a.excludedUnresolved
      ? ' ' + n(a.excludedUnresolved) + 'টি অসম্পূর্ণ fulfillment/refund অবস্থার অর্ডার বাদ গেছে।'
      : '') +
    '</p>' +
    '<h3>দৈনিক নথিভুক্ত ইউনিট</h3>' +
    chart(a.series, a.from, a.to) +
    '<h3>পণ্যভিত্তিক স্টক পর্যালোচনা</h3><p class="muted">কম স্টক = ৫ বা কম। বিক্রির প্রমাণ থাকলে কম স্টক, অথবা অন্তত তিন দিনে নথিভুক্ত বিক্রি থাকলে একই গড় গতির ৭ দিনের কাল্পনিক চাহিদার চেয়ে কম স্টক পর্যালোচনার জন্য চিহ্নিত হবে। প্রকৃত future demand/stock coverage জানা নেই; ক্রয়ের পরিমাণ প্রস্তাব করা হয় না।</p>' +
    '<div class="analytics-period" aria-label="স্টক ফিল্টার">' +
    Object.entries(labels)
      .map(([v, l]) => button('restock-filter', v, l, ui.filter === v))
      .join('') +
    '</div>' +
    '<form class="form" data-form="restock-search"><label>পণ্য খুঁজুন<input name="q" maxlength="120" value="' +
    esc(ui.query) +
    '" placeholder="নাম / ক্যাটাগরি / SKU"></label><button type="submit">খুঁজুন</button></form>' +
    '<p class="muted">' +
    n(rows.length) +
    'টি পণ্য</p>' +
    (selected
      ? '<section class="panel" id="restock-detail"><div class="analytics-head"><div><h3>' +
        esc(selected.title) +
        ' · #' +
        n(selected.id) +
        '</h3><p class="muted">' +
        esc(selected.label) +
        '</p></div><button type="button" data-restock-close>বন্ধ করুন</button></div><div class="analytics-grid">' +
        card('বর্তমান স্টক', n(selected.stock)) +
        card('পূর্ণ দিনের ইউনিট', n(selected.units)) +
        card('আগের সমান সময়', n(selected.previous)) +
        card('আজ (আংশিক)', n(selected.today)) +
        card('বিক্রি নথিভুক্ত দিন', n(selected.saleDays)) +
        card('পেমেন্ট তারিখ অজানা ইউনিট', n(selected.undated)) +
        card('দৈনিক পর্যবেক্ষিত গড় (পূর্বাভাস নয়)', n(selected.pace)) +
        '</div>' +
        chart(selected.series, a.from, a.to) +
        '</section>'
      : '') +
    (rows.length
      ? '<div class="analytics-scroll"><table><thead><tr><th>পণ্য</th><th>স্টক</th><th>ইউনিট</th><th>আগের সময়</th><th>আজ</th><th>স্টক সংকেত</th></tr></thead><tbody>' +
        rows
          .slice(0, ui.limit)
          .map(
            (p) =>
              '<tr data-restock-row="' +
              p.id +
              '"><td><button type="button" data-restock-product="' +
              p.id +
              '">' +
              esc(p.title) +
              ' · #' +
              n(p.id) +
              '</button></td><td>' +
              n(p.stock) +
              '</td><td>' +
              n(p.units) +
              '</td><td>' +
              n(p.previous) +
              '</td><td>' +
              n(p.today) +
              '</td><td>' +
              esc(p.label) +
              '</td></tr>'
          )
          .join('') +
        '</tbody></table></div>'
      : '<p>এই ফিল্টারে কোনো পণ্য নেই।</p>') +
    (rows.length > ui.limit ? '<button type="button" data-restock-more>আরও দেখুন</button>' : '') +
    '<div class="actions"><button data-go="settings">সেটিংসে ফিরুন</button></div></section>'
  );
}
if (typeof window !== 'undefined') window.addEventListener('market-store-change', resetRestock);
export function handleRestockClick(d, render) {
  if (d.restockDays !== undefined && PERIODS.includes(Number(d.restockDays))) {
    ui.days = Number(d.restockDays);
    ui.limit = 20;
  } else if (
    d.restockFilter !== undefined &&
    ['all', 'review', 'low', 'unknown', 'monitor'].includes(d.restockFilter)
  ) {
    ui.filter = d.restockFilter;
    ui.limit = 20;
    ui.selected = null;
  } else if (d.restockProduct !== undefined && validId(Number(d.restockProduct))) {
    ui.selected = Number(d.restockProduct);
  } else if (d.restockClose !== undefined) ui.selected = null;
  else if (d.restockMore !== undefined) ui.limit += 20;
  else return false;
  render();
  if (d.restockProduct !== undefined)
    document.getElementById('restock-detail')?.scrollIntoView({ block: 'start' });
  return true;
}
export function handleRestockSearch(form, data, render) {
  if (form.dataset.form !== 'restock-search') return false;
  ui.query = String(data.get('q') ?? '').slice(0, 120);
  ui.limit = 20;
  ui.selected = null;
  render();
  return true;
}
