// Legacy own-shop product and order screens. Distinct from connected Market.
import { esc, nf, money, formField } from './ui.js';
import { photoBadge } from './photos.js';
import { controllerState } from './state.js';

export function productRows() {
  return (
    controllerState.dash.products
      .map(
        (p) =>
          '<div class="row"><div class="product">' +
          photoBadge(p) +
          '<div><strong>' +
          esc(p.name) +
          '</strong><p>' +
          money(p.price_paisa) +
          ' · স্টক ' +
          nf.format(p.stock) +
          '</p></div></div>' +
          (controllerState.dash.role === 'owner'
            ? '<div class="actions"><button data-edit="' +
              esc(p.id) +
              '">সম্পাদনা</button><label class="photo-pick">' +
              (p.photo_path ? 'ছবি পরিবর্তন' : 'ছবি যোগ করুন') +
              '<input type="file" accept="image/*" data-photo-upload="' +
              esc(p.id) +
              '" aria-label="পণ্যের ছবি বাছুন"></label></div>'
            : '') +
          '</div>'
      )
      .join('') || '<p class="muted">এখনও কোনো পণ্য নেই।</p>'
  );
}

export function localProducts() {
  let p = controllerState.dash.products.find((p) => p.id === controllerState.editing);
  return (
    '<div class="stack"><button data-go="settings">← সেটিংস</button>' +
    (controllerState.dash.role === 'owner'
      ? '<section class="panel"><h2>' +
        (p ? 'পণ্য সম্পাদনা' : 'পণ্য যোগ করুন') +
        '</h2><form data-form="product" class="form">' +
        formField('name', 'নাম', 'text', 'maxlength="160" value="' + esc(p?.name ?? '') + '"') +
        formField(
          'price',
          'দাম (৳)',
          'number',
          'min="0" max="1000000" step="0.01" value="' + esc(p ? p.price_paisa / 100 : '') + '"'
        ) +
        formField(
          'stock',
          'স্টক',
          'number',
          'min="0" max="1000000" step="1" value="' + esc(p?.stock ?? '') + '"'
        ) +
        (p
          ? ''
          : '<label>পণ্যের ছবি (ঐচ্ছিক)<input name="photo" type="file" accept="image/*"><small>ছবি স্বয়ংক্রিয়ভাবে ছোট হবে।</small></label>') +
        '<button type="submit" class="primary">সেভ করুন</button>' +
        (p ? '<button type="button" data-edit="0">বাতিল</button>' : '') +
        '</form></section>'
      : '') +
    '<section class="panel"><h2>পণ্যের তালিকা</h2>' +
    productRows() +
    '</section></div>'
  );
}

export const statusText = { pending: 'অপেক্ষায়', confirmed: 'নিশ্চিত', cancelled: 'বাতিল' };

export function orderButton(o, a, t) {
  return (
    '<button data-order="' +
    esc(o.id) +
    '" data-action="' +
    a +
    '"' +
    (a === 'cancel' ? ' class="danger"' : '') +
    '>' +
    t +
    '</button>'
  );
}

export function localOrders() {
  const p = controllerState.dash.products.filter((p) => p.active);
  return (
    '<div class="stack"><section class="panel"><h2>নতুন অর্ডার</h2>' +
    (p.length
      ? '<form class="form" data-form="order">' +
        formField('name', 'ক্রেতার নাম', 'text', 'maxlength="160"') +
        '<label>পণ্য<select name="product">' +
        p
          .map(
            (p) =>
              '<option value="' +
              esc(p.id) +
              '">' +
              esc(p.name) +
              ' (' +
              nf.format(p.stock) +
              ')</option>'
          )
          .join('') +
        '</select></label>' +
        formField('qty', 'পরিমাণ', 'number', 'min="1" max="1000" step="1" value="1"') +
        '<button type="submit" class="primary">অর্ডার যোগ করুন</button></form>'
      : '<p>আগে পণ্য যোগ করুন।</p>') +
    '</section><section class="panel"><h2>অর্ডারের তালিকা</h2>' +
    controllerState.dash.orders
      .map(
        (o) =>
          '<div class="row"><div><strong>#' +
          nf.format(o.id) +
          ' · ' +
          esc(o.customer_name) +
          '</strong><p>' +
          o.items.map((i) => esc(i.product_name) + ' × ' + nf.format(i.qty)).join(', ') +
          '</p><small>' +
          esc(statusText[o.status]) +
          ' · ' +
          money(o.items.reduce((s, i) => s + i.qty * i.unit_price_paisa, 0)) +
          (o.paid ? ' · পেমেন্ট পাওয়া' : '') +
          '</small></div><div class="actions">' +
          (o.status === 'pending'
            ? orderButton(o, 'confirm', 'কনফার্ম')
            : o.status === 'confirmed' && !o.paid
              ? orderButton(o, 'record_payment', 'পেমেন্ট পাওয়া গেছে')
              : '') +
          (o.status !== 'cancelled' ? orderButton(o, 'cancel', 'বাতিল') : '') +
          '</div></div>'
      )
      .join('') +
    '</section></div>'
  );
}
