import type {ControllerState} from './controller-state.js';
type Port={controllerState:ControllerState;resetStoreSetup:()=>void;NotificationCenter:{reset:()=>void};resetFinance:()=>void;resetRestock:()=>void;resetBulkCatalog:()=>void;resetAiUsage:()=>void;stopChat:()=>void;MarketProducts:{resetAuth:()=>void};clearPhotos:()=>void;resetAgent:()=>void;MessengerInbox:{reset:()=>void};setSession:(s:null)=>void;show:(view:'auth')=>void;writeRoute:(replace:boolean)=>void};
export function createSessionCleanup(p:Port){
 const {controllerState,resetStoreSetup,NotificationCenter,resetFinance,resetRestock,resetBulkCatalog,resetAiUsage,stopChat,MarketProducts,clearPhotos,resetAgent,MessengerInbox,setSession,show,writeRoute}=p;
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
function markRecovery(value:boolean) {
  controllerState.recoveryMode = value;
  try {
    if (value) sessionStorage.setItem('ss-recovery', '1');
    else sessionStorage.removeItem('ss-recovery');
  } catch {}
}

function clearAuth() {
  setSession(null);
  markRecovery(false);
  controllerState.page = 'home';
  controllerState.channel = 'website';
  show('auth');
  writeRoute(true);
}

return {clearRelatedState,markRecovery,clearAuth};
}
