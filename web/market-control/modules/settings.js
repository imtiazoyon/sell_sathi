import {state} from './state.js';
import {run,toast,requestRender} from './ui.js';
import {mutate,refresh} from './api.js';
import {orderScope} from './orders.js';
import {baseCfg,projectSettings,prepareSiteSettings,settingsRevision,validSiteReceipt,paintMaintenance,unmountWebsiteSettings} from '../../modules/controller/typed/website-settings-react.js';
export {baseCfg,unmountWebsiteSettings};
export const cfg=()=>projectSettings(state.data.settings);
export function maintenanceView({embedded=false}={}){return '<div data-maintenance-react="'+(embedded?'embedded':'standalone')+'"></div>';}
let mountedForm=null,paintScope=null;
export function mountMaintenance(host){
 const node=host?.querySelector('[data-maintenance-react]'),scope=orderScope();
 if(node&&scope){paintMaintenance(node,state.data.settings,state.data.audit,node.dataset.maintenanceReact==='embedded');mountedForm=node.querySelector('[data-form=site-settings]');paintScope=scope;}
}
export function prepareMaintenanceRequest(f,d){
 const source=orderScope(),before=settingsRevision(cfg());
 if(!source||source!==paintScope||mountedForm!==f||!f.isConnected||f.dataset.siteRevision!==before)throw Error('Website settings changed; reload and review.');
 const params=prepareSiteSettings(d),guard=()=>orderScope()===source&&settingsRevision(cfg())===before;
 return {params,guard,source};
}
export async function saveMaintenance(request){
 if(!request.guard())throw Error('Website settings changed; reload and review.');
 const result=await mutate('site_update',request.params,null,request.guard);
 if(!validSiteReceipt(result))throw Error('Website settings receipt unavailable; refresh and review.');
}
export function handleSettingsSubmit(f,d){
 if(f.dataset.form!=='site-settings')return false;
 run(async()=>{
  const request=prepareMaintenanceRequest(f,d);
  if(!confirm('Website banner, announcement and checkout setting সেভ করবেন?'))return;
  await saveMaintenance(request);
  if(orderScope()!==request.source)return;
  toast('Website settings saved.');
  try{await refresh()}catch{if(orderScope()===request.source)toast('Change saved. Refresh to view it.')}
  if(orderScope()===request.source)requestRender();
 });return true;
}
