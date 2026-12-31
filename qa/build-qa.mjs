// Shared-data QA candidate only. No provider secret copied. Source remains unchanged.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const mode=process.argv[2];
if(!['controller','market'].includes(mode))throw Error('Choose controller or market');
execFileSync(process.execPath,['scripts/build-typed.mjs'],{stdio:'inherit'});
await fs.rm('qa-web',{recursive:true,force:true});
await fs.cp('web','qa-web',{recursive:true});
const origins=[
 ['https://sell-sathi.imtiazahmedoyon.workers.dev','https://salessathi-controller-qa.imtiazahmedoyon.workers.dev'],
 ['https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev','https://salessathi-market-qa.imtiazahmedoyon.workers.dev']
];
const marker='<meta name="salessathi-private-workspace" content="1">';
const copyUpdates=[
 ['সেলসাথী | অনলাইন পাইলট','SalesSathi | ব্যবসার কন্ট্রোল সেন্টার'],
 ['এখন কেবল পরীক্ষামূলক ডেটা ব্যবহার করুন।','পরিবর্তন সংযুক্ত ওয়েবসাইটেও দেখা যাবে।'],
 ['ইমেইল ভেরিফিকেশন ফ্রি পরীক্ষার জন্য: শুধু অনুমোদিত প্রজেক্ট সদস্যদের ইমেইল, সীমিত পাঠানো। Google login ও ফোন OTP – provider সেটআপ বাকি।','যাচাইকৃত ইমেইল দিয়ে লগইন করুন।'],
 ['অনলাইন পাইলট · Messenger শুধু মেসেজ গ্রহণ · পেমেন্ট চালু নয়','SalesSathi · Business Controller'],
 ['SALESSATHI · E-COMMERCE CONTROL · TEST STORE','SALESSATHI · E-COMMERCE CONTROL'],
 ['<button disabled>Google দিয়ে লগইন</button> <button disabled>ফোন OTP</button>','']
];
async function rewrite(dir){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,ent.name);
  if(ent.isDirectory()){await rewrite(file);continue;}
  if(!/\.(html|js|css|txt|svg|json)$/.test(ent.name))continue;
  let str=await fs.readFile(file,'utf8');
  for(const [source,target] of origins)str=str.replaceAll(source,target);
  // Replace hostname-only links (not Supabase public API endpoints).
  for(const [source,target] of origins)str=str.replaceAll(source.slice(8),target.slice(8));
  if(ent.name.endsWith('.html')){
   str=str.replace('</head>',marker+'</head>');
   for(const [source,target] of copyUpdates)str=str.replaceAll(source,target);
   if(!str.includes('name="robots"'))str=str.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
  }
  await fs.writeFile(file,str);
 }
}
await rewrite('qa-web');
await fs.writeFile('qa-web/robots.txt','User-agent: *\nDisallow: /\n');
console.log('Private workspace assets built. Scoped Supabase RPCs unchanged; exact same-origin Gemini chat route only.');
