// Narrow receive-only owned-Page pilot; never accept echoes or attachments as text.
export type Env = (name:string)=>string|undefined;
export type IncomingText={page_id:string;message_id:string;sender_id:string;message_text:string;sent_ms:number};
export const record=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
const numericId=(value:unknown):value is string=>typeof value==="string"&&/^[0-9]{1,32}$/.test(value);
export function inboundText(event:unknown):IncomingText[]{
  const messages:IncomingText[]=[];const e=record(event);
  if(e?.object!=="page"||!Array.isArray(e.entry))return messages;
  for(const rawEntry of e.entry){
    const entry=record(rawEntry);
    if(!entry||!numericId(entry.id)||!Array.isArray(entry.messaging))continue;
    const page=entry.id;
    for(const value of entry.messaging){
      const m=record(value),msg=record(m?.message),sender=record(m?.sender)?.id,recipient=record(m?.recipient)?.id,stamp=m?.timestamp;
      if(!msg||msg.is_echo||msg.is_deleted||!numericId(sender)||sender===page||recipient!==page||
         typeof msg.mid!=="string"||msg.mid.length<1||msg.mid.length>512||
         typeof msg.text!=="string"||!msg.text.trim()||msg.text.length>20000||
         typeof stamp!=="number"||!Number.isSafeInteger(stamp)||stamp<0||stamp>4102444800000)continue;
      messages.push({page_id:page,message_id:msg.mid,sender_id:sender,message_text:msg.text,sent_ms:stamp});
    }
  }
  return messages;
}
export async function storeInbound(events:IncomingText[],env:Env,transport:typeof fetch=fetch):Promise<void>{
  const url=env("SUPABASE_URL"),key=env("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))throw Error("Storage unavailable");
  const result=await transport(url+"/rest/v1/rpc/ss_messenger_ingest",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(8000),
    headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},
    body:JSON.stringify({p_events:events})
  });
  if(!result.ok)throw Error("Storage unavailable");
  const n:unknown=await result.json();
  if(typeof n!=="number"||!Number.isInteger(n)||n<0||n>events.length)throw Error("Storage unavailable");
}
