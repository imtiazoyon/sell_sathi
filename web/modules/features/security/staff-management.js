// Compatibility integration. Staff UI and scoped request state machine are typed.
import {rpc} from '../../../market-control/modules/api.js';
import {activeStore,storeGeneration,primaryStore} from '../../../market-control/modules/config.js';
import {subject} from '../../../market-control/modules/auth-storage.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {state} from '../../../market-control/modules/state.js';
import {MarketProducts} from '../../../market-products.js?v=controller-phase4';
import {controllerState} from '../../controller/state.js';
import {createStaffRuntime,paintStaff,unmountStaff} from '../../controller/typed/staff-management-react.js';
let runtime=null;
export function staffSettings(){return '<div data-staff-react></div>';}
export function disposeStaffSettings(){runtime?.dispose();runtime=null;unmountStaff();}
for(const target of [document,window])target.addEventListener('market-store-change',()=>runtime?.invalidate());
function context(){
 if(controllerState.dash?.role!=='owner'||activeStore().id!==primaryStore()||!MarketProducts.connected())return null;
 const owner=binding(),uid=subject(controllerState.session?.access_token||'');if(!owner?.uid||!owner?.shop||String(owner.shop)!==String(controllerState.shop?.id)||(uid&&uid!==owner.uid))return null;
 return JSON.stringify([activeStore().id,storeGeneration(),owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
}
export function bindStaffSettings(){
 disposeStaffSettings();
 const node=document.querySelector('[data-staff-react]');if(!node)return;
 const newRuntime=createStaffRuntime({context:()=>node.isConnected?context():null,rpc:(name,args,guard)=>rpc(name,args,true,guard),confirm:message=>window.confirm(message),update:view=>{if(node.isConnected&&runtime===newRuntime)paintStaff(node,view,newRuntime)}});
 runtime=newRuntime;paintStaff(node,newRuntime.view(),newRuntime);
}
