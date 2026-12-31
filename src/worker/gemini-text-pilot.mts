import {record,type JsonRecord,type FetchLike} from './contracts.mjs';
// Gemini-only text transport. The calling route owns authorization, data-policy
// gating, redaction, product tools and proposals. Fixed-scenario pilot remains synthetic-only.
export const TEXT_MODEL='gemini-3.5-flash-lite';
const URL='https://generativelanguage.googleapis.com/v1beta/models/'+TEXT_MODEL+':generateContent';
export class GeminiQuotaError extends Error {
 readonly status=429;
 constructor(){super('Gemini request quota exhausted');}
}
function fail():never{throw Error('Gemini response unavailable')}
interface PilotOptions {apiKey:unknown;syntheticOnly:unknown;fetcher:FetchLike}
interface RecordedCall{id:string;name:string;arguments:string;providerId:string|null}
interface KnownCall extends RecordedCall{done:boolean}
interface RecordedTurn{calls:RecordedCall[];parts:unknown[]}
interface ContentTurn{role:'user'|'model';parts:unknown[]}
interface Declaration{name:string;description?:string;parametersJsonSchema:JsonRecord}
export interface PilotResponse{choices:[{message:{content:string|null;tool_calls?:{id:string;type:'function';function:{name:string;arguments:string}}[]}}]}
export type PilotProvider=(input:unknown)=>Promise<PilotResponse>;
export function makePilot({apiKey,syntheticOnly,fetcher}:PilotOptions):PilotProvider{
 if(syntheticOnly!==true)throw Error('Synthetic QA mode required');
 return makeGeminiText({apiKey,fetcher});
}
// Per-call factory. No alternative inference provider can be selected by input.
export function makeGeminiText({apiKey,fetcher}:{apiKey:unknown;fetcher:FetchLike}):PilotProvider{
 if(typeof fetcher!=='function'||typeof apiKey!=='string'||!apiKey.trim())throw Error('Gemini text unavailable');
 // Per conversation only. Retain provider-native model parts, especially
 // thought signatures which must be echoed on function response turns.
 const turns=new Map<string,RecordedTurn>();
 let counter=0;
 return async function provider(input:unknown):Promise<PilotResponse>{
  const options=record(input);
  if(++counter>3||!options||!Array.isArray(options.messages)||options.messages.length>24||!Array.isArray(options.tools))fail();
  const messages=options.messages as unknown[],tools=options.tools as unknown[];
  const system=record(messages[0]);
  if(system?.role!=='system'||typeof system.content!=='string')fail();
  const contents:ContentTurn[]=[];
  const known=new Map<string,KnownCall>();
  let pending:unknown[]=[];
  for(const value of messages.slice(1)){
   const m=record(value);if(!m)fail();
   if(m.role==='tool'){
    if(typeof m.tool_call_id!=='string'||typeof m.content!=='string')fail();
    const c=known.get(m.tool_call_id);if(!c||c.done)fail();
    c.done=true;
    let result:unknown;try{result=JSON.parse(m.content) as unknown;}catch{fail();}
    pending.push({functionResponse:{name:c.name,response:record(result)??{result},...(c.providerId?{id:c.providerId}:{})}});
    continue;
   }
   if(pending.length){contents.push({role:'user',parts:pending});pending=[];}
   if(m.role==='assistant'&&Array.isArray(m.tool_calls)&&m.tool_calls.length){
    const calls=m.tool_calls as unknown[],first=record(calls[0]);if(typeof first?.id!=='string')fail();
    const recorded=turns.get(first.id);
    if(!recorded||recorded.calls.length!==calls.length||recorded.calls.some((c,i)=>{const f=record(calls[i]),fn=record(f?.function);return c.id!==f?.id||c.name!==fn?.name||c.arguments!==fn?.arguments;}))fail();
    contents.push({role:'model',parts:recorded.parts});
    for(const c of recorded.calls)known.set(c.id,{...c,done:false});
   }else if((m.role==='user'||m.role==='assistant')&&typeof m.content==='string'){
    if(m.role==='assistant'&&m.tool_calls!==undefined&&m.tool_calls!==null&&!Array.isArray(m.tool_calls))fail();
    contents.push({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]});
   }else fail();
  }
  if(pending.length)contents.push({role:'user',parts:pending});
  if([...known.values()].some(c=>!c.done))fail();
  const declarations:Declaration[]=tools.map(value=>{
   const f=record(record(value)?.function),schema=record(f?.parameters);
   if(!f||typeof f.name!=='string'||!schema)fail();
   if(f.description!==undefined&&typeof f.description!=='string')fail();
   return {name:f.name,description:f.description,parametersJsonSchema:schema};
  });
  const t=options.temperature??0.2,max=options.max_completion_tokens??450;
  if(typeof t!=='number'||!Number.isFinite(t)||typeof max!=='number'||!Number.isSafeInteger(max)||max<1)fail();
  const body={systemInstruction:{parts:[{text:system.content}]},contents,tools:[{functionDeclarations:declarations}],
   toolConfig:{functionCallingConfig:{mode:'AUTO'}},
   generationConfig:{temperature:Math.max(0,Math.min(1,t)),maxOutputTokens:Math.min(600,max),thinkingConfig:{thinkingLevel:'MINIMAL'}}};
  const response=await fetcher(URL,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
  if(response.status===429)throw new GeminiQuotaError();
  if(!response.ok)fail();
  const data=record(await response.json()),candidates=data?.candidates;
  const candidate=Array.isArray(candidates)?record(candidates[0]):null;
  const parts=record(candidate?.content)?.parts;
  if(candidate?.finishReason!=='STOP'||!Array.isArray(parts)||parts.length>30)fail();
  const nativeParts=parts as unknown[],allowed=new Set(declarations.map(d=>d.name));
  const calls:RecordedCall[]=[],texts:string[]=[];
  for(const part of nativeParts){
   const p=record(part);if(!p)fail();
   if(p.functionCall){
    const f=record(p.functionCall),argsValue=record(f?.args);
    if(!f||typeof f.name!=='string'||!allowed.has(f.name)||!argsValue||calls.length>=3)fail();
    const args=JSON.stringify(argsValue);if(args.length>2000)fail();
    calls.push({id:'pilot-'+counter+'-'+calls.length,name:f.name,arguments:args,providerId:typeof f.id==='string'?f.id:null});
   }else if(typeof p.text==='string'&&!p.thought)texts.push(p.text);
  }
  if(!calls.length&&!texts.join('').trim())fail();
  if(calls.length)turns.set(calls[0].id,{calls,parts:structuredClone(nativeParts)});
  return {choices:[{message:{content:texts.join('')||null,...(calls.length?{tool_calls:calls.map(c=>({id:c.id,type:'function' as const,function:{name:c.name,arguments:c.arguments}}))}:{})}}]};
 };
}
