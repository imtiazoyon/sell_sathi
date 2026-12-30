import type {Product} from '../catalog/product-model.js';
import type * as M from '../catalog/product-model.js';
import type * as O from '../orders/market-orders.js';
import type {SiteSettings} from '../settings/website.js';
type R=Record<string,unknown>;
type Draft={action:string;data:R;description:string;key:string};
type Port=Pick<typeof M,'findProduct'>&Pick<typeof O,'parseOrders'|'orderRevision'>&{state:{role:string|null;page:string;adminTab:string;data:{products:R[];orders:R[]};chat:{mine:boolean;text:string}[];draft:Draft|null};orderScope:()=>string|null;cfg:()=>SiteSettings;itemNet:(x:unknown)=>number;pretty:(x:unknown)=>string;esc:(x:unknown)=>string;money:(x:unknown)=>string;requestRender:()=>void;run:(fn:()=>Promise<unknown>)=>unknown;toast:(s:string)=>void;mutate:(action:string,params:R,key:string,guard:()=>boolean)=>Promise<unknown>;refresh:()=>Promise<unknown>};
export function createStandaloneAgent(p:Port){
const {state,orderScope,cfg,itemNet,pretty,esc,money,requestRender,run,toast,mutate,refresh,findProduct,parseOrders,orderRevision}=p;
const onAgent=()=>state.role==='admin'&&state.page==='admin'&&state.adminTab==='agent';
let chatScope:string|null=null,draftScope:string|null=null,draftRevision:string|null=null;
function sync(scope:string){if(chatScope!==scope){chatScope=scope;state.chat=[];state.draft=null;draftScope=null;draftRevision=null;}}
function revision(d:Draft):string|null{
 if(d.action==='product_edit'||d.action==='product_hide'){
  const product=findProduct(state.data.products,d.data.id);return product?JSON.stringify([product.id,product.revision,product.stock]):null;
 }
 if(['confirm','cancel','pay'].includes(d.action)){const order=parseOrders(state.data.orders).find(x=>x.id===Number(d.data.order_id));return order?orderRevision(order):null;}
 if(d.action==='site_update')return JSON.stringify(cfg());
 return d.action==='product_add'?'new-product':null;
}
function agentView() {
  const scope=orderScope();if(!scope)return '<div class="panel">Market administrator required.</div>';sync(scope);
  return (
    '<div class="panel"><h2>Quick actions <span class="pill">Rules only · not AI</span></h2><p class="muted">Use fixed sales/stock commands or shortcuts. Review and approve proposed changes. For natural conversation, use the Owner Agent in SalesSathi.</p><div class="row" style="margin-top:12px">' +
    ['sales', 'low stock', 'pending orders', 'restock']
      .map((x) => '<button data-ask="' + x + '">' + pretty(x) + '</button>')
      .join('') +
    '</div><div class="chatbox">' +
    (state.chat.length
      ? state.chat
          .slice(-16)
          .map(
            (m) => '<div class="bubble ' + (m.mine ? 'mine' : '') + '">' + esc(m.text) + '</div>',
          )
          .join('')
      : '<div class="bubble">Hi! Try “এই মাসের বিক্রি”, “কম স্টক” or “price #1 1500”.</div>') +
    '</div>' +
    (state.draft
      ? '<div class="callout"><b>Review action:</b> ' +
        esc(state.draft.description) +
        '<div class="row" style="margin-top:8px"><button class="primary" data-approve>Approve change</button><button data-reject>Cancel</button></div></div>'
      : '') +
    '<form data-form="agent" class="agent-form"><input required maxlength="500" name="question" placeholder="Enter a command…"><button class="primary">Send</button></form><small>Commands: price #1 1500 · stock #1 12 · hide #1 · show #1 · confirm #1 · cancel #1 · pay #1 · add: Name | category | price | stock · banner: Title | Subtitle · maintenance on/off. IDs are shown in Products / Orders.</small></div>'
  );
}

function askAgent(raw:string) {
  const scope=orderScope();if(!scope||!onAgent()||raw.length>500)return;
  sync(scope);
  const q = raw
    .trim()
    .toLowerCase()
    .replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
  state.chat.push({
    mine: true,
    text: raw,
  });
  state.draft = null;draftScope=null;draftRevision=null;
  let msg = '';
  let m = q.match(/^(price|দাম|stock|স্টক)\s*#?(\d+)\s+(\d+)$/);
  let a = q.match(/^(hide|show)\s*#?(\d+)$/);
  let o = q.match(/^(confirm|cancel|pay|কনফার্ম|বাতিল)\s*#?(\d+)$/);
  if (m) {
    const p = findProduct(state.data.products,+m[2]);
    if (!p) msg = 'Product not found.';
    else {
      const val = Number(m[3]),
        isPrice = ['price', 'দাম'].includes(m[1]);
      if (
        !Number.isSafeInteger(val) ||
        val < (isPrice ? 1 : 0) ||
        val > (isPrice ? 100000000 : 100000)
      )
        msg = 'Invalid value.';
      else {
        const d = {
          id: p.id,
          revision: p.revision,
          title: p.title,
          category: p.category,
          description: p.description,
          price: isPrice ? val : p.price,
          stock: isPrice ? p.stock : val,
        };
        state.draft = {
          action: 'product_edit',
          data: d,
          description:
            p.title +
            ': ' +
            (isPrice
              ? 'price ' + money(p.price) + ' → ' + money(val)
              : 'stock ' + p.stock + ' → ' + val),
          key: crypto.randomUUID(),
        };
      }
    }
  } else if (a) {
    const p = findProduct(state.data.products,+a[2]);
    if (p)
      state.draft = {
        action: 'product_hide',
        data: {
          id: p.id,
          revision: p.revision,
          active: a[1] === 'show',
        },
        description: a[1] + ' ' + p.title,
        key: crypto.randomUUID(),
      };
    else msg = 'Product not found.';
  } else if (o) {
    const order = state.data.orders.find((z) => Number(z.id) === +o[2]);
    const action =
      ({কনফার্ম: 'confirm',বাতিল: 'cancel'} as Record<string,string>)[o[1]] || o[1];
    const invalid=order?.fulfillment_version===1&&((action==='confirm'&&order.fulfillment_status!=='pending')||(action==='cancel'&&!['pending','confirmed','packed'].includes(String(order.fulfillment_status)))||(action==='pay'&&(order.fulfillment_status!=='delivered'||order.paid)));
    if(invalid)msg='Order status does not allow this action. Open Orders to review the fulfillment stage.';
    else if (order)
      state.draft = {
        action,
        data: {
          order_id: order.id,
        },
        description: action + ' test order #' + order.id,
        key: crypto.randomUUID(),
      };
    else msg = 'Order not found.';
  } else if (/^maintenance\s+(on|off)$/.test(q)) {
    state.draft = {
      action: 'site_update',
      data: {
        ...cfg(),
        maintenance: q.endsWith('on'),
      },
      description: q.endsWith('on') ? 'Pause demo checkout' : 'Resume demo checkout',
      key: crypto.randomUUID(),
    };
  } else if (/^banner\s*:/i.test(raw)) {
    const parts = raw
      .slice(raw.indexOf(':') + 1)
      .split('|')
      .map((x) => x.trim());
    if (parts.length === 2 && parts[0] && parts[1])
      state.draft = {
        action: 'site_update',
        data: {
          ...cfg(),
          hero_title: parts[0],
          hero_subtitle: parts[1],
        },
        description: 'Set storefront banner to ' + parts[0],
        key: crypto.randomUUID(),
      };
    else msg = 'Use banner: Title | Subtitle';
  } else if (/^(add|পণ্য যোগ)\s*:/i.test(raw)) {
    const p = raw
      .slice(raw.indexOf(':') + 1)
      .split('|')
      .map((x) => x.trim());
    const price = Number(p[2]),
      stock = Number(p[3]);
    if (
      p.length === 4 &&
      p[0] &&
      p[1] &&
      Number.isInteger(price) &&
      price > 0 &&
      Number.isInteger(stock) &&
      stock >= 0
    ) {
      state.draft = {
        action: 'product_add',
        data: {
          title: p[0],
          category: p[1],
          price,
          stock,
          description: 'Agent-created test product',
        },
        description: 'Add ' + p[0] + ' at ' + money(price) + ' · stock ' + stock,
        key: crypto.randomUUID(),
      };
    } else msg = 'Use: add: Name | category | price | stock';
  } else if (/আজ|গত মাস|last month|today/.test(q))
    msg = 'That reporting period is not available in this test yet.';
  else if (/বিক্রি|sales|revenue|সেল/.test(q)) {
    const paid = state.data.orders.filter((o) => o.paid && o.status === 'confirmed');
    msg =
      'Mock paid sales: ' +
      money(paid.reduce((n, o) => n + itemNet(o), 0)) +
      ' · ' +
      paid.length +
      ' paid orders in this demo.';
  } else if (/pending|পেন্ডিং|অর্ডার/.test(q))
    msg = state.data.orders.filter((o) => o.status === 'pending').length + ' orders pending.';
  else if (/restock|রিস্টক|কিনতে/.test(q))
    msg =
      'Low-stock alerts are available, but there is not yet enough real sales history for reliable forecasting. No products will be bought automatically.';
  else if (/stock|স্টক|inventory/.test(q)) {
    const low = state.data.products.map(x=>findProduct(state.data.products,x.id)).filter((p):p is Product=>p!==null&&p.active&&p.stock<=5);
    msg =
      'Low stock: ' +
      low.length +
      ' products. ' +
      low
        .slice(0, 8)
        .map((p) => '#' + p.id + ' ' + p.title + ' (' + p.stock + ')')
        .join(', ');
  } else
    msg =
      'I can answer sales, stock, pending orders or propose the listed product/order commands. No action was taken.';
  if(state.draft){draftScope=scope;draftRevision=revision(state.draft);}
  if (state.draft)
    msg = 'I prepared a proposed change. Review it before approving. Nothing has changed yet.';
  state.chat.push({
    mine: false,
    text: msg,
  });
  requestRender();
}

function handleAgentClick(_e:Event, d:DOMStringMap) {
  if(!d.ask&&d.reject===undefined&&d.approve===undefined)return false;
  const scope=orderScope();if(!scope||!onAgent())return true;sync(scope);
  if (d.ask) {
    askAgent(d.ask);
    return true;
  }
  if (d.reject !== undefined) {
    state.draft = null;
    state.chat.push({
      mine: false,
      text: 'Cancelled. No change made.',
    });
    requestRender();
    return true;
  }
  if (d.approve !== undefined && state.draft && draftScope===scope) {
    const a = state.draft,expected=draftRevision;
    const guard=()=>orderScope()===scope&&draftScope===scope&&state.draft===a&&onAgent()&&expected!==null&&revision(a)===expected;
    run(async () => {
      if(!guard())throw Error('Action changed. Review it again.');
      await mutate(a.action, a.data, a.key,guard);
      if(orderScope()!==scope)return;
      if(state.draft===a){state.draft=null;draftScope=null;draftRevision=null;}
      state.chat.push({
        mine: false,
        text: 'Approved test action completed.',
      });
      try {
        await refresh();
      } catch {
        toast('Action completed. Refresh to see changes.');
      }
      if(orderScope()===scope)requestRender();
    });
    return true;
  }
  return false;
}

function handleAgentSubmit(f:HTMLFormElement,d:FormData) {
  if (f.dataset.form === 'agent') {
    const scope=orderScope(),q=d.get('question');if(!scope||!onAgent())return true;
    run(async () => {if(typeof q!=='string'||!q.trim()||q.length>500||orderScope()!==scope||!onAgent())return;await refresh();if(orderScope()===scope&&onAgent())askAgent(q);});
    return true;
  }
  return false;
}

return {agentView,askAgent,handleAgentClick,handleAgentSubmit};
}
