import type * as M from '../settings/website.js';
import type {paintMaintenance} from '../ui/website-settings.js';
type Port=Pick<typeof M,'projectSettings'|'prepareSiteSettings'|'settingsRevision'|'validSiteReceipt'>&{state:{data:{settings?:unknown;audit?:unknown}};orderScope:()=>string|null;paintMaintenance:typeof paintMaintenance;run:(fn:()=>Promise<unknown>)=>unknown;toast:(s:string)=>void;requestRender:()=>void;mutate:(action:string,params:unknown,key:null,guard:()=>boolean)=>Promise<unknown>;refresh:()=>Promise<unknown>};
export function createStandaloneSettings(p:Port){
const {state,orderScope,projectSettings,prepareSiteSettings,settingsRevision,validSiteReceipt,paintMaintenance,run,toast,requestRender,mutate,refresh}=p;
const cfg=()=>projectSettings(state.data.settings);
function maintenanceView({embedded=false}={}){return '<div data-maintenance-react="'+(embedded?'embedded':'standalone')+'"></div>';}
let mountedForm:HTMLFormElement|null=null,paintScope:string|null=null;
function mountMaintenance(host:HTMLElement|null){
 const node=host?.querySelector<HTMLElement>('[data-maintenance-react]'),scope=orderScope();
 if(node&&scope){paintMaintenance(node,state.data.settings,state.data.audit,node.dataset.maintenanceReact==='embedded');mountedForm=node.querySelector<HTMLFormElement>('[data-form=site-settings]');paintScope=scope;}
}
function prepareMaintenanceRequest(f:HTMLFormElement,d:FormData){
 const source=orderScope(),before=settingsRevision(cfg());
 if(!source||source!==paintScope||mountedForm!==f||!f.isConnected||f.dataset.siteRevision!==before)throw Error('Website settings changed; reload and review.');
 const params=prepareSiteSettings(d),guard=()=>orderScope()===source&&settingsRevision(cfg())===before;
 return {params,guard,source};
}
async function saveMaintenance(request:ReturnType<typeof prepareMaintenanceRequest>){
 if(!request.guard())throw Error('Website settings changed; reload and review.');
 const result=await mutate('site_update',request.params,null,request.guard);
 if(!validSiteReceipt(result))throw Error('Website settings receipt unavailable; refresh and review.');
}
function handleSettingsSubmit(f:HTMLFormElement,d:FormData){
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

return {cfg,maintenanceView,mountMaintenance,prepareMaintenanceRequest,saveMaintenance,handleSettingsSubmit};
}
