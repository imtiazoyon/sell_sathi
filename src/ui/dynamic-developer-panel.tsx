import React from 'react';
import {OwnerDeveloperPanel} from './owner-developer-panel.js';
import type {AdminStore,TemplateAdminPort} from '../runtime/template-admin-connection.js';
export function DynamicDeveloperPanel({source,target,port,guard}:{source:AdminStore;target:string;port:TemplateAdminPort;guard:()=>boolean}){
 const scoped:Pick<TemplateAdminPort,'developer'|'developerPlan'|'developerHealth'>={
  developer:(_store,action,data,isCurrent)=>port.dynamicDeveloper(source,target,action,data,()=>guard()&&isCurrent()),
  developerPlan:async()=>{throw Error('AI pilot is not enabled for launched websites')},
  developerHealth:(_store,isCurrent)=>port.dynamicDeveloperHealth(source,target,()=>guard()&&isCurrent())
 };
 return <div data-dynamic-developer={target}><OwnerDeveloperPanel key={target} store={source} port={scoped} allowCheckout={false} allowAI={false} allowHealth={true}/></div>;
}
