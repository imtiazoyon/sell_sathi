// Local main-shop units are paisa. Market product IDs and money units are not reused.
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const rows=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const int=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
export function idOf(x:unknown):number|null{const n=typeof x==='number'?x:typeof x==='string'&&/^[1-9]\d*$/.test(x)?Number(x):NaN;return int(n,1,Number.MAX_SAFE_INTEGER)?n:null}
export const photoPath=(shop:number,product:number)=>shop+'/'+product+'.jpg';
export type Product={id:number;name:string;price_paisa:number;stock:number;active:boolean;photo_path:string|null};
export type Order={id:number;customer_name:string;status:'pending'|'confirmed'|'cancelled';paid:boolean;items:{product_id:number;product_name:string;qty:number;unit_price_paisa:number}[]};
export function productsFor(raw:unknown,shop:unknown):Product[]{
 const sid=idOf(shop);if(!sid)return [];
 return rows(raw).flatMap(x=>{const p=rec(x),id=idOf(p?.id);if(!p||!id||typeof p.name!=='string'||!int(p.price_paisa,0,100000000)||!int(p.stock,0,Number.MAX_SAFE_INTEGER)||typeof p.active!=='boolean')return [];
 return [{id,name:p.name,price_paisa:p.price_paisa,stock:p.stock,active:p.active,photo_path:p.photo_path===photoPath(sid,id)?p.photo_path:null}]});
}
export function ordersFor(raw:unknown):Order[]{
 return rows(raw).flatMap(x=>{const o=rec(x),id=idOf(o?.id);if(!o||!id||typeof o.customer_name!=='string'||(o.status!=='pending'&&o.status!=='confirmed'&&o.status!=='cancelled')||typeof o.paid!=='boolean'||!Array.isArray(o.items))return [];
 const items=o.items.flatMap(x=>{const i=rec(x),pid=idOf(i?.product_id);return i&&pid&&typeof i.product_name==='string'&&int(i.qty,1,1000000)&&int(i.unit_price_paisa,0,100000000)?[{product_id:pid,product_name:i.product_name,qty:i.qty,unit_price_paisa:i.unit_price_paisa}]:[]});
 if(items.length!==o.items.length)return [];
 return [{id,customer_name:o.customer_name,status:o.status,paid:o.paid,items}];
 });
}
const name=(value:FormDataEntryValue|null)=>{const s=typeof value==='string'?value.trim():'';if(!s||s.length>160)throw Error('সঠিক নাম লিখুন।');return s};
function numberField(f:FormData,n:string,min:number,max:number){const raw=f.get(n),v=typeof raw==='string'&&/^\d+$/.test(raw)?Number(raw):NaN;if(!int(v,min,max))throw Error('সঠিক পরিমাণ লিখুন।');return v}
export const productRevision=(p:Product|null)=>p?JSON.stringify([p.id,p.name,p.price_paisa,p.stock,p.active]):'new';
export function productPayload(f:FormData,shop:unknown,product:Product|null){
 const sid=idOf(shop),raw=f.get('price');
 if(!sid||typeof raw!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('সঠিক দাম লিখুন।');
 const price=Math.round(Number(raw)*100);if(!int(price,0,100000000))throw Error('সঠিক দাম লিখুন।');
 return {p_shop:sid,p_name:name(f.get('name')),p_price_paisa:price,p_stock:numberField(f,'stock',0,1000000),p_product:product?.id??null};
}
export function orderPayload(f:FormData,shop:unknown,products:Product[]){
 const sid=idOf(shop),product=idOf(f.get('product'));if(!sid||!product||!products.some(p=>p.id===product&&p.active))throw Error('পণ্য পাওয়া যায়নি।');
 return {p_shop:sid,p_customer:name(f.get('name')),p_items:[{product_id:product,quantity:numberField(f,'qty',1,1000)}]};
}
export type OrderAction='confirm'|'cancel'|'record_payment';
export function actionAllowed(o:Order,a:unknown):a is OrderAction{return (a==='confirm'&&o.status==='pending')||(a==='record_payment'&&o.status==='confirmed'&&!o.paid)||(a==='cancel'&&o.status!=='cancelled')}
export const orderRevision=(o:Order)=>JSON.stringify([o.id,o.status,o.paid]);
const nf=new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
export const format=nf.format.bind(nf);
export const money=(p:number)=>'৳'+format(p/100);
export function orderTotal(o:Order){return o.items.reduce((s,i)=>s+i.qty*i.unit_price_paisa,0)}
