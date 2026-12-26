import assert from 'node:assert/strict';
import {converse} from '../worker/brain.mjs';
const final=content=>({choices:[{message:{content}}]});
const answer=async(raw,mode='customer',message='পণ্যের তথ্য বলো')=>{
 let prompts;
 const result=await converse({mode,message,market:{products:[]},main:{products:[]},provider:async p=>{prompts=p;return final(raw)}});
 assert.match(prompts.messages[0].content,/small paragraphs/);return result.reply;
};
const paragraphs='অবশ্যই!\n\nপণ্যটি সম্পর্কে কয়েকটি তথ্য:\n• দাম: ৳১১৯\n• স্টক: ৫৩টি\n\nআর কোনো প্রশ্ন থাকলে জানাও।';
for(const role of ['customer','owner']){
 assert.equal(await answer(paragraphs,role),paragraphs);
 assert.equal(await answer('হ্যালো! কেমন আছেন?',role),'হ্যালো! কেমন আছেন?');
 assert.equal(await answer('প্রথম কথা।\r\n\r\n\r\n দ্বিতীয় কথা।',role),'প্রথম কথা।\n\nদ্বিতীয় কথা।');
 const flat='পণ্যটি খুব জনপ্রিয়। বর্তমানে এটি স্টকে রয়েছে। এর দাম 119.50 টাকা। আপনি বিস্তারিত দেখতে পারবেন। আপনার আর কোনো প্রশ্ন থাকলে জানাতে পারেন।';
 const rendered=await answer(flat,role);assert(rendered.includes('\n\n'));assert.equal(rendered.replace(/\s+/g,' '),flat);
 const list=await answer('বিস্তারিত: ১. দাম ৳১১৯ ২. স্টক ৫৩টি ৩. ডেলিভারি চালু নেই।',role);assert(list.includes('\n২.'));assert(list.includes('\n৩.'));
 const long='বিস্তারিত জানতে চাইলে '.repeat(30).trim();const spaced=await answer(long,role);assert(spaced.includes('\n\n'));assert.equal(spaced.replace(/\s+/g,' '),long);
 assert(!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(await answer('hello\u0000world\u007f',role)));
}
const p={id:42,title:'Water',category:'groceries',price:119,stock:53,active:true};let calls=0;
let r=await converse({mode:'customer',message:'পানি order করব',market:{products:[p]},main:{products:[]},provider:async()=>calls++===0?{choices:[{message:{tool_calls:[{id:'s',function:{name:'search_products',arguments:'{"query":"42"}'}}]}}]}:final('অর্ডার নিশ্চিত করতে পারি না। [product:42]')});
assert(r.reply.includes('\n\nWater: https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/?product=42'));assert.equal(r.proposal,null);
console.log('PASS: both AI modes preserve Bangla paragraphs/bullets, format dense prose and inline lists, leave brief greetings unchanged, preserve exact numbers, strip controls, and separate validated product links.');
