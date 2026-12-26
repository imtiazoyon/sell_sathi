// Read-only Home chart from the same paid-date analytics as the Market reports.
import { buildAnalytics } from '../../market-control/modules/analytics.js';
import { esc,nf } from './ui.js';
const periods=[7,30,90];
let days=30;
export function setHomeSalesDays(value){
  const n=Number(value);
  if (!periods.includes(n)) return false;
  days=n;return true;
}
export function buildHomeSales(snapshot,period=30,now=new Date()){
  const a=buildAnalytics(snapshot,period,now);
  const sold=a.soldSkus.filter(r=>r.units>0);
  const high=sold.slice(0,Math.min(5,Math.ceil(sold.length/2)));
  const low=sold.slice(Math.max(high.length,sold.length-5)).reverse();
  const paidIds=new Set(sold.map(r=>Number(r.id)));
  const active=(Array.isArray(snapshot?.products)?snapshot.products:[]).filter(p=>p.active===true);
  const unrecorded=active.filter(p=>!paidIds.has(Number(p.id))).length;
  return {high,low,unrecorded,activeCount:active.length,max:Math.max(1,...sold.map(r=>r.units)),analytics:a};
}
function bars(rows,max,label,kind){
  if(!rows.length)return '<div class="sales-chart-group"><h3>'+esc(label)+'</h3><p class="muted">তুলনার জন্য পর্যাপ্ত paid sale নেই।</p></div>';
  return '<div class="sales-chart-group '+kind+'"><h3>'+esc(label)+'</h3><div class="sales-chart-bars">'+rows.map(r=>{
    const width=Math.max(0,Math.min(100,r.units/max*100));
    return '<div class="sales-chart-row" data-sales-sku="'+esc(r.id)+'"><div class="sales-chart-label"><span>'+esc(r.title)+' <small>#'+esc(r.id)+'</small></span><b>'+nf.format(r.units)+' ইউনিট</b></div><div class="sales-chart-track" aria-hidden="true"><span style="width:'+width+'%"></span></div></div>';
  }).join('')+'</div></div>';
}
export function homeSalesChart(snapshot){
  const s=buildHomeSales(snapshot,days), a=s.analytics;
  const filters=periods.map(n=>'<button type="button" data-home-sales-days="'+n+'" aria-pressed="'+String(n===days)+'">'+nf.format(n)+' দিন</button>').join('');
  const empty=!s.high.length;
  return '<section class="panel home-sales-chart" aria-label="পণ্য বিক্রির তুলনা"><div class="sales-chart-head"><div><h2>পণ্য বিক্রির চার্ট</h2><p class="muted">নথিভুক্ত sample paid order · বিক্রিত ইউনিট</p></div><div class="sales-chart-periods" aria-label="সময়সীমা">'+filters+'</div></div>'+
  '<small>'+esc(a.from)+' থেকে '+esc(a.to)+' · বাংলাদেশ সময়</small>'+
  (empty?'<div class="sales-chart-empty"><strong>এ সময়ে কোনো তারিখসহ paid sale নেই।</strong><p>বিক্রির তথ্য জমা হলে এখানে বেশি ও কম বিক্রি হওয়া পণ্যের গ্রাফ আসবে।</p></div>':
  '<div class="sales-chart-grid">'+bars(s.high,s.max,'বেশি বিক্রি','sales-chart-high')+bars(s.low,s.max,'কম বিক্রি (বিক্রি হয়েছে এমন পণ্য)','sales-chart-low')+'</div>')+
  '<p class="sales-chart-note">'+nf.format(s.unrecorded)+'টি সক্রিয় SKU-তে এ সময়ে paid sale record নেই। এটি কম চাহিদার প্রমাণ নয়।'+(a.undatedPaid?' '+nf.format(a.undatedPaid)+'টি order-এর payment date অনুপস্থিত; চার্টে বাদ।':'')+'</p></section>';
}
