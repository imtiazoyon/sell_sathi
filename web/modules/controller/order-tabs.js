// UI-only grouping: preserve the authoritative SQL lifecycle and every order.
export const ORDER_TABS = Object.freeze([
  ['pending','Pending'], ['confirmed','Confirmed'], ['cancelled','Cancelled']
]);
export function orderGroup(order) {
  const stage = order?.fulfillment_version === 1 ? order.fulfillment_status : order?.status;
  if (stage === 'cancelled' || stage === 'returned' || order?.status === 'cancelled') return 'cancelled';
  if (['confirmed','packed','shipped','delivered','return_requested'].includes(stage) || order?.status === 'confirmed') return 'confirmed';
  return 'pending'; // Unknown/legacy statuses remain visible rather than disappearing.
}
export function partitionOrders(orders) {
  const groups = {pending:[],confirmed:[],cancelled:[]};
  for (const o of Array.isArray(orders) ? orders : []) if (o && typeof o === 'object') groups[orderGroup(o)].push(o);
  return groups;
}
let scope=null, tab=null, focus=null;
export function setOrderScope(next) {
  if (next !== scope) { scope=next;tab=null;focus=null; }
}
export function selectOrderTab(value) {
  if (!ORDER_TABS.some(([id])=>id===value)) return false;
  tab=value;focus=null;return true;
}
export function focusOrder(value) {
  if (Number.isSafeInteger(Number(value)) && Number(value)>0) focus=String(value);
}
export function activeOrderTab(rows) {
  const match=focus && rows.find(o=>String(o.id)===focus);
  if (match) tab=orderGroup(match);
  if (!tab) {
    const groups=partitionOrders(rows);
    tab=ORDER_TABS.find(([key])=>groups[key].length)?.[0] || 'pending';
  }
  return tab;
}
