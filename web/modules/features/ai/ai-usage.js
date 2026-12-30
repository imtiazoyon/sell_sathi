// Typed report projection, scoped read state and actual React dashboard.
import {rpc} from '../../../market-control/modules/api.js';
import {state} from '../../../market-control/modules/state.js';
import {activeStore,storeGeneration,primaryStore} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {subject} from '../../../market-control/modules/auth-storage.js';
import {MarketProducts} from '../../../market-products.js?v=controller-phase4';
import {controllerState} from '../../controller/state.js';
import {createUsageRuntime,validateUsage,paintUsage,unmountAiSettings} from '../../controller/typed/ai-settings-react.js';
export {validateUsage,unmountAiSettings};
function context(){
 if(controllerState.page!=='ai-usage'||controllerState.dash?.role!=='owner'||activeStore().id!==primaryStore()||!MarketProducts.connected())return null;
 const owner=binding(),uid=subject(controllerState.session?.access_token||'');
 if(!owner?.uid||String(owner.shop)!==String(controllerState.shop?.id)||(uid&&uid!==owner.uid))return null;
 return JSON.stringify([activeStore().id,storeGeneration(),owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
}
const runtime=createUsageRuntime({context,read:(days,guard)=>rpc('controller_ai_usage_report',{p_days:days},true,guard)});
export function resetAiUsage(){runtime.reset();if(controllerState.page==='ai-usage')unmountAiSettings()}
export const loadAiUsage=connected=>runtime.load(connected);
export const aiUsageClick=(d,connected)=>runtime.click(d,connected);
export function aiUsageView(){return '<div data-ai-usage-react></div>'}
export function mountAiUsage(host){const node=host?.querySelector('[data-ai-usage-react]');if(node)paintUsage(node,runtime.view(),activeStore().id===primaryStore(),!!context())}
if(typeof window!=='undefined')window.addEventListener('market-store-change',resetAiUsage);
