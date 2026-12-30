import type {StandaloneState} from './standalone-state.js';
import type {paintStandaloneCatalog} from '../ui/standalone-catalog.js';
import type {paintMarketOrders} from '../ui/market-orders.js';
type Port={state:StandaloneState;money:(v:unknown)=>string;pretty:(v:unknown)=>string;requestRender:()=>void;itemNet:(v:unknown)=>number;analyticsView:()=>string;handleAnalyticsClick:(d:DOMStringMap,r:()=>void)=>boolean;couponAdminView:()=>string;agentView:()=>string;maintenanceView:()=>string;paintStandaloneCatalog:typeof paintStandaloneCatalog;paintMarketOrders:typeof paintMarketOrders;orderScope:()=>string|null};
export function createStandaloneAdmin(p:Port){
const {state,money,pretty,requestRender,itemNet,analyticsView,handleAnalyticsClick,couponAdminView,agentView,maintenanceView,paintStandaloneCatalog,paintMarketOrders,orderScope}=p;
function mountStandaloneCatalog(host:HTMLElement|null){const node=host?.querySelector<HTMLElement>('[data-standalone-catalog-react]');if(node&&state.role==='admin')paintStandaloneCatalog(node,state.data.products,state.adminQ,state.adminLimit);}
function mountStandaloneOrders(host:HTMLElement|null){const node=host?.querySelector<HTMLElement>('[data-standalone-orders-react]');if(node&&orderScope())paintMarketOrders(node,state.data.orders,false);}
function metrics() {
  const active = state.data.products.filter((p) => p.active);
  return [
    ['Active products', active.length],
    ['Stock units', active.reduce((a, p) => a + Number(p.stock), 0)],
    ['Pending orders', state.data.orders.filter((o) => o.status === 'pending').length],
    [
      'Mock paid sales',
      money(
        state.data.orders
          .filter((o) => o.paid && o.status === 'confirmed')
          .reduce((a, o) => a + itemNet(o), 0),
      ),
    ],
  ];
}

function adminView() {
  if (state.role !== 'admin')
    return (
      '<div class="portal panel"><h1>Admin login required</h1><p class="muted">Buyer access cannot edit products or orders.</p><button class="primary" data-nav="login">Login</button>' +
      (state.saved.admin ? '<button data-switch="admin">Use saved admin code</button>' : '') +
      '</div>'
    );
  return (
    '<section class="adminhead"><div><h1>SalesSathi · E-commerce Control</h1><p>একই Market ডেটা · পরীক্ষামূলক অর্ডার/পেমেন্ট</p></div><div class="row"><a class="control-link" href="https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/" target="_blank" rel="noopener noreferrer">Market storefront ↗</a><button data-nav="chat">Inbox</button><button data-control-refresh>Refresh</button><button data-logout>Disconnect Market</button></div></section><div class="metrics">' +
    metrics()
      .map(
        ([k, v]) => '<div class="metric"><small>' + k + '</small><strong>' + v + '</strong></div>',
      )
      .join('') +
    '</div><nav class="tabs">' +
    ['products', 'orders', 'analytics', 'coupons', 'agent', 'maintenance']
      .map(
        (t) =>
          '<button class="' +
          (state.adminTab === t ? 'selected' : '') +
          '" data-admin="' +
          t +
          '">' +
          (t==='agent'?'Quick actions':pretty(t)) +
          '</button>',
      )
      .join('') +
    '</nav>' +
    (state.adminTab === 'products'
      ? '<div data-standalone-catalog-react></div>'
      : state.adminTab === 'orders'
        ? '<div data-standalone-orders-react></div>'
        : state.adminTab === 'analytics' ? analyticsView() : state.adminTab === 'coupons' ? couponAdminView() : state.adminTab === 'agent'
          ? agentView()
          : maintenanceView())
  );
}

function handleAdminClick(_e:Event, d:DOMStringMap) {
  if(state.role==='admin'&&handleAnalyticsClick(d,requestRender))return true;
  if (d.admin) {
    if(!['products','orders','analytics','coupons','agent','maintenance'].includes(d.admin))return true;
    state.adminTab = d.admin;
    requestRender();
    return true;
  }
  if (d.adminmore !== undefined) {
    state.adminLimit += 20;
    requestRender();
    return true;
  }
  return false;
}

function handleAdminSubmit(f:HTMLFormElement, d:FormData) {
  if (f.dataset.form === 'adminsearch') {
    state.adminQ = String(d.get('q')).trim();
    state.adminLimit = 20;
    requestRender();
    return true;
  }
  return false;
}

return {metrics,adminView,handleAdminClick,handleAdminSubmit,mountStandaloneCatalog,mountStandaloneOrders};
}
