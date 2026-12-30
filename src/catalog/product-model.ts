// Only fields used by the Controller catalog. Backend remains authoritative.
export type Product={id:number;revision:number;title:string;category:string;price:number;stock:number;description:string;active:boolean;image:string|null;variant_family:string|null;variant_size:string|null;variant_color:string|null};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(x:unknown,min:number,max=Number.MAX_SAFE_INTEGER):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const optional=(x:unknown)=>x==null?null:typeof x==='string'?x:null;
export function decodeProduct(v:unknown):Product|null{
 if(!obj(v)||!int(v.id,1)||!int(v.revision,1)||typeof v.title!=='string'||typeof v.category!=='string'||!int(v.price,1)||!int(v.stock,0)||typeof v.active!=='boolean'||(v.description!=null&&typeof v.description!=='string'))return null;
 for(const field of ['image','variant_family','variant_size','variant_color'])if(v[field]!=null&&typeof v[field]!=='string')return null;
 return {id:v.id,revision:v.revision,title:v.title,category:v.category,price:v.price,stock:v.stock,description:v.description??'',active:v.active,image:optional(v.image),variant_family:optional(v.variant_family),variant_size:optional(v.variant_size),variant_color:optional(v.variant_color)};
}
export function decodeProducts(v:unknown):Product[]|null{
 if(!Array.isArray(v))return null;
 const ids=new Set<number>(),result:Product[]=[];
 for(const row of v){const p=decodeProduct(row);if(!p||ids.has(p.id))return null;ids.add(p.id);result.push(p)}
 return result;
}
export function variantLabel(p:unknown){
 if(!obj(p)||typeof p.variant_family!=='string'||!p.variant_family)return '';
 return [p.variant_family,p.variant_size?'Size: '+String(p.variant_size):'',p.variant_color?'Color: '+String(p.variant_color):''].filter(Boolean).join(' · ');
}
export function variantFamilies(products:Product[]){return [...new Map(products.filter(x=>x.variant_family).map(x=>[x.variant_family!.toLowerCase(),x.variant_family!])).values()].sort()}
export function filterCatalog(products:Product[],query:string){const needle=query.trim().toLowerCase();return products.filter(p=>!needle||[p.title,p.category,String(p.id),variantLabel(p)].some(x=>x.toLowerCase().includes(needle)))}
export function findProduct(products:unknown,id:unknown):Product|null{
 if(!Array.isArray(products)||typeof id!=='string'&&!int(id,1)||!/^\d+$/.test(String(id)))return null;
 const matches=products.filter(p=>obj(p)&&String(p.id)===String(id));
 return matches.length===1?decodeProduct(matches[0]):null;
}
export function sameRevision(current:Product|null,old:Product){return !!current&&current.id===old.id&&current.revision===old.revision&&current.stock===old.stock}
const field=(d:FormData,k:string,max:number,required:boolean,trim=true)=>{
 const raw=d.get(k);if(typeof raw!=='string')throw Error('Product field unavailable.');
 const s=trim?raw.trim():raw;
 if((required&&!s)||[...s].length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))throw Error('Product field invalid: '+k);
 return s;
};
const numberField=(d:FormData,k:string,min:number,max:number)=>{const s=d.get(k);const x=typeof s==='string'&&s.trim()!==''?Number(s):NaN;if(!int(x,min,max))throw Error('Product field invalid: '+k);return x};
export type ProductParams={title:string;category:string;description:string;price:number;stock:number;image?:string;id?:number;revision?:number};
export function productRequest(d:FormData,p:Product|null):ProductParams{
 return {title:field(d,'title',120,true),category:field(d,'category',60,true),description:field(d,'description',500,false,false),price:numberField(d,'price',1,100000000),stock:numberField(d,'stock',0,100000),...(p?{id:p.id,revision:p.revision}:{})};
}
export function variantRequest(p:Product,d:FormData,id:string|undefined,revision:string|undefined){
 if(String(p.id)!==id||String(p.revision)!==revision)throw Error('Market admin and product revision required.');
 const family=field(d,'variant_family',80,false),size=field(d,'variant_size',40,false),color=field(d,'variant_color',40,false);
 if((!family&&(size||color))||(family&&!size&&!color))throw Error('Enter a family with at least one size/color, or clear all fields.');
 return {p_id:p.id,p_revision:p.revision,p_family:family,p_size:size,p_color:color};
}
// Existing image policy: only compressed JPEG data or exact approved DummyJSON CDN.
export function safeImg(src:unknown){
 const s=String(src||'');
 if(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s)&&s.length<=110000)return s;
 try{const u=new URL(s);if(u.origin==='https://cdn.dummyjson.com'&&u.pathname.startsWith('/product-images/')&&u.pathname.endsWith('.webp')&&!u.username&&!u.password&&!u.search&&!u.hash)return u.href}catch{}
 return '';
}
export async function photo(file:FormDataEntryValue|null){
 if(file===null||(file instanceof File&&!file.size))return null;
 if(!(file instanceof File))throw Error('Choose an image file.');
 if(file.size>10*1024*1024)throw Error('Choose an image smaller than 10 MB.');
 const img=new Image(),url=URL.createObjectURL(file);
 try{
  img.src=url;await img.decode();
  if(img.naturalWidth<1||img.naturalHeight<1)throw Error('Image unavailable.');
  const canvas=document.createElement('canvas'),ratio=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing unavailable.');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [.75,.6,.45,.3]){const u=canvas.toDataURL('image/jpeg',quality);if(u.startsWith('data:image/jpeg;base64,')&&u.length<=108000&&safeImg(u))return u}
  throw Error('Image is too large; choose a smaller one.');
 }finally{URL.revokeObjectURL(url)}
}
