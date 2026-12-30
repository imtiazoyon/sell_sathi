import type * as Model from '../inbox/model.js';
import type {paintInbox as Paint} from '../ui/controller-inbox.js';
type ChatState={owner:string|null;threads:Model.Thread[];selected:string|null;messages:Model.Message[];calls:Model.CallRecord[];hasMore:boolean;loadedOlder:boolean;loading:boolean;busy:boolean;pending:Map<string,string>;drafts:Map<string,string>;timer:number|null;version:number;lastPaint:boolean;query:string;filter:Model.Filter;listReady:boolean;listError:boolean;historyOpen:boolean;history:Model.CustomerHistory|null;historyError:boolean;historyLoading:boolean;historyAt:number};
type Port=Pick<typeof Model,'decodeThreads'|'decodeHistory'|'decodeSend'|'decodeCalls'|'mergeMessages'|'validFilter'|'decodeCustomerHistory'|'visibleInbound'|'decodeReadReceipt'>&{
 calls:{dial:(id:string)=>void};paintInbox:typeof Paint;unmountInbox:()=>void;
 activeStore:()=>{id:string};storeGeneration:()=>number;binding:()=>{uid?:string;shop?:string}|null;
 state:{page:string;role:Model.Role|null;data:{email?:string};busy:boolean};session:()=>{recovery?:boolean}|null;accountGeneration:()=>number;
 rpc:(name:string,args:Record<string,unknown>,authenticated:boolean,guard:()=>boolean)=>Promise<unknown>;
 requestRender:()=>void;run:(job:()=>Promise<unknown>)=>unknown;toast:(msg:string)=>void;
};
export function createControllerChat(p:Port){
 const {calls,paintInbox,unmountInbox,decodeThreads,decodeHistory,decodeSend,decodeCalls,mergeMessages,validFilter,decodeCustomerHistory,visibleInbound,decodeReadReceipt,activeStore,storeGeneration,binding,state,rpc,requestRender,run,toast}=p;
const fresh=():ChatState=>({owner:null,threads:[],selected:null,messages:[],calls:[],hasMore:false,loadedOlder:false,loading:false,busy:false,pending:new Map(),drafts:new Map(),timer:null,version:0,lastPaint:false,query:'',filter:'all',listReady:false,listError:false,historyOpen:false,history:null,historyError:false,historyLoading:false,historyAt:0});
let chat=fresh(), nextVersion=0,host:HTMLElement|null=null,threadHistoryURL:string|null=null;
const owner=()=>{const b=binding();const session=p.session();return session&&!session.recovery&&state.role==='admin'&&state.data.email&&b?.uid&&b?.shop?JSON.stringify([activeStore().id,storeGeneration(),p.accountGeneration(),b.uid,b.shop,state.role,state.data.email]):null;};
const active=()=>state.page==='chat'&&owner()===chat.owner&&!!chat.owner;
function byId(id:'chat-message'|'chat-search'):HTMLTextAreaElement|HTMLInputElement|null;
function byId(id:string):HTMLElement|null;
function byId(id:string):HTMLElement|null{const el=document.getElementById(id);if((id==='chat-message'||id==='chat-search')&&!(el instanceof HTMLInputElement)&&!(el instanceof HTMLTextAreaElement))return null;return el}

const draftKey=()=>chat.selected||'new';
const selectedThread=()=>chat.threads.find(t=>t.id===chat.selected);
const accountReady=()=>!!owner();
function stopTimer(){if(chat.timer!==null)clearInterval(chat.timer);chat.timer=null;}
function unmountChatView(){unmountInbox();host=null;}
function stopChat(){stopTimer();unmountChatView();chat=fresh();chat.version=++nextVersion;threadHistoryURL=null;}
function ensureOwner(){const key=owner();if(chat.owner!==key){stopChat();chat.owner=key;}}
function status(s:string){const el=byId('chat-status');if(el)el.textContent=s;}

function draw(){
 if(!host?.isConnected)return;
 paintInbox(host,{viewer:accountReady()?state.role:null,threads:chat.threads,selected:chat.selected,messages:chat.messages,calls:chat.calls,hasMore:chat.hasMore,draft:chat.drafts.get(draftKey())||'',version:chat.version,query:chat.query,filter:chat.filter,listReady:chat.listReady,listError:chat.listError,historyOpen:chat.historyOpen,history:chat.history,historyError:chat.historyError,historyLoading:chat.historyLoading});
}
function paintList(){if(active())draw();}
function paintHistory(){if(active()&&state.role==='admin')draw();}
const still=(version:number)=>active()&&chat.version===version&&!!host?.isConnected;
const chatRpc=(version:number,name:string,args:Record<string,unknown>,extra=()=>true)=>rpc(name,args,true,()=>still(version)&&extra());
async function loadCustomerHistory(force=false){
 if(!active()||document.hidden||state.role!=='admin'||!chat.selected||!chat.historyOpen||chat.historyLoading||(!force&&Date.now()-chat.historyAt<20000))return;
 const version=chat.version,id=chat.selected;
 chat.historyLoading=true;chat.historyError=false;paintHistory();
 try{
  const value=await chatRpc(version,'market_chat_customer_history',{p_thread:id},()=>chat.selected===id&&chat.historyOpen&&!document.hidden);
  if(!active()||chat.version!==version||chat.selected!==id)return;
  chat.history=decodeCustomerHistory(value);
 }catch(e){if(active()&&chat.version===version&&chat.selected===id)chat.historyError=true;}
 finally{if(chat.version===version&&chat.selected===id){chat.historyLoading=false;chat.historyAt=Date.now();paintHistory();}}
}
async function markVisibleRead(version:number,requested:string|null){
 if(!active()||document.hidden||state.role!=='admin'||!requested||chat.selected!==requested||chat.version!==version)return;
 // Mark only an inbound message returned in the history actually painted, not
 // a newer message advertised by the list while a fetch was in flight.
 if(!host?.isConnected||!byId('chat-stream'))return;
 const through=visibleInbound(chat.messages);
 const t=selectedThread();
 if(!t||!Number.isSafeInteger(through)||through<=(t.last_read_message_id??0))return;
 try{
  const raw=await chatRpc(version,'market_chat_mark_read',{p_thread:requested,p_through:through},()=>chat.selected===requested&&!document.hidden&&!!byId('chat-stream'));
  if(!active()||chat.version!==version||chat.selected!==requested)return;
  const current=selectedThread(),read=decodeReadReceipt(raw,through);
  if(current&&read){
   Object.assign(current,read);
   paintList();
  }
 }catch(e){/* Do not lose the conversation on a read-marker failure; retry on refresh. */}
}

function paint({older=false,forceBottom=false}={}){
 if(!active()||!host?.isConnected)return;
 const previous=byId('chat-stream'),oldHeight=previous?.scrollHeight||0,oldTop=previous?.scrollTop||0;
 const nearBottom=!previous||oldHeight-oldTop-previous.clientHeight<70||!chat.lastPaint;
 draw();const stream=byId('chat-stream');if(!stream)return;
 chat.lastPaint=true;
 if(older&&previous===stream)stream.scrollTop=oldTop+stream.scrollHeight-oldHeight;
 else if(nearBottom||forceBottom||previous!==stream)stream.scrollTop=stream.scrollHeight;
}
function merge(messages:Model.Message[]){chat.messages=mergeMessages(chat.messages,messages);}
async function refreshChat(force=false){
 if(!active()||chat.loading||(!force&&(state.busy||document.hidden)))return;
 const version=chat.version, beforeSelected=chat.selected;
 chat.loading=true;
 try{
  const threads=await chatRpc(version,'market_chat_list',{});
  if(!active()||chat.version!==version)return;
  chat.threads=decodeThreads(threads);chat.listReady=true;chat.listError=false;
  if(state.role==='buyer'&&!chat.selected&&chat.threads.length){
   const text=byId('chat-message')?.value||chat.drafts.get('new')||'';
   chat.selected=chat.threads[0].id;
   if(text)chat.drafts.set(chat.selected,text);
  }
  if(state.role==='admin'&&chat.selected!==beforeSelected)return;
  if(state.role==='buyer'||chat.selected){
   const requested=chat.selected;
   const raw=await chatRpc(version,'market_chat_history',{p_thread:requested,p_before:null},()=>chat.selected===requested);
   if(!active()||chat.version!==version||requested!==chat.selected)return;
   const result=decodeHistory(raw,requested);
   if(!chat.selected&&result.thread_id)chat.selected=result.thread_id;
   merge(result.messages);if(!chat.loadedOlder)chat.hasMore=!!result.has_more;
   paint();
   const thread=chat.selected, records=await Promise.all(['market_voice_call_records','market_human_call_history'].map(name=>chatRpc(version,name,{p_thread:thread},()=>chat.selected===thread).catch(()=>[])));
   if(!active()||chat.version!==version||chat.selected!==thread)return;
   chat.calls=decodeCalls(records[0],records[1]);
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
function activateChat(){
 ensureOwner();if(!active())return;
 paint();
 if(chat.timer===null)chat.timer=setInterval(()=>refreshChat(),4000);
 refreshChat(true);
}
function mountChat(container:HTMLElement){
 ensureOwner();host=container;
 if(active())paint();
 else draw();
}
function saveDraft(){const el=byId('chat-message');if(el)chat.drafts.set(draftKey(),el.value);}
function openThread(id:string){
 saveDraft();if(!chat.threads.some(t=>t.id===id))return;
 if(state.role==='admin'&&!chat.selected&&!history.state?.ssThread){threadHistoryURL=location.href;history.pushState({...history.state,ssThread:true},'',location.href);}
 if(chat.selected===id)return;
 chat.selected=id;chat.messages=[];chat.calls=[];chat.hasMore=false;chat.loadedOlder=false;chat.loading=false;resetHistory();chat.version=++nextVersion;requestRender();
}
function resetHistory(){chat.historyOpen=false;chat.history=null;chat.historyError=false;chat.historyLoading=false;chat.historyAt=0;}
async function older(){
 if(!chat.hasMore||!chat.messages.length||!active())return;
 const version=chat.version, id=chat.selected;
 const raw=await chatRpc(version,'market_chat_history',{p_thread:id,p_before:chat.messages[0].id},()=>chat.selected===id);
 if(!active()||chat.version!==version||chat.selected!==id)return;
 const result=decodeHistory(raw,id);
 merge(result.messages);chat.loadedOlder=true;chat.hasMore=!!result.has_more;paint({older:true});
 if(state.role==='admin')await markVisibleRead(version,id);
}
function handleChatClick(d:DOMStringMap){
 if(d.humanCall!==undefined){if(active()&&state.role==='admin'&&chat.selected)calls.dial(chat.selected);return true;}
 if(d.chatFilter&&state.role==='admin'&&validFilter(d.chatFilter)){chat.filter=d.chatFilter;paintList();return true;}
 if(d.chatClearFilter!==undefined&&state.role==='admin'){chat.query='';chat.filter='all';const input=byId('chat-search');if(input)input.value='';paintList();return true;}
 if(d.chatHistoryToggle!==undefined&&state.role==='admin'&&chat.selected){chat.historyOpen=!chat.historyOpen;paintHistory();if(chat.historyOpen)void loadCustomerHistory(true);return true;}
 if(d.chatHistoryRefresh!==undefined&&state.role==='admin'&&chat.historyOpen){void loadCustomerHistory(true);return true;}
 if(d.chatThread){if(active()&&state.role==='admin')openThread(d.chatThread);return true;}
 if(d.chatBack!==undefined){
  if(state.role==='admin'&&chat.selected&&history.state?.ssThread&&threadHistoryURL===location.href){history.back();return true;}
  saveDraft();
  if(state.role==='admin'){chat.selected=null;chat.messages=[];chat.calls=[];chat.hasMore=false;chat.loadedOlder=false;chat.loading=false;resetHistory();chat.version=++nextVersion;requestRender();}
  else{state.page='store';requestRender();}return true;
 }
 if(d.chatExit!==undefined){state.page='admin';requestRender();return true;}
 if(d.chatRefresh!==undefined){run(()=>refreshChat(true));return true;}
 if(d.chatOlder!==undefined){run(older);return true;}
 if(d.chatEmojiToggle!==undefined){const el=byId('chat-emojis');if(el)el.hidden=!el.hidden;return true;}
 if(d.chatEmoji){const el=byId('chat-message');if(el){if(el.value.length+d.chatEmoji.length<=2000)el.value+=d.chatEmoji;el.focus();saveDraft();}return true;}
 return false;
}
function handleChatInput(e:Event){const target=e.target;if(!active()||!(target instanceof HTMLInputElement||target instanceof HTMLTextAreaElement))return;if(target.id==='chat-message')saveDraft();else if(target.id==='chat-search'&&state.role==='admin'){chat.query=target.value.slice(0,120);paintList();}}
function handleChatSubmit(f:HTMLFormElement,d:FormData){
 if(f.dataset.form!=='market-chat')return false;
 if(!active()||state.role!=='admin'||!chat.selected)return true;
 const entry=d.get('message');const text=typeof entry==='string'?entry.trim():'', thread=chat.selected, version=chat.version;
 if(!text){toast('Write a message first.');return true;}
 if(text.length>2000){toast('Messages must be 2000 characters or less.');return true;}
 const finger=JSON.stringify([thread,text]);
 if(!chat.pending.has(finger))chat.pending.set(finger,crypto.randomUUID());
 const key=chat.pending.get(finger);if(!key)return true;
 run(async()=>{
  const raw=await chatRpc(version,'market_chat_send',{p_thread:thread,p_text:text,p_key:key},()=>chat.selected===thread);
  if(!active()||chat.version!==version||chat.selected!==thread)return;
  const result=decodeSend(raw,'admin',thread);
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

 return {unmountChatView,stopChat,activateChat,mountChat,handleChatClick,handleChatInput,handleChatSubmit};
}
