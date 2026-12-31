import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';

// The only owner-agent conversation state. Credentials stay in local request
// closures, never in the rendered snapshot, history, or synthetic test payload.
type Role='user'|'assistant';
type Message={role:Role;text:string};
type Dict=Record<string,unknown>;
const actions=['product_add','product_edit','product_hide','product_delete','product_variant','coupon_save','confirm','cancel','pay','pack','ship','deliver','receive_return','refund_preview'] as const;
type Action=typeof actions[number];
type Proposal={action:Action;key:string;description:string;data:Dict;old?:Dict|null};
type Identity={shop:string;ownerUid?:string;ownerEmail?:string;storeId?:string};
type Credentials={shop:number|string;mainToken:string;marketToken:string;ownerUid?:string;ownerEmail?:string;storeId?:string};
type CredentialSource=()=>Promise<Credentials>;
type ApprovalGuard={identity:Identity;isCurrent:()=>boolean};
type Execute=(proposal:Proposal,guard:ApprovalGuard)=>Promise<unknown>;
const scenarios=['product','suggestion','followup'] as const;
type Scenario=typeof scenarios[number];
const record=(v:unknown):v is Dict=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const int=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const messageOf=(err:unknown,fallback:string)=>err instanceof Error&&err.message?err.message.slice(0,300):fallback;
const validToken=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&!/[\r\n]/.test(v);
function identity(c:Credentials):Identity{return {shop:String(c.shop),ownerUid:c.ownerUid,ownerEmail:c.ownerEmail,storeId:c.storeId}}
function sameIdentity(a:Identity,b:Identity){return a.shop===b.shop&&a.ownerUid===b.ownerUid&&a.ownerEmail===b.ownerEmail&&a.storeId===b.storeId}
const exact=(d:Dict,keys:readonly string[])=>Object.keys(d).length===keys.length&&keys.every(k=>Object.hasOwn(d,k));
const productKeys=['title','category','description','price','stock'];
const productFields=(d:Dict)=>text(d.title,120)&&text(d.category,60)&&typeof d.description==='string'&&d.description.length<=500&&int(d.price,1,100000000)&&int(d.stock,0,100000);
const revision=(d:Dict)=>int(d.id,1,2147483647)&&int(d.revision,1,2147483647);
const nullableText=(v:unknown,max:number)=>v===null||text(v,max);
function validateProposal(v:unknown):Proposal|null{
 if(!record(v)||!actions.includes(v.action as Action)||typeof v.key!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.key)||!text(v.description,2400)||!record(v.data)||(v.old!==undefined&&v.old!==null&&!record(v.old)))return null;
 const a=v.action as Action,d=v.data;
 let valid=false;
 switch(a){
  case 'product_add':valid=exact(d,productKeys)&&productFields(d);break;
  case 'product_edit':valid=exact(d,['id','revision',...productKeys])&&revision(d)&&productFields(d);break;
  case 'product_hide':valid=exact(d,['id','revision','active'])&&revision(d)&&typeof d.active==='boolean';break;
  case 'product_delete':valid=exact(d,['id','revision'])&&revision(d);break;
  case 'product_variant':valid=exact(d,['id','revision','family','size','color'])&&revision(d)&&nullableText(d.family,80)&&nullableText(d.size,40)&&nullableText(d.color,40);break;
  case 'coupon_save':valid=exact(d,['code','revision','kind','value','min_subtotal','max_discount','starts_on','ends_on','max_uses','per_buyer_limit','active'])&&text(d.code,50)&&int(d.revision,0)&&(d.kind==='fixed'||d.kind==='percent')&&int(d.value,1,d.kind==='percent'?100:100000000)&&int(d.min_subtotal,0,100000000000)&&(d.max_discount===null||int(d.max_discount,1,100000000000))&&text(d.starts_on,10)&&text(d.ends_on,10)&&int(d.max_uses,1,100)&&int(d.per_buyer_limit,1,Number(d.max_uses))&&typeof d.active==='boolean';break;
  default:valid=exact(d,a==='receive_return'?['order_id','restock']:['order_id'])&&int(d.order_id,1)&& (a!=='receive_return'||typeof d.restock==='boolean')&&record(v.old)&&typeof v.old.status==='string'&&typeof v.old.paid==='boolean'&&int(v.old.fulfillment_version,0)&&Array.isArray(v.old.fulfillment_events);
 }
 return valid?{action:a,key:v.key,description:v.description,data:d,...(v.old!==undefined?{old:v.old}:{})}:null;
}
let scope:string|null=null, messages:Message[]=[],proposal:Proposal|null=null,proposalIdentity:Identity|null=null;
let pilotResult:string|null=null,pilotRunning=false,pilotEpoch=0,epoch=0,asking=false,approving=false;
let activeIdentity:Identity|null=null,qaConsent=false,qaError:string|null=null;
const privateWorkspace=()=>typeof document!=='undefined'&&(document.querySelector('meta[name=salessathi-private-workspace]')?.getAttribute('content')==='1'||location.hostname==='salessathi-controller-qa.imtiazahmedoyon.workers.dev');
function clearProposal(){proposal=null;proposalIdentity=null}
function reset(next:number|string|null=null){
 scope=next===null?null:String(next);messages=[];clearProposal();pilotResult=null;pilotRunning=false;asking=false;approving=false;activeIdentity=null;qaConsent=false;qaError=null;epoch++;pilotEpoch++;
}
function configure(next:number|string|null){if((next===null?null:String(next))!==scope)reset(next)}
function append(role:Role,value:string){messages=[...messages,{role,text:value}].slice(-20)}
function snapshot(){return {messages:messages.map(m=>({...m})),proposal:proposal?{description:proposal.description}:null,pilotResult,pilotRunning,asking,approving,qaConsent,qaError}}
function current(c:Credentials,e:number){return e===epoch&&scope!==null&&String(c.shop)===scope&&validToken(c.mainToken)&&validToken(c.marketToken)}
async function ask(raw:unknown,credentials:CredentialSource,consent=false){
 const qa=privateWorkspace(),q=String(raw??'').trim();if(!q||q.length>(qa?400:1200))throw Error('সঠিক প্রশ্ন লিখুন।');
 if(qa&&!qaConsent&&!consent){qaError='Gemini ব্যবহারের সম্মতি প্রয়োজন।';return;}
 if(scope===null||asking||approving)return;
 const e=epoch;asking=true;qaError=null;clearProposal();
 try{
  const c=await credentials();
  if(e!==epoch)return;
  if(!current(c,e))throw Error('Business profile changed');
  const id=identity(c);
  if(activeIdentity&&!sameIdentity(activeIdentity,id)){messages=[];clearProposal();qaConsent=false;}
  if(qa&&!qaConsent&&!consent){qaError='Gemini ব্যবহারের সম্মতি প্রয়োজন।';return;}
  if(qa)qaConsent=true;
  activeIdentity=id;
  const history=messages.slice(-6).map(m=>({...m}));append('user',q);
  const response=qa
   ? await fetch('/api/qa/gemini-chat',{method:'POST',headers:{'Content-Type':'application/json','X-QA-Session':c.mainToken},credentials:'same-origin',body:JSON.stringify({message:q,consent:'adult-public-qa-v1'}),cache:'no-store',signal:AbortSignal.timeout(32000)})
   : await fetch('/api/agent/chat',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.mainToken,'X-Market-Authorization':'Bearer '+c.marketToken},body:JSON.stringify({shopId:c.shop,mode:'owner',message:q,history}),cache:'no-store'});
  const result:unknown=await response.json().catch(()=>null);
  if(e!==epoch)return;
  if(!response.ok||!record(result)||!text(result.reply,100000)||(qa&&result.model!=='gemini-3.5-flash-lite'))throw Error(record(result)&&text(result.error,300)?result.error:'Gemini এখন সংযুক্ত নয়।');
  append('assistant',result.reply.slice(0,1800));
  if(!qa&&result.mode==='owner'&&result.proposal){const p=validateProposal(result.proposal);if(p){proposal=p;proposalIdentity=id;}else append('assistant','প্রস্তাবটি যাচাই করা যায়নি। কোনো পরিবর্তন করা হয়নি।');}
 }catch(err){if(e===epoch){if(qa)qaError=messageOf(err,'পরে চেষ্টা করুন।');else append('assistant','AI উত্তর পাওয়া যায়নি। '+messageOf(err,'পরে চেষ্টা করুন।'))}}
 finally{if(e===epoch)asking=false}
}
async function testGemini(scenario:unknown,consent:unknown,credentials:CredentialSource){
 if(scope===null||pilotRunning||!scenarios.includes(scenario as Scenario)||consent!==true)return;
 const e=pilotEpoch;pilotRunning=true;pilotResult=null;
 try{
  const c=await credentials();
  if(e!==pilotEpoch||String(c.shop)!==scope||!validToken(c.mainToken))return;
  const response=await fetch('/api/agent/gemini-text-pilot',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+c.mainToken},body:JSON.stringify({shopId:c.shop,scenario,consent:'adult-synthetic-google-v1'}),cache:'no-store',signal:AbortSignal.timeout(32000)});
  const result:unknown=await response.json().catch(()=>null);
  if(e!==pilotEpoch)return;
  if(!response.ok||!record(result)||result.synthetic!==true||result.model!=='gemini-3.5-flash-lite'||!text(result.reply,100000)||typeof result.elapsedMs!=='number'||!Number.isFinite(result.elapsedMs)||result.elapsedMs<0||!int(result.calls,1,3))throw Error(record(result)&&text(result.error,200)?result.error:'নমুনা test পাওয়া যায়নি।');
  pilotResult=result.reply.slice(0,1800)+' | '+(result.elapsedMs/1000).toFixed(1)+' সেকেন্ড · '+result.calls+' model request';
 }catch(err){if(e===pilotEpoch)pilotResult='Test ব্যর্থ: '+messageOf(err,'আবার চেষ্টা করুন।').slice(0,200)}
 finally{if(e===pilotEpoch)pilotRunning=false}
}
async function approve(execute:Execute){
 if(!proposal||!proposalIdentity||asking||approving)return;
 const p=proposal,id=proposalIdentity,e=epoch;
 const isCurrent=()=>e===epoch&&p===proposal&&id===proposalIdentity;
 approving=true;
 try{
  await execute(p,{identity:id,isCurrent});
  if(!isCurrent())return;
  append('assistant','অনুমোদিত পরিবর্তন Market-এ সেভ হয়েছে।');clearProposal();
 }catch(err){if(isCurrent()){const msg=messageOf(err,'পরিবর্তন করা যায়নি।');append('assistant',msg+'। প্রস্তাব আবার যাচাই করুন।');if(/বদলে গেছে/.test(msg))clearProposal()}}
 finally{if(e===epoch)approving=false}
}
function discard(){if(proposal&&!approving){append('assistant','প্রস্তাব বাতিল হয়েছে। কোনো পরিবর্তন করা হয়নি।');clearProposal()}}
function clear(){messages=[];clearProposal();qaError=null;epoch++;asking=false;approving=false;}

function BrainView({available,data}:{available:boolean;data:ReturnType<typeof snapshot>}){
 const qa=privateWorkspace();
 return <section className="panel brain-panel">
 <div className="brain-head"><div><h2>SalesSathi AI</h2><p className="brain-model muted">Gemini · 3.5 Flash-Lite</p></div>{available&&<button className="brain-new" data-brain-clear aria-label="নতুন চ্যাট">＋ নতুন চ্যাট</button>}</div>
 {!available?<><div className="warning">AI চালাতে Market-এর যাচাইকৃত Admin অ্যাকাউন্ট সংযোগ করুন।</div><button className="primary" data-market-open>Connect Market</button></>:<>
 <div className="brain-chat" role="log" aria-live="polite">{data.messages.length?data.messages.map((m,i)=><div key={i} className={'bubble '+(m.role==='user'?'mine':'')}>{m.text}</div>):<div className="brain-welcome"><span className="brain-avatar" aria-hidden="true">✦</span><strong>কীভাবে সাহায্য করতে পারি?</strong><p className="muted">{qa?'যে কোনো সাধারণ প্রশ্ন করুন।':'পণ্য, স্টক ও অর্ডার সম্পর্কে জিজ্ঞেস করুন।'}</p></div>}</div>
 {!qa&&data.proposal&&<div className="warning"><b>Agent-এর প্রস্তাব — এখনো কোনো পরিবর্তন হয়নি</b><p>{data.proposal.description}</p><div className="actions"><button className="primary" data-brain-approve disabled={data.approving}>আমি অনুমোদন করছি</button><button data-brain-discard disabled={data.approving}>বাতিল</button></div></div>}
 <form data-form="brain-query" className="brain-compose">
 {qa&&!data.qaConsent&&<label className="brain-consent"><input type="checkbox" name="consent" value="yes" required/><span>আমার বয়স ১৮+। সাধারণ, ব্যক্তিগত নয় এমন প্রশ্ন Google Gemini-তে পাঠাতে সম্মত। এই চ্যাটে বাস্তব ব্যবসার ডেটা নেই।</span></label>}
 <div className="brain-input"><input aria-label="তোমার মেসেজ" name="question" maxLength={qa?400:1200} required placeholder="মেসেজ লিখুন…"/><button className="primary" disabled={data.asking||data.approving} aria-label="পাঠান">{data.asking?'…':'পাঠান'}</button></div>
 {qa&&data.qaError&&<p className="brain-status" role="status">{data.qaError}</p>}
 </form></>}
 </section>
}
let root:Root|null=null;
function unmount(){if(root){root.unmount();root=null}}
function mount(container:HTMLElement,available:boolean){unmount();const instance=createRoot(container);root=instance;flushSync(()=>instance.render(<BrainView available={available} data={snapshot()}/>))}
export const BrainAgent={reset,configure,snapshot,mount,unmount,ask,approve,discard,clear,testGemini};
