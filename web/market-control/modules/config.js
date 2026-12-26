import {STORE_CONNECTORS} from './store-connectors.js';
export const STORE = 'ss-market-control-v1';
const ACTIVE=STORE+'-active-store';
const primary=STORE_CONNECTORS[0];
const connectorById=id=>STORE_CONNECTORS.find(x=>x.id===id);
let selected=primary,generation=0;
try { selected=connectorById(sessionStorage.getItem(ACTIVE))||primary; } catch {}
export let BASE=selected.base, KEY=selected.key;
export const availableStores=()=>STORE_CONNECTORS;
export const activeStore=()=>selected;
export const storeGeneration=()=>generation;
export const sameStore=(id,epoch)=>id===selected.id&&epoch===generation;
export const primaryStore=()=>primary.id;
export const connectorFingerprint=(s=activeStore())=>JSON.stringify([s.id,s.base,s.workspaceId??null]);
// Internal only: callers must clear credentials and application state BEFORE
// changing the API source. The registry, not a user URL, chooses destinations.
export function setActiveStore(id){
 const next=connectorById(id);
 if(!next)throw Error('এই Website-এর অনুমোদিত সংযোগ নেই।');
 if(next===selected)return;
 selected=next;BASE=next.base;KEY=next.key;generation++;
 try{if(next===primary)sessionStorage.removeItem(ACTIVE);else sessionStorage.setItem(ACTIVE,next.id)}catch{}
 if(typeof window!=='undefined')window.dispatchEvent(new Event('market-store-change'));
}
