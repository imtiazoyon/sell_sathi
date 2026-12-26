// Deployment check. No network. Only trusted reviewed registry and exact CSP.
import {readFile} from 'node:fs/promises';
import {STORE_CONNECTORS} from '../web/market-control/modules/store-connectors.js';
import {setupRequest} from '../web/market-control/modules/store-onboarding.js';
const primaryAPI='https://frbikbjrecggtztnohrg.supabase.co';
const controllerAPI='https://gkugkjjgjamxqbfmbfzn.supabase.co',controllerWeb='https://sell-sathi.imtiazahmedoyon.workers.dev';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function validateRegistry(list,htmlPages){
 if(!Array.isArray(list)||!list.length||list.length>20||list[0].id!=='market')throw Error('Primary Market first, 1–20 reviewed connectors required.');
 const ids=new Set(),bases=new Set(),sites=new Set(),workspaces=new Set();
 for(const [i,s] of list.entries()){
  const fields=['id','label','website','base','key','ownerAI',...(i?['workspaceId']:[])];
  if(Object.keys(s).some(k=>!fields.includes(k))||fields.some(k=>!Object.hasOwn(s,k)))throw Error('Unexpected or missing descriptor field.');
  if(!/^[a-z][a-z0-9-]{0,31}$/.test(s.id)||ids.has(s.id))throw Error('Duplicate or invalid connector id.');
  const normalized=setupRequest(s.label,s.website);
  if(normalized.website!==s.website||new URL(s.website).origin===controllerWeb||sites.has(s.website))throw Error('Storefront root must be unique, not Controller.');
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(s.base)||s.base===controllerAPI||bases.has(s.base))throw Error('An independent canonical Supabase project origin is required.');
  if(!/^sb_publishable_[A-Za-z0-9_-]{10,100}$/.test(s.key))throw Error('Publishable key only; never use service-role or secret keys.');
  if(i===0?(s.ownerAI!==true||s.base!==primaryAPI):s.ownerAI!==false)throw Error('Secondary AI must remain disabled pending separate reviewed integration.');
  if(i&&(!uuid.test(s.workspaceId)||workspaces.has(s.workspaceId)))throw Error('Unique pinned secondary workspace identity required.');
  ids.add(s.id);bases.add(s.base);sites.add(s.website);if(i)workspaces.add(s.workspaceId);
 }
 const expected=new Set([controllerAPI,...bases]);
 for(const html of htmlPages){
  const clause=/connect-src\s+([^;"]+)/.exec(html)?.[1]?.trim().split(/\s+/);
  if(!clause)throw Error('Missing CSP connect-src.');
  const actual=new Set(clause.filter(x=>x!=="'self'"));
  if(actual.size!==expected.size||[...expected].some(x=>!actual.has(x)))throw Error('CSP must list only exact reviewed API origins; no wildcard or extra destinations.');
 }
 return list.length;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const htmlPages=await Promise.all(['../web/index.html','../web/live.html','../web/market-control/index.html'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
 console.log('Approved independent store registry:',validateRegistry(STORE_CONNECTORS,htmlPages),'connector(s).');
}
