// Owner setup draft is metadata only: never fetch user-entered Website URLs,
// contact a third party, accept keys/passwords, or add a connector at runtime.
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validHost=host=>/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/i.test(host)&&!/(?:\.localhost|\.local|\.internal|\.test|\.invalid|\.onion)$/i.test(host);
export function setupRequest(label,website,configured=[]){
 label=String(label??'').trim();
 if(!label||label.length>80||/[\u0000-\u001f\u007f]/.test(label))throw Error('Website-এর নাম লিখুন (সর্বোচ্চ ৮০ অক্ষর)।');
 const raw=String(website??'').trim();if(raw.length>250||/[\u0000-\u0020\u007f]/.test(raw))throw Error('সঠিক Website HTTPS URL দিন।');
 let url;try{url=new URL(raw)}catch{throw Error('পূর্ণ HTTPS Website URL দিন।')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/'||!validHost(url.hostname))
  throw Error('শুধু Website-এর HTTPS মূল ঠিকানা দিন; login, token, query, private host বা path নয়।');
 if(url.origin==='https://sell-sathi.imtiazahmedoyon.workers.dev'||url.hostname.endsWith('.supabase.co'))throw Error('Controller বা API নয়, স্বাধীন storefront-এর URL দিন।');
 if(configured.some(s=>new URL(s.website).origin===url.origin))throw Error('এই Website ইতিমধ্যে অনুমোদিত তালিকায় আছে।');
 return {format:'salessathi-independent-store-setup-v1',label,website:url.origin+'/',status:'review_required',requirements:['Separate Market-compatible database','Verified owner/admin email','Reviewed connector & explicit API origin','Controller compatibility and security checks','Separate deployment approval']};
}
let draft=null;
export function resetStoreSetup(){draft=null;}
export function storeSetupView(){
 return '<details class="store-setup"'+(draft?' open':'')+'><summary>+ নতুন Website সংযোগের প্রস্তুতি</summary><p class="muted">এখানে শুধু একটি setup request তৈরি হবে। এই URL-এ কোনো request বা login যাবে না; অনুমোদিত backend ও পৃথক admin account যাচাই না হলে Website তালিকায় যোগ হবে না।</p><form class="form vertical" data-form="store-setup"><label>Website নাম<input name="label" maxlength="80" required></label><label>Website-এর HTTPS root<input name="website" type="url" placeholder="https://shop.example.com/" required maxlength="250"></label><label><input name="authorize" type="checkbox" style="width:auto" required> এই Website সংযোগের প্রস্তুতি নেওয়ার অধিকার আমার আছে।</label><button>Setup request তৈরি</button></form>'+(draft?'<div class="callout" role="status">Setup request তৈরি হয়েছে · '+escape(draft.label)+' · '+escape(draft.website)+'<p>অবস্থা: backend review ও যাচাইকরণ বাকি। এখনও সংযুক্ত নয়। কোনো তথ্য কোথাও পাঠানো হয়নি।</p><button data-store-download>Setup request (.json) ডাউনলোড</button><button data-store-clear>বাতিল</button></div>':'')+'</details>';
}
export function makeStoreSetup(formData,configured){
 if(formData.get('authorize')!=='on')throw Error('Website সংযোগের অনুমতি নিশ্চিত করুন।');
 draft=setupRequest(formData.get('label'),formData.get('website'),configured);
}
export function downloadStoreSetup(){
 if(!draft)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='salessathi-store-setup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
