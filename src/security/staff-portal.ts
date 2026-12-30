// Independent staff portal contract. Only the server grants read scope.
// The bearer is private to this runtime; neither snapshots nor credentials are persisted.
export type PortalProduct={id:number;title:string;category:string;stock:number;active:boolean};
export type PortalOrder={id:number;created_at:string;status:string;fulfillment_status:string|null;item_quantity:number};
export type PortalSnapshot={inventory_read:boolean;orders_read:boolean;products:PortalProduct[];orders:PortalOrder[]};
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Access denied');return v as Record<string,unknown>};
const text=(v:unknown,max:number):string=>{if(typeof v!=='string'||v.length>max)throw Error('Access denied');return v};
const integer=(v:unknown,min:number):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min)throw Error('Access denied');return v};
const bool=(v:unknown):boolean=>{if(typeof v!=='boolean')throw Error('Access denied');return v};
const array=(v:unknown,max:number):unknown[]=>{if(!Array.isArray(v)||v.length>max)throw Error('Access denied');return v};
const orderStatus=(v:unknown)=>{const s=text(v,40);if(!/^[a-z][a-z0-9_]*$/i.test(s))throw Error('Access denied');return s};
export function decodePortal(value:unknown):PortalSnapshot{
 const v=obj(value),inventory=bool(v.inventory_read),orders=bool(v.orders_read);
 if(!inventory&&!orders)throw Error('Access denied');
 const rows=array(v.products,550),items=array(v.orders,100);
 if((!inventory&&rows.length)||(!orders&&items.length))throw Error('Access denied');
 const productIds=new Set<number>(),orderIds=new Set<number>();
 const products=rows.map(x=>{const p=obj(x),id=integer(p.id,1);if(productIds.has(id))throw Error('Access denied');productIds.add(id);return {id,title:text(p.title,240),category:text(p.category,120),stock:integer(p.stock,0),active:bool(p.active)}});
 const orderRows=items.map(x=>{const o=obj(x),id=integer(o.id,1),created_at=text(o.created_at,64);if(orderIds.has(id)||!Number.isFinite(Date.parse(created_at)))throw Error('Access denied');orderIds.add(id);return {id,created_at,status:orderStatus(o.status),fulfillment_status:o.fulfillment_status===null?null:orderStatus(o.fulfillment_status),item_quantity:integer(o.item_quantity,0)}});
 return {inventory_read:inventory,orders_read:orders,products,orders:orderRows};
}
export function filterProducts(snapshot:PortalSnapshot|null,query:string){
 if(!snapshot?.inventory_read)return [];
 const needle=query.trim().toLowerCase();
 return snapshot.products.filter(p=>[p.id,p.title,p.category].some(x=>String(x).toLowerCase().includes(needle)));
}
type Path='/auth/v1/token?grant_type=password'|'/rest/v1/rpc/controller_staff_portal'|'/auth/v1/logout?scope=local';
type RequestBody={email:string;password:string}|Record<string,never>;
export function staffRequest(base:string,key:string,fetcher:typeof fetch=fetch){
 return async(path:Path,payload:RequestBody,access:string|null=null):Promise<unknown>=>{
  const response=await fetcher(base+path,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},body:JSON.stringify(payload),cache:'no-store'});
  if(!response.ok)throw Error('Access denied');
  return response.status===204?null:response.json();
 }
}
export type PortalView={busy:boolean;authenticated:boolean;snapshot:PortalSnapshot|null;status:string;query:string;limit:number;formVersion:number};
type Deps={request:ReturnType<typeof staffRequest>;visible:()=>boolean;update:(view:PortalView)=>void};
export function createPortalRuntime(deps:Deps){
 let token:string|null=null,generation=0;
 let view:PortalView={busy:false,authenticated:false,snapshot:null,status:'',query:'',limit:30,formVersion:0};
 const emit=(patch:Partial<PortalView>)=>{view={...view,...patch};deps.update(view)};
 const current=(g:number,t:string|null)=>g===generation&&t===token&&deps.visible();
 const clear=(status='')=>{generation++;token=null;emit({busy:false,authenticated:false,snapshot:null,status,query:'',limit:30,formVersion:view.formVersion+1})};
 async function fetchSnapshot(g:number,t:string){
  if(!current(g,t))return;
  emit({snapshot:null,status:'অনুমতি যাচাই হচ্ছে…'});
  try{
   const result=await deps.request('/rest/v1/rpc/controller_staff_portal',{},t);
   if(!current(g,t))return;
   emit({snapshot:decodePortal(result),authenticated:true,status:'অনুমোদিত তথ্য · Sample Market'});
  }catch{
   if(current(g,t))clear('অ্যাক্সেস নেই, মেয়াদ শেষ হয়েছে, অথবা সংযোগে সমস্যা। আবার লগইন করুন।');
  }
 }
 async function login(email:string,password:string){
  if(view.busy||!deps.visible()||token)return;
  const g=++generation;emit({busy:true,status:'লগইন হচ্ছে…',formVersion:view.formVersion+1});
  try{
   const res=obj(await deps.request('/auth/v1/token?grant_type=password',{email:email.trim(),password}));
   if(!current(g,null))return;
   const access=text(res.access_token,16384);if(!access)throw Error('Access denied');
   token=access;
   await fetchSnapshot(g,access);
  }catch{if(g===generation&&deps.visible())clear('লগইন করা যায়নি। Market ইমেইল ও পাসওয়ার্ড যাচাই করুন।')}
  finally{if(g===generation&&deps.visible())emit({busy:false})}
 }
 async function refresh(){
  if(!token||view.busy||!deps.visible())return;
  const t=token,g=++generation;emit({busy:true});
  try{await fetchSnapshot(g,t)}finally{if(current(g,t))emit({busy:false})}
 }
 async function logout(){
  const old=token;clear('লগআউট হয়েছে।');
  if(old)await deps.request('/auth/v1/logout?scope=local',{},old).catch(()=>null);
 }
 function hidden(){
  // Invalidate every outstanding request. On return, do a fresh authorized read;
  // an older response must never repopulate DOM while hidden or after foreground.
  generation++;emit({busy:false,snapshot:null,status:token?'অনুমতি যাচাই হবে…':'',formVersion:view.formVersion+1});
 }
 function search(value:string){if(view.snapshot?.inventory_read&&deps.visible())emit({query:value,limit:30})}
 function more(){if(view.snapshot?.inventory_read&&deps.visible())emit({limit:Math.min(550,view.limit+30)})}
 return {view:()=>view,login,refresh,logout,hidden,clear,search,more};
}
