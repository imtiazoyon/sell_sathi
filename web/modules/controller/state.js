import {normalSession} from './typed/main-session-runtime.js';
import {readStored,watchAccount} from '../../market-control/modules/auth-storage.js';
// One source of truth for Controller UI state. Market state and tokens remain separate.
export const storeKey = 'ss-cloud-session-v1';
export const controllerState = {
  recoveryMode: false,
  session: null,
  shops: [],
  shop: null,
  dash: null,
  page: 'home',
  channel: 'website',
  editing: null,
  busy: false,
  requestKey: null,
  requestFingerprint: null,
  agentMessages: [],
  agentShop: null,
  agentSnapshot: null,
  agentDraft: null,
  pendingRoute: null
};
try {
  controllerState.recoveryMode = sessionStorage.getItem('ss-recovery') === '1';
} catch {}
try {
  controllerState.session = normalSession(readStored(storeKey,controllerState.recoveryMode),Math.floor(Date.now()/1000),true);
} catch {}

watchAccount(storeKey);
