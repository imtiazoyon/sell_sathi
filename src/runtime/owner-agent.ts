import type {ControllerState,ShopId} from './controller-state.js';
import {parseDashboard} from './controller-state.js';
import {subject} from './auth-storage.js';
import {interpret,reply} from './rule-agent.js';
import type {BrainAgent as Brain} from '../ui/brain-agent.js';
type Draft={shopId:ShopId;customer:string;productId:number;price:number;qty:number;key:string};
type R=Record<string,unknown>;
type Port={controllerState:ControllerState;nf:Intl.NumberFormat;money:(v:unknown)=>string;rpc:(name:string,args:unknown,guard?:()=>boolean)=>Promise<unknown>;refresh:()=>Promise<unknown>;render:()=>void;activeStore:()=>{ownerAI:boolean};BrainAgent:typeof Brain;MarketProducts:{connected:()=>boolean}};
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
const draftOf=(v:unknown):Draft|null=>{const x=rec(v);if(!x||(typeof x.shopId!=='string'&&typeof x.shopId!=='number')||typeof x.customer!=='string'||typeof x.productId!=='number'||typeof x.price!=='number'||typeof x.qty!=='number'||typeof x.key!=='string')return null;return {shopId:x.shopId,customer:x.customer,productId:x.productId,price:x.price,qty:x.qty,key:x.key}};
export function createOwnerAgent({controllerState,nf,money,rpc,refresh,render,activeStore,BrainAgent,MarketProducts}:Port){
 const shop=()=>controllerState.shop?.id;
 const owner=()=>controllerState.dash?.role==='owner'&&controllerState.shop&&String(controllerState.shop.id)===String(controllerState.dash.shop_id);
 const makeGuard=(id:ShopId)=>{const session=controllerState.session?.access_token,uid=subject(session);return ()=>{const token=controllerState.session?.access_token;return !!session&&!!token&&(uid?subject(token)===uid:token===session)&&String(shop())===String(id)&&!controllerState.recoveryMode}};
 function resetAgent() {
  BrainAgent.reset();
  BrainAgent.unmount();
  controllerState.agentMessages = [];
  controllerState.agentShop = null;
  controllerState.agentSnapshot = null;
  controllerState.agentDraft = null;
}

function initAgent() {
  const id=shop();if(id===undefined)return;
  if (controllerState.agentShop !== id) {
    resetAgent();
    controllerState.agentShop=id;
  }
}

async function refreshAgent() {
  initAgent();
  const id=shop();if(id===undefined)return;const guard=makeGuard(id);
  const result=rec(await rpc('ss_agent_snapshot',{p_shop:id},guard));if(!guard())return;controllerState.agentSnapshot=result;
  if (controllerState.page === 'agent') render();
}

function agent() {
  initAgent();
  const id=shop();if (id!==undefined&&owner() && activeStore().ownerAI && MarketProducts.connected()) BrainAgent.configure(id);
  else BrainAgent.reset();
  return (
    '<div class="stack">' +
    (controllerState.dash?.role === 'owner'
      ? activeStore().ownerAI
        ? '<div data-brain-react></div>'
        : '<section class="panel"><h2>Owner Agent</h2><p>এই Website-এর AI এখনও সংযুক্ত নয়। অন্য Website-এর AI দিয়ে পরিবর্তন করা যাবে না।</p></section>'
      : '<section class="panel"><h2>Owner Agent</h2><p>এই Agent শুধু দোকানের মালিক ব্যবহার করতে পারবেন।</p></section>') +
    '</div>'
  );
}

function mountOwnerAgent() {
  const host=document.querySelector<HTMLElement>('[data-brain-react]');
  if(host) BrainAgent.mount(host,MarketProducts.connected());
}
const unmountOwnerAgent=BrainAgent.unmount;

async function askAgent(q:string) {
  initAgent();
  controllerState.agentDraft = null;
  const current=shop();if(current===undefined||!owner())return;const guard=makeGuard(current);
  await refresh();
  await refreshAgent();
  if(!guard())return;
  const intent = interpret(q,controllerState.dash?.products);
  controllerState.agentMessages.push(
    { mine: true, text: q },
    {
      mine: false,
      text: reply(intent,controllerState.agentSnapshot,money,n=>nf.format(n))
    }
  );
  controllerState.agentMessages = controllerState.agentMessages.slice(-24);
  if (intent.kind === 'draft')
    controllerState.agentDraft = {
      shopId: current,
      customer: intent.customer,
      productId: intent.product.id,
      price: intent.product.price_paisa,
      qty: intent.qty,
      key: crypto.randomUUID()
    };
  render();
}

async function confirmAgent(){
 const d=draftOf(controllerState.agentDraft);if(!d||String(d.shopId)!==String(shop())||!owner())return;
 const original=controllerState.agentDraft,scope=makeGuard(d.shopId),guard=()=>scope()&&!!owner()&&controllerState.agentDraft===original;
 const dashboard=parseDashboard(await rpc('ss_dashboard',{p_shop:d.shopId},guard),d.shopId);
 if(!guard())return;const product=dashboard.products.map(rec).find(x=>x&&x.id===d.productId);
 if(!product||product.active!==true||product.price_paisa!==d.price||typeof product.stock!=='number'||product.stock<d.qty){
  controllerState.agentDraft=null;controllerState.dash=dashboard;render();throw Error('দাম বা স্টক বদলেছে। নতুন করে খসড়া তৈরি করুন।');
 }
 await rpc('ss_create_order',{p_shop:d.shopId,p_customer:d.customer,p_items:[{product_id:d.productId,quantity:d.qty}],p_request_key:d.key},guard);
 if(!guard())return;controllerState.agentDraft=null;controllerState.agentMessages.push({mine:false,text:'অপেক্ষমাণ অর্ডার তৈরি হয়েছে। অর্ডার ট্যাবে দেখে নিশ্চিত করো।'});await refresh();await refreshAgent();
}
return {resetAgent,initAgent,refreshAgent,agent,mountOwnerAgent,unmountOwnerAgent,askAgent,confirmAgent};
}
