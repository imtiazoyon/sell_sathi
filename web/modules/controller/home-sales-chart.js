// Legacy controller bridge; typed React chart owns the rendered chart only.
import {buildAnalytics} from '../../market-control/modules/analytics.js';
import {buildChart,chartPeriod,mountChart,unmountChart} from './typed/home-sales-react.js';
let days=30;
export function setHomeSalesDays(value){
 const n=chartPeriod(value);if(n===null)return false;
 days=n;return true;
}
export function buildHomeSales(snapshot,period=30,now=new Date()){
 return buildChart(snapshot,buildAnalytics(snapshot,period,now));
}
export function homeSalesChart(){return '<div data-home-sales-react></div>';}
export function mountHomeSales(snapshot){
 const host=document.querySelector('[data-home-sales-react]');
 if(host)mountChart(host,buildHomeSales(snapshot,days),days);
}
export const unmountHomeSales=unmountChart;
