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
function clearRelatedState(){
    resetStoreSetup();
    NotificationCenter.reset();
    resetFinance();
    resetRestock();
    resetBulkCatalog();
    resetAiUsage();
    stopChat();
    MarketProducts.resetAuth();
    clearPhotos();
    resetAgent();
    MessengerInbox.reset();
    try {
      for (const k of [
        'ss-market-control-v1-account',
        'ss-market-control-bind-v1',
        'ss-market-control-v1',
        'ss-market-control-v1-cart'
      ])
        {sessionStorage.removeItem(k);localStorage.removeItem(k);localStorage.setItem(k+'-migrated','1');}
    } catch {}
}
export const http=createHttp(BASE,KEY);
const engine=createMainSession({
 now:()=>Math.floor(Date.now()/1000),
 read:()=>readStored(storeKey,controllerState.recoveryMode),
 current:()=>controllerState.session,
 assign:s=>{controllerState.session=s;},
 persist:s=>writeStored(storeKey,s,controllerState.recoveryMode&&!!s),
 onClear:clearRelatedState,
 showAuth:()=>{controllerState.page='home';show('auth');},
 clearAuth:()=>clearAuth(),
 reload:()=>location.reload(),
 lock:fn=>lockRefresh(storeKey,fn),
 http
});
export const {setSession,storedSession,syncSession,access,rpc}=engine;
export function markRecovery(value) {
  controllerState.recoveryMode = value;
  try {
    if (value) sessionStorage.setItem('ss-recovery', '1');
    else sessionStorage.removeItem('ss-recovery');
  } catch {}
}

export function clearAuth() {
  setSession(null);
  markRecovery(false);
  controllerState.page = 'home';
  controllerState.channel = 'website';
  show('auth');
  writeRoute(true);
}
