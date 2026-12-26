import { rpc } from '../../../market-control/modules/api.js';
import { activeStore } from '../../../market-control/modules/config.js';
const PRIMARY = 'market';
const modes = {
  owner: 'Owner Agent',
  customer_immediate: 'Website Inbox · তাৎক্ষণিক',
  customer_scheduled: 'Website Inbox · অপেক্ষার পর'
};
const counters = [
  'requests',
  'succeeded',
  'not_saved',
  'failed',
  'without_model',
  'provider_calls',
  'provider_returned',
  'proposals',
  'drafts',
  'total_elapsed_ms'
];
const zero = () => Object.fromEntries(counters.map((k) => [k, 0]));
const validInt = (x) => Number.isSafeInteger(x) && x >= 0;
const day = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const fmt = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 1 });
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
let data = null,
  days = 7,
  generation = 0;
export function resetAiUsage() {
  generation++;
  data = null;
  days = 7;
}
export function validateUsage(v, windowDays) {
  if (
    !v ||
    v.days !== windowDays ||
    !day(v.from) ||
    !day(v.to) ||
    !v.utc_today ||
    !day(v.utc_today.day) ||
    !validInt(v.utc_today.requests) ||
    !validInt(v.utc_today.provider_calls) ||
    !Array.isArray(v.rows) ||
    v.rows.length > windowDays * 3
  )
    return false;
  const seen = new Set();
  for (const r of v.rows) {
    if (
      !r ||
      !day(r.day) ||
      r.day < v.from ||
      r.day > v.to ||
      !Object.hasOwn(modes, r.mode) ||
      !counters.every((k) => validInt(r[k])) ||
      r.requests !== r.succeeded + r.failed + r.not_saved ||
      r.provider_returned > r.provider_calls ||
      r.provider_calls > r.requests * 3 ||
      r.without_model > r.requests ||
      r.proposals + r.drafts > r.succeeded
    )
      return false;
    const id = r.day + r.mode;
    if (seen.has(id)) return false;
    seen.add(id);
  }
  return (
    (v.first_recorded_at === null && v.last_recorded_at === null) ||
    (Number.isFinite(Date.parse(v.first_recorded_at)) &&
      Number.isFinite(Date.parse(v.last_recorded_at)) &&
      Date.parse(v.first_recorded_at) <= Date.parse(v.last_recorded_at))
  );
}
export async function loadAiUsage(connected) {
  const seq = ++generation;
  data = null;
  if (!connected || activeStore().id !== PRIMARY) return;
  try {
    const next = await rpc('controller_ai_usage_report', { p_days: days });
    if (seq === generation && activeStore().id === PRIMARY && validateUsage(next, days))
      data = next;
  } catch {}
}
export async function aiUsageClick(d, connected) {
  if (d.aiUsageDays !== undefined) {
    const next = Number(d.aiUsageDays);
    if (![7, 30].includes(next)) return;
    days = next;
  }
  await loadAiUsage(connected);
}
function sum(rows) {
  const total = zero();
  for (const r of rows) for (const k of counters) total[k] += r[k];
  return total;
}
const labels = {
  requests: 'শেষ হওয়া নথিভুক্ত অনুরোধ',
  succeeded: 'সফল',
  failed: 'ব্যর্থ',
  not_saved: 'Inbox-এ সেভ হয়নি',
  without_model: 'মডেল না ডাকলেও নথিভুক্ত কাজ',
  provider_calls: 'মডেল ডাকার চেষ্টা',
  provider_returned: 'মডেল থেকে response এসেছে',
  proposals: 'Owner প্রস্তাব',
  drafts: 'Order draft সেভ'
};
function stats(t, keys) {
  return (
    '<div class="grid">' +
    keys
      .map(
        (k) =>
          '<div class="card"><p class="muted">' +
          labels[k] +
          '</p><strong class="stat">' +
          fmt.format(t[k]) +
          '</strong></div>'
      )
      .join('') +
    '</div>'
  );
}
function modeRow(title, t) {
  return (
    '<div class="row"><div><strong>' +
    esc(title) +
    '</strong><p class="muted">' +
    fmt.format(t.requests) +
    ' কাজ · ' +
    fmt.format(t.provider_calls) +
    ' মডেল কল · ' +
    fmt.format(t.provider_calls - t.provider_returned) +
    ' কল response ছাড়া</p><p>' +
    fmt.format(t.succeeded) +
    ' সফল · ' +
    fmt.format(t.failed) +
    ' ব্যর্থ · ' +
    fmt.format(t.not_saved) +
    ' সেভ হয়নি</p><small>গড় কাজের সময়: ' +
    (t.requests ? fmt.format(t.total_elapsed_ms / t.requests / 1000) + ' সেকেন্ড' : '—') +
    '</small></div></div>'
  );
}
export function aiUsageView(connected) {
  const back = '<button type="button" data-go="settings">← সেটিংস</button>';
  if (activeStore().id !== PRIMARY)
    return (
      '<div class="stack">' +
      back +
      '<section class="panel"><h2>AI ব্যবহারের হিসাব</h2><p>এই Website-এর AI Worker সংযুক্ত নয়। মূল Market-এর হিসাব এখানে দেখানো হবে না।</p></section></div>'
    );
  if (!connected)
    return (
      '<div class="stack">' +
      back +
      '<section class="panel"><h2>AI ব্যবহারের হিসাব</h2><p>এই তথ্য দেখতে যাচাইকৃত Market owner হিসেবে Connect করুন।</p><button data-market-open>Connect Market</button></section></div>'
    );
  const range =
    '<div class="actions">' +
    [7, 30]
      .map(
        (n) =>
          '<button type="button" data-ai-usage-days="' +
          n +
          '" aria-pressed="' +
          (n === days) +
          '" class="' +
          (n === days ? 'primary' : '') +
          '">' +
          fmt.format(n) +
          ' দিন</button>'
      )
      .join('') +
    '<button type="button" data-ai-usage-refresh>রিফ্রেশ</button></div>';
  if (!data)
    return (
      '<div class="stack">' +
      back +
      '<section class="panel stack"><h2>AI ব্যবহারের হিসাব</h2>' +
      range +
      '<p>হিসাব এখনও লোড হয়নি। আবার চেষ্টা করুন।</p></section></div>'
    );
  const t = sum(data.rows),
    local = new Intl.DateTimeFormat('bn-BD', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'Asia/Dhaka'
    });
  const dates = [...new Set(data.rows.map((r) => r.day))];
  return (
    '<div class="stack"><section class="panel stack">' +
    back +
    '<h2>AI ব্যবহারের হিসাব</h2><p>' +
    esc(data.from) +
    ' — ' +
    esc(data.to) +
    ' • ঢাকা সময় (দিন রাত ১২টায় বদলায়)।</p>' +
    range +
    '<p class="muted" role="status">' +
    (data.last_recorded_at
      ? 'প্রথম নথিভুক্ত: ' +
        esc(local.format(new Date(data.first_recorded_at))) +
        ' · সর্বশেষ: ' +
        esc(local.format(new Date(data.last_recorded_at)))
      : 'এখনও কোনো ব্যবহার নথিভুক্ত হয়নি। পুরোনো AI ব্যবহার এখানে ফিরে আসবে না।') +
    '</p>' +
    stats(t, [
      'requests',
      'succeeded',
      'failed',
      'not_saved',
      'provider_calls',
      'provider_returned',
      'without_model',
      'proposals',
      'drafts'
    ]) +
    '<p class="muted">একটি কাজের জন্য মডেল একাধিকবার ডাকা হতে পারে। মডেলের raw response পাওয়া মানেই চূড়ান্ত উত্তর সফল নয়। প্রস্তাব/draft মানে অনুমোদন বা অর্ডার নয়। কেবল অনুমোদিত হয়ে শুরু হওয়া ও শেষে নথিভুক্ত হওয়া AI কাজ গণনা হয়; login/rate limit rejection, মানব অপেক্ষা বা খালি scheduler tick গণনা হয় না। নথিভুক্তি ব্যর্থ হলে মূল কাজ চলতে পারে; তাই হিসাব অসম্পূর্ণ হতে পারে।</p></section>' +
    '<section class="panel stack"><h2>Mode অনুযায়ী</h2>' +
    Object.entries(modes)
      .map(([mode, name]) => modeRow(name, sum(data.rows.filter((r) => r.mode === mode))))
      .join('') +
    '<p class="muted">Messenger, Instagram ও WhatsApp-এর AI সংযোগ এখনও চালু নয়; এখানে তাদের ব্যবহার নেই।</p></section>' +
    '<section class="panel stack"><h2>Cloudflare Free quota</h2><p>Cloudflare-এর দৈনিক সীমা রাত ১২টা UTC (বাংলাদেশে সকাল ৬টা) reset হয়। বর্তমান UTC দিন ' +
    esc(data.utc_today.day) +
    '-এ এই অ্যাপের ' +
    fmt.format(data.utc_today.requests) +
    ' কাজ ও ' +
    fmt.format(data.utc_today.provider_calls) +
    ' মডেল কল নথিভুক্ত হয়েছে।</p><p>Workers AI-এর বর্তমান free allocation ১০,০০০ Neurons/দিন; এটি মডেল কলের সংখ্যা নয়। Neuron ব্যবহার, বাকি quota বা বিল এই অ্যাপ দেখছে না। একই Cloudflare account-এর অন্য AI ব্যবহারও আলাদা। প্রকৃত usage দেখতে <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">Cloudflare Workers AI dashboard</a> ব্যবহার করুন। <a href="https://developers.cloudflare.com/workers-ai/platform/pricing/" target="_blank" rel="noopener noreferrer">Pricing এবং limit</a></p></section>' +
    '<section class="panel stack"><h2>প্রতিদিনের নথিভুক্ত হিসাব</h2>' +
    (dates.length
      ? dates
          .map(
            (d) =>
              '<details><summary>' +
              esc(d) +
              ' • ' +
              fmt.format(sum(data.rows.filter((r) => r.day === d)).requests) +
              ' কাজ</summary>' +
              Object.entries(modes)
                .map(([mode, name]) =>
                  modeRow(name, sum(data.rows.filter((r) => r.day === d && r.mode === mode)))
                )
                .join('') +
              '</details>'
          )
          .join('')
      : '<p class="muted">এই সময়ে কোনো রেকর্ড নেই।</p>') +
    '</section></div>'
  );
}
if (typeof window !== 'undefined') window.addEventListener('market-store-change', resetAiUsage);
