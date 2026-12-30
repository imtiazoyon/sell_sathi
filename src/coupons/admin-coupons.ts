// Server remains authoritative for coupon eligibility, revision and usage.
type R=Record<string,unknown>;
const record=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const validCode=/^[A-Z0-9][A-Z0-9_-]{2,19}$/;
export const codeOf=(s:unknown)=>typeof s==='string'?s.trim().toUpperCase():'';
const integer=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const date=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export type CouponData={code:string;kind:'percent'|'fixed';value:number;min_subtotal:number;max_discount:number|null;starts_on:string;ends_on:string;max_uses:number;per_buyer_limit:number;active:boolean;revision:number};
export type Coupon=CouponData&{uses:number};
export type CouponView={rows:Coupon[]|null;editing:Coupon|null;error:string;loading:boolean;formEpoch:number};
function validate(raw:unknown):CouponData|null{
 const o=record(raw);if(!o||typeof o.code!=='string'||!validCode.test(o.code)||(o.kind!=='percent'&&o.kind!=='fixed')||
 !integer(o.value,1,o.kind==='percent'?100:100000000)||!integer(o.min_subtotal,0,100000000000)||
 !(o.max_discount===null||integer(o.max_discount,1,100000000000))||
 !date(o.starts_on)||!date(o.ends_on)||o.starts_on>o.ends_on||Date.parse(o.ends_on)-Date.parse(o.starts_on)>366*86400000||
 !integer(o.max_uses,1,100)||!integer(o.per_buyer_limit,1,o.max_uses)||typeof o.active!=='boolean'||!integer(o.revision,0,999999999999999))return null;
 return {code:o.code,kind:o.kind,value:o.value,min_subtotal:o.min_subtotal,max_discount:o.max_discount,starts_on:o.starts_on,ends_on:o.ends_on,max_uses:o.max_uses,per_buyer_limit:o.per_buyer_limit,active:o.active,revision:o.revision};
}
export function parseRows(raw:unknown):Coupon[]|null{
 if(!Array.isArray(raw)||raw.length>50)return null;
 const rows:Coupon[]=[],seen=new Set<string>();
 for(const x of raw){const o=record(x),p=validate(o);if(!o||!p||p.revision===0||!integer(o.uses,0,Number.MAX_SAFE_INTEGER)||seen.has(p.code))return null;
 seen.add(p.code);rows.push({...p,uses:o.uses})}
 return rows;
}
const day=(add=0,now=Date.now())=>new Date(now+(6+24*add)*3600000).toISOString().slice(0,10);
export function newCoupon(now=Date.now()):CouponData{return {code:'',kind:'percent',value:10,min_subtotal:0,max_discount:null,starts_on:day(0,now),ends_on:day(30,now),max_uses:20,per_buyer_limit:1,active:true,revision:0}}
function numberField(form:FormData,name:string):number{
 const raw=form.get(name);return typeof raw==='string'&&/^\d{1,15}$/.test(raw)?Number(raw):NaN;
}
export function prepareCoupon(form:FormData,editing:Coupon|null,rows:Coupon[]|null):CouponData{
 if(!rows)throw Error('Refresh coupons before saving.');
 const code=codeOf(form.get('code')),revision=numberField(form,'revision'),cap=form.get('max_discount');
 const p=validate({code,kind:form.get('kind'),value:numberField(form,'value'),min_subtotal:numberField(form,'min_subtotal'),max_discount:cap===''?null:numberField(form,'max_discount'),starts_on:form.get('starts_on'),ends_on:form.get('ends_on'),max_uses:numberField(form,'max_uses'),per_buyer_limit:numberField(form,'per_buyer_limit'),active:form.has('active'),revision});
 if(!p)throw Error('Coupon values or dates are outside allowed limits.');
 const latest=rows.find(x=>x.code===code);
 if(editing){if(p.code!==editing.code||p.revision!==editing.revision||latest?.revision!==editing.revision)throw Error('Coupon changed; reload and review.')}
 else if(p.revision!==0||latest)throw Error('Coupon already exists; reload and edit.');
 return p;
}
export function validReceipt(raw:unknown,p:CouponData):boolean{const o=record(raw);return o?.code===p.code&&o.revision===p.revision+1}
export function sameDraft(now:Coupon|null,before:Coupon|null){return now?.code===before?.code&&now?.revision===before?.revision}
