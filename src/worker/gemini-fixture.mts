// Fixed synthetic scenarios only. No externally controlled text or customer data.
import {converse} from './brain.mjs';
import {makePilot,TEXT_MODEL} from './gemini-text-pilot.mjs';
import {VOICE_MODEL} from './voice-demo.mjs';
import type {FetchLike} from './contracts.mjs';
import type {SharedContext} from './shared-context.mjs';
type Scenario='product'|'suggestion'|'followup';
interface SyntheticCase{message:string;history?:{role:'user'|'assistant';text:string}[];sharedContext?:SharedContext}
interface FixtureOptions{scenario:unknown;apiKey:unknown;fetcher:FetchLike}
const fixtures=[
 {id:2147483640,title:'DEMO Green Notebook',category:'stationery',price:120,stock:12,active:true},
 {id:2147483641,title:'DEMO Ball Pen',category:'stationery',price:25,stock:30,active:true},
 {id:2147483642,title:'DEMO Blue Notebook',category:'stationery',price:180,stock:0,active:true},
 {id:2147483643,title:'DEMO Hidden notebook',category:'stationery',price:20,stock:50,active:false}
];
const cases:Readonly<Record<Scenario,SyntheticCase>>=Object.freeze({
 product:{message:'DEMO Green Notebook-এর দাম কত এবং কতগুলো স্টকে আছে?'},
 suggestion:{message:'স্টেশনারি থেকে ১৫০ টাকার মধ্যে কী কী নিতে পারি?'},
 followup:{message:'ওই খাতাটা এখন কত টাকা এবং স্টকে আছে?',history:[{role:'user',text:'DEMO Green Notebook দেখাও'},{role:'assistant',text:'DEMO Green Notebook'}],sharedContext:{product_ids:[2147483640],topic:'price'}}
});
export function validScenario(s:unknown):s is Scenario{return typeof s==='string'&&Object.hasOwn(cases,s);}
export async function runFixture({scenario,apiKey,fetcher}:FixtureOptions){
 if(!validScenario(scenario))throw Error('Invalid synthetic scenario');
 const selected=cases[scenario];let calls=0;const t=Date.now();
 const adapter=makePilot({apiKey,syntheticOnly:true,fetcher});
 const result=await converse({mode:'customer',...structuredClone(selected),market:{products:structuredClone(fixtures)},main:{products:[]},provider:async p=>{calls++;return adapter(p);}});
 if(result.proposal||result.orderDraft||!result.reply||calls<1)throw Error('No verified model response');
 // The synthetic IDs must never produce real clickable product URLs, including
 // ordinary URLs that might be returned by a future model response.
 const reply=result.reply.replace(/(?:https?:\/\/|www\.)[^\s<>"]+/gi,'[demo link removed]');
 return {reply,model:TEXT_MODEL,voiceModel:VOICE_MODEL.replace(/^models\//,''),synthetic:true,calls,elapsedMs:Date.now()-t};
}
