// Typed actual history, navigation and polling runtime; callbacks retain existing feature modules.
import {note} from './ui.js';
import {syncSession,rpc} from './session.js';
import {run,loadShops,render} from './dashboard.js';
import {controllerState} from './state.js';
import {loadAiUsage,resetAiUsage} from '../../ai-usage.js';
import {resetBulkCatalog} from '../../bulk-catalog.js';
import {loadFinance,resetFinance} from '../../controller-finance.js';
import {MarketProducts} from '../../market-products.js?v=controller-phase4';
import {stopChat} from '../../market-control/modules/chat.js';
import {state as MarketState} from '../../market-control/modules/state.js';
import {MessengerInbox} from '../../messenger-inbox.js?v=inbox1';
import {NotificationCenter} from '../../notification-center.js?v=controller-phase2';
import {createControllerRouter} from './typed/controller-router-runtime.js';
const router=createControllerRouter({
 state:()=>controllerState,marketBusy:()=>MarketState.busy,syncSession:()=>syncSession(),
 run:job=>run(job),note:()=>note(),render:()=>render(),loadShops:()=>loadShops(),resetFinance:()=>resetFinance(),
 resetAiUsage:()=>resetAiUsage(),resetBulkCatalog:()=>resetBulkCatalog(),resetMessenger:()=>MessengerInbox.reset(),stopChat:()=>stopChat(),
 selectMarket:()=>MarketProducts.select('market'),loadMarket:()=>MarketProducts.load(),marketConnected:()=>MarketProducts.connected(),
 loadFinance:connected=>loadFinance(connected),loadAiUsage:connected=>loadAiUsage(connected),loadMeta:shop=>MessengerInbox.load(shop,rpc),
 refreshNotifications:force=>NotificationCenter.refresh(force),canPoll:()=>MarketProducts.canPoll(),isSelected:()=>MarketProducts.isSelected(),poll:()=>MarketProducts.poll()
});
export const {routeFromHash,writeRoute,drainRoute,navigate,bindRouter,startPolling}=router;
