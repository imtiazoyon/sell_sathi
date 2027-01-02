import React,{useEffect,useRef,useState} from 'react';
import type {AdminStore,TemplateAdminPort} from '../runtime/template-admin-connection.js';

const choices=[
 ['boutique-edit','Boutique Edit','Fashion boutique','#80514d'],
 ['editorial-fashion','Editorial Fashion','Fashion collection','#202020'],
 ['seasonal-grocery','Seasonal Grocery','Seasonal food','#56783d'],
 ['recipe-hub','Recipe Hub','Food and recipes','#a75c36'],
 ['premium-dining','Premium Dining','Restaurant','#6a4d39'],
 ['daily-grocery','Daily Grocery','Daily essentials','#307a56'],
 ['personal-stylist','Personal Stylist','Style discovery','#785ca5'],
 ['artisan-collection','Artisan Collection','Handmade goods','#a16c42'],
] as const;
const pay=['cod','bkash','nagad','card'] as const;
const social=['facebook','messenger','instagram','whatsapp'] as const;
const label:Record<string,string>={cod:'Cash on delivery (preference)',bkash:'bKash',nagad:'Nagad',card:'Card / gateway',facebook:'Facebook Page',messenger:'Messenger',instagram:'Instagram',whatsapp:'WhatsApp',local:'Local',nationwide:'Nationwide',later:'Later'};
type Setup={name:string;slug:string;templateId:string;brandColor:string;headline:string;delivery:string;deliveryMinor:number;freeAboveMinor:number;payments:string[];social:string[];aiInstructions:string};
type RecordRow={id:string;revision:number;setup:Setup;state:'draft'|'previewed'|'approved'|'published'|'paused';previewToken:string|null;url:string|null;featureRevision:number;customerCheckoutEnabled:boolean;humanInboxEnabled:boolean;realIntegrationsEnabled:false};
const template=(id:string)=>choices.find(x=>x[0]===id);
const slugOk=(s:string)=>/^ss-shop-[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$/.test(s)&&s.length<=40;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
function validSetup(x:unknown):x is Setup{
 if(!obj(x)||typeof x.name!=='string'||x.name.trim().length<2||x.name.length>100||typeof x.slug!=='string'||!slugOk(x.slug)||typeof x.templateId!=='string'||!template(x.templateId)||typeof x.brandColor!=='string'||!/^#[0-9a-f]{6}$/.test(x.brandColor)||typeof x.headline!=='string'||!x.headline.trim()||x.headline.length>160||typeof x.delivery!=='string'||!['local','nationwide','later'].includes(x.delivery)||typeof x.deliveryMinor!=='number'||!Number.isSafeInteger(x.deliveryMinor)||x.deliveryMinor<0||x.deliveryMinor>1000000||typeof x.freeAboveMinor!=='number'||!Number.isSafeInteger(x.freeAboveMinor)||x.freeAboveMinor<0||x.freeAboveMinor>9999999999||typeof x.aiInstructions!=='string'||x.aiInstructions.length>2000)return false;
 return Array.isArray(x.payments)&&x.payments.every(v=>typeof v==='string'&&(pay as readonly string[]).includes(v))&&new Set(x.payments).size===x.payments.length&&Array.isArray(x.social)&&x.social.every(v=>typeof v==='string'&&(social as readonly string[]).includes(v))&&new Set(x.social).size===x.social.length;
}
function row(x:unknown):RecordRow{
 if(!obj(x)||!uuid(x.id)||!Number.isSafeInteger(x.revision)||Number(x.revision)<1||!validSetup(x.setup)||typeof x.state!=='string'||!['draft','previewed','approved','published','paused'].includes(x.state)||!Number.isSafeInteger(x.featureRevision)||Number(x.featureRevision)<1||typeof x.customerCheckoutEnabled!=='boolean'||typeof x.humanInboxEnabled!=='boolean'||x.realIntegrationsEnabled!==false)throw Error('Website data unavailable');
 if((x.state==='previewed'||x.state==='approved')&&!uuid(x.previewToken))throw Error('Preview unavailable');
 if(x.state!=='published'&&(x.customerCheckoutEnabled||x.humanInboxEnabled))throw Error('Invalid feature status');
 if(x.state==='published'&&x.url!=='https://salessathi-template-storefront.imtiazahmedoyon.workers.dev/store/'+x.setup.slug)throw Error('Website URL mismatch');
 return x as unknown as RecordRow;
}
function initial():Setup{return {name:'',slug:'ss-shop-',templateId:'',brandColor:'#80514d',headline:'Welcome to our store',delivery:'later',deliveryMinor:0,freeAboveMinor:0,payments:['cod'],social:[],aiInstructions:''}}
function Mini({setup}:{setup:Setup}){
 const chosen=template(setup.templateId);
 return <div aria-label="Website design preview" style={{border:'1px solid #bbb',borderRadius:12,overflow:'hidden',margin:'10px 0'}}>
 <div style={{padding:14,background:setup.brandColor,color:'#fff',fontWeight:700}}>{setup.name||chosen?.[1]||'New website'} <span style={{float:'right'}}>Shop　☰</span></div>
 <div style={{padding:24,background:'#f7f3ef',color:'#191919'}}><small>{chosen?.[2]||'Design concept'}</small><h3>{setup.headline}</h3><strong style={{color:setup.brandColor}}>Discover collection →</strong></div>
 <div style={{padding:14,display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}}>{[1,2,3].map(i=><div key={i} aria-hidden="true" style={{height:50,background:'#eee',borderBottom:'4px solid '+setup.brandColor}}/>)}</div>
 <p className="muted" style={{padding:'0 14px'}}>Design concept only · empty catalog at launch.</p></div>;
}

export function WebsiteLaunchPanel({store,port}:{store:AdminStore;port:TemplateAdminPort}){
 const [open,setOpen]=useState(false),[list,setList]=useState<RecordRow[]>([]),[selected,setSelected]=useState<RecordRow|null>(null),[form,setForm]=useState<Setup>(initial),[step,setStep]=useState(-1),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[confirm,setConfirm]=useState(false),[codConfirm,setCodConfirm]=useState(false),[humanConfirm,setHumanConfirm]=useState(false);
 const seq=useRef(0),live=useRef(true),lock=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;seq.current++}},[]);
 const update=<K extends keyof Setup>(k:K,v:Setup[K])=>setForm(f=>({...f,[k]:v}));
 const choice=(kind:'payments'|'social',value:string)=>update(kind,form[kind].includes(value)?form[kind].filter(v=>v!==value):[...form[kind],value]);
 const run=async(action:'list'|'save'|'preview'|'approve'|'launch'|'pause'|'resume'|'set_sample_cod'|'set_human_inbox',data:Record<string,unknown>={})=>{
  if(lock.current)return;lock.current=true;const n=++seq.current,guard=()=>live.current&&seq.current===n;setBusy(true);setError('');setNotice('');
  try{const r=await port.wizard(store,action,data,guard);if(!guard())return;
   if(action==='list'){if(!Array.isArray(r)||r.length>20)throw Error('Website data unavailable');setList(r.map(row));}
   else{const next=row(r);setSelected(next);setForm(next.setup);setList(prev=>[next,...prev.filter(x=>x.id!==next.id)]);setStep(-1);setConfirm(false);setCodConfirm(false);setHumanConfirm(false);setNotice(action==='save'?'Draft saved.':action==='preview'?'Preview created. Nothing published.':action==='approve'?'Owner approval recorded. Launch is still separate.':action==='launch'?'Website published. Checkout and integrations remain off.':action==='set_sample_cod'?(next.customerCheckoutEnabled?'Sample COD enabled. No real payment or delivery.':'Sample COD disabled. Existing sample orders are retained.'):action==='set_human_inbox'?(next.humanInboxEnabled?'Human Inbox enabled. AI and external messaging remain off.':'Human Inbox disabled. Existing messages are retained.'):action==='resume'?'Website resumed. Sample COD and Human Inbox remain off until separately approved.':'Website paused. Your data is retained.');}
  }catch{if(guard())setError('Website operation unavailable, address taken, or draft changed. Refresh and try again.');}
  finally{lock.current=false;if(guard())setBusy(false);}
 };
 const view=(d:RecordRow)=>{setSelected(d);setForm(d.setup);setStep(-1);setConfirm(false);setCodConfirm(false);setHumanConfirm(false);setNotice('');setError('')};
 const start=()=>{setSelected(null);setForm(initial());setStep(0);setError('');setNotice('');setConfirm(false);setCodConfirm(false);setHumanConfirm(false)};
 const save=()=>{if(!validSetup(form)){setError('Please complete a valid website setup.');return;}void run('save',{id:selected?.id??crypto.randomUUID(),revision:selected?.revision??0,setup:form})};
 const decision=(a:'preview'|'approve'|'launch'|'pause'|'resume')=>{if(!selected)return;const d:Record<string,unknown>={id:selected.id,revision:selected.revision};if(a==='approve'||a==='launch')Object.assign(d,{previewToken:selected.previewToken,confirm:true});if(a==='pause'||a==='resume')Object.assign(d,{featureRevision:selected.featureRevision,confirm:true});void run(a,d)};
 const feature=(a:'set_sample_cod'|'set_human_inbox')=>{if(!selected||selected.state!=='published'||(a==='set_sample_cod'?!codConfirm:!humanConfirm))return;void run(a,{id:selected.id,revision:selected.revision,featureRevision:selected.featureRevision,enabled:a==='set_sample_cod'?!selected.customerCheckoutEnabled:!selected.humanInboxEnabled,confirm:true})};
 const progress=()=>{setError('');if(step===0&&!template(form.templateId)){setError('Choose a template.');return;}if(step===1&&(!form.name.trim()||form.name.trim().length<2||!slugOk(form.slug)||!form.headline.trim())){setError('Complete name, headline and a unique website address.');return;}if(step===2&&(!Number.isSafeInteger(form.deliveryMinor)||form.deliveryMinor<0||form.deliveryMinor>1000000||!Number.isSafeInteger(form.freeAboveMinor)||form.freeAboveMinor<0||form.freeAboveMinor>9999999999)){setError('Enter valid delivery charges.');return;}setStep(step+1)};
 return <section data-website-launch-wizard="" style={{border:'1px solid #d5d5d5',padding:16,borderRadius:12,margin:'18px 0'}}>
 <h3>Website Setup Wizard</h3><p className="muted">এই verified admin account দিয়ে আলাদা website তৈরি করুন। কোনো existing website বা customer data কপি হবে না।</p>
 {!open?<button type="button" onClick={()=>{setOpen(true);void run('list')}}>Open Website Setup Wizard</button>:<>
 <div className="actions"><button type="button" onClick={start} disabled={busy}>+ Create a website</button><button type="button" disabled={busy} onClick={()=>void run('list')}>Refresh websites</button></div>
 {list.map(d=><div key={d.id} className="row" style={{padding:'8px 0'}}><span><strong>{d.setup.name}</strong><br/><small>{d.state} · {d.setup.slug}</small></span><button type="button" disabled={busy} onClick={()=>view(d)}>View setup</button></div>)}
 {step>=0&&<div aria-label="New website setup" style={{marginTop:14}}>
 <strong>Step {step+1} / 6 · {['Template','Brand','Delivery','Payment','Social & AI','Review'][step]}</strong>
 {step===0&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:10}}>{choices.map(c=><button type="button" aria-pressed={form.templateId===c[0]} key={c[0]} onClick={()=>setForm(f=>({...f,templateId:c[0],brandColor:c[3]}))} style={{padding:12,textAlign:'left',border:form.templateId===c[0]?'2px solid #1c6b4b':'1px solid #bbb'}}><span style={{display:'block',background:c[3],height:35,borderRadius:4,marginBottom:6}}/><strong>{c[1]}</strong><br/><span>{c[2]}</span></button>)}</div>}
 {step===1&&<div className="form vertical"><label>Website name<input value={form.name} maxLength={100} onChange={e=>update('name',e.target.value)}/></label><label>Website address (ss-shop-...)<input value={form.slug} maxLength={40} onChange={e=>update('slug',e.target.value.toLowerCase())}/></label><label>Homepage headline<input value={form.headline} maxLength={160} onChange={e=>update('headline',e.target.value)}/></label><label>Brand colour<input type="color" value={form.brandColor} onChange={e=>update('brandColor',e.target.value)}/></label><Mini setup={form}/></div>}
 {step===2&&<div className="form vertical"><label>Delivery preference<select value={form.delivery} onChange={e=>update('delivery',e.target.value)}>{['later','local','nationwide'].map(v=><option value={v} key={v}>{label[v]}</option>)}</select></label><label>Delivery charge (৳)<input type="number" min={0} max={10000} step="0.01" value={form.deliveryMinor/100} onChange={e=>update('deliveryMinor',Math.round(Number(e.target.value)*100))}/></label><label>Free delivery above (৳)<input type="number" min={0} max={99999999.99} step="0.01" value={form.freeAboveMinor/100} onChange={e=>update('freeAboveMinor',Math.round(Number(e.target.value)*100))}/></label></div>}
 {step===3&&<div><p>Only preferences. No payment gateway or cash collection is enabled.</p>{pay.map(x=><label key={x} style={{display:'block'}}><input type="checkbox" checked={form.payments.includes(x)} onChange={()=>choice('payments',x)}/>{label[x]}</label>)}</div>}
 {step===4&&<div><p>No social accounts or AI provider will connect automatically.</p>{social.map(x=><label key={x} style={{display:'block'}}><input type="checkbox" checked={form.social.includes(x)} onChange={()=>choice('social',x)}/>{label[x]}</label>)}<label>AI instructions (saved privately, not sent to AI)<textarea value={form.aiInstructions} maxLength={2000} rows={4} onChange={e=>update('aiInstructions',e.target.value)}/></label></div>}
 {step===5&&<><Mini setup={form}/><p>{form.name} · {form.slug} · {template(form.templateId)?.[1]}</p><p>Delivery: {label[form.delivery]} · Payment: {form.payments.map(v=>label[v]).join(', ')||'Later'} · Social: {form.social.map(v=>label[v]).join(', ')||'Later'}.</p><p>Save draft does not publish or create any public website. You will review the server preview and separately approve before launch.</p></>}
 <div className="actions"><button type="button" disabled={busy||step===0} onClick={()=>setStep(s=>s-1)}>Back</button>{step<5?<button type="button" disabled={busy} onClick={progress}>Continue</button>:<button type="button" className="primary" disabled={busy} onClick={save}>Save website draft</button>}<button type="button" disabled={busy} onClick={()=>{setStep(-1);setError('')}}>Cancel editing</button></div>
 </div>}
 {step<0&&selected&&<div aria-label="Selected website setup"><h4>{selected.setup.name} · {selected.state}</h4>{selected.state==='published'&&<p>Approved launch snapshot (current design may be edited in Admin).</p>}<Mini setup={selected.setup}/>
 <p>Address: {selected.setup.slug} · Revision {selected.revision}</p><p>Delivery {label[selected.setup.delivery]} · Payment preferences {selected.setup.payments.map(v=>label[v]).join(', ')||'Later'} · Social preferences {selected.setup.social.map(v=>label[v]).join(', ')||'Later'}.</p>
 <p>AI instructions: {selected.setup.aiInstructions||'Not set'} (private, not executed)</p>
 {selected.state==='draft'&&<button type="button" disabled={busy} onClick={()=>decision('preview')}>Create server preview</button>}
 {['draft','previewed','approved'].includes(selected.state)&&<button type="button" disabled={busy} onClick={()=>{setForm(selected.setup);setStep(0);setConfirm(false)}}>Edit draft</button>}
 {(selected.state==='previewed'||selected.state==='approved'||selected.state==='published'||selected.state==='paused')&&<label style={{display:'block'}}><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)} disabled={busy}/>{selected.state==='previewed'?'I approve this exact website preview.':selected.state==='approved'?'I confirm publication of this new website.':selected.state==='paused'?'I confirm resuming this website with checkout and Inbox off.':'I confirm pausing this website and its features, without deleting data.'}</label>}
 {selected.state==='previewed'&&<button type="button" className="primary" disabled={busy||!confirm} onClick={()=>decision('approve')}>Approve preview</button>}
 {selected.state==='approved'&&<button type="button" className="primary" disabled={busy||!confirm} onClick={()=>decision('launch')}>Launch website</button>}
 {selected.state==='paused'&&<button type="button" disabled={busy||!confirm} onClick={()=>decision('resume')}>Resume website</button>}
 {selected.state==='published'&&<><p><a href={selected.url!} target="_blank" rel="noopener noreferrer">Open new website ↗</a> · <a href={selected.url!+'#manage-orders'} target="_blank" rel="noopener noreferrer">Admin panel ↗</a></p><p>Use this website's verified Market owner account. Add products in Admin. Real payments, delivery, AI, reservations and external integrations are off.</p>
 <section aria-label="Sample COD approval"><h4>Sample COD: {selected.customerCheckoutEnabled?'Enabled':'Disabled'}</h4><p>Fictional sample orders only. No money, actual delivery or courier. Existing orders remain available if disabled.</p><label style={{display:'block'}}><input type="checkbox" checked={codConfirm} disabled={busy} onChange={e=>setCodConfirm(e.target.checked)}/>I separately confirm {selected.customerCheckoutEnabled?'disabling':'enabling'} sample COD for this website.</label><button type="button" disabled={busy||!codConfirm} onClick={()=>feature('set_sample_cod')}>{selected.customerCheckoutEnabled?'Disable sample COD':'Enable sample COD'}</button></section>
 <section aria-label="Human Inbox approval"><h4>Human Inbox: {selected.humanInboxEnabled?'Enabled':'Disabled'}</h4><p>Website-only conversations between verified customers and the store's human team. No Gemini/AI, Messenger, Instagram or voice calls.</p><label style={{display:'block'}}><input type="checkbox" checked={humanConfirm} disabled={busy} onChange={e=>setHumanConfirm(e.target.checked)}/>I separately confirm {selected.humanInboxEnabled?'disabling':'enabling'} Human Inbox for this website.</label><button type="button" disabled={busy||!humanConfirm} onClick={()=>feature('set_human_inbox')}>{selected.humanInboxEnabled?'Disable Human Inbox':'Enable Human Inbox'}</button></section><button type="button" disabled={busy||!confirm} onClick={()=>decision('pause')}>Pause website</button></>}
 </div>}
 </>}{busy&&<p role="status">Processing website…</p>}{notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
 </section>;
}
