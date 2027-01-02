import {templateAdminPort} from '../../market-control/modules/template-admin-connection.js';
import {readStored,writeStored,lockRefresh} from '../../market-control/modules/auth-storage.js';
// Main Controller session and authenticated API. Market session is separate.
// Session reset calls feature cleanup; routes and dashboard are initialized by live.js.
import { BASE, KEY } from './config.js';
import { show } from './ui.js';
import { clearPhotos } from './photos.js';
import { resetAgent } from './owner-agent.js';
import { writeRoute } from './router.js';
import { storeKey, controllerState } from './state.js';
import { resetAiUsage } from '../../ai-usage.js';
import { resetBulkCatalog } from '../../bulk-catalog.js';
import { resetRestock } from '../../restock-analysis.js';
import { resetFinance } from '../../controller-finance.js';
import { resetStoreSetup } from '../../market-control/modules/store-onboarding.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { stopChat } from '../../market-control/modules/chat.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';
import { NotificationCenter } from '../../notification-center.js?v=controller-phase2';

import {createMainSession,createHttp,invalidRefresh} from './typed/main-session-runtime.js';
export {invalidRefresh};
import {createSessionCleanup} from './typed/controller-session-cleanup.js';
const cleanup=createSessionCleanup({controllerState,resetStoreSetup:()=>resetStoreSetup(),NotificationCenter:{reset:()=>NotificationCenter.reset()},resetFinance:()=>resetFinance(),resetRestock:()=>resetRestock(),resetBulkCatalog:()=>resetBulkCatalog(),resetAiUsage:()=>resetAiUsage(),stopChat:()=>stopChat(),MarketProducts:{resetAuth:()=>MarketProducts.resetAuth()},clearPhotos:()=>clearPhotos(),resetAgent:()=>resetAgent(),MessengerInbox:{reset:()=>MessengerInbox.reset()},setSession:s=>setSession(s),show,writeRoute:replace=>writeRoute(replace)});
export const {markRecovery,clearAuth}=cleanup;
export const http=createHttp(BASE,KEY);
const engine=createMainSession({
 now:()=>Math.floor(Date.now()/1000),
 read:()=>readStored(storeKey,controllerState.recoveryMode),
 current:()=>controllerState.session,
 assign:s=>{controllerState.session=s;},
 persist:s=>writeStored(storeKey,s,controllerState.recoveryMode&&!!s),
 onClear:()=>{templateAdminPort.clear();cleanup.clearRelatedState()},
 showAuth:()=>{controllerState.page='home';show('auth');},
 clearAuth:()=>clearAuth(),
 reload:()=>location.reload(),
 lock:fn=>lockRefresh(storeKey,fn),
 http
});
export const {setSession,storedSession,syncSession,access,rpc}=engine;
