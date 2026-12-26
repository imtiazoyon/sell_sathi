import { state } from '../../../market-control/modules/state.js';
import { rpc, refresh } from '../../../market-control/modules/api.js';
import { MarketProducts } from '../../../market-products.js?v=controller-phase4';
import { makeWorkbook, readCatalog, HEADERS } from '../../../catalog-sheet.js';
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const fields = HEADERS.slice(2, -1),
  labels = {
    title: 'নাম',
    category: 'ক্যাটাগরি',
    description: 'বিবরণ',
    price: 'দাম',
    stock: 'স্টক',
    active: 'দৃশ্যমান'
  };
const asText = (k, v) => (k === 'active' ? (v ? 'হ্যাঁ' : 'না') : String(v ?? ''));
const pick = (p) => ({
  ...Object.fromEntries(HEADERS.map((k) => [k, p[k] ?? (k === 'description' ? '' : null)])),
  expected_stock: p.stock
});
let query = '',
  selection = new Set(),
  draft = null,
  summary = '',
  generation = 0;
export function resetBulkCatalog() {
  query = '';
  selection = new Set();
  draft = null;
  summary = '';
  generation++;
}
window.addEventListener('market-store-change', resetBulkCatalog);
function products() {
  return state.data.products || [];
}
function filtered() {
  const q = query.trim().toLowerCase();
  return products().filter(
    (p) => !q || [p.id, p.title, p.category].some((x) => String(x).toLowerCase().includes(q))
  );
}
function assertContext(g) {
  if (g !== generation || !MarketProducts.connected())
    throw Error('Market সংযোগ বদলে গেছে। আবার শুরু করুন।');
}
const int = (s, min, max, label) => {
  const v = String(s ?? '').trim();
  if (!/^\d+$/.test(v) || !Number.isSafeInteger(Number(v)) || Number(v) < min || Number(v) > max)
    throw Error(label + ' ' + min + '–' + max + ' এর পূর্ণসংখ্যা হতে হবে');
  return Number(v);
};
function bool(s) {
  const v = String(s ?? '')
    .trim()
    .toLowerCase();
  if (v === 'true' || v === '1') return true;
  if (v === 'false' || v === '0') return false;
  throw Error('active কলামে TRUE বা FALSE লিখুন');
}
function normalized(row) {
  const title = String(row.title ?? '').trim(),
    category = String(row.category ?? '').trim(),
    description = String(row.description ?? '');
  if (
    !title ||
    [...title].length > 120 ||
    !category ||
    [...category].length > 60 ||
    [...description].length > 500 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(title + category + description)
  )
    throw Error('নাম (১–১২০), ক্যাটাগরি (১–৬০), বিবরণ (সর্বোচ্চ ৫০০) যাচাই করুন');
  const fresh = String(row.id ?? '').trim() === '';
  if (
    fresh &&
    (String(row.revision ?? '').trim() !== '' || String(row.expected_stock ?? '').trim() !== '')
  )
    throw Error('নতুন পণ্যের ID, revision ও expected_stock ফাঁকা রাখুন');
  return {
    id: fresh ? null : int(row.id, 1, 999999999, 'ID'),
    revision: fresh ? null : int(row.revision, 1, 999999999, 'revision'),
    title,
    category,
    description,
    price: int(row.price, 1, 100000000, 'দাম'),
    stock: int(row.stock, 0, 100000, 'স্টক'),
    active: bool(row.active),
    expected_stock: fresh ? null : int(row.expected_stock, 0, 100000, 'expected_stock')
  };
}
function stage(rows, source) {
  const map = new Map(products().map((p) => [p.id, p])),
    ids = new Set(),
    changes = [],
    errors = [];
  let added = 0,
    unchanged = 0;
  rows.forEach((raw, i) => {
    try {
      const p = normalized(raw),
        rowLabel = source === 'file' ? 'Excel row ' + (i + 2) : 'SKU ' + p.id;
      let old = null;
      if (p.id !== null) {
        if (ids.has(p.id)) throw Error('একই ID একাধিকবার আছে');
        ids.add(p.id);
        old = map.get(p.id);
        if (!old || old.revision !== p.revision || old.stock !== p.expected_stock)
          throw Error('ID বা revision আর মেলে না। নতুন export নিন');
      } else added++;
      const diff = fields.filter((k) => !old || p[k] !== old[k]);
      if (!diff.length) {
        unchanged++;
        return;
      }
      changes.push({ p, old: old ? pick(old) : null, diff, label: rowLabel });
    } catch (e) {
      errors.push('সারি ' + (i + 2) + ': ' + e.message);
    }
  });
  if (products().length + added > 550) errors.push('সর্বোচ্চ ৫৫০টি Market পণ্য রাখা যাবে।');
  draft = { changes, errors, added, unchanged, key: crypto.randomUUID(), source };
  summary = '';
}
function preview() {
  if (!draft) return '';
  const { changes, errors, added, unchanged } = draft;
  return `<section class="panel bulk-catalog-preview"><h2>পরিবর্তনের Preview</h2><p>${changes.length - added}টি সম্পাদনা · ${added}টি নতুন · ${unchanged}টি অপরিবর্তিত</p>${errors.length ? `<p class="warning" role="alert">${errors.length}টি সমস্যা। কোনো পরিবর্তন সেভ হবে না।</p><ul class="bulk-catalog-list">${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}${changes.length ? `<div class="bulk-catalog-list" tabindex="0" aria-label="পরিবর্তন তালিকা">${changes.map(({ p, old, diff }) => `<article><strong>${p.id === null ? 'নতুন পণ্য' : '#' + p.id} · ${esc(p.title)}</strong><ul>${diff.map((k) => `<li><b>${labels[k]}</b>: ${old ? `${esc(asText(k, old[k]))} → ` : ''}${esc(asText(k, p[k]))}</li>`).join('')}</ul></article>`).join('')}</div>` : '<p>কোনো পরিবর্তন নেই।</p>'}<div class="actions"><button type="button" data-bulk-cancel>বাতিল</button>${changes.length && !errors.length ? '<button type="button" class="primary" data-bulk-apply>নিশ্চিত করে Market-এ সেভ</button>' : ''}</div><small>সব পরিবর্তন একসাথে হবে। কোনো পণ্যের stock/revision বদলে গেলে একটিও সেভ হবে না। এটি নমুনা Market; বাস্তব লেনদেন নয়।</small></section>`;
}
export function bulkCatalogView() {
  if (!MarketProducts.connected())
    return '<div class="stack"><button data-go="settings">← সেটিংস</button><section class="panel"><h2>Bulk product edit</h2><p>শুধু যাচাইকৃত Market admin অ্যাকাউন্টের জন্য।</p><button data-market-open>Connect Market</button></section></div>';
  const rows = filtered(),
    selected = rows.filter((p) => selection.has(p.id)).length;
  return `<div class="stack bulk-catalog"><button data-go="settings">← সেটিংস</button><section class="panel"><h2>Bulk product edit · Excel</h2><p class="muted">Market-এর নিজস্ব পণ্যের উৎস; বর্তমান ID, revision ও expected_stock সহ Excel export করুন (এই তিন কলাম পরিবর্তন করবেন না)। নাম, ক্যাটাগরি, বিবরণ, দাম, স্টক, visibility সম্পাদনা করে একই ফাইল import করুন। নতুন পণ্যের ID, revision ও expected_stock ফাঁকা রাখুন। ছবি/variant ও পুরোনো order অপরিবর্তিত থাকবে।</p><div class="actions"><button type="button" data-bulk-export>Excel (.xlsx) export</button><button type="button" data-bulk-template>খালি Excel template</button></div><form data-form="bulk-catalog-file" class="form vertical"><label>Excel (.xlsx) বা UTF-8 CSV (সর্বোচ্চ ৪ MB)<input type="file" name="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" required></label><button type="submit">ফাইল Preview</button></form>${summary ? `<p role="status">${esc(summary)}</p>` : ''}</section>${preview()}<section class="panel"><h2>একসাথে পণ্য পরিবর্তন</h2><form data-form="bulk-catalog-search" class="form"><label>নাম / ক্যাটাগরি / SKU<input name="q" value="${esc(query)}"></label><button>খুঁজুন</button></form><p>${rows.length}টি ফলাফল · মোট ${selection.size}টি নির্বাচিত</p><div class="actions"><button data-bulk-all>এই ফলাফলের সব নির্বাচন (${selected}/${rows.length})</button><button data-bulk-clear>নির্বাচন মুছুন</button></div><div class="bulk-catalog-list" aria-label="বাছাই করার পণ্য" tabindex="0">${rows.map((p) => `<label class="bulk-catalog-item"><input type="checkbox" data-bulk-select="${p.id}" ${selection.has(p.id) ? 'checked' : ''}><span><strong>${esc(p.title)} · #${p.id}</strong><small>${esc(p.category)} · ৳${p.price} · stock ${p.stock} · ${p.active ? 'দৃশ্যমান' : 'লুকানো'}</small></span></label>`).join('') || '<p>কোনো পণ্য পাওয়া যায়নি।</p>'}</div><form data-form="bulk-catalog-edit" class="form vertical"><h3>নির্বাচিত পণ্যের নতুন মান</h3><small>যা বদলাতে চান না, ফাঁকা রাখুন। Stock দিলে পুরোনো সংখ্যা প্রতিস্থাপন হবে, যোগ নয়।</small><label>নতুন দাম (৳)<input name="price" type="number" min="1" max="100000000" step="1"></label><label>নতুন stock<input name="stock" type="number" min="0" max="100000" step="1"></label><label>দৃশ্যমানতা<select name="active"><option value="">অপরিবর্তিত</option><option value="true">দৃশ্যমান</option><option value="false">লুকানো</option></select></label><button type="submit">Bulk Preview</button></form></section></div>`;
}
function download(rows, name) {
  const blob = makeWorkbook(rows),
    url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function bulkCatalogInput(ev) {
  const c = ev.target.closest('[data-bulk-select]');
  if (!c || !MarketProducts.connected()) return false;
  const id = Number(c.dataset.bulkSelect);
  if (!products().some((p) => p.id === id)) return true;
  if (c.checked) selection.add(id);
  else selection.delete(id);
  const label = c
    .closest('.bulk-catalog .panel')
    .querySelector('form[data-form="bulk-catalog-search"] + p');
  if (label) label.textContent = `${filtered().length}টি ফলাফল · মোট ${selection.size}টি নির্বাচিত`;
  return true;
}
export async function bulkCatalogClick(d) {
  if (!MarketProducts.connected()) throw Error('Market আগে Connect করুন।');
  if (d.bulkExport !== undefined || d.bulkTemplate !== undefined) {
    const g = generation;
    await refresh();
    assertContext(g);
    download(
      d.bulkTemplate !== undefined ? [] : products().map(pick),
      d.bulkTemplate !== undefined ? 'market-catalog-template.xlsx' : 'market-catalog.xlsx'
    );
    return;
  }
  if (d.bulkAll !== undefined) {
    const rows = filtered();
    if (rows.length && rows.every((p) => selection.has(p.id)))
      rows.forEach((p) => selection.delete(p.id));
    else rows.forEach((p) => selection.add(p.id));
    return;
  }
  if (d.bulkClear !== undefined) {
    selection.clear();
    return;
  }
  if (d.bulkCancel !== undefined) {
    draft = null;
    return;
  }
  if (d.bulkApply !== undefined) {
    if (!draft || draft.errors.length || !draft.changes.length)
      throw Error('আগে ত্রুটিহীন preview তৈরি করুন।');
    const g = generation,
      current = draft;
    assertContext(g);
    const result = await rpc('account_bulk_catalog', {
      p_rows: current.changes.map((c) => c.p),
      p_key: current.key
    });
    assertContext(g);
    draft = null;
    selection.clear();
    summary = `সেভ হয়েছে: ${result.updated}টি সম্পাদনা, ${result.created}টি নতুন পণ্য।`;
    try {
      await refresh();
      assertContext(g);
    } catch (e) {
      if (g === generation) summary += ' নতুন তথ্য পেতে আবার Refresh করুন।';
    }
  }
}
export async function bulkCatalogSubmit(f, d) {
  if (!MarketProducts.connected()) throw Error('Market আগে Connect করুন।');
  const g = generation;
  if (f.dataset.form === 'bulk-catalog-search') {
    query = String(d.get('q') || '');
    return;
  }
  if (f.dataset.form === 'bulk-catalog-file') {
    draft = null;
    summary = '';
    const rows = await readCatalog(d.get('file'));
    assertContext(g);
    await refresh();
    assertContext(g);
    stage(rows, 'file');
    return;
  }
  if (f.dataset.form === 'bulk-catalog-edit') {
    draft = null;
    summary = '';
    if (!selection.size) throw Error('প্রথমে অন্তত একটি পণ্য নির্বাচন করুন।');
    const price = String(d.get('price') || ''),
      stock = String(d.get('stock') || ''),
      active = String(d.get('active') || '');
    if (!price && !stock && !active) throw Error('অন্তত একটি নতুন মান দিন।');
    // Preserve the versions shown to the owner, not a newly fetched unseen stock value.
    const rows = products()
      .filter((p) => selection.has(p.id))
      .map((p) => ({
        ...pick(p),
        ...(price ? { price } : {}),
        ...(stock ? { stock } : {}),
        ...(active ? { active } : {})
      }));
    if (rows.length !== selection.size) throw Error('কিছু পণ্য আর নেই। নতুন করে নির্বাচন করুন।');
    stage(rows, 'selection');
  }
}
