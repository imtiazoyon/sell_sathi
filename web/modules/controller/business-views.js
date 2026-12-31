// Connected Market dashboard, finance, stock, order and Settings view composition.
import { esc, nf } from './ui.js';
import {paintHome,unmountHome} from './typed/controller-business-react.js';
import { channels } from './inbox-views.js';
import { controllerState } from './state.js';
import { aiUsageView } from '../../ai-usage.js';
import { backupSettings } from '../../backup-settings.js';
import { staffSettings } from '../../staff-management.js';
import { restockView,mountRestockView,unmountRestock } from '../../restock-analysis.js';
import { financeView,mountFinanceView,unmountFinanceView } from '../../controller-finance.js';
import { storeSettingsView,mountStoreSettings } from '../../market-control/modules/store-connections.js';
import { maintenanceView,mountMaintenance } from '../../market-control/modules/settings.js';
import {subject} from '../../market-control/modules/auth-storage.js';
import { activeStore,storeGeneration } from '../../market-control/modules/config.js';
import {paintSettingsShell} from './typed/website-settings-react.js';
import { aiInstructionsView } from '../../ai-instructions.js';
import { couponAdminView as marketCouponView } from '../../market-control/modules/coupons.js';
import { analyticsView as marketAnalyticsView,mountAnalytics,unmountAnalytics } from '../../market-control/modules/analytics.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { state as MarketState } from '../../market-control/modules/state.js';
import { paintMarketOrders,unmountMarketOrders,orderScope } from '../../market-control/modules/orders.js';
import { setOrderScope } from './order-tabs.js';

import {createBusinessViews} from './typed/business-views-runtime.js';
export const {websites,aiInstructions,home,mountBusinessHome,restock,mountBusinessRestock,aiUsage,finance,mountBusinessFinance,analytics,mountBusinessAnalytics,coupons,products,orders,mountBusinessOrders,mountBusinessWebsites,settings,mountBusinessSettings}=createBusinessViews({controllerState,MarketProducts:{connected:()=>MarketProducts.connected(),view:()=>MarketProducts.view(),metrics:()=>MarketProducts.metrics()},MarketState,paintHome,paintSettingsShell,paintMarketOrders,channels:()=>channels(),aiUsageView,backupSettings,staffSettings,restockView,mountRestockView,financeView,mountFinanceView,storeSettingsView,mountStoreSettings,maintenanceView,mountMaintenance,subject,activeStore,storeGeneration,aiInstructionsView,marketCouponView,marketAnalyticsView,mountAnalytics,orderScope,setOrderScope});
export {unmountHome,unmountAnalytics,unmountRestock,unmountFinanceView,unmountMarketOrders};
