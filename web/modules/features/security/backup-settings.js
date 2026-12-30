// Controller integration: typed encrypted recovery workflow and React view.
import {rpc} from '../../../market-control/modules/api.js';
import {activeStore,primaryStore,storeGeneration} from '../../../market-control/modules/config.js';
import {binding} from '../../../market-control/modules/main-owner.js';
import {subject} from '../../../market-control/modules/auth-storage.js';
import {state} from '../../../market-control/modules/state.js';
import {controllerState} from '../../controller/state.js';
import {createBackupRuntime,paintBackup,unmountBackup} from '../../controller/typed/backup-settings-react.js';
let runtime=null;
export function backupSettings(){return '<div data-backup-react></div>';}
export function disposeBackupSettings(){runtime?.dispose();runtime=null;unmountBackup();}
for(const target of [document,window])target.addEventListener('market-store-change',()=>runtime?.invalidate());
document.addEventListener('visibilitychange',()=>{if(document.hidden)runtime?.hidden()});
window.addEventListener('pagehide',disposeBackupSettings);
function download(encrypted,name){
 const url=URL.createObjectURL(new Blob([encrypted],{type:'application/json'})),link=document.createElement('a');
 link.href=url;link.download=name;link.hidden=true;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
export function bindBackupSettings(connected){
 disposeBackupSettings();
 const node=document.querySelector('[data-backup-react]');if(!node)return;
 const context=()=>{
  if(!node.isConnected||!connected()||controllerState.dash?.role!=='owner'||activeStore().id!==primaryStore())return null;
  const owner=binding(),uid=subject(controllerState.session?.access_token||'');
  if(!owner?.uid||!owner.shop||String(owner.shop)!==String(controllerState.shop?.id)||(uid&&uid!==owner.uid))return null;
  return JSON.stringify([activeStore().id,storeGeneration(),owner.uid,owner.shop,owner.store_fingerprint,state.data.email]);
 };
 const newRuntime=createBackupRuntime({context,visible:()=>!document.hidden,cryptoAvailable:()=>!!globalThis.crypto?.subtle,snapshot:guard=>rpc('controller_backup_snapshot',{},true,guard),download,update:v=>{if(node.isConnected&&runtime===newRuntime)paintBackup(node,v,newRuntime)}});
 runtime=newRuntime;paintBackup(node,newRuntime.view(),newRuntime);
}
