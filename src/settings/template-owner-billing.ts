// Adapted from existing SalesSathi Market src/customer/orders.ts and
// src/seller/orders-runtime.ts, with UUIDs and integer minor currency units.
// Display is never authoritative; every mutation is checked by the scoped RPC.
export type Phase='pending'|'confirmed'|'packed'|'shipped'|'delivered'|'cancelled'|'return_requested'|'returned';
export type Action='confirm'|'pack'|'ship'|'deliver'|'cancel'|'buyer_cancel'|'pay'|'request_return'|'receive_return'|'receive_return_damaged'|'refund_preview';
type Order={id:string;status:string;fulfillment_status?:Phase;created_at:string;subtotal_minor:number;delivery_minor:number;discount_minor?:number;coupon_code?:string|null;total_minor:number;paid_at?:string|null;refund_at?:string|null;items:{name:string;variant:string;priceMinor:number;quantity:number}[]};
export const phase=(o:Order)=>(o.fulfillment_status??o.status) as Phase;
export const fmt=(n:number)=>'৳'+(n/100).toLocaleString('en-BD',{maximumFractionDigits:2});
export const label=(s:string)=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
export function orderActions(o:Order,owner:boolean):{action:Action;label:string;danger?:boolean}[]{
 const a:{action:Action;label:string;danger?:boolean}[]=[];const s=phase(o);const add=(action:Action,label:string,danger=false)=>a.push({action,label,danger});
 if(owner){
 if(s==='pending')add('confirm','Confirm order');
 if(s==='confirmed')add('pack','Mark packed');
 if(s==='packed')add('ship','Mark shipped');
 if(s==='shipped')add('deliver','Mark delivered');
 if(s==='delivered'&&!o.paid_at)add('pay','Record COD');
 if(['pending','confirmed','packed'].includes(s))add('cancel','Cancel order',true);
 if(['shipped','return_requested'].includes(s)){add('receive_return','Accept return + restock');add('receive_return_damaged','Accept return (no restock)')}
 if(s==='returned'&&o.paid_at&&!o.refund_at)add('refund_preview','Record refund');
 }else{if(['pending','confirmed'].includes(s))add('buyer_cancel','Cancel order',true);if(s==='delivered')add('request_return','Request return')}
 return a;
}
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function invoiceMarkup(o:Order,store:string){
 const ref=o.id.slice(0,8).toUpperCase(),receipt=!!o.paid_at&&!o.refund_at;
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>'+esc(store)+' invoice '+esc(ref)+'</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font:16px system-ui,sans-serif;max-width:720px;margin:40px auto;padding:20px;color:#192638}table{border-collapse:collapse;width:100%}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left}aside{padding:16px;background:#f5f6f8}h1{font-size:26px}@media print{body{margin:0;padding:0}}</style><body><h1>'+esc(store)+' · '+(receipt?'COD receipt':'Invoice')+'</h1><p>Order #'+esc(ref)+' · '+esc(new Date(o.created_at).toLocaleString('en-BD',{timeZone:'Asia/Dhaka'}))+'</p><aside>Sample order. Not a tax invoice. No money or actual shipment.</aside><p>Status: '+esc(label(phase(o)))+'<br>Payment: '+(o.paid_at?'COD recorded (sample)':'Not paid')+(o.refund_at?'<br>Refund recorded (sample)':'')+'</p><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>'+o.items.map(i=>'<tr><td>'+esc(i.name)+' · '+esc(i.variant)+'</td><td>'+esc(i.quantity)+'</td><td>'+esc(fmt(i.priceMinor))+'</td><td>'+esc(fmt(i.quantity*i.priceMinor))+'</td></tr>').join('')+'</tbody></table><p>Subtotal: '+esc(fmt(o.subtotal_minor))+'<br>Delivery: '+esc(fmt(o.delivery_minor))+(o.discount_minor?'<br>Discount '+esc(o.coupon_code??'')+': −'+esc(fmt(o.discount_minor)):'')+'<br><strong>Total: '+esc(fmt(o.total_minor))+'</strong></p>'+(o.paid_at?'<p>COD recorded: '+esc(fmt(o.total_minor))+'</p>':'')+(o.refund_at?'<p>Refund recorded: '+esc(fmt(o.total_minor))+'</p>':'')+'</body></html>';
}
export function downloadInvoice(o:Order,store:string){
 const url=URL.createObjectURL(new Blob([invoiceMarkup(o,store)],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='SalesSathi-invoice-'+o.id.slice(0,8)+'.html';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
