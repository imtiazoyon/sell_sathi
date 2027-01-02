// Two distinct existing verified sessions; never send a Main token to Market
// nor a Market token to Main. The server-side bridge exposes no sealed tokens.
import {activeStore,primaryStore,storeGeneration,sameStore} from './config.js';
import {ensureMain,matches,readHostedTemplateBindings} from './main-owner.js';
import {session,accountGeneration} from './account-session.js';
import {state} from './state.js';
import {rpc} from './api.js';
const unavailable=()=>Error('Website connection changed. Reconnect the verified Market account.');
async function capture(guard){
 const source=activeStore().id,epoch=storeGeneration(),account=accountGeneration;
 if(source!==primaryStore()||!session||state.role!=='admin'||!guard())throw unavailable();
 const owner=await ensureMain(true);
 const valid=()=>guard()&&sameStore(source,epoch)&&accountGeneration===account&&!!session&&state.role==='admin'&&matches(owner)&&String(state.data.email||'').toLowerCase()===owner.email;
 if(!valid())throw unavailable();return {owner,valid};
}
async function scoped(binding,guard,name,extra={}){
 const {owner,valid}=await capture(guard);
 const latest=await readHostedTemplateBindings(owner,valid);
 if(!Array.isArray(latest)||!latest.some(b=>b.storeId===binding.storeId&&b.businessId===binding.businessId&&b.linkId===binding.linkId&&b.workspaceId===binding.workspaceId&&b.slug===binding.slug&&b.templateId===binding.templateId)||!valid())throw unavailable();
 const data=await rpc(name,{p_store:binding.storeId,p_business:binding.businessId,p_link:binding.linkId,p_workspace:binding.workspaceId,...extra},true,valid);
 if(!valid())throw unavailable();return data;
}
export const hostedTemplatePort={
 async list(guard){const {owner,valid}=await capture(guard);return readHostedTemplateBindings(owner,valid)},
 summary(binding,guard){return scoped(binding,guard,'ss_controller_template_summary_v1')},
 catalog(binding,guard){return scoped(binding,guard,'ss_controller_template_catalog_v1',{p_action:'catalog',p_data:{}})},
 edit(binding,change,guard){return scoped(binding,guard,'ss_controller_template_catalog_v1',{p_action:'variant_edit',p_data:{...change,confirmed:true}})}
};
