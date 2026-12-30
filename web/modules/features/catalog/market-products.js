import {BrainAgent} from '../../../brain-agent.js?v=controller-phase1';
import {
  activeStore,
  availableStores,
  setActiveStore,
  primaryStore,
  storeGeneration,
  sameStore
} from '../../../market-control/modules/config.js';
import { clearCouponState } from '../../../market-control/modules/coupons.js';
import { resetAnalytics } from '../../../market-control/modules/analytics.js';
// Native Products view for the connected Market. Market DB is the single source
// of truth; its administrator RPC and independent session remain authoritative.
import { state } from '../../../market-control/modules/state.js';
import {
  session, accountGeneration,
  signIn,
  logoutAccount,
  saveSession,
  friendly,
  currentAccess,
  syncAccountSession
} from '../../../market-control/modules/account-session.js';
import {
  configureMainScope,
  ensureMain,
  bindOwner,
  binding,
  matches,
  clearBinding
} from '../../../market-control/modules/main-owner.js';
import { establish, refresh, mutate, rpc } from '../../../market-control/modules/api.js';
import {decodeProducts,findProduct,sameRevision,productRequest,variantRequest,photo,paintMarketProducts,unmountMarketProducts} from '../../controller/typed/market-products-react.js';
import { buildHomeMetrics } from '../../../market-control/modules/analytics.js';
import {createMarketProducts} from '../../controller/typed/market-products-runtime.js';
export const MarketProducts=createMarketProducts({BrainAgent,activeStore,availableStores,setActiveStore,primaryStore,storeGeneration,sameStore,clearCouponState,resetAnalytics,state,session:()=>session,accountGeneration:()=>accountGeneration,signIn,logoutAccount,saveSession,friendly,currentAccess,syncAccountSession,configureMainScope,ensureMain,bindOwner,binding,matches,clearBinding,establish,refresh,mutate,rpc,decodeProducts,findProduct,sameRevision,productRequest,variantRequest,photo,paintMarketProducts,unmountMarketProducts,buildHomeMetrics});
