// A narrow test pilot: only incoming text messages, no attachments, echoes, IDs from other pages or replies.
const numericId = v => typeof v === "string" && /^[0-9]{1,32}$/.test(v);
export function inboundText(event) {
  const messages = [];
  if (event.object !== "page") return messages;
  for (const entry of event.entry) {
    if (!numericId(entry?.id) || !Array.isArray(entry.messaging)) continue;
    for (const m of entry.messaging) {
      const msg = m?.message;
      if (!msg || msg.is_echo || msg.is_deleted || !numericId(m?.sender?.id) ||
          m.sender.id === entry.id || m?.recipient?.id !== entry.id ||
          typeof msg.mid !== "string" || msg.mid.length < 1 || msg.mid.length > 512 ||
          typeof msg.text !== "string" || !msg.text.trim() || msg.text.length > 20000 ||
          !Number.isSafeInteger(m.timestamp) || m.timestamp < 0 || m.timestamp > 4102444800000) continue;
      messages.push({page_id:entry.id, message_id:msg.mid, sender_id:m.sender.id,
        message_text:msg.text,sent_ms:m.timestamp});
    }
  }
  return messages;
}
export async function storeInbound(events, env, transport=fetch) {
  const url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw Error("Storage unavailable");
  const result = await transport(url+"/rest/v1/rpc/ss_messenger_ingest",{
    method:"POST", redirect:"error", signal:AbortSignal.timeout(8000),
    headers:{"Content-Type":"application/json",apikey:key,Authorization:"Bearer "+key},
    body:JSON.stringify({p_events:events})
  });
  if (!result.ok) throw Error("Storage unavailable");
  const n = await result.json();
  if (!Number.isInteger(n) || n < 0 || n > events.length) throw Error("Storage unavailable");
}
