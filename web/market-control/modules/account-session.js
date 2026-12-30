// Typed Market auth runtime, distinct from Main session and pinned to the selected store.
import {readStored,writeStored,lockRefresh,watchAccount} from './auth-storage.js';
import {STORE,activeStore,primaryStore,storeGeneration,sameStore,connectorFingerprint} from './config.js';
import {createMarketSession,AuthError,friendly} from '../../modules/controller/typed/market-session-runtime.js';
export {AuthError,friendly};
const SESSION=STORE+'-account';
export let session=null,accountGeneration=0;
const engine=createMarketSession({
 connector:()=>activeStore(),primary:()=>primaryStore(),fingerprint:()=>connectorFingerprint(),epoch:()=>storeGeneration(),
 sameStore:(id,epoch)=>sameStore(id,epoch),read:()=>readStored(SESSION),write:s=>writeStored(SESSION,s),now:()=>Date.now()/1000,
 redirect:()=>location.origin+location.pathname,reload:()=>location.reload(),lock:fn=>lockRefresh(SESSION,fn),fetcher:(...args)=>fetch(...args),
 changed:(s,g)=>{session=s;accountGeneration=g}
});
watchAccount(SESSION);
if(typeof window!=='undefined')window.addEventListener('market-store-change',engine.storeChanged);
export const {syncAccountSession,saveSession,signIn,signUp,recover,resend,currentAccess,logoutAccount,updatePassword}=engine;
export const handleRedirect=()=>engine.handleRedirect(location.hash,location.search,()=>history.replaceState(null,'',location.pathname));
