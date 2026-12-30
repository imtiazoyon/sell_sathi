import {encryptSnapshot,decryptSnapshot,validateSnapshot,maxBackupFileBytes,type BackupSummary} from './backup-crypto';
type Kind='export'|'verify';
export type BackupView={connected:boolean;busy:boolean;status:string;formVersion:number};
type Dependencies={context:()=>string|null;visible:()=>boolean;cryptoAvailable:()=>boolean;snapshot:(guard:()=>boolean)=>Promise<unknown>;download:(encrypted:string,name:string)=>void;update:(v:BackupView)=>void};
export const summarize=(s:BackupSummary)=>{
 const fmt=new Intl.NumberFormat('bn-BD');
 return 'পণ্য '+fmt.format(s.products)+' (সক্রিয় '+fmt.format(s.activeProducts)+'), স্টক '+fmt.format(s.stock)+', অর্ডার '+fmt.format(s.orders)+', আইটেম '+fmt.format(s.items)+', খরচ '+fmt.format(s.expenses)+', কুপন '+fmt.format(s.coupons)+' · '+new Date(s.exportedAt).toLocaleString('bn-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Dhaka'});
};
export function createBackupRuntime(deps:Dependencies){
 const scope=deps.context();let epoch=0,disposed=false,invalid=false;
 let view:BackupView={connected:!!scope,busy:false,status:'',formVersion:0};
 const emit=(patch:Partial<BackupView>)=>{view={...view,...patch};if(!disposed)deps.update(view)};
 const current=(g:number)=>!disposed&&!invalid&&g===epoch&&!!scope&&scope===deps.context()&&deps.visible();
 const invalidate=()=>{invalid=true;epoch++;emit({connected:false,busy:false,status:'Market সংযোগ বদলেছে। Settings আবার খুলুন।',formVersion:view.formVersion+1})};
 const dispose=()=>{disposed=true;epoch++;view={connected:false,busy:false,status:'',formVersion:view.formVersion+1}};
 const hidden=()=>{epoch++;emit({busy:false,status:'',formVersion:view.formVersion+1})};
 async function submit(kind:Kind,d:FormData){
  if(view.busy||!current(epoch))return;
  if(kind!=='export'&&kind!=='verify')return;
  const passphrase=String(d.get('passphrase')||'');
  if(kind==='export'&&(String(d.get('confirm'))!==passphrase||!d.has('ack'))){emit({status:'Passphrase দুইবার একই দিন এবং সীমিত backup নিশ্চিত করুন।'});return}
  if(!deps.cryptoAvailable()){emit({status:'এই browser-এ নিরাপদ encryption সমর্থিত নয়। HTTPS ও নতুন browser ব্যবহার করুন।'});return}
  if(passphrase.length<12||passphrase.length>128){emit({status:'Backup passphrase ১২–১২৮ অক্ষর হতে হবে।'});return}
  const file=d.get('file'),g=++epoch;
  // Discard form values before any operation; only this invocation holds them.
  emit({busy:true,formVersion:view.formVersion+1,status:kind==='export'?'Market যাচাই ও encryption চলছে…':'স্থানীয় file যাচাই চলছে…'});
  const assertCurrent=()=>{if(!current(g))throw Error('Market changed')};
  try{
   if(kind==='export'){
    const snapshot=await deps.snapshot(()=>current(g));assertCurrent();
    const summary=validateSnapshot(snapshot),encrypted=await encryptSnapshot(snapshot,passphrase);
    assertCurrent();
    deps.download(encrypted,'salessathi-recovery-'+new Date(summary.exportedAt).toISOString().slice(0,10)+'.ssbackup');
    emit({status:'Encrypted file তৈরি হয়েছে। Downloads-এ সেভ হয়েছে কি না দেখুন। '+summarize(summary)});
   }else{
    if(!(file instanceof File)||file.size<1||file.size>maxBackupFileBytes)throw Error('Invalid size');
    const data=await file.text();assertCurrent();
    const snapshot=await decryptSnapshot(data,passphrase);assertCurrent();
    emit({status:'Encryption ও ডেটার সম্পর্ক যাচাই সফল। কোনো Live Restore হয়নি। '+summarize(validateSnapshot(snapshot))});
   }
  }catch{
   if(current(g))emit({status:kind==='export'?'Backup তৈরি হয়নি। সংযোগ, passphrase ও অনুমতি যাচাই করে আবার চেষ্টা করুন।':'Backup যাচাই হয়নি। ভুল passphrase, অসম্পূর্ণ বা পরিবর্তিত file হতে পারে।'});
  }finally{if(current(g))emit({busy:false});else if(!disposed&&g===epoch){if(deps.context()!==scope)invalidate();else hidden()}}
 }
 return {view:()=>view,submit,invalidate,hidden,dispose};
}
