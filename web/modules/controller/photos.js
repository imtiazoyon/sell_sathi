// Private Main product image lifecycle: prepare, upload, authenticated render, revoke.
import { BASE, KEY } from './config.js';
import { esc, $ } from './ui.js';
import { access } from './session.js';
import { controllerState } from './state.js';

export const PHOTO_BUCKET = 'salessathi-product-photos';

export let photoUrls = [],
  photoRender = 0;

export function clearPhotos() {
  photoRender++;
  for (const u of photoUrls) URL.revokeObjectURL(u);
  photoUrls = [];
}

export function photoPath(shopId, productId) {
  return String(shopId) + '/' + String(productId) + '.jpg';
}

export function photoEndpoint(path, read = false) {
  if (!/^\d+\/\d+\.jpg$/.test(path)) throw new Error('ছবির ঠিকানা সঠিক নয়।');
  return BASE + '/storage/v1/object/' + (read ? 'authenticated/' : '') + PHOTO_BUCKET + '/' + path;
}

export async function jpegPhoto(file) {
  if (!file || !file.size || file.size > 50 * 1024 * 1024)
    throw new Error('সঠিক ছবি বাছুন (সর্বোচ্চ ৫০ MB)।');
  const src = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('ছবি খোলা যায়নি।');
    const ratio = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    c.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(image, 0, 0, c.width, c.height);
    for (const quality of [0.82, 0.68, 0.5, 0.32]) {
      const b = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', quality));
      if (b && b.type === 'image/jpeg' && b.size <= 1048576) return b;
    }
    throw new Error('ছবিটি ১ MB-এর মধ্যে করা যায়নি। ছোট ছবি বাছুন।');
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function uploadPhoto(productId, file) {
  const body = await jpegPhoto(file);
  const r = await fetch(photoEndpoint(photoPath(controllerState.shop.id, productId)), {
    method: 'POST',
    headers: {
      apikey: KEY,
      Authorization: 'Bearer ' + (await access()),
      'Content-Type': 'image/jpeg',
      'x-upsert': 'true',
      'cache-control': '0'
    },
    body
  });
  if (!r.ok) throw new Error('ছবি আপলোড হয়নি। আবার চেষ্টা করুন।');
}

export async function loadPhotos() {
  const generation = photoRender;
  const views = [...$('content').querySelectorAll('[data-photo]')];
  for (const el of views) {
    if (generation !== photoRender || !controllerState.session) return;
    try {
      const r = await fetch(photoEndpoint(el.dataset.photo, true), {
        headers: { apikey: KEY, Authorization: 'Bearer ' + (await access()) },
        cache: 'no-store'
      });
      if (!r.ok) continue;
      const blob = await r.blob();
      if (generation !== photoRender || !el.isConnected) return;
      const url = URL.createObjectURL(blob);
      photoUrls.push(url);
      const img = document.createElement('img');
      img.alt = 'পণ্যের ছবি';
      img.src = url;
      img.className = 'product-photo';
      el.replaceChildren(img);
    } catch {}
  }
}

export function photoBadge(p) {
  return (
    '<span class="emoji"' +
    (p.photo_path ? ' data-photo="' + esc(p.photo_path) + '"' : '') +
    '>📦</span>'
  );
}
