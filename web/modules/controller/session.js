import {readStored,writeStored,lockRefresh,subject} from '../../market-control/modules/auth-storage.js';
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

export function setSession(s) {
  if (!s?.access_token) {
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
  controllerState.session = s?.access_token
    ? {
        access_token: s.access_token,
        refresh_token: s.refresh_token,
        expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600)
      }
    : null;
  writeStored(storeKey,controllerState.session,controllerState.recoveryMode&&!!controllerState.session);
}

export async function http(path, body, token, method = 'POST') {
  let headers = { apikey: KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + path, {
    method,
    headers,
    body: JSON.stringify(body ?? {}),
    cache: 'no-store'
  });
  let data = await r.json().catch(() => null);
  if (!r.ok) {
    const error = new Error(
      data?.msg ?? data?.message ?? data?.error_description ?? 'Request failed'
    );
    error.status = r.status;
    error.code = data?.code ?? data?.error_code;
    throw error;
  }
  return data;
}

export let refreshing = null;

export function storedSession() {
  try {
    return readStored(storeKey,controllerState.recoveryMode);
  } catch {
    return null;
  }
}

export function syncSession() {
  const saved = storedSession();
  if (saved?.access_token) {
    const previous=subject(controllerState.session?.access_token||''), next=subject(saved.access_token);
    if(previous&&next&&previous!==next){location.reload();return false;}
    if (
      saved.access_token !== controllerState.session?.access_token ||
      saved.refresh_token !== controllerState.session?.refresh_token ||
      saved.expires_at !== controllerState.session?.expires_at
    )
      controllerState.session = saved;
    return true;
  }
  if (controllerState.session) {
    setSession(null);
    controllerState.page = 'home';
    show('auth');
  }
  return false;
}

export const invalidRefresh = (e) =>
  [
    'refresh_token_not_found',
    'refresh_token_already_used',
    'invalid_grant',
    'session_not_found',
    'invalid_refresh_token',
    'bad_jwt'
  ].includes(e?.code) ||
  e?.status === 401 ||
  (e?.status === 400 && /refresh token|invalid grant|session not found/i.test(e.message || ''));

export async function access(force = false) {
  if (!syncSession()) throw new Error('লগইন করুন।');
  if (!force && controllerState.session.expires_at > Math.floor(Date.now() / 1000) + 45)
    return controllerState.session.access_token;
  if (!controllerState.session.refresh_token) {
    clearAuth();
    throw new Error('সেশন শেষ হয়েছে। আবার লগইন করুন।');
  }
  if (!refreshing) {
    const old = controllerState.session;
    const checkedLatest=()=>{const current=storedSession(),was=subject(old.access_token),now=subject(current?.access_token||'');if(was&&now&&was!==now){location.reload();throw new Error('অ্যাকাউন্ট পরিবর্তন হয়েছে।');}return current;};
    refreshing = lockRefresh(storeKey, async()=>{
      const latest=checkedLatest();if(!latest?.access_token)throw new Error('সেশন শেষ হয়েছে।');
      if(latest.refresh_token!==old.refresh_token){controllerState.session=latest;return latest.access_token;}
      const next=await http('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token});
      {
        const latest = checkedLatest();
        // A different same-tab view may have refreshed or explicitly logged out meanwhile.
        if (!latest?.access_token) {
          setSession(null);
          throw new Error('সেশন শেষ হয়েছে।');
        }
        if (latest.refresh_token !== old.refresh_token) {
          controllerState.session = latest;
          return controllerState.session.access_token;
        }
        setSession(next);
        return controllerState.session.access_token;
      }
    })
      .catch((err) => {
        const latest = checkedLatest();
        if (latest?.refresh_token && latest.refresh_token !== old.refresh_token) {
          controllerState.session = latest;
          return controllerState.session.access_token;
        }
        // Network errors/timeouts are not logout. Invalidate only a rejected real session.
        if (invalidRefresh(err)) {
          clearAuth();
          throw new Error('সেশন শেষ হয়েছে। আবার লগইন করুন।');
        }
        throw err;
      })
      .finally(() => (refreshing = null));
  }
  return refreshing;
}

export async function rpc(name, args = {}, guard = null) {
  const token = await access();
  if(guard&&!guard())throw Error("দোকান সংযোগ পরিবর্তন হয়েছে।");
  try {
    return await http('/rest/v1/rpc/' + name, args, token);
  } catch (err) {
    if (err.status !== 401 || err.code === '42501') throw err;
    const refreshed = await access(true);
    if(guard&&!guard())throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
    return http('/rest/v1/rpc/' + name, args, refreshed);
  }
}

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
