// Small DOM, format and status helpers shared by the dashboard.

export const $ = (id) => document.getElementById(id);
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

export const nf = new Intl.NumberFormat('bn-BD', { maximumFractionDigits: 2 }),
  money = (p) => '৳' + nf.format(Number(p) / 100);

export function note(text = '') {
  const n = $('status');
  n.hidden = !text;
  n.textContent = text;
}

export function show(view) {
  for (const id of ['auth', 'recovergate', 'resetgate', 'shopgate', 'layout'])
    $(id).hidden = id !== view;
}

export function formField(name, label, type = 'text', extra = '') {
  return (
    '<label>' +
    label +
    '<input name="' +
    name +
    '" type="' +
    type +
    '" required ' +
    extra +
    '></label>'
  );
}
