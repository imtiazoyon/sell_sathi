import {validShopId,type ShopId} from './controller-state.js';
import {subject} from './auth-storage.js';
export const PHOTO_BUCKET='salessathi-product-photos';
export function photoPath(shop:unknown,product:unknown){if(!validShopId(shop)||!validShopId(product))throw Error('ছবির ঠিকানা সঠিক নয়।');return String(shop)+'/'+String(product)+'.jpg'}
export function photoEndpoint(base:string,path:unknown,read=false){
 if(typeof path!=='string'||!/^\d+\/\d+\.jpg$/.test(path))throw Error('ছবির ঠিকানা সঠিক নয়।');
 return base+'/storage/v1/object/'+(read?'authenticated/':'')+PHOTO_BUCKET+'/'+path;
}
export async function jpegPhoto(file:Blob){
 if(!(file instanceof Blob)||!file.size||file.size>50*1024*1024)throw Error('সঠিক ছবি বাছুন (সর্বোচ্চ ৫০ MB)।');
 const src=URL.createObjectURL(file);
 try{
  const image=new Image();image.src=src;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error('ছবি খোলা যায়নি।');
  const ratio=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(image.naturalWidth*ratio));c.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  const ctx=c.getContext('2d');if(!ctx)throw Error('ছবি খোলা যায়নি।');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
  for(const quality of [0.82,0.68,0.5,0.32]){const b=await new Promise<Blob|null>(resolve=>c.toBlob(resolve,'image/jpeg',quality));if(b&&b.type==='image/jpeg'&&b.size<=1048576)return b}
  throw Error('ছবিটি ১ MB-এর মধ্যে করা যায়নি। ছোট ছবি বাছুন।');
 }finally{URL.revokeObjectURL(src)}
}
type Port={base:string;key:string;shop:()=>ShopId|null;token:()=>string|null;access:()=>Promise<string>;fetcher:typeof fetch;content:()=>HTMLElement|null;encode?:(file:Blob)=>Promise<Blob>};
export function createPhotoRuntime(p:Port){
 let urls:string[]=[],generation=0;
 const clearPhotos=()=>{generation++;for(const u of urls)URL.revokeObjectURL(u);urls=[]};
 const endpoint=(path:unknown,read=false)=>photoEndpoint(p.base,path,read);
 const scope=()=>{const shop=p.shop(),token=p.token(),uid=subject(token);return ()=>!!token&&!!p.token()&&shop!==null&&String(p.shop())===String(shop)&&(!uid||uid===subject(p.token()))};
 async function uploadPhoto(product:unknown,file:Blob,guard=()=>true){
  const shop=p.shop(),current=scope(),path=photoPath(shop,product);
  const body=await (p.encode??jpegPhoto)(file),token=await p.access();
  if(!guard()||!current())throw Error('দোকান সংযোগ পরিবর্তন হয়েছে।');
  const r=await p.fetcher(endpoint(path),{method:'POST',headers:{apikey:p.key,Authorization:'Bearer '+token,'Content-Type':'image/jpeg','x-upsert':'true','cache-control':'0'},body});
  if(!r.ok)throw Error('ছবি আপলোড হয়নি। আবার চেষ্টা করুন।');
 }
 async function loadPhotos(){
  const gen=generation,current=scope(),shop=p.shop(),host=p.content();if(!shop||!host)return;
  for(const el of Array.from(host.querySelectorAll<HTMLElement>('[data-photo]'))){
   if(gen!==generation||!current())return;
   const path=el.dataset.photo;if(!path||!path.startsWith(String(shop)+'/'))continue;
   try{
    const url=endpoint(path,true),token=await p.access();if(gen!==generation||!current()||!el.isConnected)return;
    const r=await p.fetcher(url,{headers:{apikey:p.key,Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok)continue;
    const blob=await r.blob();if(gen!==generation||!current()||!el.isConnected)return;
    if(blob.type!=='image/jpeg'||blob.size>1048576)continue;
    const objectUrl=URL.createObjectURL(blob);urls.push(objectUrl);
    const img=document.createElement('img');img.alt='পণ্যের ছবি';img.src=objectUrl;img.className='product-photo';el.replaceChildren(img);
   }catch{}
  }
 }
 return {clearPhotos,photoEndpoint:endpoint,uploadPhoto,loadPhotos};
}
