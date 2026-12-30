// Read-only Messenger pilot. Conversation data stays in memory, not browser storage.
import type {ShopId} from './controller-state.js';
type Rpc=(name:string,args:Record<string,unknown>,guard?:()=>boolean)=>Promise<unknown>;
type Connection={page_id:string;enabled:boolean};
type Message={id:string;message_text:string;sent_at:string};
type Thread=Message&{page_id:string;sender_id:string};
type State={shop:ShopId|null;connections:Connection[];threads:Thread[];selected:Thread|null;messages:Message[]};
const empty=():State=>({shop:null,connections:[],threads:[],selected:null,messages:[]});
const record=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const identifier=(v:unknown):v is string=>typeof v==='string'&&/^\d{1,64}$/.test(v);
const messageId=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0?String(v):typeof v==='string'&&/^[1-9]\d{0,18}$/.test(v)?v:null;
const rows=(v:unknown)=>{if(!Array.isArray(v))throw Error('Inbox unavailable.');return v.slice(0,100)};
export function decodeConnections(v:unknown):Connection[]{return rows(v).flatMap(raw=>{const r=record(raw);return r&&identifier(r.page_id)&&typeof r.enabled==='boolean'?[{page_id:r.page_id,enabled:r.enabled}]:[]})}
function message(v:unknown):Message|null{const r=record(v),id=messageId(r?.id);return r&&id&&typeof r.message_text==='string'&&typeof r.sent_at==='string'&&Number.isFinite(Date.parse(r.sent_at))?{id,message_text:r.message_text,sent_at:r.sent_at}:null}
export function decodeThreads(v:unknown,connections:Connection[]):Thread[]{const enabled=new Set(connections.filter(c=>c.enabled).map(c=>c.page_id));return rows(v).flatMap(raw=>{const r=record(raw),m=message(raw);return r&&m&&identifier(r.page_id)&&enabled.has(r.page_id)&&identifier(r.sender_id)?[{...m,page_id:r.page_id,sender_id:r.sender_id}]:[]})}
export function decodeMessages(v:unknown):Message[]{return rows(v).flatMap(raw=>{const m=message(raw);return m?[m]:[]})}
export const MessengerInbox = (() => {
  let state=empty(),generation=0;
  const reset = () => {
    generation++;state=empty();
  };
  async function load(shop:ShopId,rpc:Rpc) {
    reset();const version=generation,guard=()=>generation===version;
    const connections=decodeConnections(await rpc('ss_messenger_status',{p_shop:shop},guard));
    if(!guard())return;
    const threads=connections.some(c=>c.enabled)?decodeThreads(await rpc('ss_messenger_threads',{p_shop:shop},guard),connections):[];
    if(guard())state={shop,connections,threads,selected:null,messages:[]};
  }
  async function open(shop:ShopId,index:number,rpc:Rpc) {
    if(String(state.shop)!==String(shop)||!Number.isSafeInteger(index)||index<0||!state.threads[index])return;
    const selected=state.threads[index],version=++generation,guard=()=>generation===version&&String(state.shop)===String(shop);
    const messages=decodeMessages(await rpc('ss_messenger_history',{p_shop:shop,p_page:selected.page_id,p_sender:selected.sender_id},guard));
    if(guard()){state.selected=selected;state.messages=messages;}
  }
  function render(shop:ShopId,escape:(v:unknown)=>string) {
    const section = (body:string) =>
      '<section class="panel"><h2>Messenger Inbox</h2><p>নিজস্ব Page-এর আসা টেক্সট মেসেজ। এখানে এখন উত্তর পাঠানো যাবে না।</p><button data-inbox-refresh>রিফ্রেশ</button> ' +
      body +
      '</section>';
    if (String(state.shop) !== String(shop)) return section('<p>Inbox লোড হচ্ছে না। রিফ্রেশ করুন।</p>');
    if (!state.connections.some((c) => c.enabled))
      return section('<p>Messenger Page এখনো Inbox-এর জন্য সক্রিয় নয়।</p>');
    if (state.selected) {
      const messages = [...state.messages]
        .reverse()
        .map(
          (m) =>
            '<div class="panel" style="white-space:pre-wrap;overflow-wrap:anywhere"><small>' +
            escape(new Date(m.sent_at).toLocaleString('bn-BD')) +
            '</small><br>' +
            escape(m.message_text) +
            '</div>'
        )
        .join('');
      return section(
        '<button data-inbox-back>কথোপকথনের তালিকা</button><div class="stack">' +
          (messages || '<p>মেসেজ নেই।</p>') +
          '</div>'
      );
    }
    return section(
      '<div class="stack">' +
        (state.threads
          .map(
            (t, i) =>
              '<button class="row" style="white-space:normal;overflow-wrap:anywhere;text-align:left" data-inbox-thread="' +
              i +
              '"><strong>ক্রেতা · ' +
              escape(t.sender_id.slice(-6)) +
              '</strong><span>' +
              escape(t.message_text.slice(0, 120)) +
              '</span></button>'
          )
          .join('') || '<p>নতুন মেসেজ নেই।</p>') +
        '</div>'
    );
  }
  function back() {
    generation++;
    state.selected = null;
    state.messages = [];
  }
  return { reset, load, open, render, back };
})();
