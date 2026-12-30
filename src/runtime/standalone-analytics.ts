import type {buildAnalytics} from '../business/market-analytics.js';
import type {paintAnalytics} from '../ui/controller-business.js';
export function createStandaloneAnalytics(p:{buildAnalytics:typeof buildAnalytics;paintAnalytics:typeof paintAnalytics}){
 let selectedDays=30;
 function analyticsView(){return '<div data-market-analytics-react></div>'}
 function mountAnalytics(host:HTMLElement|null,snapshot:unknown,connected=true,owner=true){const node=host?.querySelector<HTMLElement>('[data-market-analytics-react]');if(node)p.paintAnalytics(node,connected?p.buildAnalytics(snapshot,selectedDays):null,owner);}
 function handleAnalyticsClick(d:DOMStringMap,render:()=>void){const days=Number(d.analyticsDays);if(![7,30,90].includes(days))return false;selectedDays=days;render();return true;}
 function resetAnalytics(){selectedDays=30;}
 return {analyticsView,mountAnalytics,handleAnalyticsClick,resetAnalytics};
}
