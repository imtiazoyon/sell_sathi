// Read-only analysis of the complete, already authorized Market snapshot.
// Calendar dates are Asia/Dhaka; no customer identity or purchase mutation is used.
export const PERIODS = [7, 30, 90] as const;
export type Period=typeof PERIODS[number];
type RecordValue=Record<string,unknown>;
const record=(v:unknown):RecordValue=>v!==null&&typeof v==='object'?v as RecordValue:{};
const records=(v:unknown):RecordValue[]=>Array.isArray(v)?v.map(record):[];
const date=(v:unknown)=>new Date(v instanceof Date?v.getTime():v===null?0:typeof v==='number'?v:typeof v==='boolean'?Number(v):String(v));
type Row={id:number;title:string;category:string;stock:number|null;units:number;previous:number;today:number;undated:number;series:Map<string,number>};
export const filters=['all','review','low','unknown','monitor'] as const;
export type Filter=typeof filters[number];
const dateFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});
const day = 86400000;
function dateKey(input:unknown) {
  const d = date(input);
  if (input === null || input === undefined || input === '' || !Number.isFinite(d.getTime()))
    return null;
  const p = Object.fromEntries(dateFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return p.year + '-' + p.month + '-' + p.day;
}
const offset = (key:string, n:number) =>
  new Date(Date.parse(key + 'T00:00:00Z') + n * day).toISOString().slice(0, 10);
export const validId = (id:unknown):id is number => typeof id==='number' && Number.isSafeInteger(id) && id > 0;
const quantity=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v);
function classify(row:Omit<Row,'series'>&{saleDays:number}, days:number):{code:Exclude<Filter,'all'>;label:string;rank:number;pace:number|null} {
  // This is a stock review flag, not a forecast or automated buying suggestion.
  // Sale counts cover calendar dates, not verified days in stock.
  const demand = row.units + row.today;
  const observed = row.saleDays >= 3 && row.undated === 0;
  const pace = observed ? row.units / days : null;
  const scenario = pace !== null && pace > 0 ? 7 * pace : null;
  if (row.stock === null) return { code: 'unknown', label: 'স্টক তথ্য অজানা', rank: 2, pace: null };
  if ((row.stock <= 5 && demand > 0) || (scenario !== null && row.stock < scenario))
    return { code: 'review', label: 'কেনার আগে স্টক পর্যালোচনা', rank: 0, pace };
  if (row.stock <= 5) return { code: 'low', label: 'কম স্টক, চাহিদা যাচাই করুন', rank: 1, pace };
  if (!observed)
    return { code: 'unknown', label: 'পর্যাপ্ত বিক্রির ইতিহাস নেই', rank: 2, pace: null };
  return { code: 'monitor', label: 'বর্তমান স্টক পর্যবেক্ষণ', rank: 3, pace };
}
export function buildRestock(input:unknown = {}, requested:number = 30, now:unknown = new Date()) {
  const snapshot=record(input),days:Period=PERIODS.find(x=>x===requested)??30;
  const today = dateKey(now);
  if (!today) throw Error('Invalid analysis date');
  const keys = Array.from({ length: days }, (_, i) => offset(today, i - days));
  const previousFrom = offset(today, -2 * days),
    from = keys[0],
    to = keys[keys.length-1];
  const nowMs = date(now).getTime();
  const products=records(snapshot.products), orders=records(snapshot.orders), audit=records(snapshot.audit);
  const rows=new Map<number,Row>();
  for(const p of products){
    if(p.active!==true||p.deleted_at||!validId(p.id))continue;
    rows.set(p.id,{id:p.id,title:String(p.title??'Product'),category:String(p.category??''),stock:quantity(p.stock)&&p.stock>=0?p.stock:null,units:0,previous:0,today:0,undated:0,series:new Map(keys.map(k=>[k,0]))});
  }
  // Audit contains only recent history. Use an exact legacy payment record if present;
  // never infer payment date using creation time, another order, or missing audit.
  const legacyDates = new Map<number,unknown>();
  for (const entry of audit) {
    const orderId=record(entry.result).order_id;
    if (entry?.kind !== 'pay' || !validId(orderId) || !dateKey(entry.created_at))
      continue;
    const old = legacyDates.get(orderId);
    if (old === undefined) legacyDates.set(orderId, entry.created_at);
    else if (date(old).getTime() !== date(entry.created_at).getTime())
      legacyDates.set(orderId, null);
  }
  const totalSeries = new Map(keys.map((k) => [k, 0]));
  let undatedOrders = 0,
    invalidItems = 0,
    todayUnits = 0,
    previousUnits = 0,
    recordedOrders = 0,
    excludedUnresolved = 0;
  for (const o of orders) {
    if (!o || o.paid !== true || o.status !== 'confirmed') continue;
    if (o.refund_status && o.refund_status !== 'none') {
      excludedUnresolved++;
      continue;
    }
    if (o.fulfillment_version === 1 && o.fulfillment_status !== 'delivered') {
      excludedUnresolved++;
      continue;
    }
    if (o.fulfillment_version !== 0 && o.fulfillment_version !== 1) continue;
    let payment:unknown;
    if (o.fulfillment_version === 1) {
      const payments = Array.isArray(o.fulfillment_events)
        ? records(o.fulfillment_events).filter((e) => e.event === 'cod_recorded_preview')
        : [];
      // Multiple events mean the source date cannot be trusted for time-series.
      if (payments.length === 1) payment = payments[0].at;
    } else payment = validId(o.id)?legacyDates.get(o.id):undefined;
    const k = dateKey(payment);
    const known = k !== null && date(payment).getTime() <= nowMs;
    if (!known) undatedOrders++;
    if (known && k !== null && k >= from && k <= to) recordedOrders++;
    if (!Array.isArray(o.items)) {
      invalidItems++;
      continue;
    }
    for (const item of records(o.items)) {
      if (
        !item ||
        !validId(item.product_id) ||
        !quantity(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 99
      ) {
        invalidItems++;
        continue;
      }
      const row = rows.get(item.product_id);
      if (!row) continue; // Active current catalog scope only; deleted/hidden SKU quantities excluded.
      if (!known || k===null) {
        row.undated += item.quantity;
        continue;
      }
      if (k === today) {
        row.today += item.quantity;
        todayUnits += item.quantity;
      } else if (k >= from && k <= to) {
        row.units += item.quantity;
        row.series.set(k, (row.series.get(k)??0) + item.quantity);
        totalSeries.set(k, (totalSeries.get(k)??0) + item.quantity);
      } else if (k >= previousFrom && k < from) {
        row.previous += item.quantity;
        previousUnits += item.quantity;
      }
    }
  }
  const productsList = [...rows.values()]
    .map((row) => {
      const series = [...row.series].map(([date, units]) => ({ date, units }));
      const result = { ...row, series, saleDays: series.filter((d) => d.units > 0).length };
      return { ...result, ...classify(result, days) };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        b.units + b.today - (a.units + a.today) ||
        (a.stock ?? Infinity) - (b.stock ?? Infinity) ||
        a.id - b.id
    );
  const totalUnits = [...totalSeries.values()].reduce((a, b) => a + b, 0);
  return {
    days,
    from,
    to,
    today,
    previousFrom,
    previousTo: offset(from, -1),
    products: productsList,
    series: [...totalSeries].map(([date, units]) => ({ date, units })),
    totalUnits,
    previousUnits,
    todayUnits,
    recordedOrders,
    undatedOrders,
    invalidItems,
    excludedUnresolved
  };
}
export type Analysis=ReturnType<typeof buildRestock>;
export type RestockState={scope:string|null;days:Period;filter:Filter;query:string;selected:number|null;limit:number};
export const initialRestock=(scope:string|null=null):RestockState=>({scope,days:30,filter:'all',query:'',selected:null,limit:20});
export function scopeRestock(state:RestockState,scope:string):RestockState{return state.scope===scope?state:initialRestock(scope)}
export function filterRestock(a:Analysis,ui:RestockState){
 const q=ui.query.trim().toLowerCase();
 return a.products.filter(p=>(ui.filter==='all'||p.code===ui.filter)&&(!q||[p.title,p.category,String(p.id)].some(v=>v.toLowerCase().includes(q))));
}
export function restockClick(ui:RestockState,d:Record<string,unknown>):RestockState|null{
 const period=PERIODS.find(x=>x===Number(d.restockDays)),filter=filters.find(x=>x===d.restockFilter),id=Number(d.restockProduct);
 if(period)return {...ui,days:period,limit:20};
 if(filter)return {...ui,filter,limit:20,selected:null};
 if(d.restockProduct!==undefined&&validId(id))return {...ui,selected:id};
 if(d.restockClose!==undefined)return {...ui,selected:null};
 if(d.restockMore!==undefined)return {...ui,limit:ui.limit+20};
 return null;
}
export const restockSearch=(ui:RestockState,q:unknown):RestockState=>({...ui,query:String(q??'').slice(0,120),limit:20,selected:null});
