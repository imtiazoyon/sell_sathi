// Static reviewed registry is supplied by the deployment, never user input.
export type Connector={readonly id:string;readonly label:string;readonly website:string;readonly base:string;readonly key:string;readonly ownerAI:boolean;readonly workspaceId?:string};
export const connectorFingerprint=(s:Connector)=>JSON.stringify([s.id,s.base,s.workspaceId??null]);
export function createConnectorRuntime(registry:readonly Connector[],port:{read:()=>string|null;write:(id:string|null)=>void;changed:(s:Connector,epoch:number)=>void}){
 const primary=registry[0];if(!primary)throw Error('No reviewed Market connector.');
 const byId=(id:unknown)=>registry.find(s=>s.id===id);
 let selected=primary,generation=0;
 try{selected=byId(port.read())??primary}catch{}
 const availableStores=()=>registry,activeStore=()=>selected,storeGeneration=()=>generation,sameStore=(id:string,epoch:number)=>id===selected.id&&epoch===generation,primaryStore=()=>primary.id;
 function setActiveStore(id:unknown){
  const next=byId(id);if(!next)throw Error('এই Website-এর অনুমোদিত সংযোগ নেই।');
  if(next===selected)return;
  selected=next;generation++;try{port.write(next===primary?null:next.id)}catch{}port.changed(selected,generation);
 }
 return {availableStores,activeStore,storeGeneration,sameStore,primaryStore,setActiveStore,connectorFingerprint:(s=selected)=>connectorFingerprint(s)};
}
