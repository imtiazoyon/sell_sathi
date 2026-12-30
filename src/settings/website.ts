type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
const text=(x:unknown,max:number):string|null=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=max?x.trim():null;
export type SiteSettings={hero_title:string;hero_subtitle:string;announcement:string;maintenance:boolean};
export const baseCfg:Readonly<SiteSettings>=Object.freeze({hero_title:'Discover more. Shop smarter.',hero_subtitle:'500 sample products, 24 categories. Explore Bangladesh’s test marketplace.',announcement:'TEST STORE — No real payments or delivery',maintenance:false});
export function projectSettings(raw:unknown):SiteSettings{
 const o=rec(raw);
 return {hero_title:text(o?.hero_title,80)??baseCfg.hero_title,hero_subtitle:text(o?.hero_subtitle,160)??baseCfg.hero_subtitle,announcement:text(o?.announcement,100)??baseCfg.announcement,maintenance:o?.maintenance===true};
}
export const settingsRevision=(s:SiteSettings)=>JSON.stringify(s);
export function prepareSiteSettings(form:FormData):SiteSettings{
 const hero_title=text(form.get('hero_title'),80),hero_subtitle=text(form.get('hero_subtitle'),160),announcement=text(form.get('announcement'),100);
 if(!hero_title||!hero_subtitle||!announcement)throw Error('Website-এর তথ্য সঠিকভাবে পূরণ করুন।');
 return {hero_title,hero_subtitle,announcement,maintenance:form.has('maintenance')};
}
export const validSiteReceipt=(raw:unknown)=>rec(raw)?.site_updated===true;
export type Audit={kind:string;created_at:string};
export function projectAudit(raw:unknown):Audit[]{
 return Array.isArray(raw)?raw.flatMap(v=>{const o=rec(v);return typeof o?.kind==='string'&&typeof o.created_at==='string'&&Number.isFinite(Date.parse(o.created_at))?[{kind:o.kind,created_at:o.created_at}]:[]}):[];
}
const validHost=(host:string)=>/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/i.test(host)&&!/(?:\.localhost|\.local|\.internal|\.test|\.invalid|\.onion)$/i.test(host);
export type StoreView={id:string;label:string;website:string;hostname:string};
export function storeProjection(raw:unknown):StoreView[]{
 if(!Array.isArray(raw))return [];
 return raw.flatMap(v=>{
 const o=rec(v);if(typeof o?.id!=='string'||typeof o.label!=='string'||typeof o.website!=='string')return [];
 try{const u=new URL(o.website);if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash)return [];return [{id:o.id,label:o.label,website:u.href,hostname:u.hostname}]}catch{return []}
 });
}
export type SetupDraft={format:'salessathi-independent-store-setup-v1';label:string;website:string;status:'review_required';requirements:string[]};
export function setupRequest(labelValue:unknown,website:unknown,configured:unknown=[]):SetupDraft{
 const label=text(labelValue,80);
 if(!label||/[\u0000-\u001f\u007f]/.test(label))throw Error('Website-এর নাম লিখুন (সর্বোচ্চ ৮০ অক্ষর)।');
 const raw=typeof website==='string'?website.trim():'';
 if(raw.length>250||/[\u0000-\u0020\u007f]/.test(raw))throw Error('সঠিক Website HTTPS URL দিন।');
 let url:URL;try{url=new URL(raw)}catch{throw Error('পূর্ণ HTTPS Website URL দিন।')}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||url.pathname!=='/'||!validHost(url.hostname))throw Error('শুধু Website-এর HTTPS মূল ঠিকানা দিন; login, token, query, private host বা path নয়।');
 if(url.origin==='https://sell-sathi.imtiazahmedoyon.workers.dev'||url.hostname.endsWith('.supabase.co'))throw Error('Controller বা API নয়, স্বাধীন storefront-এর URL দিন।');
 if(storeProjection(configured).some(s=>new URL(s.website).origin===url.origin))throw Error('এই Website ইতিমধ্যে অনুমোদিত তালিকায় আছে।');
 return {format:'salessathi-independent-store-setup-v1',label,website:url.origin+'/',status:'review_required',requirements:['Separate Market-compatible database','Verified owner/admin email','Reviewed connector & explicit API origin','Controller compatibility and security checks','Separate deployment approval']};
}
