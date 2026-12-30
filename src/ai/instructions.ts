export const fields={
 language:{label:'ভাষা',choices:{auto:'কথোপকথনের ভাষা (Auto)',bn:'বাংলা',en:'English'}},
 tone:{label:'কথার ধরন',choices:{natural:'স্বাভাবিক',friendly:'বন্ধুত্বপূর্ণ',professional:'পেশাদার'}},
 detail:{label:'উত্তরের দৈর্ঘ্য',choices:{balanced:'পরিমিত ও পরিষ্কার',brief:'সংক্ষিপ্ত',expanded:'আরও ব্যাখ্যা সহ'}},
 layout:{label:'লেখার বিন্যাস',choices:{spacious:'পর্যাপ্ত স্পেস ও ছোট অনুচ্ছেদ',paragraphs:'ছোট অনুচ্ছেদ',bullets:'তালিকা / bullet (প্রয়োজনমতো)'}},
 next_step:{label:'উত্তরের শেষে',choices:{as_needed:'প্রয়োজনমতো পরবর্তী ধাপ',suggest:'প্রাসঙ্গিক একটি পরবর্তী ধাপ বা প্রশ্ন প্রস্তাব'}}
} as const;
type Fields=typeof fields;
type Field=keyof Fields;
export type Profile={[K in Field]:keyof Fields[K]['choices']};
export const defaults:Readonly<Profile>=Object.freeze({language:'auto',tone:'natural',detail:'balanced',layout:'spacious',next_step:'as_needed'});
export type Settings={revision:number;owner:Profile;customer:Profile};
const keys=Object.keys(fields) as Field[];
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validProfile(p:unknown):p is Profile{
 return obj(p)&&Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k)&&typeof p[k]==='string'&&Object.hasOwn(fields[k].choices,p[k]));
}
export function decodeSettings(p:unknown):Settings|null{
 if(!obj(p)||typeof p.revision!=='number'||!Number.isSafeInteger(p.revision)||p.revision<0||!validProfile(p.owner)||!validProfile(p.customer))return null;
 return {revision:p.revision,owner:{...p.owner},customer:{...p.customer}};
}
export type Request={p_revision:number;p_owner:Profile;p_customer:Profile};
export function instructionsRequest(revision:string|undefined,data:FormData,reset:boolean):Request{
 if(revision===undefined||!/^\d+$/.test(revision))throw Error('AI Instructions সঠিক নয়।');
 const rev=Number(revision),owner=reset?{...defaults}:Object.fromEntries(keys.map(k=>[k,data.get('owner_'+k)])),customer=reset?{...defaults}:Object.fromEntries(keys.map(k=>[k,data.get('customer_'+k)]));
 if(!Number.isSafeInteger(rev)||rev<0||!validProfile(owner)||!validProfile(customer))throw Error('AI Instructions সঠিক নয়।');
 return {p_revision:rev,p_owner:owner,p_customer:customer};
}
export function instructionsReceipt(result:unknown,request:Request):Settings{
 const next=decodeSettings(result);
 if(!next||next.revision<1||![request.p_revision,request.p_revision+1].includes(next.revision)||keys.some(k=>next.owner[k]!==request.p_owner[k]||next.customer[k]!==request.p_customer[k]))throw Error('AI Instructions সেভ যাচাই করা যায়নি। ডেটা রিফ্রেশ করুন।');
 return next;
}
type Deps={context:()=>string|null;snapshot:()=>unknown;save:(data:Request,guard:()=>boolean)=>Promise<unknown>;refresh:()=>Promise<unknown>;assign:(settings:Settings)=>void};
export function createInstructionsRuntime(deps:Deps){
 let busy=false,generation=0;
 const reset=()=>{generation++};
 async function save(revision:string|undefined,data:FormData,defaults:boolean){
  const scope=deps.context();if(!scope||!decodeSettings(deps.snapshot()))throw Error('Verified Market admin connection required.');
  if(busy)throw Error('AI Instructions save already in progress.');
  const request=instructionsRequest(revision,data,defaults),g=generation;
  const current=()=>g===generation&&scope===deps.context();
  busy=true;
  try{
   let result:unknown;
   try{result=await deps.save(request,current)}catch(e){
    if(current()&&e instanceof Error&&/instructions changed/i.test(e.message)){await deps.refresh();if(!current())throw Error('Market connection changed.');throw Error('AI Instructions অন্য জায়গায় বদলেছে। নতুন সেটিংস দেখে আবার সেভ করুন।')}
    throw e;
   }
   if(!current())throw Error('AI Instructions সেভ যাচাই করা যায়নি। ডেটা রিফ্রেশ করুন।');
   deps.assign(instructionsReceipt(result,request));
  }finally{busy=false}
 }
 return {reset,save};
}
