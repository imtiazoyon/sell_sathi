import {createControllerState} from './typed/controller-state.js';
import {readStored,watchAccount} from '../../market-control/modules/auth-storage.js';
export const storeKey='ss-cloud-session-v1';
let recovery=false,raw=null;
try{recovery=sessionStorage.getItem('ss-recovery')==='1';raw=readStored(storeKey,recovery)}catch{}
export const controllerState=createControllerState(raw,recovery);
watchAccount(storeKey);
