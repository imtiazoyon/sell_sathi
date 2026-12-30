// Owner AI view and legacy draft handling; never promotes Market staff permissions.
import { nf, money } from './ui.js';
import { rpc } from './session.js';
import { refresh, render } from './dashboard.js';
import { controllerState } from './state.js';
import { activeStore } from '../../market-control/modules/config.js';
import { BrainAgent } from '../../brain-agent.js?v=controller-phase1';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';

export function resetAgent() {
  BrainAgent.reset();
  BrainAgent.unmount();
  controllerState.agentMessages = [];
  controllerState.agentShop = null;
  controllerState.agentSnapshot = null;
  controllerState.agentDraft = null;
}

export function initAgent() {
  if (controllerState.agentShop !== controllerState.shop.id) {
    resetAgent();
    controllerState.agentShop = controllerState.shop.id;
  }
}

export async function refreshAgent() {
  initAgent();
  controllerState.agentSnapshot = await rpc('ss_agent_snapshot', {
    p_shop: controllerState.shop.id
  });
  if (controllerState.page === 'agent') render();
}

export function agent() {
  initAgent();
  if (controllerState.dash.role === 'owner' && activeStore().ownerAI && MarketProducts.connected()) BrainAgent.configure(controllerState.shop.id);
  else BrainAgent.reset();
  return (
    '<div class="stack">' +
    (controllerState.dash.role === 'owner'
      ? activeStore().ownerAI
        ? '<div data-brain-react></div>'
        : '<section class="panel"><h2>Owner Agent</h2><p>এই Website-এর AI এখনও সংযুক্ত নয়। অন্য Website-এর AI দিয়ে পরিবর্তন করা যাবে না।</p></section>'
      : '<section class="panel"><h2>Owner Agent</h2><p>এই Agent শুধু দোকানের মালিক ব্যবহার করতে পারবেন।</p></section>') +
    '</div>'
  );
}

export function mountOwnerAgent() {
  const host=document.querySelector('[data-brain-react]');
  if(host) BrainAgent.mount(host,MarketProducts.connected());
}
export const unmountOwnerAgent=BrainAgent.unmount;

export async function askAgent(q) {
  initAgent();
  controllerState.agentDraft = null;
  const current = controllerState.shop.id;
  await refresh();
  await refreshAgent();
  if (current !== controllerState.shop.id) return;
  const intent = SalesAgent.interpret(q, controllerState.dash.products);
  controllerState.agentMessages.push(
    { mine: true, text: q },
    {
      mine: false,
      text: SalesAgent.reply(intent, controllerState.agentSnapshot, money, (n) => nf.format(n))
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

export async function confirmAgent() {
  const d = controllerState.agentDraft;
  if (!d || d.shopId !== controllerState.shop.id) return;
  const current = await rpc('ss_dashboard', { p_shop: d.shopId }),
    p = current.products.find((p) => p.id === d.productId);
  if (!p || !p.active || p.price_paisa !== d.price || p.stock < d.qty) {
    controllerState.agentDraft = null;
    controllerState.dash = current;
    render();
    throw new Error('দাম বা স্টক বদলেছে। নতুন করে খসড়া তৈরি করুন।');
  }
  await rpc('ss_create_order', {
    p_shop: d.shopId,
    p_customer: d.customer,
    p_items: [{ product_id: d.productId, quantity: d.qty }],
    p_request_key: d.key
  });
  controllerState.agentDraft = null;
  controllerState.agentMessages.push({
    mine: false,
    text: 'অপেক্ষমাণ অর্ডার তৈরি হয়েছে। অর্ডার ট্যাবে দেখে নিশ্চিত করো।'
  });
  await refresh();
  await refreshAgent();
}
