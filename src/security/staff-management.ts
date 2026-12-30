// Owner-only staff metadata. Do not retain arbitrary fields from RPC receipts.
export type Member={user_id:string;email:string;active:boolean;inventory_read:boolean;orders_read:boolean;revision:number;changed_at:string;account_eligible:boolean};
export type StaffEvent={id:number;kind:'grant'|'update'|'revoke'|'portal_read';actor:string;target:string;inventory_read:boolean;orders_read:boolean;created_at:string};
type CommerceAction={kind:string;actor:string;created_at:string};
export type StaffSnapshot={members:Member[];staff_events:StaffEvent[];commerce_actions:CommerceAction[]};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Staff data unavailable.');return v as Record<string,unknown>};
const list=(v:unknown)=>{if(!Array.isArray(v)||v.length>100)throw Error('Staff data unavailable.');return v};
const int=(v:unknown):number=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<1)throw Error('Invalid staff revision or ID.');return v};
const flag=(v:unknown):boolean=>{if(typeof v!=='boolean')throw Error('Invalid staff permission.');return v};
const uuid=(v:unknown):string=>{if(typeof v!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw Error('Invalid staff account.');return v};
const email=(v:unknown):string=>{if(typeof v!=='string'||v.length>254||!/^[^\s@]+@[^\s@]+$/.test(v))throw Error('Invalid staff email.');return v};
const time=(v:unknown):string=>{if(typeof v!=='string'||v.length>64||!Number.isFinite(Date.parse(v)))throw Error('Invalid staff date.');return v};
const kind=(v:unknown):string=>{if(typeof v!=='string'||! /^[a-z][a-z0-9_]{0,79}$/i.test(v))throw Error('Invalid activity type.');return v};
const unique=(ids:Set<string|number>,v:string|number)=>{if(ids.has(v))throw Error('Duplicate staff data.');ids.add(v)};
export const kinds={grant:'অ্যাক্সেস দেওয়া',update:'অনুমতি পরিবর্তন',revoke:'অ্যাক্সেস বন্ধ',portal_read:'Staff Portal দেখা'} as const;
export function decodeStaff(v:unknown):StaffSnapshot{
 const data=object(v),ids=new Set<string|number>(),events=new Set<string|number>();
 const members=list(data.members).map(x=>{const m=object(x),user_id=uuid(m.user_id);unique(ids,user_id);return {user_id,email:email(m.email),active:flag(m.active),inventory_read:flag(m.inventory_read),orders_read:flag(m.orders_read),revision:int(m.revision),changed_at:time(m.changed_at),account_eligible:flag(m.account_eligible)}});
 const staff_events=list(data.staff_events).map(x=>{const a=object(x),id=int(a.id),k=kind(a.kind);unique(events,id);if(!Object.hasOwn(kinds,k))throw Error('Invalid staff activity.');return {id,kind:k as StaffEvent['kind'],actor:email(a.actor),target:email(a.target),inventory_read:flag(a.inventory_read),orders_read:flag(a.orders_read),created_at:time(a.created_at)}});
 const commerce_actions=list(data.commerce_actions).map(x=>{const a=object(x);return {kind:kind(a.kind),actor:a.actor===null?'Customer / system':a.actor==='Customer / system'?a.actor:email(a.actor),created_at:time(a.created_at)}});
 return {members,staff_events,commerce_actions};
}
export const perms=(a:boolean,b:boolean)=>[a?'পণ্য ও স্টক':null,b?'অর্ডারের অবস্থা':null].filter(Boolean).join(' · ')||'কোনোটিই নয়';
export type Save={p_email:string;p_inventory:boolean;p_orders:boolean;p_revision:number|null;p_user:string|null};
export type Revoke={p_user:string;p_revision:number};
export function saveRequest(snapshot:StaffSnapshot,member:Member|null,form:FormData):Save{
 const address=email(String(form.get('email')??'').trim().toLowerCase()),inventory=form.has('inventory'),orders=form.has('orders');
 if(!inventory&&!orders)throw Error('অন্তত একটি অনুমতি নির্বাচন করুন।');
 if(member&&!snapshot.members.some(m=>m.user_id===member.user_id&&m.revision===member.revision))throw Error('Staff permissions changed; reload and review');
 return {p_email:address,p_inventory:inventory,p_orders:orders,p_revision:member?.revision??null,p_user:member?.user_id??null};
}
export function revokeRequest(snapshot:StaffSnapshot,member:Member):Revoke{
 const m=snapshot.members.find(x=>x.user_id===member.user_id&&x.revision===member.revision&&x.active);
 if(!m)throw Error('Staff permissions changed; reload and review');
 return {p_user:m.user_id,p_revision:m.revision};
}
export function receipt(v:unknown,revision:number|null,active:boolean){
 const r=object(v),rev=int(r.revision);
 if(r.unchanged===true&&revision!==null&&rev===revision)return;
 if(r.active!==active||rev!==(revision===null?1:revision+1))throw Error('Staff permission result could not be verified. Reload and review.');
}
export type StaffView={connected:boolean;status:string;busy:boolean;snapshot:StaffSnapshot|null;version:number};
type RpcName='controller_staff_owner_list'|'controller_staff_save'|'controller_staff_revoke';
type Deps={context:()=>string|null;rpc:(name:RpcName,args:Save|Revoke|Record<string,never>,guard:()=>boolean)=>Promise<unknown>;confirm:(question:string)=>boolean;update:(view:StaffView)=>void};
export function createStaffRuntime(deps:Deps){
 const scope=deps.context();
 let view:StaffView={connected:!!scope,status:'',busy:false,snapshot:null,version:0},disposed=false,invalid=false;
 const current=()=>!disposed&&!invalid&&scope!==null&&deps.context()===scope;
 const emit=(patch:Partial<StaffView>)=>{view={...view,...patch};if(!disposed)deps.update(view)};
 const invalidate=()=>{invalid=true;emit({snapshot:null,busy:false,status:'Market সংযোগ বদলেছে। Settings আবার খুলুন।'})};
 const dispose=()=>{disposed=true;invalid=true;view={...view,snapshot:null,busy:false,status:''}};
 const ready=()=>{if(!current()){if(!disposed&&!invalid&&scope)invalidate();return false}return !view.busy};
 const assertCurrent=()=>{if(!current())throw Error('Market connection changed.')};
 async function load(){const result=await deps.rpc('controller_staff_owner_list',{},current);assertCurrent();emit({snapshot:decodeStaff(result),version:view.version+1})}
 async function run(job:()=>Promise<void>){
  if(!ready())return;
  emit({busy:true,status:'অপেক্ষা করুন…'});
  try{await job();assertCurrent();emit({status:'সর্বশেষ তথ্য দেখাচ্ছে।'})}
  catch(e){if(current())emit({status:e instanceof Error?e.message.slice(0,300):'কাজটি করা যায়নি।',snapshot:null});else if(!disposed&&!invalid)invalidate()}
  finally{if(current())emit({busy:false})}
 }
 async function save(member:Member|null,form:FormData){
  if(!ready()||!view.snapshot)return;
  let p:Save;try{p=saveRequest(view.snapshot,member,form)}catch(e){emit({status:e instanceof Error?e.message:'কাজটি করা যায়নি।'});return}
  if(!deps.confirm(p.p_email+' অ্যাকাউন্টকে এই read-only অনুমতি দেবেন?\n'+perms(p.p_inventory,p.p_orders)))return;
  await run(async()=>{const r=await deps.rpc('controller_staff_save',p,current);assertCurrent();receipt(r,p.p_revision,true);await load()});
 }
 async function revoke(member:Member){
  if(!ready()||!view.snapshot)return;
  let p:Revoke;try{p=revokeRequest(view.snapshot,member)}catch(e){emit({status:e instanceof Error?e.message:'কাজটি করা যায়নি।'});return}
  if(!deps.confirm('কর্মীর Market staff access বন্ধ করবেন? আগের অনুমতি দিয়ে আর নতুন তথ্য নেওয়া যাবে না।'))return;
  await run(async()=>{const r=await deps.rpc('controller_staff_revoke',p,current);assertCurrent();receipt(r,p.p_revision,false);await load()});
 }
 return {view:()=>view,load:()=>run(load),save,revoke,invalidate,dispose};
}
