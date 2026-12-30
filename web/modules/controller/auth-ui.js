// Actual auth UI event/runtime lives in strict TypeScript; existing DOM and services stay compatible.
import {note,show} from './ui.js';
import {setSession,http,access,markRecovery,clearAuth} from './session.js';
import {run,loadShops,disposeDashboardViews} from './dashboard.js';
import {routeFromHash,writeRoute} from './router.js';
import {controllerState} from './state.js';
import {resetAnalytics} from '../../market-control/modules/analytics.js';
import {createControllerAuthUI} from './typed/controller-auth-ui-runtime.js';
export {authMessage} from './typed/main-session-runtime.js';
const ui=createControllerAuthUI({
 state:()=>controllerState,note:text=>note(text),show:view=>show(view),setSession:data=>setSession(data),http:(...args)=>http(...args),
 access:()=>access(),markRecovery:value=>markRecovery(value),clearAuth:()=>clearAuth(),run:fn=>run(fn),loadShops:()=>loadShops(),
 disposeDashboardViews:()=>disposeDashboardViews(),resetAnalytics:()=>resetAnalytics(),routeFromHash:()=>routeFromHash(),writeRoute:replace=>writeRoute(replace)
});
export const {switchMode,logout,bindAuthUI,bootstrapAuth}=ui;
