import React,{useRef,useEffect,useState} from 'react';
import type {AdminStore,TemplateAdminPort} from '../runtime/template-admin-connection.js';
type State={headline:string;accent:string;checkoutEnabled:boolean};
type Change={id:string;state:string;before:State;after:State;risk:string;revision:number};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const valid=(x:unknown):x is State=>obj(x)&&typeof x.headline==='string'&&x.headline.length<=160&&typeof x.accent==='string'&&/^#[0-9a-fA-F]{6}$/.test(x.accent)&&typeof x.checkoutEnabled==='boolean';
const decode=(x:unknown):Change|null=>obj(x)&&typeof x.id==='string'&&/^[0-9a-f-]{36}$/i.test(x.id)&&typeof x.state==='string'&&valid(x.before)&&valid(x.after)&&['visual','major'].includes(String(x.risk))&&typeof x.revision==='number'?x as unknown as Change:null;
export function OwnerDeveloperPanel({store,port}:{store:AdminStore;port:TemplateAdminPort}){
 const [current,setCurrent]=useState<State|null>(null),[draft,setDraft]=useState<State|null>(null),[change,setChange]=useState<Change|null>(null),[previous,setPrevious]=useState<string|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [instruction,setInstruction]=useState(''),[consent,setConsent]=useState(false);
 const live=useRef(true),seq=useRef(0),running=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;seq.current++}},[]);
 const run=async(action:'status'|'propose'|'approve'|'reject'|'rollback',data:Record<string,unknown>)=>{
  if(running.current)return;running.current=true;const n=++seq.current,guard=()=>live.current&&seq.current===n;
  setBusy(true);setError('');setNotice('');
  try{
   const r=await port.developer(store,action,data,guard);if(!guard())return;
   if(action==='status'){
    if(!obj(r)||!valid(r.current))throw Error('অবস্থা যাচাই করা যায়নি।');setCurrent(r.current);setDraft(r.current);const history=Array.isArray(r.changes)?r.changes.filter(obj):[];
    const pending=history.find(x=>x.state==='pending'&&x.base_revision===r.revision&&typeof x.expires_at==='string'&&Date.parse(x.expires_at)>Date.now());
    setChange(pending?decode({id:pending.id,state:pending.state,before:pending.before_state,after:pending.after_state,risk:pending.risk,revision:pending.base_revision}):null);
    const latest=history.find(x=>x.state==='applied'&&x.applied_revision===r.revision&&typeof x.id==='string');setPrevious(latest?String(latest.id):null);
   }else{
    const c=decode(r);if(!c)throw Error('পরিবর্তন যাচাই করা যায়নি।');
    if(c.state==='pending'){setChange(c);setNotice('Preview প্রস্তুত। এখনো Website বদলায়নি।')}
    else if(c.state==='applied'){setCurrent(c.after);setDraft(c.after);setChange(null);setPrevious(c.id);setNotice('পরিবর্তন প্রকাশিত।')}
    else if(c.state==='rejected'){setChange(null);setNotice('পরিবর্তন বাতিল হয়েছে।')}
    else throw Error('অপরিচিত সিদ্ধান্ত।');
   }
  }catch{if(guard())setError('Developer Mode পাওয়া যাচ্ছে না অথবা Website পরিবর্তিত হয়েছে। পুনরায় Refresh করো।')}
  finally{running.current=false;if(guard())setBusy(false)}
 };
 const askAgent=async(e:React.FormEvent)=>{e.preventDefault();e.stopPropagation();if(running.current||!consent||!instruction.trim())return;
  running.current=true;const n=++seq.current,guard=()=>live.current&&seq.current===n;setBusy(true);setError('');setNotice('');setConsent(false);
  try{const c=decode(await port.developerPlan(store,instruction,true,guard));if(!guard())return;if(!c||c.state!=='pending')throw Error('Invalid AI plan');setChange(c);setInstruction('');setNotice('AI preview প্রস্তুত। এখনো Website বদলায়নি।')}
  catch{if(guard())setError('AI Developer এখন বন্ধ বা অনুরোধটি সমর্থিত নয়।')}
  finally{running.current=false;if(guard())setBusy(false)}
 };
 const preview=(e:React.FormEvent)=>{e.preventDefault();e.stopPropagation();if(!draft||!current||!valid(draft))return;const d:Record<string,unknown>={};if(draft.headline!==current.headline)d.headline=draft.headline;if(draft.accent!==current.accent)d.accent=draft.accent;if(draft.checkoutEnabled!==current.checkoutEnabled)d.checkoutEnabled=draft.checkoutEnabled;if(Object.keys(d).length)void run('propose',d)};
 const card=(title:string,v:State)=><div className="callout"><strong>{title}</strong><p>{v.headline}</p><p><span style={{display:'inline-block',width:18,height:18,background:v.accent,border:'1px solid #777',verticalAlign:'middle'}}/> {v.accent}</p><p>Sample checkout: {v.checkoutEnabled?'চালু':'বন্ধ'}</p></div>;
 return <section data-owner-developer=""><h3>Owner Developer Mode</h3><p className="muted">প্রথম ধাপ: Website-এর headline, brand colour, sample checkout। Preview ছাড়া কোনো পরিবর্তন হবে না।</p><button type="button" onClick={()=>void run('status',{})} disabled={busy}>Developer settings / Refresh</button>{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!change&&<form className="form vertical" onSubmit={askAgent}><label>Ask Owner AI Developer<textarea aria-label="Ask Owner AI Developer" maxLength={500} value={instruction} disabled={busy} onChange={e=>{setInstruction(e.target.value);setConsent(false)}} placeholder="যেমন: Homepage headline বদলে Winter Collection করো"/></label><label><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/> এই public design instruction Gemini-তে পাঠাতে সম্মত। ব্যক্তিগত তথ্য বা password দেব না।</label><button type="submit" disabled={busy||!consent||!instruction.trim()}>Ask AI for preview</button></form>}
 {draft&&!change&&<form className="form vertical" onSubmit={preview}><label>Website headline<input maxLength={160} required value={draft.headline} onChange={e=>setDraft({...draft,headline:e.target.value})}/></label><label>Brand colour<input type="color" value={draft.accent} onChange={e=>setDraft({...draft,accent:e.target.value})}/></label><label><input type="checkbox" checked={draft.checkoutEnabled} onChange={e=>setDraft({...draft,checkoutEnabled:e.target.checked})}/> Sample checkout চালু</label><button disabled={busy||JSON.stringify(draft)===JSON.stringify(current)} type="submit">Create preview</button></form>}
 {change&&<div><strong>{change.risk==='major'?'Major change — Owner approval required':'Visual change — Owner approval required'}</strong>{card('বর্তমান',change.before)}{card('নতুন preview',change.after)}<button className="primary" type="button" disabled={busy} onClick={()=>void run('approve',{id:change.id})}>Approve &amp; publish</button><button type="button" disabled={busy} onClick={()=>void run('reject',{id:change.id})}>Reject</button></div>}
 {previous&&!change&&<button type="button" disabled={busy} onClick={()=>void run('rollback',{id:previous})}>Preview rollback</button>}</section>
}
