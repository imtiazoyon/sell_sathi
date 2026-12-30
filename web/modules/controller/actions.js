import {localScope,idOf,findLocalProduct,prepareLocalProduct,prepareLocalOrder,prepareLocalOrderAction} from './local-data-views.js';
// DOM event delegation. Order of matching action branches preserves existing behavior.
import { note } from './ui.js';
import { rpc } from './session.js';
import { uploadPhoto } from './photos.js';
import { channelNames } from './inbox-views.js';
import { resetAgent, askAgent, confirmAgent } from './owner-agent.js';
import { run, loadShops, refresh, render } from './dashboard.js';
import { navigate } from './router.js';
import { logout } from './auth-ui.js';
import { controllerState } from './state.js';
import { setHomeSalesDays } from './home-sales-chart.js';
import { selectOrderTab, focusOrder, setOrderScope } from './order-tabs.js';
import { resetAiUsage, aiUsageClick } from '../../ai-usage.js';
import {
  bulkCatalogClick,
  bulkCatalogSubmit,
  resetBulkCatalog
} from '../../bulk-catalog.js';
import { handleRestockClick, handleRestockSearch, resetRestock } from '../../restock-analysis.js';
import {
  resetFinance,
  changeFinance,
  financeClick,
  financeSubmit
} from '../../controller-finance.js';
import { availableStores, activeStore } from '../../market-control/modules/config.js';
import { prepareMaintenanceRequest,saveMaintenance } from '../../market-control/modules/settings.js';
import {orderScope} from '../../market-control/modules/orders.js';
import {
  makeStoreSetup,
  downloadStoreSetup,
  resetStoreSetup
} from '../../market-control/modules/store-onboarding.js';
import { saveAiInstructions } from '../../ai-instructions.js';
import {
  handleCouponClick as handleMarketCouponClick,
  handleCouponSubmit as handleMarketCouponSubmit
} from '../../market-control/modules/coupons.js';
import { handleAnalyticsClick as handleMarketAnalyticsClick } from '../../market-control/modules/analytics.js';
import { BrainAgent } from '../../brain-agent.js?v=controller-phase1';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import {
  stopChat,
  handleChatClick,
  handleChatInput,
  handleChatSubmit
} from '../../market-control/modules/chat.js';
import { state as MarketState } from '../../market-control/modules/state.js';
import { handleOrdersClick as handleMarketOrderClick } from '../../market-control/modules/orders.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';
import { NotificationCenter } from '../../notification-center.js?v=controller-phase2';

import {bindControllerActions} from './typed/controller-actions-runtime.js';
export function bindActions(){bindControllerActions({localScope,idOf,findLocalProduct,prepareLocalProduct,prepareLocalOrder,prepareLocalOrderAction,note,rpc,uploadPhoto,channelNames,resetAgent,askAgent,confirmAgent,run,loadShops,refresh,render,navigate,logout,controllerState,setHomeSalesDays,selectOrderTab,focusOrder,setOrderScope,resetAiUsage,aiUsageClick,bulkCatalogClick,bulkCatalogSubmit,resetBulkCatalog,handleRestockClick,handleRestockSearch,resetRestock,resetFinance,changeFinance,financeClick,financeSubmit,availableStores,activeStore,prepareMaintenanceRequest,saveMaintenance,orderScope,makeStoreSetup,downloadStoreSetup,resetStoreSetup,saveAiInstructions,handleMarketCouponClick,handleMarketCouponSubmit,handleMarketAnalyticsClick,BrainAgent,MarketProducts,stopChat,handleChatClick,handleChatInput,handleChatSubmit,MarketState,handleMarketOrderClick,MessengerInbox,NotificationCenter})}
