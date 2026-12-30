// Run-local counters; never persist text, request identifiers, tokens or error details.
const MAX_MS=600000,RECORD_TIMEOUT_MS=2000;
type Mode = string;
type UsageEnv = {AI_USAGE_ENABLED?: string; CUSTOMER_AI_WRITE_SECRET?: string; AI: {run(model: string, params: unknown): Promise<unknown>}};
type UsagePayload = {p_secret: string | undefined; p_mode: Mode; p_outcome: string; p_calls: number; p_returned: number; p_elapsed_ms: number; p_proposal: boolean; p_draft: boolean};
type UsageRecorder = (payload: UsagePayload, signal: AbortSignal) => unknown | Promise<unknown>;
type ExecutionContext = {waitUntil(job: Promise<unknown>): void};
export function usageAttempt(mode: Mode,env: UsageEnv,record: UsageRecorder,ctx?: ExecutionContext){
 const t=Date.now();let calls=0,returned=0,done=false;
 return {
  async provider(model: string,params: unknown){calls++;const value=await env.AI.run(model,params);returned++;return value;},
  async finish(outcome: string,{proposal=false,draft=false}: {proposal?: boolean;draft?: boolean}={}){
   if(done)return;done=true;
   if(env.AI_USAGE_ENABLED!=='true'||!(/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||'')))return;
   // Count provider invocations (not billed Neurons). A returned payload may still be unusable.
   const payload={p_secret:env.CUSTOMER_AI_WRITE_SECRET,p_mode:mode,p_outcome:outcome,p_calls:calls,p_returned:returned,
    p_elapsed_ms:Math.min(MAX_MS,Math.max(0,Date.now()-t)),p_proposal:!!proposal,p_draft:!!draft};
   const controller=new AbortController();
   let timer: ReturnType<typeof setTimeout> | undefined;
   const job=Promise.race([
    Promise.resolve().then(()=>record(payload,controller.signal)).catch(()=>{}),
    new Promise<void>(resolve=>timer=setTimeout(()=>{controller.abort();resolve()},RECORD_TIMEOUT_MS))
   ]).finally(()=>clearTimeout(timer));
   // The real Worker may finish telemetry in the background. Tests and scripts await the bounded write.
   if(typeof ctx?.waitUntil==='function'){ctx.waitUntil(job);return;}
   await job;
  }
 };
}
