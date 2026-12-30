import {createRoot, type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';

export type SalesPeriod = 7|30|90;
export interface SoldSku {id:number|string;title:string;units:number}
export interface AnalyticsChart {soldSkus:SoldSku[];from:string;to:string;undatedPaid:number}
export interface ChartSnapshot {products?: {id:number|string;active?:boolean}[]}
export const periods: readonly SalesPeriod[]=[7,30,90];
export const bn=new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
export function chartPeriod(value: unknown):SalesPeriod|null {
 const n=Number(value);
 return n===7||n===30||n===90?n:null;
}
export function buildChart(snapshot:ChartSnapshot|null|undefined,analytics:AnalyticsChart){
 const sold=analytics.soldSkus.filter(r=>r.units>0);
 const high=sold.slice(0,Math.min(5,Math.ceil(sold.length/2)));
 const low=sold.slice(Math.max(high.length,sold.length-5)).reverse();
 const paidIds=new Set(sold.map(r=>Number(r.id)));
 const active=(Array.isArray(snapshot?.products)?snapshot.products:[]).filter(p=>p.active===true);
 return {high,low,unrecorded:active.filter(p=>!paidIds.has(Number(p.id))).length,activeCount:active.length,max:Math.max(1,...sold.map(r=>r.units)),analytics};
}
type ChartData=ReturnType<typeof buildChart>;
function SalesBars({rows,max,label,kind}:{rows:SoldSku[];max:number;label:string;kind:string}){
 if(!rows.length)return <div className="sales-chart-group"><h3>{label}</h3><p className="muted">তুলনার জন্য পর্যাপ্ত paid sale নেই।</p></div>;
 return <div className={'sales-chart-group '+kind}><h3>{label}</h3><div className="sales-chart-bars">{rows.map(r=><div className="sales-chart-row" data-sales-sku={r.id} key={r.id}>
  <div className="sales-chart-label"><span>{r.title} <small>#{r.id}</small></span><b>{bn.format(r.units)} ইউনিট</b></div>
  <div className="sales-chart-track" aria-hidden="true"><span style={{width:Math.max(0,Math.min(100,r.units/max*100))+'%'}}/></div>
 </div>)}</div></div>;
}
export function HomeSalesChart({data:s,days}:{data:ChartData;days:SalesPeriod}){
 const a=s.analytics;
 return <section className="panel home-sales-chart" aria-label="পণ্য বিক্রির তুলনা">
  <div className="sales-chart-head"><div><h2>পণ্য বিক্রির চার্ট</h2><p className="muted">নথিভুক্ত sample paid order · বিক্রিত ইউনিট</p></div><div className="sales-chart-periods" aria-label="সময়সীমা">{periods.map(n=><button type="button" data-home-sales-days={n} aria-pressed={n===days} key={n}>{bn.format(n)} দিন</button>)}</div></div>
  <small>{a.from} থেকে {a.to} · বাংলাদেশ সময়</small>
  {!s.high.length?<div className="sales-chart-empty"><strong>এ সময়ে কোনো তারিখসহ paid sale নেই।</strong><p>বিক্রির তথ্য জমা হলে এখানে বেশি ও কম বিক্রি হওয়া পণ্যের গ্রাফ আসবে।</p></div>:<div className="sales-chart-grid"><SalesBars rows={s.high} max={s.max} label="বেশি বিক্রি" kind="sales-chart-high"/><SalesBars rows={s.low} max={s.max} label="কম বিক্রি (বিক্রি হয়েছে এমন পণ্য)" kind="sales-chart-low"/></div>}
  <p className="sales-chart-note">{bn.format(s.unrecorded)}টি সক্রিয় SKU-তে এ সময়ে paid sale record নেই। এটি কম চাহিদার প্রমাণ নয়।{a.undatedPaid? ' '+bn.format(a.undatedPaid)+'টি order-এর payment date অনুপস্থিত; চার্টে বাদ।':''}</p>
 </section>;
}
let root:Root|null=null;
export function unmountChart():void {if(root){root.unmount();root=null;}}
export function mountChart(container:HTMLElement,data:ChartData,days:SalesPeriod):void {
 unmountChart();root=createRoot(container);
 const activeRoot=root;
 flushSync(()=>activeRoot.render(<HomeSalesChart data={data} days={days}/>));
}
