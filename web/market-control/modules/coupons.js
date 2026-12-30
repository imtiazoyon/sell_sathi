// Sample coupons: only the server can quote or apply a discount. No payment gateway.
import {state} from './state.js';
import {rpc} from './api.js';
import {esc,money,run,toast} from './ui.js';
import {orderScope} from './orders.js';
import {parseRows,prepareCoupon,validReceipt,sameDraft,paintCoupons,unmountCoupons} from '../../modules/controller/typed/admin-coupons-react.js';

const scope=()=>state.role&&state.data?.email ? state.role+':'+state.data.email : null;
const codeOf=v=>String(v||'').trim().toUpperCase();
const normalizeLine=i=>({id:Number(i.id),quantity:Number(i.quantity),price:Number(i.price),variant_family:i.variant_family??null,variant_size:i.variant_size??null,variant_color:i.variant_color??null});
const fingerprint=lines=>JSON.stringify(lines.map(normalizeLine).sort((a,b)=>a.id-b.id));
let applied=null;
function currentLines(){
 return Object.entries(state.cart||{}).map(([id,quantity])=>{
  const p=state.data?.products?.find(x=>Number(x.id)===Number(id));
  if(!p||!p.active||!Number.isInteger(quantity)||quantity<1||quantity>p.stock)throw Error('Cart changed. Review your items.');
  return normalizeLine({...p,quantity});
 });
}
function quoteFor(lines,rawCode=null){
 if(!applied||state.role!=='buyer'||!scope()||scope()!==applied.scope||fingerprint(lines)!==applied.fingerprint)return null;
 if(rawCode!==null&&codeOf(rawCode)!==applied.quote.coupon_code)return null;
 return applied.quote;
}
export function checkoutCouponDiscount(lines,online=false){
 return online?0:Number(quoteFor(lines)?.discount_amount||0);
}
export function checkoutCouponMarkup(lines,online=false){
 const q=quoteFor(lines);
 return '<section id="couponControls" '+(online?'hidden':'')+' aria-label="Sample COD coupon" style="margin:12px 0"><label for="checkoutCouponCode">Coupon code (optional, demo COD)</label><div class="row" style="flex-wrap:wrap;gap:8px"><input id="checkoutCouponCode" name="coupon_entry" autocomplete="off" maxlength="20" placeholder="Enter seller coupon" value="'+esc(q?.coupon_code||'')+'"><button type="button" data-apply-coupon>Apply</button><button type="button" data-remove-coupon '+(q?'':'hidden')+'>Remove</button></div><p id="checkoutCouponMessage" class="muted" aria-live="polite">'+(q?'Applied '+esc(q.coupon_code)+'. No actual payment.':'Seller-issued coupons apply to item subtotal, not delivery.')+'</p></section>';
}
export function updateCouponSummary(form){
 if(form?.dataset.form!=='delivery-checkout')return;
 const online=form.elements.payment_method.value==='online_preview',control=form.querySelector('#couponControls');
 if(control)control.hidden=online;
 let q=null;
 if(!online){try{q=quoteFor(currentLines(),form.elements.coupon_entry?.value||'')}catch{}}
 const discount=Number(q?.discount_amount||0);
 const row=form.querySelector('#checkoutDiscountLine'),val=form.querySelector('#checkoutDiscount'),total=form.querySelector('#checkoutTotal');
 if(row)row.hidden=online||!q;
 if(val)val.textContent='−'+money(discount);
 if(total){
  const district=form.elements.district.value,fee=online?0:district?district==='Dhaka'?60:120:null;
  total.textContent=fee===null?'Select district':money(Number(total.dataset.subtotal)+fee-discount);
 }
 const message=form.querySelector('#checkoutCouponMessage'),input=form.elements.coupon_entry,remove=form.querySelector('[data-remove-coupon]');
 if(message)message.textContent=q?'Applied '+q.coupon_code+'. No actual payment.':input?.value.trim()?'Apply coupon before placing the order.':'Seller-issued coupons apply to item subtotal, not delivery.';
 if(remove)remove.hidden=!input?.value&&!(applied&&applied.scope===scope());
}
export function checkoutCouponParams(form,lines,method){
 if(method==='online_preview')return {};
 const code=codeOf(form.elements.coupon_entry?.value);
 if(!code)return {};
 const q=quoteFor(lines,code);
 if(!q)throw Error('Apply the coupon again or remove it before checkout.');
 return {coupon_code:q.coupon_code,coupon_revision:q.coupon_revision,discount_quote:q.discount_amount};
}
export function clearCheckoutCoupon(){applied=null;}
export function handleCouponInput(e){
 if(e.target.id==='checkoutCouponCode'){updateCouponSummary(e.target.form);return true;}return false;
}
function applyCheckoutCoupon(button){
 const form=button.closest('form');if(state.role!=='buyer'||form?.dataset.form!=='delivery-checkout')return;
 run(async()=>{
  if(form.elements.payment_method.value!=='cod_preview')throw Error('Coupons are for demo COD only.');
  const raw=codeOf(form.elements.coupon_entry.value),lines=currentLines(),before=scope();
  if(!/^[A-Z0-9][A-Z0-9_-]{2,19}$/.test(raw))throw Error('Enter a valid coupon code.');
  applied=null;updateCouponSummary(form);
  try{
   const q=await rpc('account_coupon_quote',{p_code:raw,p_items:lines},true);
   if(before!==scope()||state.role!=='buyer'||!form.isConnected)return;
   const subtotal=lines.reduce((t,i)=>t+i.price*i.quantity,0);
   if(q?.coupon_code!==raw||!Number.isSafeInteger(q.coupon_revision)||q.coupon_revision<1||
    !Number.isSafeInteger(q.discount_amount)||q.discount_amount<1||q.discount_amount>subtotal||q.subtotal!==subtotal)throw Error('Coupon quote unavailable.');
   applied={scope:before,fingerprint:fingerprint(lines),quote:q};form.elements.coupon_entry.value=raw;updateCouponSummary(form);toast('Sample coupon applied.');
  }catch(e){updateCouponSummary(form);throw e;}
 });
}

// Admin-only scoped cache, captured draft, and typed React mount.
let adminCache=null,pendingSave=null,host=null;
function cache(){
 const current=orderScope();if(!current)return null;
 if(!adminCache||adminCache.scope!==current){adminCache={scope:current,rows:null,editing:null,error:'',loading:false,formEpoch:0};pendingSave=null;}
 return adminCache;
}
const inScope=c=>c===adminCache&&orderScope()===c.scope;
export function resetCouponState(){unmountCouponAdmin();adminCache=null;pendingSave=null;applied=null;}
export const clearCouponState=resetCouponState;
export function unmountCouponAdmin(){unmountCoupons();host=null}
function paint(c){
 if(host?.isConnected&&inScope(c))paintCoupons(host,c);
}
async function fetchAdmin(c){
 if(!c||c.loading||!inScope(c))return;
 c.loading=true;c.error='';paint(c);
 try{
  const rows=parseRows(await rpc('account_coupons',{},true,()=>inScope(c)));
  if(!rows)throw Error('Coupon list unavailable.');
  if(inScope(c))c.rows=rows;
 }catch(e){if(inScope(c)){c.error=e.message||'Could not load coupons.';c.rows=null;}}
 finally{c.loading=false;paint(c);}
}
export function couponAdminView(){return '<div data-admin-coupons-react></div>';}
export function mountCouponAdmin(parent){
 const node=parent?.querySelector('[data-admin-coupons-react]');if(!node)return;
 host=node;const c=cache();paintCoupons(node,c);
 if(c&&c.rows===null&&!c.loading&&!c.error)queueMicrotask(()=>{if(inScope(c)&&host?.isConnected&&!c.rows&&!c.loading&&!c.error)void fetchAdmin(c)});
}
export function handleCouponClick(e,d){
 if(d.applyCoupon!==undefined){applyCheckoutCoupon(e.target.closest('button'));return true;}
 if(d.removeCoupon!==undefined){
  const form=e.target.closest('form');if(form?.dataset.form==='delivery-checkout'){clearCheckoutCoupon();form.elements.coupon_entry.value='';updateCouponSummary(form);}return true;
 }
 if(d.refreshCoupons!==undefined){
  const c=cache();if(c)run(async()=>{c.editing=null;c.formEpoch++;pendingSave=null;await fetchAdmin(c);});return true;
 }
 if(d.editCoupon!==undefined||d.newCoupon!==undefined){
  const c=cache();if(c&&c.rows&&!c.loading){
   c.editing=d.editCoupon?(c.rows.find(x=>x.code===d.editCoupon)??null):null;
   c.error='';c.formEpoch++;pendingSave=null;paint(c);
  }return true;
 }
 return false;
}
export function handleCouponSubmit(form,d){
 if(form.dataset.form!=='coupon-save')return false;
 const c=cache();if(!c||c.loading||!form.reportValidity()||!host?.contains(form))return true;
 const draft=c.editing;
 run(async()=>{
  const p=prepareCoupon(d,draft,c.rows);
  const guard=()=>inScope(c)&&sameDraft(c.editing,draft);
  if(!guard())throw Error('Coupon changed; reload and review.');
  const fp=JSON.stringify([c.scope,p]);if(!pendingSave||pendingSave.fp!==fp)pendingSave={fp,key:crypto.randomUUID()};
  const receipt=pendingSave;
  try{
   const result=await rpc('account_coupon_save',{p_data:p,p_key:receipt.key},true,guard);
   if(!validReceipt(result,p))throw Error('Coupon receipt unavailable; refresh and review.');
   if(!guard())return;
   if(pendingSave===receipt)pendingSave=null;c.editing=null;c.formEpoch++;await fetchAdmin(c);
   if(inScope(c))toast('Sample coupon saved.');
  }catch(e){if(inScope(c)){c.error=e.message||'Coupon save failed.';paint(c);}throw e;}
 });return true;
}
