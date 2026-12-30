// Shared storage implementation; callers retain separate pinned key namespaces.
type Envelope=Record<string,unknown>;
const record=(v:unknown):Envelope|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Envelope:null;
const parse=(v:string|null):unknown=>JSON.parse(v||'null') as unknown;
export function readStored(key:string,recoveryOnly=false):unknown{
 try{
  const tab=parse(sessionStorage.getItem(key));
  if(recoveryOnly||record(tab)?.recovery)return tab;
  let value=localStorage.getItem(key);
  if(value===null&&!localStorage.getItem(key+'-migrated')&&tab){
   value=JSON.stringify(tab);localStorage.setItem(key,value);
  }
  localStorage.setItem(key+'-migrated','1');sessionStorage.removeItem(key);
  return parse(value);
 }catch{try{return parse(sessionStorage.getItem(key))}catch{return null}}
}
export function writeStored(key:string,value:unknown,recoveryOnly=false):void{
 try{
  if(recoveryOnly||record(value)?.recovery){sessionStorage.setItem(key,JSON.stringify(value));return}
  localStorage.setItem(key+'-migrated','1');
  if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);
  sessionStorage.removeItem(key);
 }catch{try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key)}catch{}}
}
export async function lockRefresh<T>(key:string,fn:()=>Promise<T>):Promise<T>{
 const manager=globalThis.navigator?.locks;return manager&&typeof manager.request==='function'?await manager.request('salessathi-refresh:'+key,fn):await fn();
}
export function subject(token:unknown):string|null{
 if(typeof token!=='string')return null;
 try{const sub=record(parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))))?.sub;return typeof sub==='string'&&sub?sub:null}catch{return null}
}
export function watchAccount(key:string):void{
 window.addEventListener('storage',e=>{
  if(e.key!==key)return;
  let old:Envelope|null,next:Envelope|null;
  try{old=record(parse(e.oldValue));next=record(parse(e.newValue))}catch{return}
  if(!old||!next||!subject(old.access_token)||subject(old.access_token)!==subject(next.access_token))location.reload();
 });
}
