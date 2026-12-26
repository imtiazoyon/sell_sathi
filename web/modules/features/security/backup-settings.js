import { rpc } from '../../../market-control/modules/api.js';
import { activeStore, storeGeneration, sameStore } from '../../../market-control/modules/config.js';
import {
  encryptSnapshot,
  decryptSnapshot,
  validateSnapshot,
  maxBackupFileBytes
} from '../../../backup-crypto.js';
const pass = (name, label) =>
  '<label>' +
  label +
  '<input type="password" name="' +
  name +
  '" autocomplete="new-password" minlength="12" maxlength="128" required></label>';
export function backupSettings(connected) {
  return (
    '<section class="panel" id="controller-backup"><h2>Backup ও নিরাপত্তা</h2><p>সংযুক্ত Market-এর সীমিত ব্যবসায়িক Recovery File নিজের ডিভাইসে এনক্রিপ্ট করে রাখুন। এটি পূর্ণ Database Backup নয়।</p><p class="muted">পণ্য, স্টক, ভ্যারিয়েন্ট, মূল্য, খরচের পরিমাণ, কুপন, অর্ডারের পরিচয়বিহীন হিসাব ও AI পছন্দ থাকবে। Customer-এর নাম, ঠিকানা, ফোন, চ্যাট, Login, Staff, ছবির ফাইল, খরচের বর্ণনা ও অন্য Website-এর ডেটা থাকবে না।</p><p class="muted">নিয়মিত আলাদা নিরাপদ স্থানে কপি রাখুন। Backup passphrase ভুলে গেলে ফাইল খোলা যাবে না। নিজের Account password ব্যবহার করবেন না। কোনো Live Restore বাটন নেই।</p>' +
    (!connected
      ? '<p>Backup নিতে যাচাইকৃত Market admin সংযোগ প্রয়োজন।</p>'
      : '<form class="form" data-backup-form="export"><h3>নতুন Recovery File</h3>' +
        pass('passphrase', 'নতুন আলাদা passphrase (কমপক্ষে ১২ অক্ষর)') +
        pass('confirm', 'আবার passphrase') +
        '<label style="display:flex;align-items:center;gap:.6rem"><input type="checkbox" name="ack" style="width:auto" required>এটি এনক্রিপ্টেড সীমিত Recovery File; পূর্ণ DB backup নয়।</label><button class="primary" type="submit">Encrypted backup ডাউনলোড</button></form>' +
        '<details class="channel-details"><summary>আগের Backup যাচাই</summary><p class="muted">ফাইল ও passphrase শুধু এই browser-এ পরীক্ষা হবে। Server-এ পাঠানো বা Restore করা হবে না।</p><form class="form" data-backup-form="verify"><label>Encrypted file<input name="file" type="file" accept=".ssbackup,application/json" required></label>' +
        pass('passphrase', 'Backup passphrase') +
        '<button type="submit">ফাইল যাচাই</button></form></details><p data-backup-status role="status" aria-live="polite"></p>') +
    '<p class="muted">পূর্ণ project backup ও isolated restore করার জন্য আলাদা database/storage backup প্রয়োজন।</p></section>'
  );
}
const summarize = (s) => {
  const fmt = (n) => new Intl.NumberFormat('bn-BD').format(n);
  return (
    'পণ্য ' +
    fmt(s.products) +
    ' (সক্রিয় ' +
    fmt(s.activeProducts) +
    '), স্টক ' +
    fmt(s.stock) +
    ', অর্ডার ' +
    fmt(s.orders) +
    ', আইটেম ' +
    fmt(s.items) +
    ', খরচ ' +
    fmt(s.expenses) +
    ', কুপন ' +
    fmt(s.coupons) +
    ' · ' +
    new Date(s.exportedAt).toLocaleString('bn-BD', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Dhaka'
    })
  );
};
export function bindBackupSettings(connected) {
  const el = document.querySelector('#controller-backup'),
    status = el?.querySelector('[data-backup-status]');
  if (!el || !status) return;
  let busy = false;
  el.addEventListener('submit', async (ev) => {
    const f = ev.target.closest('form[data-backup-form]');
    if (!f) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (busy || !connected()) return;
    const d = new FormData(f),
      kind = f.dataset.backupForm,
      passphrase = String(d.get('passphrase') || ''),
      source = activeStore().id,
      epoch = storeGeneration();
    const current = () => el.isConnected && sameStore(source, epoch) && connected();
    const requireCurrent = () => {
      if (!current()) throw new Error('Market changed');
    };
    if (kind === 'export' && (String(d.get('confirm')) !== passphrase || !d.has('ack'))) {
      status.textContent = 'Passphrase দুইবার একই দিন এবং সীমিত backup নিশ্চিত করুন।';
      return;
    }
    if (!globalThis.crypto?.subtle) {
      status.textContent =
        'এই browser-এ নিরাপদ encryption সমর্থিত নয়। HTTPS ও নতুন browser ব্যবহার করুন।';
      return;
    }
    // Do not keep passwords in form fields while work is in progress.
    const file = d.get('file');
    f.reset();
    busy = true;
    el.setAttribute('aria-busy', 'true');
    const buttons = [...el.querySelectorAll('button')];
    for (const b of buttons) b.disabled = true;
    status.textContent =
      kind === 'export' ? 'Market যাচাই ও encryption চলছে…' : 'স্থানীয় file যাচাই চলছে…';
    try {
      if (kind === 'export') {
        const snapshot = await rpc('controller_backup_snapshot');
        requireCurrent();
        const summary = validateSnapshot(snapshot),
          encrypted = await encryptSnapshot(snapshot, passphrase);
        requireCurrent();
        const blob = new Blob([encrypted], { type: 'application/json' }),
          url = URL.createObjectURL(blob),
          link = document.createElement('a');
        link.href = url;
        link.download =
          'salessathi-recovery-' +
          new Date(snapshot.exported_at).toISOString().slice(0, 10) +
          '.ssbackup';
        link.hidden = true;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        status.textContent =
          'Encrypted file তৈরি হয়েছে। Downloads-এ সেভ হয়েছে কি না দেখুন। ' + summarize(summary);
      } else if (kind === 'verify') {
        if (!file || file.size < 1 || file.size > maxBackupFileBytes)
          throw new Error('Invalid size');
        const snapshot = await decryptSnapshot(await file.text(), passphrase);
        requireCurrent();
        status.textContent =
          'Encryption ও ডেটার সম্পর্ক যাচাই সফল। কোনো Live Restore হয়নি। ' +
          summarize(validateSnapshot(snapshot));
      }
    } catch (e) {
      if (current())
        status.textContent =
          kind === 'export'
            ? 'Backup তৈরি হয়নি। সংযোগ, passphrase ও অনুমতি যাচাই করে আবার চেষ্টা করুন।'
            : 'Backup যাচাই হয়নি। ভুল passphrase, অসম্পূর্ণ বা পরিবর্তিত file হতে পারে।';
    } finally {
      busy = false;
      if (el.isConnected) {
        el.removeAttribute('aria-busy');
        for (const b of buttons) b.disabled = false;
      }
    }
  });
}
