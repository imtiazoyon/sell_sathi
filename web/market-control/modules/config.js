import {STORE_CONNECTORS} from './store-connectors.js';
import {createConnectorRuntime} from '../../modules/controller/typed/connector-runtime.js';
export const STORE='ss-market-control-v1';
const ACTIVE=STORE+'-active-store';
export let BASE=STORE_CONNECTORS[0].base,KEY=STORE_CONNECTORS[0].key;
const engine=createConnectorRuntime(STORE_CONNECTORS,{
 read:()=>sessionStorage.getItem(ACTIVE),write:id=>id===null?sessionStorage.removeItem(ACTIVE):sessionStorage.setItem(ACTIVE,id),
 changed:s=>{BASE=s.base;KEY=s.key;if(typeof window!=='undefined')window.dispatchEvent(new Event('market-store-change'))}
});
BASE=engine.activeStore().base;KEY=engine.activeStore().key;
export const {availableStores,activeStore,storeGeneration,sameStore,primaryStore,connectorFingerprint,setActiveStore}=engine;
