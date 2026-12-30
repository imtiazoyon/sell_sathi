// Shared Controller-owned typed calculations and React view. The full paid SKU
// list is still returned for Home; only the detailed seller table slices top 8.
import {buildAnalytics} from '../../modules/controller/typed/market-analytics-model.js';
import {paintAnalytics,unmountAnalytics} from '../../modules/controller/typed/controller-business-react.js';
export {buildAnalytics,itemNet,amountDue,buildHomeMetrics} from '../../modules/controller/typed/market-analytics-model.js';
export {unmountAnalytics};
let selectedDays=30;
export function analyticsView(){return '<div data-market-analytics-react></div>';}
export function mountAnalytics(host,snapshot,connected=true,owner=true){
 const node=host?.querySelector('[data-market-analytics-react]');
 if(node)paintAnalytics(node,connected?buildAnalytics(snapshot,selectedDays):null,owner);
}
export function handleAnalyticsClick(d,render){const days=Number(d.analyticsDays);if(![7,30,90].includes(days))return false;selectedDays=days;render();return true;}
export function resetAnalytics(){selectedDays=30;}
