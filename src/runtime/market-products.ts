import type * as Catalog from '../catalog/product-model.js';
import type {paintMarketProducts as Paint} from '../ui/market-products.js';
import type {Owner,Binding} from './main-owner.js';
import type {buildHomeMetrics as Metrics} from '../business/market-analytics.js';
type R=Record<string,unknown>;type Editor={product:Catalog.Product|null};type Guard=()=>boolean;
type State={role:'buyer'|'admin'|null;data:R&{products:unknown[];orders:unknown[];audit:unknown[]};pendingReq:{finger:string;key:string}|null;chat:unknown[];draft:unknown;saved:R;cart:R};
type ApproveGuard={isCurrent:()=>boolean;identity:{shop:string;ownerUid:string;ownerEmail:string;storeId:string}};
type Port=Pick<typeof Catalog,'decodeProducts'|'findProduct'|'sameRevision'|'productRequest'|'variantRequest'|'photo'>&{BrainAgent:{reset:()=>void;unmount:()=>void};activeStore:()=>{id:string;label:string;ownerAI:boolean};availableStores:()=>{id:string}[];setActiveStore:(id:string)=>unknown;primaryStore:()=>string;storeGeneration:()=>number;sameStore:(id:string,epoch:number)=>boolean;clearCouponState:()=>void;resetAnalytics:()=>void;state:State;session:()=>unknown;accountGeneration:()=>number;signIn:(email:string,password:string)=>Promise<unknown>;logoutAccount:()=>Promise<unknown>;saveSession:(v:null)=>void;friendly:(e:unknown)=>string;currentAccess:()=>Promise<string>;syncAccountSession:()=>boolean;configureMainScope:(id:string|null,access:(()=>Promise<unknown>)|null)=>void;ensureMain:(force:boolean)=>Promise<Owner>;bindOwner:(owner:Owner)=>void;binding:()=>Binding|null;matches:(owner:Owner)=>boolean;clearBinding:()=>void;establish:(owner:Owner)=>Promise<unknown>;refresh:()=>Promise<unknown>;mutate:(action:string,params:unknown,key:string|null,guard?:Guard)=>Promise<unknown>;rpc:(name:string,args:R,account?:boolean,guard?:Guard)=>Promise<unknown>;paintMarketProducts:typeof Paint;unmountMarketProducts:()=>void;buildHomeMetrics:typeof Metrics};
const msg=(e:unknown)=>e instanceof Error?e.message:'Connection unavailable.';
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
export function createMarketProducts(p:Port){
 const {BrainAgent,activeStore,availableStores,setActiveStore,primaryStore,storeGeneration,sameStore,clearCouponState,resetAnalytics,state,signIn,logoutAccount,saveSession,friendly,currentAccess,syncAccountSession,configureMainScope,ensureMain,bindOwner,binding,matches,clearBinding,establish,refresh,mutate,rpc,decodeProducts,findProduct,sameRevision,productRequest,variantRequest,photo,paintMarketProducts,unmountMarketProducts,buildHomeMetrics}=p;
let scope:string|null = null,
  allowed = false,
  selection:'local'|'market' = 'local',
  owner:Owner|null = null,
  problem = '',
  query = '',
  limit = 20,
  draft:Editor|null = null;
function clearData() {
  unmountMarketProducts();
  BrainAgent.reset();
  BrainAgent.unmount();
  clearCouponState();
  resetAnalytics();
  state.role = null;
  state.data = { products: [], orders: [], audit: [] };
  state.pendingReq = null;
  state.chat = [];
  state.draft = null;
  state.saved = {};
  state.cart = {};
  owner = null;
  draft = null;
  problem = '';
  query = '';
  limit = 20;
}
const connected = () => allowed && state.role === 'admin' && !!owner && matches(owner) && !!p.session();
function setScope(shopId:string|number|null,role:unknown,access:(()=>Promise<unknown>)|null) {
  syncAccountSession();
  const next = shopId == null ? null : String(shopId);
  if (next !== scope || allowed !== (role === 'owner')) {
    clearData();
    scope = next;
    allowed = role === 'owner';
    selection = allowed && p.session() && binding()?.shop === scope ? 'market' : 'local';
  }
  configureMainScope(allowed ? scope : null, access);
}
async function load() {
  if (!allowed) return;
  const source=activeStore().id,epoch=storeGeneration(),shop=scope;
  const same=()=>allowed&&scope===shop&&sameStore(source,epoch);
  syncAccountSession();
  if (!p.session() || binding()?.shop !== scope || (binding()?.store_id || primaryStore()) !== source) {
    state.role = null;
    state.data = { products: [], orders: [], audit: [] };
    if (selection === 'market') {
      try {
        const next = await ensureMain(true);
        if (same()) {
          owner = next;
          problem = '';
        }
      } catch (e) {
        if (same()) {
          owner = null;
          problem = msg(e);
        }
      }
    }
    return;
  }
  try {
    const next = await ensureMain(true);
    if (!same()) return;
    owner = next;
    if (!matches(owner)) throw Error('সংযোগটি অন্য অ্যাকাউন্টের। আবার Connect করুন।');
    await establish(owner);
    if (same()) problem = '';
  } catch (e) {
    if (!same()) return;
    state.role = null;
    state.data = { products: [], orders: [], audit: [] };
    draft = null;
    problem = msg(e);
  }
}
async function select(source:unknown) {
  if (!allowed) return;
  selection = source === 'market' ? 'market' : 'local';
  draft = null;
  if (selection === 'market') await load();
}
function resetAuth() {
  clearData();
  saveSession(null);
  clearBinding();
  scope = null;
  allowed = false;
  selection = 'local';
  configureMainScope(null, null);
  setActiveStore(primaryStore());
}
async function revokeStore() {
  if (!allowed) throw Error('Website connection revocation requires the owner.');
  await ensureMain(true);
  await logoutAccount();
  clearBinding();
  clearData();
  // Return to primary selection, with no credentials or data loaded.
  setActiveStore(primaryStore());
  selection = 'local';
}
async function switchStore(id:string) {
  if (!allowed || !availableStores().some((s) => s.id === id))
    throw Error('এই Website নির্বাচন অনুমোদিত নয়।');
  if (id === activeStore().id) return;
  await ensureMain(true);
  await logoutAccount();
  clearBinding();
  clearData();
  setActiveStore(id);
  selection = 'market';
  await load();
}
function tabs() {
  return allowed
    ? '<section class="panel controller-source"><h2>পণ্যের উৎস</h2><div class="actions"><button class="' +
        (selection === 'market' ? 'primary' : '') +
        '" data-market-source="market">E-commerce Market' +
        (connected() ? ' · সংযুক্ত' : '') +
        '</button><button class="' +
        (selection === 'local' ? 'primary' : '') +
        '" data-market-source="local">নিজস্ব তালিকা</button></div><small>প্রতিটি উৎসের ডেটা আলাদা; Market থেকে পণ্য কপি করা হয় না।</small></section>'
    : '';
}
const btn = (attr:string, label:string, cl = '') =>
  '<button type="button" ' + attr + (cl ? ' class="' + cl + '"' : '') + '>' + label + '</button>';
function view(){return allowed&&selection==='market'?'<div data-market-products-react></div>':'';}
function mount(host:HTMLElement){
 const node=host?.querySelector<HTMLElement>('[data-market-products-react]');if(!node||!allowed||selection!=='market')return;
 const label=activeStore().label;
 if(!connected())return paintMarketProducts(node,{kind:'connect',label,problem,email:owner?.email??null});
 const products=decodeProducts(state.data.products);
 paintMarketProducts(node,products?{kind:'catalog',label,products,query,limit,draft}:{kind:'invalid',label});
}
function catalogContext(){
 if(!connected()||!owner||selection!=='market')return null;
 return JSON.stringify([scope,activeStore().id,storeGeneration(),owner.uid,owner.shop,owner.email,state.data.email,p.accountGeneration()]);
}
function mutationGuard(expected:Catalog.Product|null,editor:Editor|null=null){
 const current=catalogContext();
 return ()=>!!current&&catalogContext()===current&&(!editor||draft===editor)&&(!expected||sameRevision(findProduct(state.data.products,expected.id),expected));
}
function staleProduct(){return Error('পণ্য অন্য জায়গায় পরিবর্তিত হয়েছে। নতুন তথ্য দেখে আবার সম্পাদনা করুন।');}
function metrics() {
  if (!connected()) return null;
  return buildHomeMetrics(state.data);
}
function summary() {
  const m = metrics();
  if (!m) return '';
  return (
    '<section class="panel"><div class="row"><div><h2>সংযুক্ত E-commerce Market</h2><p class="muted">Market-এর live ডেটা · কোনো কপি নয়</p></div>' +
    btn('data-market-open', 'পণ্য পরিচালনা', 'primary') +
    '</div></section>'
  );
}
async function click(d:DOMStringMap) {
  if (d.marketSource) {
    await select(d.marketSource);
    return true;
  }
  if (d.marketReload !== undefined) {
    draft = null;
    await load();
    return true;
  }
  if (!connected()) return false;
  const find = (id:unknown) => findProduct(state.data.products,id);
  if (d.marketAdd !== undefined) {
    draft = { product: null };
    return true;
  }
  if (d.marketEdit) {
    const x = find(d.marketEdit);
    if (x) draft = { product: x };
    return true;
  }
  if (d.marketCancel !== undefined) {
    draft = null;
    return true;
  }
  if (d.marketMore !== undefined) {
    limit += 20;
    return true;
  }
  if (d.marketDisconnect !== undefined) {
    await logoutAccount();
    clearBinding();
    clearData();
    selection = 'local';
    return true;
  }
  if (d.marketVisibility || d.marketDelete) {
    const x = find(d.marketVisibility || d.marketDelete);
    if (!x) return true;
    const del = !!d.marketDelete,guard=mutationGuard(x);
    if (
      !confirm(
        del
          ? 'Market থেকে ' + x.title + ' মুছে ফেলবেন? পুরনো অর্ডার থাকবে।'
          : (x.active ? 'লুকাবেন ' : 'দেখাবেন ') + x.title + '?'
      )
    )
      return true;
    if(!guard())throw staleProduct();
    await mutate(del ? 'product_delete' : 'product_hide', {
      id: x.id,
      revision: x.revision,
      ...(del ? {} : { active: !x.active })
    },null,guard);
    draft = null;
    await afterMutation();
    return true;
  }
  return false;
}
async function afterMutation() {
  const source=activeStore().id,epoch=storeGeneration(),shop=scope,uid=owner?.uid;
  const current=()=>sameStore(source,epoch)&&scope===shop&&owner?.uid===uid;
  try {
    await refresh();
    if(current())problem = '';
  } catch (e) {
    if(!current())return;
    state.role = null;
    state.data = { products: [], orders: [], audit: [] };
    problem = 'পরিবর্তন সেভ হয়েছে। নতুন তথ্য আনতে আবার রিফ্রেশ করুন। ' + msg(e);
  }
}
async function submit(f:HTMLFormElement,d:FormData) {
  if (!allowed) return false;
  if (f.dataset.form === 'market-connect') {
    try {
      owner = await ensureMain(true);
      if (String(d.get('email')).toLowerCase() !== owner.email)
        throw Error('Owner email changed. Reconnect.');
      await signIn(owner.email, String(d.get('password')));
      await establish(owner);
      bindOwner(owner);
      problem = '';
      selection = 'market';
      draft = null;
    } catch (e) {
      await logoutAccount();
      clearBinding();
      state.role = null;
      state.data = { products: [], orders: [], audit: [] };
      problem = friendly(e);
    }
    return true;
  }
  if (!connected()) return false;
  if (f.dataset.form === 'market-product-variant' && draft?.product) {
    const editor=draft,product=editor.product;if(!product)return false;const guard=mutationGuard(product,editor);
    if(!guard())throw staleProduct();
    const args=variantRequest(product,d,f.dataset.id,f.dataset.revision),finger=JSON.stringify(['product_variant',args]);
    if(state.pendingReq?.finger!==finger)state.pendingReq={finger,key:crypto.randomUUID()};
    const key=state.pendingReq.key;
    await rpc('account_product_variant',{...args,p_key:key},true,guard);
    if(state.pendingReq?.key===key)state.pendingReq=null;
    draft=null;
    await afterMutation();
    return true;
  }
  if (f.dataset.form === 'market-search') {
    query = String(d.get('q'));
    limit = 20;
    draft = null;
    return true;
  }
  if (f.dataset.form === 'market-product' && draft) {
    const editor=draft,p=editor.product,guard=mutationGuard(p,editor),params=productRequest(d,p);
    if(!guard())throw staleProduct();
    const img=await photo(d.get('photo'));
    if(!guard())throw staleProduct();
    if(img)params.image=img;
    try {
      await mutate(p ? 'product_edit' : 'product_add', params,null,guard);
    } catch (e) {
      if (/Product changed/.test(msg(e))) {
        draft = null;
        await load();
        throw Error('পণ্য অন্য জায়গায় পরিবর্তিত হয়েছে। নতুন তথ্য দেখে আবার সম্পাদনা করুন।');
      }
      throw e;
    }
    draft = null;
    await afterMutation();
    return true;
  }
  return false;
}
// Only poll while a connected Market view is in the foreground, never while
// an edit is open. Product revisions also change on stock/order mutations.
function canPoll() {
  return connected() && !draft;
}
function snapshotFingerprint() {
  return connected()
    ? JSON.stringify([
        state.data.products.map(raw=>{const p=rec(raw);return [p?.id,p?.revision,p?.active,p?.stock,p?.price]}),
        state.data.orders.map(raw=>{const o=rec(raw)??{};return [
          o.id,
          o.status,
          o.paid,
          o.total,
          o.fulfillment_status,
          o.delivery_fee,
          o.discount_amount,
          o.coupon_code,
          o.refund_status,
          o.tracking_number,
          o.fulfillment_events
        ]})
      ])
    : '';
}
async function poll() {
  if (!canPoll()) return false;
  const before = snapshotFingerprint();
  await load();
  return snapshotFingerprint() !== before || !connected();
}
// Agent requests use both verified project sessions, without passing either
// password or refresh token. Existing RPC is the only mutation entry point.
async function agentCredential() {
  if (!connected()) throw Error('E-commerce Market আগে Connect করুন।');
  if (!activeStore().ownerAI) throw Error('এই Website-এর Owner AI এখনও সংযুক্ত নয়।');
  const source = activeStore().id,
    epoch = storeGeneration();
  const gen=p.accountGeneration(),shop=scope;
  const verified = await ensureMain(true);
  if (
    !sameStore(source, epoch) ||
    !matches(verified) ||
    String(state.data.email || '').toLowerCase() !== verified.email
  )
    throw Error('Market owner connection changed.');
  const marketToken = await currentAccess();
  if (!sameStore(source, epoch)||p.accountGeneration()!==gen||scope!==shop||!matches(verified)) throw Error('Website connection changed.');
  return {
    mainToken: verified.token,
    marketToken,
    shop: verified.shop,
    ownerUid: verified.uid,
    ownerEmail: verified.email,
    storeId: source
  };
}
async function approveAgent(raw:unknown,guard?:ApproveGuard) {
  const proposal=rec(raw);
  const before = await agentCredential();
  const allowed = [
    'product_add',
    'product_edit',
    'product_hide',
    'product_delete',
    'product_variant',
    'coupon_save',
    'confirm',
    'cancel',
    'pay',
    'pack',
    'ship',
    'deliver',
    'receive_return',
    'refund_preview'
  ];
  if (
    !proposal ||
    typeof proposal.action!=='string'||!allowed.includes(proposal.action) ||
    !rec(proposal.data) ||
    typeof proposal.key !== 'string' ||
    !/^[-0-9a-f]{36}$/.test(proposal.key)
  )
    throw Error('Invalid Agent proposal');
  // Revalidate the matched owner AND the exact source account before executing.
  // All writes carry a server-side revision or exact expected snapshot. This
  // permits idempotent retry even if a successful response was interrupted.
  await refresh();
  const current = await agentCredential();
  if (
    current.shop !== before.shop ||
    current.ownerUid !== before.ownerUid ||
    current.ownerEmail !== before.ownerEmail ||
    current.storeId !== before.storeId ||
    scope !== String(current.shop) ||
    (guard && (!guard.isCurrent() || guard.identity.shop !== String(current.shop) || guard.identity.ownerUid !== current.ownerUid || guard.identity.ownerEmail !== current.ownerEmail || guard.identity.storeId !== current.storeId))
  )
    throw Error('Market owner connection changed.');
  const {action,key}=proposal,data=rec(proposal.data),old=rec(proposal.old);
  if(!data||typeof key!=='string'||typeof action!=='string')throw Error('Invalid proposal');
  const epoch=storeGeneration(),gen=p.accountGeneration();const valid=()=>connected()&&sameStore(current.storeId,epoch)&&scope===String(current.shop)&&p.accountGeneration()===gen&&(!guard||guard.isCurrent());
  if(!valid())throw Error('Market owner connection changed.');
  try {
    if (action === 'coupon_save') {
      await rpc('account_coupon_save', {p_data:data,p_key:key},true,valid);
      clearCouponState();
    } else if (action === 'product_variant') {
      await rpc('account_product_variant', {
        p_id: data.id,
        p_revision: data.revision,
        p_family: data.family,
        p_size: data.size,
        p_color: data.color,
        p_key: key
      },true,valid);
    } else if (
      [
        'confirm',
        'cancel',
        'pay',
        'pack',
        'ship',
        'deliver',
        'receive_return',
        'refund_preview'
      ].includes(action)
    ) {
      if (
        !old ||
        typeof old.status !== 'string' ||
        typeof old.paid !== 'boolean' ||
        !Number.isInteger(old.fulfillment_version) ||
        !Array.isArray(old.fulfillment_events)
      )
        throw Error('Invalid Agent order snapshot');
      await rpc('account_agent_order', {
        p_action: action,
        p_data: data,
        p_expected: old,
        p_key: key
      },true,valid);
    } else await mutate(action,data,key,valid);
  } catch (e) {
    if (
      /Product changed|Product not found|Coupon changed|Coupon already exists|Order changed|Order unavailable|state does not allow/i.test(
        String(msg(e))
      )
    )
      throw Error('Market তথ্য বদলে গেছে। নতুন প্রস্তাব নিন।');
    throw e;
  }
  await afterMutation();
}
return {
  switchStore,
  revokeStore,
  setScope,
  load,
  select,
  resetAuth,
  connected,
  agentCredential,
  approveAgent,
  tabs,
  view,mount,unmount:unmountMarketProducts,
  summary,
  metrics,
  click,
  submit,
  canPoll,
  poll,
  isSelected: () => allowed && selection === 'market'
};

}
