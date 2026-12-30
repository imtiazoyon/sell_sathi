// Owner setup draft is metadata only; never fetch user-entered URLs or add runtime connectors.
import {setupRequest} from '../../modules/controller/typed/website-settings-react.js';
export {setupRequest};
let draft=null;
export function resetStoreSetup(){draft=null;}
export function currentStoreSetup(){return draft;}
export function makeStoreSetup(formData,configured){
 if(formData.get('authorize')!=='on')throw Error('Website সংযোগের অনুমতি নিশ্চিত করুন।');
 draft=setupRequest(formData.get('label'),formData.get('website'),configured);
}
export function downloadStoreSetup(){
 if(!draft)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='salessathi-store-setup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
