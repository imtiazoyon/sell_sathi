import {unmountWebsiteSettings} from '../../market-control/modules/settings.js';
import {mountCouponAdmin,unmountCouponAdmin} from '../../market-control/modules/coupons.js';
import {calls} from '../../market-control/modules/voice/calling.js';
import {mountHomeSales,unmountHomeSales} from './home-sales-chart.js';
// Controller loading, rendering and serialized busy-state action execution.
import { note, show } from './ui.js';
import { access, rpc } from './session.js';
import { clearPhotos, loadPhotos } from './photos.js';
import { localProducts, localOrders,mountOwnShop,unmountOwnShop } from './local-data-views.js';
import {
  home, mountBusinessHome, unmountHome, mountBusinessAnalytics, unmountAnalytics,
  restock,mountBusinessRestock,unmountRestock,
  aiUsage,
  finance, mountBusinessFinance, unmountFinanceView,
  analytics,
  coupons,
  products,
  orders,mountBusinessOrders,unmountMarketOrders,
  settings,mountBusinessSettings,
  websites,mountBusinessWebsites,
  aiInstructions
} from './business-views.js';
import { inbox, mountInboxViews, unmountInboxViews } from './inbox-views.js';
import { initAgent, agent, mountOwnerAgent, unmountOwnerAgent } from './owner-agent.js';
import { writeRoute, drainRoute } from './router.js';
import { controllerState } from './state.js';
import { mountAiInstructions,resetAiInstructions } from '../../ai-instructions.js';
import { loadAiUsage,mountAiUsage,unmountAiSettings } from '../../ai-usage.js';
import { bindBackupSettings,disposeBackupSettings } from '../../backup-settings.js';
import { bindStaffSettings,disposeStaffSettings } from '../../staff-management.js';
import { bulkCatalogView,mountBulkCatalog,unmountBulk } from '../../bulk-catalog.js';
import { loadFinance } from '../../controller-finance.js';
import { mountStoreContext } from '../../market-control/modules/store-connections.js';
import { MarketProducts } from '../../market-products.js?v=controller-phase4';
import { activateChat, stopChat } from '../../market-control/modules/chat.js';
import { state as MarketState } from '../../market-control/modules/state.js';
import { MessengerInbox } from '../../messenger-inbox.js?v=inbox1';
import { NotificationCenter } from '../../notification-center.js?v=controller-phase2';

import {createDashboard,titles} from './typed/controller-dashboard-runtime.js';
export {titles};
const engine=createDashboard({
 state:()=>controllerState,rpc:(...args)=>rpc(...args),access:()=>access(),
 note:text=>note(text),show:view=>show(view),writeRoute:replace=>writeRoute(replace),drainRoute:()=>drainRoute(),
 setMarketScope:(shop,role,getAccess)=>MarketProducts.setScope(shop,role,getAccess),selectMarket:()=>MarketProducts.select('market'),loadMarket:()=>MarketProducts.load(),connected:()=>MarketProducts.connected(),
 loadFinance:connected=>loadFinance(connected),loadAiUsage:connected=>loadAiUsage(connected),initAgent:()=>initAgent(),loadMeta:shop=>MessengerInbox.load(shop,rpc),
 listenCalls:()=>calls.listen(),setMarketPage:(page,tab)=>{MarketState.page=page;if(tab)MarketState.adminTab=tab;},stopChat:()=>stopChat(),activateChat:()=>activateChat(),
 setNotificationOwner:(owner,connected)=>NotificationCenter.setOwner(owner,connected),clearPhotos:()=>clearPhotos(),loadPhotos:()=>loadPhotos(),refreshNotifications:()=>NotificationCenter.refresh(),
 unmounts:[()=>unmountOwnShop(),()=>unmountWebsiteSettings(),()=>unmountHomeSales(),()=>unmountHome(),()=>unmountMarketOrders(),()=>unmountCouponAdmin(),()=>unmountAnalytics(),()=>unmountFinanceView(),()=>unmountRestock(),()=>unmountBulk(),()=>disposeStaffSettings(),()=>disposeBackupSettings(),()=>unmountAiSettings(),()=>resetAiInstructions(),()=>MarketProducts.unmount(),()=>unmountOwnerAgent(),()=>unmountInboxViews()],
 mountStoreContext:(node,connected)=>mountStoreContext(node,connected),
 views:{home:()=>home(),agent:()=>agent(),products:()=>products(),orders:()=>orders(),analytics:()=>analytics(),notifications:()=>NotificationCenter.view(),coupons:()=>coupons(),finance:()=>finance(),'ai-usage':()=>aiUsage(),restock:()=>restock(),'bulk-catalog':()=>bulkCatalogView(),settings:()=>settings(),websites:()=>websites(),'ai-instructions':()=>aiInstructions(),inbox:()=>inbox(),'local-products':()=>localProducts(),'local-orders':()=>localOrders()},
 mounts:{
  home:node=>{mountBusinessHome(node);mountHomeSales(MarketState.data);},analytics:node=>mountBusinessAnalytics(node),
  'local-products':node=>mountOwnShop(node),'local-orders':node=>mountOwnShop(node),websites:node=>mountBusinessWebsites(node),coupons:node=>mountCouponAdmin(node),orders:node=>mountBusinessOrders(node),products:node=>MarketProducts.mount(node),
  'bulk-catalog':node=>mountBulkCatalog(node),restock:node=>mountBusinessRestock(node),'ai-usage':node=>mountAiUsage(node),'ai-instructions':node=>mountAiInstructions(node),finance:node=>mountBusinessFinance(node),
  inbox:()=>mountInboxViews(),agent:()=>mountOwnerAgent(),
  settings:node=>{mountInboxViews();mountBusinessSettings(node);bindStaffSettings();bindBackupSettings(()=>controllerState.dash?.role==='owner'&&MarketProducts.connected());}
 }
});
export const {run,loadShops,refresh,render,disposeDashboardViews}=engine;
