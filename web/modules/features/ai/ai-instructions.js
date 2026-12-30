// The profile shape, scoped save and rendered form are strict TS/React.
import {rpc,refresh} from '../../../market-control/modules/api.js';
import {state} from '../../../market-control/modules/state.js';
import {activeStore,storeGeneration} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {subject} from '../../../market-control/modules/auth-storage.js';
import {MarketProducts} from '../../../market-products.js?v=controller-phase4';
import {controllerState} from '../../controller/state.js';
import {createInstructionsRuntime,decodeSettings,paintInstructions,unmountAiSettings} from '../../controller/typed/ai-settings-react.js';
function context(){
 if(controllerState.page!=='ai-instructions'||controllerState.dash?.role!=='owner'||!activeStore().ownerAI||!MarketProducts.connected())return null;
 const owner=binding(),uid=subject(controllerState.session?.access_token||'');
 if(!owner?.uid||String(owner.shop)!==String(controllerState.shop?.id)||(uid&&uid!==owner.uid))return null;
 return JSON.stringify([activeStore().id,storeGeneration(),owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
}
const runtime=createInstructionsRuntime({context,snapshot:()=>state.data.ai_instructions,save:(args,guard)=>rpc('market_ai_instructions_save',args,true,guard),refresh,assign:p=>{state.data.ai_instructions=p}});
export const resetAiInstructions=()=>runtime.reset();
export function aiInstructionsView(){return '<div data-ai-instructions-react></div>';}
export function mountAiInstructions(host){const node=host?.querySelector('[data-ai-instructions-react]');if(node){const connected=!!context();paintInstructions(node,connected,connected?decodeSettings(state.data.ai_instructions):null)}}
export function saveAiInstructions(form,data,reset=false){return runtime.save(form.dataset.revision,data,reset)}
if(typeof window!=='undefined')window.addEventListener('market-store-change',()=>{runtime.reset();if(controllerState.page==='ai-instructions')unmountAiSettings()});
