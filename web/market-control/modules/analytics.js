// Shared Controller-owned typed calculations and React view. The full paid SKU
// list is still returned for Home; only the detailed seller table slices top 8.
import {buildAnalytics} from '../../modules/controller/typed/market-analytics-model.js';
import {paintAnalytics,unmountAnalytics} from '../../modules/controller/typed/controller-business-react.js';
export {buildAnalytics,itemNet,amountDue,buildHomeMetrics} from '../../modules/controller/typed/market-analytics-model.js';
export {unmountAnalytics};
import {createStandaloneAnalytics} from '../../modules/controller/typed/standalone-analytics-runtime.js';
export const {analyticsView,mountAnalytics,handleAnalyticsClick,resetAnalytics}=createStandaloneAnalytics({buildAnalytics,paintAnalytics});
