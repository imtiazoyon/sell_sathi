import {calls} from './voice/calling.js';
import {orderDraftCard} from './chat-order-card.js';
import {state} from './state.js';
import {session} from './account-session.js';
import {rpc} from './api.js';
import {esc,requestRender,run,toast} from './ui.js';

const fresh=()=>({owner:null,threads:[],selected:null,messages:[],calls:[],hasMore:false,loadedOlder:false,loading:false,busy:false,pending:new Map(),drafts:new Map(),timer:null,version:0,lastPaint:'',query:'',filter:'all',listReady:false,listError:false,historyOpen:false,history:null,historyError:false,historyLoading:false,historyAt:0});
let chat=fresh(), nextVersion=0;
const owner=()=>session&&!session.recovery&&state.role&&state.data.email?state.role+':'+state.data.email:null;
const active=()=>state.page==='chat'&&owner()===chat.owner&&!!chat.owner;
const byId=id=>document.getElementById(id);
const draftKey=()=>chat.selected||'new';
const dateFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'numeric',month:'long',year:'numeric'});
const timeFmt=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dhaka',hour:'numeric',minute:'2-digit'});
const safeTime=(d,f)=>{try{return f.format(new Date(d));}catch{return '';}};
const initials=n=>String(n||'S').trim().split(/\s+/).map(x=>Array.from(x)[0]||'').slice(0,2).join('').toUpperCase();
const selectedThread=()=>chat.threads.find(t=>t.id===chat.selected);
const accountReady=()=>!!owner();
function stopTimer(){if(chat.timer!==null)clearInterval(chat.timer);chat.timer=null;}
export function stopChat(){stopTimer();chat=fresh();chat.version=++nextVersion;}
function ensureOwner(){const key=owner();if(chat.owner!==key){stopChat();chat.owner=key;}}
function status(s){const el=byId('chat-status');if(el)el.textContent=s;}

const threadFilters=[['all','All'],['unread','Unread'],['waiting','Needs reply'],['ai','AI replied'],['human','Human replied']];
const countUnread=t=>Math.max(0,Number(t?.unread_count)||0);
const filterMatches=(t,filter)=>filter==='all'||(filter==='unread'&&countUnread(t)>0)||(filter==='waiting'&&t.last_role==='buyer')||(filter==='ai'&&t.last_role==='ai')||(filter==='human'&&t.last_role==='admin');
function filteredThreads(){
 const q=chat.query.trim().normalize('NFKC').toLocaleLowerCase();
 return chat.threads.filter(t=>filterMatches(t,chat.filter)&&(!q||[t.buyer_name,t.preview,t.id].some(v=>String(v??'').normalize('NFKC').toLocaleLowerCase().includes(q))));
}
function filterMarkup(){
 return threadFilters.map(([key,label])=>'<button type="button" data-chat-filter="'+key+'" aria-pressed="'+String(chat.filter===key)+'">'+label+(key==='unread'?' <span id="chat-unread-total">'+chat.threads.filter(t=>countUnread(t)>0).length+'</span>':'')+'</button>').join('');
}
function listMarkup(){
 if(chat.listError&&!chat.listReady)return '<div class="chat-empty-list"><p>Could not load conversations.</p><button type="button" data-chat-refresh>Retry Inbox</button></div>';
 if(!chat.listReady)return '<div class="chat-empty-list"><span>✉</span><p>Loading conversations…</p></div>';
 if(!chat.threads.length)return '<div class="chat-empty-list"><span>✉</span><p>No conversations yet.</p><small>Customer messages will appear here.</small></div>';
 const rows=filteredThreads();
 if(!rows.length)return '<div class="chat-empty-list"><p>No conversations match.</p><button type="button" data-chat-clear-filter>Clear search &amp; filter</button></div>';
 return rows.map(t=>'<button class="chat-thread'+(chat.selected===t.id?' is-selected':'')+(countUnread(t)>0?' is-unread':'')+'" data-chat-thread="'+esc(t.id)+'"'+(chat.selected===t.id?' aria-current="true"':'')+'><span class="chat-avatar">'+esc(initials(t.buyer_name))+'</span><span class="chat-thread-text"><b>'+esc(t.buyer_name)+'</b><small>'+esc((t.last_role==='admin'?'Human: ':t.last_role==='ai'?'SalesSathi AI: ':'')+(t.preview||'Conversation'))+'</small><small class="chat-thread-ref">Chat '+esc(t.id.slice(0,6))+'</small></span><span class="chat-thread-meta"><time>'+esc(safeTime(t.last_message_at,timeFmt))+'</time>'+(countUnread(t)>0?'<span class="chat-unread-badge" aria-label="'+countUnread(t)+' unread messages">'+countUnread(t)+'</span>':'')+'</span></button>').join('');
}
function paintList(){
 if(!active())return;
 const filters=byId('chat-filters');
 if(filters){
  // Update active chips and counts without replacing focused controls.
  for(const button of filters.querySelectorAll('[data-chat-filter]'))button.setAttribute('aria-pressed',String(button.dataset.chatFilter===chat.filter));
  const count=byId('chat-unread-total'),value=String(chat.threads.filter(t=>countUnread(t)>0).length);if(count&&count.textContent!==value)count.textContent=value;
 }
 const list=byId('chat-threads');if(list){const html=listMarkup();if(list.innerHTML!==html)list.innerHTML=html;}
 const result=byId('chat-filter-result');if(result){const value=chat.listReady?filteredThreads().length+' of '+chat.threads.length+' conversations'+(chat.listError?' · Refresh failed':''):'';if(result.textContent!==value)result.textContent=value;}
}
const orderStatus=o=>String(o.fulfillment_status||o.status||'unknown').replaceAll('_',' ');
const money=n=>'৳'+Number(n||0).toLocaleString('en-BD');
function historyMarkup(){
 if(!chat.historyOpen)return '';
 if(chat.historyLoading&&!chat.history)return '<p>Loading sample order history…</p>';
 if(chat.historyError&&!chat.history)return '<p>Could not load history. <button type="button" data-chat-history-refresh>Retry</button></p>';
 const data=chat.history;
 if(!data)return '<p>Loading sample order history…</p>';
 const orders=Array.isArray(data.orders)?data.orders:[];
 return '<div class="chat-history-summary"><span>'+esc(data.total_orders)+' sample orders · '+esc(data.pending_orders)+' pending</span><button type="button" data-chat-history-refresh aria-label="Refresh customer history">↻</button></div>'+
  (chat.historyError?'<small>History could not refresh. Last loaded values shown.</small>':'')+
  (orders.length?'<ul>'+orders.map(o=>'<li><div><b>Order #'+esc(o.id)+'</b> <span class="chat-order-status">'+esc(orderStatus(o))+'</span><small>'+esc(safeTime(o.created_at,dateFmt))+' · '+esc(o.item_quantity)+' item(s) · '+esc(o.source_channel==='chat_ai'?'AI-assisted':'Website')+'</small></div><strong>'+esc(money(o.amount_due_bdt))+'</strong></li>').join('')+'</ul>':'<p>No sample orders for this customer yet.</p>')+
  (Number(data.total_orders)>orders.length?'<small>Latest '+orders.length+' orders shown.</small>':'');
}
function paintHistory(){
 if(!active()||state.role!=='admin')return;
 const toggle=byId('chat-history-toggle'),panel=byId('chat-history');
 if(toggle)toggle.setAttribute('aria-expanded',String(chat.historyOpen));
 if(panel){
  panel.hidden=!chat.historyOpen;
  if(chat.historyOpen){const html=historyMarkup();if(panel.innerHTML!==html)panel.innerHTML=html;}
 }
}
async function loadCustomerHistory(force=false){
 if(!active()||document.hidden||state.role!=='admin'||!chat.selected||!chat.historyOpen||chat.historyLoading||(!force&&Date.now()-chat.historyAt<20000))return;
 const version=chat.version,id=chat.selected;
 chat.historyLoading=true;chat.historyError=false;paintHistory();
 try{
  const value=await rpc('market_chat_customer_history',{p_thread:id});
  if(!active()||chat.version!==version||chat.selected!==id)return;
  chat.history=value;
 }catch(e){if(active()&&chat.version===version&&chat.selected===id)chat.historyError=true;}
 finally{if(chat.version===version&&chat.selected===id){chat.historyLoading=false;chat.historyAt=Date.now();paintHistory();}}
}
async function markVisibleRead(version,requested){
 if(!active()||document.hidden||state.role!=='admin'||!requested||chat.selected!==requested||chat.version!==version)return;
 // Mark only an inbound message returned in the history actually painted, not
 // a newer message advertised by the list while a fetch was in flight.
 const through=Math.max(0,...chat.messages.filter(m=>m.sender_role==='buyer').map(m=>Number(m.id)).filter(Number.isSafeInteger));
 const t=selectedThread();
 if(!t||!Number.isSafeInteger(through)||through<=Math.max(0,Number(t.last_read_message_id)||0))return;
 try{
  const read=await rpc('market_chat_mark_read',{p_thread:requested,p_through:through});
  if(!active()||chat.version!==version||chat.selected!==requested)return;
  const current=selectedThread();
  if(current&&read&&Number(read.last_read_message_id)>=through){
   Object.assign(current,{last_read_message_id:read.last_read_message_id,last_buyer_message_id:read.last_buyer_message_id,unread_count:read.unread_count});
   paintList();
  }
 }catch(e){/* Do not lose the conversation on a read-marker failure; retry on refresh. */}
}

function chatBody(m){
 const value=String(m.body??'');
 if(m.sender_role!=='ai')return esc(value);
 // Only exact, server-generated Market product URLs become anchors.
 const pattern=/https:\/\/salessathi-commerce-lab\.imtiazahmedoyon\.workers\.dev\/\?product=([1-9]\d{0,15})(?![\w&=/?#%.:-])/g;
 let i=0,out='';for(const hit of value.matchAll(pattern)){
  const id=Number(hit[1]);if(!Number.isSafeInteger(id))continue;
  out+=esc(value.slice(i,hit.index))+'<a class="chat-product-link" href="'+esc(hit[0])+'"' +  ' target="_blank" rel="noopener noreferrer"' + '>পণ্য #'+id+' দেখুন →</a>';
  i=hit.index+hit[0].length;
 }return out+esc(value.slice(i));
}

function messagesMarkup(){
 const chunks=[];let lastDate='';
 if(chat.hasMore)chunks.push('<div class="chat-load"><button data-chat-older>Load older messages</button></div>');
 for(const m of [...chat.messages,...chat.calls.map(c=>({...c,voiceCall:true}))].sort((a,b)=>Date.parse(a.sent_at)-Date.parse(b.sent_at))){
  const day=safeTime(m.sent_at,dateFmt);
  if(day!==lastDate){chunks.push('<div class="chat-date"><span>'+esc(day)+'</span></div>');lastDate=day;}
  if(m.voiceCall){const sec=m.duration_seconds, duration=Number.isInteger(sec)&&sec>=0&&sec<=300?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'Duration unknown';
   chunks.push('<div class="chat-line '+((m.direction==='admin'?'admin':'buyer')===state.role?'outgoing':'incoming')+'"><div class="ss-call-summary"><b>☎ '+(m.kind==='human'?'Human voice call':'SalesSathi AI Call')+'</b><span>'+esc(duration)+' · '+esc(String(m.outcome||'Call ended').replaceAll('_',' '))+'</span><time>'+esc(safeTime(m.sent_at,timeFmt))+'</time></div></div>');continue;}
  const mine=m.sender_role===state.role;
  // AI replies belong to the seller side; attribution remains per-message.
  const outgoing=mine||(state.role==='admin'&&m.sender_role==='ai');
  const attribution=m.sender_role==='ai'?'SalesSathi AI':m.sender_role==='admin'?'Human':'';
  chunks.push('<div class="chat-line '+(outgoing?'outgoing':'incoming')+'"><div class="chat-bubble"><span class="chat-text">'+chatBody(m)+'</span>'+orderDraftCard(m,state.role)+'<span class="chat-time">'+esc(safeTime(m.sent_at,timeFmt))+(mine?' <span class="chat-check" aria-label="Sent">✓</span>':'')+'</span>'+(attribution?'<small class="chat-attribution">'+esc(attribution)+'</small>':'')+'</div></div>');
 }
 if(!chat.messages.length&&!chat.calls.length)chunks.push('<div class="chat-welcome"><span>👋</span><b>'+ (state.role==='buyer'?'Need help?':'Start the conversation') +'</b><p>'+ (state.role==='buyer'?'Send a message to SalesSathi Support.':'Send a reply to your customer.') +'</p></div>');
 return chunks.join('');
}
function paint({older=false,forceBottom=false}={}){
 if(!active())return;
 paintList();paintHistory();
 const stream=byId('chat-stream');if(!stream)return;
 const html=messagesMarkup();
 if(html!==chat.lastPaint||stream.innerHTML!==html){
  const oldHeight=stream.scrollHeight,oldTop=stream.scrollTop;
  const nearBottom=oldHeight-oldTop-stream.clientHeight<70||!chat.lastPaint;
  stream.innerHTML=html;chat.lastPaint=html;
  if(older)stream.scrollTop=oldTop+stream.scrollHeight-oldHeight;
  else if(nearBottom||forceBottom)stream.scrollTop=stream.scrollHeight;
 }
}
function merge(messages){
 const map=new Map(chat.messages.map(m=>[m.id,m]));
 for(const m of messages||[])map.set(m.id,m);
 chat.messages=[...map.values()].sort((a,b)=>a.id-b.id);
}
async function refreshChat(force=false){
 if(!active()||chat.loading||(!force&&(state.busy||document.hidden)))return;
 const version=chat.version, beforeSelected=chat.selected;
 chat.loading=true;
 try{
  const threads=await rpc('market_chat_list',{},true);
  if(!active()||chat.version!==version)return;
  chat.threads=Array.isArray(threads)?threads:[];chat.listReady=true;chat.listError=false;
  if(state.role==='buyer'&&!chat.selected&&chat.threads.length){
   const text=byId('chat-message')?.value||chat.drafts.get('new')||'';
   chat.selected=chat.threads[0].id;
   if(text)chat.drafts.set(chat.selected,text);
  }
  if(state.role==='admin'&&chat.selected!==beforeSelected)return;
  if(state.role==='buyer'||chat.selected){
   const requested=chat.selected;
   const result=await rpc('market_chat_history',{p_thread:requested,p_before:null},true);
   if(!active()||chat.version!==version||requested!==chat.selected)return;
   if(!chat.selected&&result.thread_id)chat.selected=result.thread_id;
   merge(result.messages);if(!chat.loadedOlder)chat.hasMore=!!result.has_more;
   const thread=chat.selected, records=await Promise.all(['market_voice_call_records','market_human_call_history'].map(name=>rpc(name,{p_thread:thread}).catch(()=>[])));
   if(!active()||chat.version!==version||chat.selected!==thread)return;
   chat.calls=records.flatMap(x=>Array.isArray(x)?x:[]);
  }
  const threadMode=selectedThread();
  const until=Date.parse(threadMode?.ai_wait_until||'');
  const humanUntil=Date.parse(threadMode?.human_until||'');
  status(until>Date.now()?'Human priority · AI waits '+Math.max(1,Math.ceil((until-Date.now())/1000))+'s':humanUntil>Date.now()?'Human support active · AI waits for reply':'Updated · refreshes every 4 seconds');
  paint();
  if(state.role==='admin'&&chat.selected){await markVisibleRead(version,chat.selected);if(active()&&chat.version===version)void loadCustomerHistory(force);}
 }catch(e){if(active()&&chat.version===version){chat.listError=true;status('Could not refresh. Trying again…');paintList();}}
 finally{if(chat.version===version)chat.loading=false;}
}
export function activateChat(){
 ensureOwner();if(!active())return;
 chat.lastPaint='';
 paint({forceBottom:true});
 if(chat.timer===null)chat.timer=setInterval(()=>refreshChat(),4000);
 refreshChat(true);
}
export function chatView(){
 if(!accountReady())return '<div class="portal panel"><h1>Inbox</h1><p class="muted">Sign in with a verified email account to message SalesSathi. Isolated demo codes do not use the shared chat.</p><button class="primary" data-logout>Back to login</button></div>';
 ensureOwner();
 const admin=state.role==='admin', selected=!!chat.selected, thread=selectedThread(),name=admin?(thread?.buyer_name||'Customer'):'SalesSathi Support';
 const historyControls=admin&&selected?'<div class="chat-history-controls"><button type="button" data-chat-history-toggle id="chat-history-toggle" aria-expanded="'+String(chat.historyOpen)+'" aria-controls="chat-history">Customer order history</button></div><section id="chat-history" class="chat-history" aria-label="Customer sample orders"'+(chat.historyOpen?'':' hidden')+'>'+historyMarkup()+'</section>':'';
 const conversation=(!admin||selected)?'<section class="chat-conversation"><div class="chat-head"><button class="chat-round" data-chat-back aria-label="Back">←</button><div class="chat-person"><span class="chat-avatar">'+esc(initials(name))+'</span><div><strong>'+esc(name)+'</strong><small id="chat-status">Connecting…</small></div></div>'+calls.callButton+'<button class="chat-round" data-chat-refresh aria-label="Refresh conversation">↻</button></div>'+historyControls+'<div class="chat-stream" id="chat-stream" role="log" aria-live="polite">'+messagesMarkup()+'</div><div class="chat-composer-wrap"><div class="chat-emojis" id="chat-emojis" hidden>'+['😀','😊','👍','❤️','🙏','🎉','✅','👋'].map(x=>'<button type="button" data-chat-emoji="'+x+'">'+x+'</button>').join('')+'</div><form class="chat-composer" data-form="market-chat"><button type="button" class="chat-emoji" data-chat-emoji-toggle aria-label="Emoji">☺</button><textarea id="chat-message" name="message" rows="1" maxlength="2000" placeholder="Message" aria-label="Message" required>'+esc(chat.drafts.get(draftKey())||'')+'</textarea><button class="chat-send" aria-label="Send message" type="submit">➤</button></form><small class="chat-safety">Demo chat · Don’t share payment details or passwords.</small></div></section>':'<section class="chat-placeholder"><span>💬</span><h2>Your Inbox</h2><p>Select a customer to open the conversation.</p></section>';
 return '<div class="chat-shell '+(admin?'chat-admin':'chat-buyer')+(admin&&selected?' chat-selected':'')+'">'+(admin?'<aside class="chat-sidebar"><div class="chat-sidebar-head"><button class="chat-round" data-chat-exit aria-label="Back to dashboard">←</button><div><h1>Inbox</h1><p>Customer conversations</p></div>'+(selected?'':'<button class="chat-round" data-chat-refresh aria-label="Refresh Inbox">↻</button>')+'</div><div class="chat-filter-controls"><input id="chat-search" type="search" maxlength="120" aria-label="Search conversations" placeholder="Search name or latest message" value="'+esc(chat.query)+'"><div class="chat-filters" id="chat-filters" aria-label="Filter conversations">'+filterMarkup()+'</div><small class="chat-filter-result" id="chat-filter-result" role="status">'+(chat.listReady?filteredThreads().length+' of '+chat.threads.length+' conversations':'')+'</small></div><div class="chat-thread-list" id="chat-threads">'+listMarkup()+'</div></aside>':'')+conversation+'</div>';
}
function saveDraft(){const el=byId('chat-message');if(el)chat.drafts.set(draftKey(),el.value);}
let threadHistoryURL=null;
function openThread(id){
 saveDraft();if(!chat.threads.some(t=>t.id===id))return;
 if(state.role==='admin'&&!chat.selected&&!history.state?.ssThread){threadHistoryURL=location.href;history.pushState({...history.state,ssThread:true},'',location.href);}
 if(chat.selected===id)return;
 chat.selected=id;chat.messages=[];chat.calls=[];chat.hasMore=false;chat.loadedOlder=false;chat.loading=false;resetHistory();chat.version=++nextVersion;requestRender();
}
function resetHistory(){chat.historyOpen=false;chat.history=null;chat.historyError=false;chat.historyLoading=false;chat.historyAt=0;}
async function older(){
 if(!chat.hasMore||!chat.messages.length||!active())return;
 const version=chat.version, id=chat.selected;
 const result=await rpc('market_chat_history',{p_thread:id,p_before:chat.messages[0].id},true);
 if(!active()||chat.version!==version)return;
 merge(result.messages);chat.loadedOlder=true;chat.hasMore=!!result.has_more;paint({older:true});
 if(state.role==='admin')await markVisibleRead(version,id);
}
export function handleChatClick(d){
 if(d.humanCall!==undefined&&chat.selected){calls.dial(chat.selected);return true;}
 if(d.chatFilter&&state.role==='admin'&&threadFilters.some(([key])=>key===d.chatFilter)){chat.filter=d.chatFilter;paintList();return true;}
 if(d.chatClearFilter!==undefined&&state.role==='admin'){chat.query='';chat.filter='all';const input=byId('chat-search');if(input)input.value='';paintList();return true;}
 if(d.chatHistoryToggle!==undefined&&state.role==='admin'&&chat.selected){chat.historyOpen=!chat.historyOpen;paintHistory();if(chat.historyOpen)void loadCustomerHistory(true);return true;}
 if(d.chatHistoryRefresh!==undefined&&state.role==='admin'&&chat.historyOpen){void loadCustomerHistory(true);return true;}
 if(d.chatThread){openThread(d.chatThread);return true;}
 if(d.chatBack!==undefined){
  if(state.role==='admin'&&chat.selected&&history.state?.ssThread&&threadHistoryURL===location.href){history.back();return true;}
  saveDraft();
  if(state.role==='admin'){chat.selected=null;chat.messages=[];chat.hasMore=false;chat.loadedOlder=false;chat.loading=false;resetHistory();chat.version=++nextVersion;requestRender();}
  else{state.page='store';requestRender();}return true;
 }
 if(d.chatExit!==undefined){state.page='admin';requestRender();return true;}
 if(d.chatRefresh!==undefined){run(()=>refreshChat(true));return true;}
 if(d.chatOlder!==undefined){run(older);return true;}
 if(d.chatEmojiToggle!==undefined){const el=byId('chat-emojis');if(el)el.hidden=!el.hidden;return true;}
 if(d.chatEmoji){const el=byId('chat-message');if(el){if(el.value.length+d.chatEmoji.length<=2000)el.value+=d.chatEmoji;el.focus();saveDraft();}return true;}
 return false;
}
export function handleChatInput(e){if(!active())return;if(e.target.id==='chat-message')saveDraft();else if(e.target.id==='chat-search'&&state.role==='admin'){chat.query=e.target.value.slice(0,120);paintList();}}
export function handleChatSubmit(f,d){
 if(f.dataset.form!=='market-chat')return false;
 const text=String(d.get('message')||'').trim(), thread=chat.selected, version=chat.version;
 if(!text){toast('Write a message first.');return true;}
 const finger=JSON.stringify([state.role==='buyer'?'buyer':thread,text]);
 if(!chat.pending.has(finger))chat.pending.set(finger,crypto.randomUUID());
 const key=chat.pending.get(finger);
 run(async()=>{
  const result=await rpc('market_chat_send',{p_thread:thread,p_text:text,p_key:key},true);
  if(!active()||chat.version!==version)return;
  chat.selected=result.thread_id;
  merge([result]);
  chat.pending.delete(finger);
  chat.drafts.delete('new');chat.drafts.delete(draftKey());
  const el=byId('chat-message');if(el&&el.value.trim()===text)el.value='';
  else if(el)saveDraft();
  const picker=byId('chat-emojis');if(picker)picker.hidden=true;
  paint({forceBottom:true});
  await refreshChat(true);
 });
 return true;
}

window.addEventListener('salessathi-voice-recorded',()=>{if(active())void refreshChat(true);});

window.addEventListener('popstate',e=>{if(threadHistoryURL===location.href&&!history.state?.ssThread&&active()&&state.role==='admin'&&chat.selected){threadHistoryURL=null;e.stopImmediatePropagation();handleChatClick({chatBack:''});}});
