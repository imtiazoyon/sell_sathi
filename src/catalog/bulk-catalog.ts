import {HEADERS,type CatalogInput} from './catalog-sheet';
export type Product={id:number;revision:number;title:string;category:string;description:string|null;price:number;stock:number;active:boolean};
export type ChangeRow=Omit<Product,'id'|'revision'|'description'>&{id:number|null;revision:number|null;description:string;expected_stock:number|null};
export type Field='title'|'category'|'description'|'price'|'stock'|'active';
const fields:Field[]=['title','category','description','price','stock','active'];
export const labels:Record<Field,string>={title:'নাম',category:'ক্যাটাগরি',description:'বিবরণ',price:'দাম',stock:'স্টক',active:'দৃশ্যমান'};
export const asText=(k:Field,v:unknown)=>k==='active'?(v?'হ্যাঁ':'না'):String(v??'');
export function pick(p:Product):CatalogInput{return {...Object.fromEntries(HEADERS.map(k=>[k,k==='expected_stock'?p.stock:p[k]??(k==='description'?'':null)])),expected_stock:p.stock};}
const int=(s:unknown,min:number,max:number,label:string)=>{
 const v=String(s??'').trim();
 if(!/^\d+$/.test(v)||!Number.isSafeInteger(Number(v))||Number(v)<min||Number(v)>max)throw Error(label+' '+min+'–'+max+' এর পূর্ণসংখ্যা হতে হবে');
 return Number(v);
};
function bool(s:unknown){const v=String(s??'').trim().toLowerCase();if(v==='true'||v==='1')return true;if(v==='false'||v==='0')return false;throw Error('active কলামে TRUE বা FALSE লিখুন')}
export function normalized(row:CatalogInput):ChangeRow{
 const title=String(row.title??'').trim(),category=String(row.category??'').trim(),description=String(row.description??'');
 if(!title||[...title].length>120||!category||[...category].length>60||[...description].length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(title+category+description))throw Error('নাম (১–১২০), ক্যাটাগরি (১–৬০), বিবরণ (সর্বোচ্চ ৫০০) যাচাই করুন');
 const fresh=String(row.id??'').trim()==='';
 if(fresh&&(String(row.revision??'').trim()!==''||String(row.expected_stock??'').trim()!==''))throw Error('নতুন পণ্যের ID, revision ও expected_stock ফাঁকা রাখুন');
 return {id:fresh?null:int(row.id,1,999999999,'ID'),revision:fresh?null:int(row.revision,1,999999999,'revision'),title,category,description,price:int(row.price,1,100000000,'দাম'),stock:int(row.stock,0,100000,'স্টক'),active:bool(row.active),expected_stock:fresh?null:int(row.expected_stock,0,100000,'expected_stock')};
}
type Source='file'|'selection';
export type Draft={changes:{p:ChangeRow;old:CatalogInput|null;diff:Field[];label:string}[];errors:string[];added:number;unchanged:number;key:string;source:Source};
export function stage(rows:CatalogInput[],products:Product[],source:Source,key:string):Draft{
 const map=new Map(products.map(p=>[p.id,p])),ids=new Set<number>(),changes:Draft['changes']=[],errors:string[]=[];
 let added=0,unchanged=0;
 rows.forEach((raw,i)=>{
  try{
   const p=normalized(raw),rowLabel=source==='file'?'Excel row '+(i+2):'SKU '+p.id;
   let old:Product|undefined;
   if(p.id!==null){if(ids.has(p.id))throw Error('একই ID একাধিকবার আছে');ids.add(p.id);old=map.get(p.id);if(!old||old.revision!==p.revision||old.stock!==p.expected_stock)throw Error('ID বা revision আর মেলে না। নতুন export নিন');}else added++;
   const diff=fields.filter(k=>!old||p[k]!==old[k]);
   if(!diff.length){unchanged++;return}
   changes.push({p,old:old?pick(old):null,diff,label:rowLabel});
  }catch(e){errors.push('সারি '+(i+2)+': '+(e instanceof Error?e.message:String(e)))}
 });
 if(products.length+added>550)errors.push('সর্বোচ্চ ৫৫০টি Market পণ্য রাখা যাবে।');
 return {changes,errors,added,unchanged,key,source};
}
export function productsFrom(input:unknown):Product[]{
 if(!Array.isArray(input))throw Error('Market product data unavailable.');
 const ids=new Set<number>();
 return input.map(v=>{
  if(!v||typeof v!=='object')throw Error('Invalid Market product data.');
  const p=v as Record<string,unknown>;
  if(typeof p.id!=='number'||!Number.isSafeInteger(p.id)||p.id<=0||ids.has(p.id)||typeof p.revision!=='number'||!Number.isSafeInteger(p.revision)||p.revision<=0||typeof p.stock!=='number'||!Number.isSafeInteger(p.stock)||p.stock<0||typeof p.price!=='number'||!Number.isSafeInteger(p.price)||p.price<=0||typeof p.title!=='string'||typeof p.category!=='string'||(p.description!==null&&typeof p.description!=='string')||typeof p.active!=='boolean')throw Error('Invalid Market product data.');
  ids.add(p.id);
  return {id:p.id,revision:p.revision,title:p.title,category:p.category,description:p.description,price:p.price,stock:p.stock,active:p.active};
 });
}
export function filtered(products:Product[],query:string){const q=query.trim().toLowerCase();return products.filter(p=>!q||[p.id,p.title,p.category].some(x=>String(x).toLowerCase().includes(q)))}
export type BulkState={query:string;selection:Set<number>;draft:Draft|null;summary:string;generation:number};
export const freshState=(generation=0):BulkState=>({query:'',selection:new Set(),draft:null,summary:'',generation});
export type Dependencies={context:()=>string|null;products:()=>unknown;refresh:()=>Promise<unknown>;apply:(rows:ChangeRow[],key:string,guard:()=>boolean)=>Promise<unknown>;read:(file:File)=>Promise<CatalogInput[]>;download:(rows:CatalogInput[],name:string)=>void;uuid:()=>string};
export function createBulkRuntime(deps:Dependencies){
 let scope:string|null=null,state=freshState(),pending=false;
 const reset=()=>{scope=null;state=freshState(state.generation+1)};
 const sync=()=>{const current=deps.context();if(current!==scope){reset();scope=current}return current};
 const products=()=>productsFrom(deps.products());
 const requireScope=()=>{const s=sync();if(!s)throw Error('Market আগে Connect করুন।');return s};
 const guard=(g:number,s:string)=>g===state.generation&&scope===s&&deps.context()===s;
 const assertContext=(g:number,s:string)=>{if(!guard(g,s))throw Error('Market সংযোগ বদলে গেছে। আবার শুরু করুন।')};
 const begin=()=>{if(pending)throw Error('Bulk request already in progress.');const s=requireScope();pending=true;return {s,g:state.generation}};
 const makeDraft=(rows:CatalogInput[],source:Source)=>{state.draft=stage(rows,products(),source,deps.uuid());state.summary=''};
 const view=()=>{const connected=!!sync();return {connected,state,rows:connected?filtered(products(),state.query):[]}};
 const select=(id:number,checked:boolean)=>{if(!sync()||pending||!products().some(p=>p.id===id))return;if(checked)state.selection.add(id);else state.selection.delete(id)};
 async function click(d:Record<string,unknown>){
  const {s,g}=begin();
  try{
   if(d.bulkExport!==undefined||d.bulkTemplate!==undefined){
    await deps.refresh();assertContext(g,s);
    deps.download(d.bulkTemplate!==undefined?[]:products().map(pick),d.bulkTemplate!==undefined?'market-catalog-template.xlsx':'market-catalog.xlsx');return;
   }
   if(d.bulkAll!==undefined){const rows=filtered(products(),state.query);if(rows.length&&rows.every(p=>state.selection.has(p.id)))rows.forEach(p=>state.selection.delete(p.id));else rows.forEach(p=>state.selection.add(p.id));return}
   if(d.bulkClear!==undefined){state.selection.clear();return}
   if(d.bulkCancel!==undefined){state.draft=null;return}
   if(d.bulkApply!==undefined){
    const current=state.draft;if(!current||current.errors.length||!current.changes.length)throw Error('আগে ত্রুটিহীন preview তৈরি করুন।');
    const valid=()=>guard(g,s)&&state.draft===current;
    assertContext(g,s);
    const result=await deps.apply(current.changes.map(c=>c.p),current.key,valid);
    assertContext(g,s);
    const r=result as Record<string,unknown>|null;
    if(!r||typeof r.updated!=='number'||!Number.isSafeInteger(r.updated)||r.updated<0||typeof r.created!=='number'||!Number.isSafeInteger(r.created)||r.created<0||typeof r.skipped!=='number'||!Number.isSafeInteger(r.skipped)||r.skipped<0||r.created!==current.added||r.updated+r.skipped!==current.changes.length-current.added)throw Error('সেভের ফল যাচাই করা যায়নি। Refresh করুন।');
    state.draft=null;state.selection.clear();state.summary='সেভ হয়েছে: '+r.updated+'টি সম্পাদনা, '+r.created+'টি নতুন পণ্য।'+(r.skipped?' '+r.skipped+'টি অপরিবর্তিত।':'');
    try{await deps.refresh();assertContext(g,s)}catch{if(guard(g,s))state.summary+=' নতুন তথ্য পেতে আবার Refresh করুন।'}
   }
  }finally{pending=false}
 }
 async function submit(form:string|undefined,d:FormData){
  const {s,g}=begin();
  try{
   if(form==='bulk-catalog-search'){state.query=String(d.get('q')||'');return}
   if(form==='bulk-catalog-file'){
    state.draft=null;state.summary='';
    const file=d.get('file');if(!(file instanceof File))throw Error('Choose a .xlsx or UTF-8 .csv file (maximum 4 MB)');
    const rows=await deps.read(file);assertContext(g,s);await deps.refresh();assertContext(g,s);makeDraft(rows,'file');return;
   }
   if(form==='bulk-catalog-edit'){
    state.draft=null;state.summary='';
    if(!state.selection.size)throw Error('প্রথমে অন্তত একটি পণ্য নির্বাচন করুন।');
    const price=String(d.get('price')||''),stock=String(d.get('stock')||''),active=String(d.get('active')||'');
    if(!price&&!stock&&!active)throw Error('অন্তত একটি নতুন মান দিন।');
    const rows=products().filter(p=>state.selection.has(p.id)).map(p=>({...pick(p),...(price?{price}:{}),...(stock?{stock}:{}),...(active?{active}:{})}));
    if(rows.length!==state.selection.size)throw Error('কিছু পণ্য আর নেই। নতুন করে নির্বাচন করুন।');
    makeDraft(rows,'selection');
   }
  }finally{pending=false}
 }
 return {reset,view,select,click,submit};
}
export type BulkView=ReturnType<ReturnType<typeof createBulkRuntime>['view']>;
