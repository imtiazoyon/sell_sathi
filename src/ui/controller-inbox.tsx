import {Fragment} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {type Thread,type Message,type CallRecord,type Role,type Filter,type CustomerHistory,messageParts,draftPresentation,timeline,outgoing,threadFilters,filteredThreads} from '../inbox/model.js';
export {decodeThreads,decodeMessage,decodeHistory,decodeSend,decodeCalls,messageParts,draftPresentation,timeline,outgoing,mergeMessages,validFilter,filteredThreads,decodeCustomerHistory,visibleInbound,decodeReadReceipt} from '../inbox/model.js';

const dateFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});
const timeFmt=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dhaka',hour:'numeric',minute:'2-digit'});
const safeTime=(s:string,f:Intl.DateTimeFormat)=>{try{return f.format(new Date(s))}catch{return ''}};
const initials=(n:string)=>String(n||'S').trim().split(/\s+/).map(x=>Array.from(x)[0]||'').slice(0,2).join('').toUpperCase();
const duration=(s:number|null)=>s===null?'Duration unknown':Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const money=(n:number)=>'৳'+n.toLocaleString('en-BD');
function PhoneIcon(){return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2c0 9 7 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a14 14 0 0 1-6-6l2-2-2-5z"/></svg>}
interface View{viewer:Role|null;threads:Thread[];selected:string|null;messages:Message[];calls:CallRecord[];hasMore:boolean;draft:string;version:number;query:string;filter:Filter;listReady:boolean;listError:boolean;historyOpen:boolean;history:CustomerHistory|null;historyLoading:boolean;historyError:boolean}
function ThreadList({d,rows}:{d:View;rows:Thread[]}){
 if(d.listError&&!d.listReady)return <div className="chat-empty-list"><p>Could not load conversations.</p><button type="button" data-chat-refresh>Retry Inbox</button></div>;
 if(!d.listReady)return <div className="chat-empty-list"><span>✉</span><p>Loading conversations…</p></div>;
 if(!d.threads.length)return <div className="chat-empty-list"><span>✉</span><p>No conversations yet.</p><small>Customer messages will appear here.</small></div>;
 if(!rows.length)return <div className="chat-empty-list"><p>No conversations match.</p><button type="button" data-chat-clear-filter>Clear search &amp; filter</button></div>;
 return <>{rows.map(t=><button key={t.id} className={'chat-thread'+(d.selected===t.id?' is-selected':'')+(t.unread_count>0?' is-unread':'')} data-chat-thread={t.id} aria-current={d.selected===t.id?true:undefined}><span className="chat-avatar">{initials(t.buyer_name)}</span><span className="chat-thread-text"><b>{t.buyer_name}</b><small>{(t.last_role==='admin'?'Human: ':t.last_role==='ai'?'SalesSathi AI: ':'')+(t.preview||'Conversation')}</small><small className="chat-thread-ref">Chat {t.id.slice(0,6)}</small></span><span className="chat-thread-meta"><time>{safeTime(t.last_message_at,timeFmt)}</time>{t.unread_count>0&&<span className="chat-unread-badge" aria-label={t.unread_count+' unread messages'}>{t.unread_count}</span>}</span></button>)}</>
}
function CustomerOrders({d}:{d:View}){
 if(!d.historyOpen)return null;
 if(d.historyLoading&&!d.history)return <p>Loading sample order history…</p>;
 if(d.historyError&&!d.history)return <p>Could not load history. <button type="button" data-chat-history-refresh>Retry</button></p>;
 const h=d.history;if(!h)return <p>Loading sample order history…</p>;
 return <><div className="chat-history-summary"><span>{h.total_orders} sample orders · {h.pending_orders} pending</span><button type="button" data-chat-history-refresh aria-label="Refresh customer history">↻</button></div>{d.historyError&&<small>History could not refresh. Last loaded values shown.</small>}{h.orders.length?<ul>{h.orders.map(o=><li key={o.id}><div><b>Order #{o.id}</b> <span className="chat-order-status">{o.status}</span><small>{safeTime(o.created_at,dateFmt)} · {o.item_quantity} item(s) · {o.source_channel==='chat_ai'?'AI-assisted':'Website'}</small></div><strong>{money(o.amount_due_bdt)}</strong></li>)}</ul>:<p>No sample orders for this customer yet.</p>}{h.total_orders>h.orders.length&&<small>Latest {h.orders.length} orders shown.</small>}</>
}
export function OrderDraftCard({message,viewer}:{message:Message;viewer:Role}){
 const v=draftPresentation(message,viewer);if(!v)return null;
 // Controller is not a buyer checkout; no order action is introduced here.
 return <div className="chat-order-card">{v.kind==='ordered'?<b>✓ Sample order #{v.orderId} created</b>:v.kind==='unavailable'?<small>Order draft {v.label} · Ask AI for a new quote.</small>:<><small>Pending sample COD draft · expires after 30 min.</small><small>Buyer must review and confirm.</small></>}</div>
}
function MessageBubble({message:m,viewer}:{message:Message;viewer:Role}){
 const mine=m.sender_role===viewer,attribution=m.sender_role==='ai'?'SalesSathi AI':m.sender_role==='admin'?'Human':'';
 return <div className="chat-bubble"><span className="chat-text">{messageParts(m).map((p,i)=>p.kind==='product'?<a key={i} className="chat-product-link" href={p.href} target="_blank" rel="noopener noreferrer">পণ্য #{p.id} দেখুন →</a>:<Fragment key={i}>{p.text}</Fragment>)}</span><OrderDraftCard message={m} viewer={viewer}/><span className="chat-time">{safeTime(m.sent_at,timeFmt)}{mine&&<> <span className="chat-check" aria-label="Sent">✓</span></>}</span>{attribution&&<small className="chat-attribution">{attribution}</small>}</div>
}
function Timeline({d,viewer}:{d:View;viewer:Role}){
 let lastDate='';
 return <>{d.hasMore&&<div className="chat-load"><button data-chat-older>Load older messages</button></div>}{timeline(d.messages,d.calls).map(e=>{
  const date=safeTime(e.row.sent_at,dateFmt),newDay=date!==lastDate;lastDate=date;
  return <Fragment key={e.kind+':'+e.row.id}>{newDay&&<div className="chat-date"><span>{date}</span></div>}<div className={'chat-line '+(outgoing(e,viewer)?'outgoing':'incoming')}>{e.kind==='call'?<div className="ss-call-summary"><b>☎ {e.row.kind==='human'?'Human voice call':'SalesSathi AI Call'}</b><span>{duration(e.row.duration_seconds)} · {e.row.outcome.replaceAll('_',' ')}</span><time>{safeTime(e.row.sent_at,timeFmt)}</time></div>:<MessageBubble message={e.row} viewer={viewer}/>}</div></Fragment>
 })}{!d.messages.length&&!d.calls.length&&<div className="chat-welcome"><span>👋</span><b>{viewer==='buyer'?'Need help?':'Start the conversation'}</b><p>{viewer==='buyer'?'Send a message to SalesSathi Support.':'Send a reply to your customer.'}</p></div>}</>
}
const emojis=['😀','😊','👍','❤️','🙏','🎉','✅','👋'];
function Inbox({d}:{d:View}){
 if(!d.viewer)return <div className="portal panel"><h1>Inbox</h1><p className="muted">Sign in with a verified email account to message SalesSathi. Isolated demo codes do not use the shared chat.</p><button className="primary" data-logout>Back to login</button></div>;
 const viewer=d.viewer,admin=viewer==='admin',selected=!!d.selected,name=admin?(d.threads.find(t=>t.id===d.selected)?.buyer_name||'Customer'):'SalesSathi Support',rows=filteredThreads(d.threads,d.query,d.filter);
 return <div className={'chat-shell '+(admin?'chat-admin':'chat-buyer')+(admin&&selected?' chat-selected':'')}>
 {admin&&<aside className="chat-sidebar"><div className="chat-sidebar-head"><button className="chat-round" data-chat-exit aria-label="Back to dashboard">←</button><div><h1>Inbox</h1><p>Customer conversations</p></div>{!selected&&<button className="chat-round" data-chat-refresh aria-label="Refresh Inbox">↻</button>}</div><div className="chat-filter-controls"><input id="chat-search" type="search" maxLength={120} aria-label="Search conversations" placeholder="Search name or latest message" defaultValue={d.query}/><div className="chat-filters" id="chat-filters" aria-label="Filter conversations">{threadFilters.map(([key,label])=><button key={key} type="button" data-chat-filter={key} aria-pressed={d.filter===key}>{label}{key==='unread'&&<> <span id="chat-unread-total">{d.threads.filter(t=>t.unread_count>0).length}</span></>}</button>)}</div><small className="chat-filter-result" id="chat-filter-result" role="status">{d.listReady?rows.length+' of '+d.threads.length+' conversations'+(d.listError?' · Refresh failed':''):''}</small></div><div className="chat-thread-list" id="chat-threads"><ThreadList d={d} rows={rows}/></div></aside>}
 {(!admin||selected)?<section key={d.version} className="chat-conversation"><div className="chat-head"><button className="chat-round" data-chat-back aria-label="Back">←</button><div className="chat-person"><span className="chat-avatar">{initials(name)}</span><div><strong>{name}</strong><small id="chat-status">Connecting…</small></div></div><button className="ss-phone-button" type="button" data-human-call aria-label="Voice call" title="Voice call"><PhoneIcon/></button><button className="chat-round" data-chat-refresh aria-label="Refresh conversation">↻</button></div>
 {admin&&selected&&<><div className="chat-history-controls"><button type="button" data-chat-history-toggle id="chat-history-toggle" aria-expanded={d.historyOpen} aria-controls="chat-history">Customer order history</button></div><section id="chat-history" className="chat-history" aria-label="Customer sample orders" hidden={!d.historyOpen}><CustomerOrders d={d}/></section></>}
 <div className="chat-stream" id="chat-stream" role="log" aria-live="polite"><Timeline d={d} viewer={viewer}/></div><div className="chat-composer-wrap"><div className="chat-emojis" id="chat-emojis" hidden>{emojis.map(x=><button type="button" key={x} data-chat-emoji={x}>{x}</button>)}</div><form className="chat-composer" data-form="market-chat"><button type="button" className="chat-emoji" data-chat-emoji-toggle aria-label="Emoji">☺</button><textarea id="chat-message" name="message" rows={1} maxLength={2000} placeholder="Message" aria-label="Message" required defaultValue={d.draft}/><button className="chat-send" aria-label="Send message" type="submit">➤</button></form><small className="chat-safety">Demo chat · Don’t share payment details or passwords.</small></div></section>:<section className="chat-placeholder"><span>💬</span><h2>Your Inbox</h2><p>Select a customer to open the conversation.</p></section>}
 </div>
}
let root:Root|null=null,host:HTMLElement|null=null;
export function unmountInbox(){if(root){root.unmount();root=null;host=null}}
export function paintInbox(container:HTMLElement,d:View){
 if(host!==container||!root){unmountInbox();root=createRoot(container);host=container}
 const current=root;flushSync(()=>current.render(<Inbox d={d}/>));
}
export const channelNames={website:'Website',whatsapp:'WhatsApp',meta:'Facebook / Meta',instagram:'Instagram'} as const;
type Channel=keyof typeof channelNames;
function Tabs({active}:{active:Channel}){return <div className="inbox-tabs" role="tablist" aria-label="Inbox channels">{(Object.keys(channelNames) as Channel[]).map(id=><button key={id} role="tab" aria-selected={id===active} className={id===active?'primary':''} data-inbox-channel={id}>{channelNames[id]}</button>)}</div>}
function Setup({owner,connected}:{owner:boolean;connected:boolean}){return <section className="panel"><h2>চ্যানেল সেটআপ</h2><div className="row"><div><strong>Website</strong><p className="muted">Market account</p></div>{owner?<button data-market-open>{connected?'সংযোগ ও পণ্য':'Connect Market'}</button>:<small>Owner only</small>}</div>{(['whatsapp','meta','instagram'] as const).map(c=><details key={c} className="channel-details"><summary>{channelNames[c]} · {c==='meta'?'Messenger pilot':'সংযুক্ত নয়'}</summary><p className="muted">{c==='meta'?'Messenger webhook প্রস্তুত; Meta approval ও বাস্তব message test বাকি।':'Official Meta '+channelNames[c]+' Business API সংযোগ পরে চালু করতে হবে। কোনো token এই পেজে সংরক্ষণ করা হয় না।'}</p>{c==='whatsapp'&&<p className="muted">প্রথমে Meta WhatsApp Business account ও business phone প্রস্তুত করতে হবে। <a className="link" href="https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/" target="_blank" rel="noopener noreferrer">অফিসিয়াল setup guide</a></p>}</details>)}</section>}
function ChannelInfo({active,owner}:{active:Channel;owner:boolean}){return active==='website'?<section className="panel"><h2>Website Inbox</h2><p>Market admin account Connect করলে একই customer chat এখানে আসবে।</p>{owner&&<button className="primary" data-market-open>Connect Market</button>}</section>:active==='meta'?null:<section className="panel"><h2>{channelNames[active]} Inbox</h2><p className="muted">এখনও সংযুক্ত নয়। চ্যানেল সেটআপ Settings-এ আছে।</p><button data-go="settings">চ্যানেল সেটআপ</button></section>}
let channelRoots:Root[]=[];
export function unmountChannels(){for(const r of channelRoots)r.unmount();channelRoots=[]}
export function mountChannels(containers:{tabs:HTMLElement|null;setup:HTMLElement|null;info:HTMLElement|null},active:Channel,owner:boolean,connected:boolean){
 unmountChannels();
 for(const [container,element] of [[containers.tabs,<Tabs active={active}/>],[containers.setup,<Setup owner={owner} connected={connected}/>],[containers.info,<ChannelInfo active={active} owner={owner}/>]] as const){
  if(container){const r=createRoot(container);channelRoots.push(r);flushSync(()=>r.render(element))}
 }
}
