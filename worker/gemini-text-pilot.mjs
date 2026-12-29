// Isolated synthetic QA candidate only. Do not import into production routes.
// The existing brain keeps control of authorization, product tools, and proposals.
export const TEXT_MODEL='gemini-3.5-flash-lite';
const URL='https://generativelanguage.googleapis.com/v1beta/models/'+TEXT_MODEL+':generateContent';
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const fail=()=>{throw Error('Gemini pilot response unavailable')};
export function makePilot({apiKey,syntheticOnly,fetcher}){
 if(syntheticOnly!==true||typeof fetcher!=='function'||typeof apiKey!=='string'||!apiKey.trim())throw Error('Synthetic QA mode required');
 // Saved per conversation request, never across tenants. Keep provider-native
 // model parts verbatim, particularly thought signatures needed on tool turns.
 const turns=new Map();
 let counter=0;
 return async function provider({messages,tools,temperature,max_completion_tokens}){
  if(++counter>3||!Array.isArray(messages)||messages.length>24||!Array.isArray(tools))fail();
  const system=messages[0];
  if(system?.role!=='system'||typeof system.content!=='string')fail();
  const contents=[];
  const known=new Map();
  let pending=[];
  for(const m of messages.slice(1)){
   if(m.role==='tool'){
    const c=known.get(m.tool_call_id);if(!c||c.done)fail();
    c.done=true;
    const result=JSON.parse(m.content);
    pending.push({functionResponse:{name:c.name,response:isObject(result)?result:{result},...(c.providerId?{id:c.providerId}:{})}});
    continue;
   }
   if(pending.length){contents.push({role:'user',parts:pending});pending=[];}
   if(m.role==='assistant'&&m.tool_calls?.length){
    const recorded=turns.get(m.tool_calls[0].id);
    if(!recorded||recorded.calls.length!==m.tool_calls.length||recorded.calls.some((c,i)=>c.id!==m.tool_calls[i].id||c.name!==m.tool_calls[i].function.name||c.arguments!==m.tool_calls[i].function.arguments))fail();
    contents.push({role:'model',parts:recorded.parts});
    for(const c of recorded.calls)known.set(c.id,{...c,done:false});
   }else if(['user','assistant'].includes(m.role)&&typeof m.content==='string'){
    contents.push({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]});
   }else fail();
  }
  if(pending.length)contents.push({role:'user',parts:pending});
  if([...known.values()].some(c=>!c.done))fail();
  const declarations=tools.map(({function:f})=>{
   if(!f||typeof f.name!=='string'||!isObject(f.parameters))fail();
   return {name:f.name,description:f.description,parametersJsonSchema:f.parameters};
  });
  const body={systemInstruction:{parts:[{text:system.content}]},contents,tools:[{functionDeclarations:declarations}],
   toolConfig:{functionCallingConfig:{mode:'AUTO'}},
   generationConfig:{temperature:Math.max(0,Math.min(1,temperature??0.2)),maxOutputTokens:Math.min(600,max_completion_tokens??450),thinkingConfig:{thinkingLevel:'MINIMAL'}}};
  const response=await fetcher(URL,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
  if(response.status===429)throw Object.assign(Error('Gemini pilot quota exhausted'),{status:429});
  if(!response.ok)fail();
  const data=await response.json(),candidate=data?.candidates?.[0],parts=candidate?.content?.parts;
  if(candidate?.finishReason!=='STOP'||!Array.isArray(parts)||parts.length>30)fail();
  const allowed=new Set(declarations.map(d=>d.name)),calls=[],texts=[];
  for(const p of parts){
   if(p.functionCall){
    const f=p.functionCall;
    if(!allowed.has(f.name)||!isObject(f.args)||calls.length>=3)fail();
    const args=JSON.stringify(f.args);if(args.length>2000)fail();
    calls.push({id:'pilot-'+counter+'-'+calls.length,name:f.name,arguments:args,providerId:typeof f.id==='string'?f.id:null});
   }else if(typeof p.text==='string'&&!p.thought)texts.push(p.text);
  }
  if(!calls.length&&!texts.join('').trim())fail();
  if(calls.length)turns.set(calls[0].id,{calls,parts:structuredClone(parts)});
  return {choices:[{message:{content:texts.join('')||null,...(calls.length?{tool_calls:calls.map(c=>({id:c.id,type:'function',function:{name:c.name,arguments:c.arguments}}))}:{})}}]};
 };
}
