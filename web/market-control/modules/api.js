import {activeStore,storeGeneration,sameStore,primaryStore} from './config.js';
import {state} from './state.js';
import {session,currentAccess,logoutAccount,accountGeneration} from './account-session.js';
import {ensureMain,matches,clearBinding} from './main-owner.js';
import {toast,requestRender} from './ui.js';
import {createScopedMarketApi} from '../../modules/controller/typed/scoped-market-api.js';
const engine=createScopedMarketApi({connector:()=>activeStore(),epoch:()=>storeGeneration(),accountGeneration:()=>accountGeneration,primaryStore:()=>primaryStore(),sameStore:(id,epoch)=>sameStore(id,epoch),
 state:()=>state,hasSession:()=>!!session,currentAccess:()=>currentAccess(),logoutAccount:()=>logoutAccount(),ensureMain:force=>ensureMain(force),
 matches:owner=>matches(owner),clearBinding:()=>clearBinding(),fetcher:(...args)=>fetch(...args),requestKey:()=>crypto.randomUUID(),toast:s=>toast(s),render:()=>requestRender()});
export const {rpc,establish,refresh,mutate,doAction}=engine;
