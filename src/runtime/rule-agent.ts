/* Predictable free rule-based pilot. No LLM or social-message transmission. */
type Product={id:number;name:string;active:boolean;stock:number;price_paisa:number};
export type Intent={kind:'error';message:string}|{kind:'draft';customer:string;product:Product;qty:number}|{kind:'restock'|'pending'|'stock'|'sales'|'help'};
type R=Record<string,unknown>;
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
const whole=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const digits=(x:unknown)=>String(x).replace(/[০-৯]/g,c=>String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
function products(raw:unknown):Product[]{return Array.isArray(raw)?raw.flatMap((v:unknown)=>{const p=rec(v);return p&&whole(p.id)&&p.id>0&&typeof p.name==='string'&&typeof p.active==='boolean'&&whole(p.stock)&&whole(p.price_paisa)?[{id:p.id,name:p.name,active:p.active,stock:p.stock,price_paisa:p.price_paisa}]:[]}):[];}
export function interpret(input:unknown,raw:unknown):Intent{
 const q=String(input).trim(),n=q.toLowerCase();
 if(/^(অর্ডার|order)\s*[:：]/i.test(q)){
  const parts=q.slice(q.search(/[:：]/)+1).split('|').map(x=>x.trim());
  if(parts.length!==3||!parts[0]||parts[0].length>160)return {kind:'error',message:'ফরম্যাট: অর্ডার: ক্রেতা | পণ্যের নাম | পরিমাণ'};
  const found=products(raw).filter(p=>p.active&&p.name.trim().toLowerCase()===parts[1].toLowerCase()),qty=Number(digits(parts[2]));
  if(found.length!==1)return {kind:'error',message:'সঠিক ও অনন্য পণ্যের নাম লিখুন।'};
  if(!Number.isInteger(qty)||qty<1||qty>1000||qty>found[0].stock)return {kind:'error',message:'বর্তমান স্টকের মধ্যে সঠিক পরিমাণ দিন।'};
  return {kind:'draft',customer:parts[0],product:found[0],qty};
 }
 if(/রিস্টক|restock|পুনরায়|আনা উচিত|কিনতে|চাহিদা|forecast/.test(n))return {kind:'restock'};
 if(/পেন্ডিং|pending|অর্ডার|order/.test(n))return {kind:'pending'};
 if(/স্টক|stock|inventory|পণ্য|product/.test(n))return {kind:'stock'};
 if(/বিক্রি|sales|revenue|সেল|মাস/.test(n))return {kind:'sales'};
 return {kind:'help'};
}
export function reply(intent:Intent,s:unknown,fmt:(n:number)=>string,number:(n:number)=>string){
 const m=rec(rec(s)?.metrics),missing='ব্যবসার তথ্য যাচাই করা যায়নি। আবার রিফ্রেশ করুন।';
 switch(intent.kind){
 case 'error':return intent.message;
 case 'draft':return 'খসড়া অর্ডার: '+intent.customer+' — '+intent.product.name+' × '+number(intent.qty)+', '+fmt(intent.product.price_paisa*intent.qty)+'। নিশ্চিত করলে অপেক্ষমাণ অর্ডার হবে; এখন স্টক কমবে না।';
 case 'sales':return m&&whole(m.monthly_paid_paisa)&&whole(m.monthly_paid_orders)?'এই মাসে পেমেন্ট পাওয়া, বাতিল নয়: '+fmt(m.monthly_paid_paisa)+'। paid অর্ডার '+number(m.monthly_paid_orders)+'টি।':missing;
 case 'pending':return m&&whole(m.pending_orders)&&whole(m.old_pending)?'অপেক্ষমাণ অর্ডার '+number(m.pending_orders)+'টি; ২৪ ঘণ্টার বেশি অপেক্ষায় '+number(m.old_pending)+'টি।':missing;
 case 'stock':{
  if(!m||!whole(m.product_count)||!whole(m.stock_units)||!Array.isArray(m.low_stock))return missing;
  const low=m.low_stock.map(rec);if(low.some(p=>!p||typeof p.name!=='string'||!whole(p.stock)))return missing;
  return 'সক্রিয় পণ্য '+number(m.product_count)+'টি, মোট স্টক '+number(m.stock_units)+'। কম স্টক: '+(low.flatMap(p=>p&&typeof p.name==='string'&&whole(p.stock)?[p.name+' ('+number(p.stock)+')']:[]).join(', ')||'কোনোটি নয়')+'।';
 }
 case 'restock':{
  if(!m||!Array.isArray(m.demand))return missing;
  const rows=m.demand.map(rec);if(rows.some(p=>!p||typeof p.name!=='string'||typeof p.history_sufficient!=='boolean'||(p.history_sufficient&&!whole(p.suggested_restock))))return missing;
  const suggestions=rows.flatMap(p=>p&&p.history_sufficient&&whole(p.suggested_restock)&&p.suggested_restock>0?[p.name+' '+number(p.suggested_restock)+'টি']:[]),unavailable=rows.filter(p=>p&&!p.history_sufficient).length;
  return (suggestions.length?'৭ দিনের সাধারণ চাহিদা ও ২ ইউনিট সেফটি স্টকের অনুমান: '+suggestions.join(', '):'এখন নির্ভরযোগ্য রিস্টক সুপারিশ নেই।')+(unavailable?' '+number(unavailable)+'টি পণ্যের পর্যাপ্ত বিক্রির ইতিহাস নেই।':'')+' এটি আনুমানিক, কেনাকাটা নিজে থেকে হবে না।';
 }
 default:return 'আমি আপাতত নিয়মভিত্তিক ব্যবসা সহকারী। লিখুন: এই মাসের বিক্রি, কম স্টক, পেন্ডিং অর্ডার, রিস্টক, অথবা অর্ডার: ক্রেতা | পণ্য | পরিমাণ।';
 }
}
