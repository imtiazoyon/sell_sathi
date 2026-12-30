export const modes={owner:'Owner Agent',customer_immediate:'Website Inbox · তাৎক্ষণিক',customer_scheduled:'Website Inbox · অপেক্ষার পর'} as const;
const counters=['requests','succeeded','not_saved','failed','without_model','provider_calls','provider_returned','proposals','drafts','total_elapsed_ms'] as const;
export type Counter=typeof counters[number];
export type Counts=Record<Counter,number>;
export type Mode=keyof typeof modes;
export type Period=7|30;
export type Row=Counts&{day:string;mode:Mode};
export type Report={days:Period;from:string;to:string;first_recorded_at:string|null;last_recorded_at:string|null;rows:Row[];utc_today:{day:string;requests:number;provider_calls:number}};
export const zero=():Counts=>({requests:0,succeeded:0,not_saved:0,failed:0,without_model:0,provider_calls:0,provider_returned:0,proposals:0,drafts:0,total_elapsed_ms:0});
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const time=(v:unknown):v is string=>typeof v==='string'&&v.length<=64&&Number.isFinite(Date.parse(v));
export function sum(rows:Row[]):Counts{const total=zero();for(const r of rows)for(const k of counters)total[k]+=r[k];return total}
export function decodeUsage(v:unknown,windowDays:Period):Report|null{
 if(!obj(v)||v.days!==windowDays||!day(v.from)||!day(v.to)||Date.parse(v.to)-Date.parse(v.from)!==(windowDays-1)*86400000||!obj(v.utc_today)||!day(v.utc_today.day)||!int(v.utc_today.requests)||!int(v.utc_today.provider_calls)||!Array.isArray(v.rows)||v.rows.length>windowDays*3)return null;
 const first=v.first_recorded_at,last=v.last_recorded_at;
 if(!((first===null&&last===null)||(time(first)&&time(last)&&Date.parse(first)<=Date.parse(last))))return null;
 const seen=new Set<string>(),rows:Row[]=[];
 for(const r of v.rows){
  if(!obj(r)||!day(r.day)||r.day<v.from||r.day>v.to||typeof r.mode!=='string'||!Object.hasOwn(modes,r.mode))return null;
  const counts=zero();
  for(const k of counters){if(!int(r[k]))return null;counts[k]=r[k]}
  if(counts.requests!==counts.succeeded+counts.failed+counts.not_saved||counts.provider_returned>counts.provider_calls||counts.provider_calls>counts.requests*3||counts.without_model>counts.requests||counts.proposals+counts.drafts>counts.succeeded)return null;
  const id=r.day+r.mode;if(seen.has(id))return null;seen.add(id);
  rows.push({...counts,day:r.day,mode:r.mode as Mode});
 }
 if(!counters.every(k=>int(sum(rows)[k]))||((first===null||last===null)&&rows.length))return null;
 return {days:windowDays,from:v.from,to:v.to,first_recorded_at:first as string|null,last_recorded_at:last as string|null,rows,utc_today:{day:v.utc_today.day,requests:v.utc_today.requests,provider_calls:v.utc_today.provider_calls}};
}
export const validateUsage=(v:unknown,windowDays:number)=> (windowDays===7||windowDays===30)&&decodeUsage(v,windowDays)!==null;
export const labels={requests:'শেষ হওয়া নথিভুক্ত অনুরোধ',succeeded:'সফল',failed:'ব্যর্থ',not_saved:'Inbox-এ সেভ হয়নি',without_model:'মডেল না ডাকলেও নথিভুক্ত কাজ',provider_calls:'মডেল ডাকার চেষ্টা',provider_returned:'মডেল থেকে response এসেছে',proposals:'Owner প্রস্তাব',drafts:'Order draft সেভ'} as const;
export type UsageState={data:Report|null;days:Period};
type Deps={context:()=>string|null;read:(days:Period,guard:()=>boolean)=>Promise<unknown>};
export function createUsageRuntime(deps:Deps){
 let state:UsageState={data:null,days:7},generation=0,scope:string|null=null;
 const reset=()=>{generation++;state={data:null,days:7};scope=null};
 const sync=()=>{const next=deps.context();if(next!==scope){reset();scope=next}return next};
 async function load(connected:boolean){
  const c=sync(),g=++generation,days=state.days;state={...state,data:null};
  if(!connected||!c)return;
  const current=()=>g===generation&&c===deps.context();
  try{const result=await deps.read(days,current);if(current())state={days,data:decodeUsage(result,days)}}catch{}
 }
 async function click(d:Record<string,unknown>,connected:boolean){
  sync();
  if(d.aiUsageDays!==undefined){const next=Number(d.aiUsageDays);if(next!==7&&next!==30)return;state={data:null,days:next}}
  await load(connected);
 }
 return {reset,load,click,view:()=>{sync();return state}};
}
