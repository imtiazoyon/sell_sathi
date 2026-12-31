import type {ControllerState,ShopId} from './controller-state.js';
import type {Product,productPayload,orderPayload,OrderAction} from '../local/own-shop.js';
import type {Page,Channel} from './controller-router.js';
type Data=DOMStringMap;
type R=Record<string,unknown>;
type Task=()=>Promise<unknown>;
type Reset=()=>void;
type Request<P=R>={source:string;params:P;guard:()=>boolean};
type Port={
 controllerState:ControllerState;MarketState:{busy:boolean;data:{email?:unknown}};
 note:(text?:string)=>void;rpc:(method:string,args?:unknown,guard?:()=>boolean)=>Promise<unknown>;
 run:(job:Task)=>Promise<unknown>|void;loadShops:Task;refresh:Task;render:Reset;navigate:(page:unknown,options?:{nextChannel?:unknown})=>Promise<unknown>;logout:Reset;
 localScope:(owner?:boolean)=>string|null;idOf:(value:unknown)=>number|null;findLocalProduct:(id:unknown)=>Product|null;
 prepareLocalProduct:(form:HTMLFormElement,data:FormData)=>Request<ReturnType<typeof productPayload>>;
 prepareLocalOrder:(data:FormData)=>Request<ReturnType<typeof orderPayload>>;
 prepareLocalOrderAction:(d:Data)=>Request<{p_shop:ShopId;p_order:number;p_action:OrderAction}>|null;
 uploadPhoto:(id:number,file:File,guard:()=>boolean)=>Promise<unknown>;
 channelNames:Record<Channel,string>;resetAgent:Reset;askAgent:(q:string)=>Promise<unknown>;confirmAgent:Task;
 setHomeSalesDays:(s:string)=>boolean;selectOrderTab:(s:string)=>void;focusOrder:(s:string|number)=>void;setOrderScope:(s:string)=>void;
 resetAiUsage:Reset;aiUsageClick:(d:Data,connected:boolean)=>Promise<unknown>;
 bulkCatalogClick:(d:Data)=>Promise<unknown>;bulkCatalogSubmit:(f:HTMLFormElement,d:FormData)=>Promise<unknown>;resetBulkCatalog:Reset;
 handleRestockClick:(d:Data,render:Reset)=>boolean;handleRestockSearch:(f:HTMLFormElement,d:FormData,render:Reset)=>boolean;resetRestock:Reset;
 resetFinance:Reset;changeFinance:(input:HTMLElement)=>boolean;financeClick:(d:Data,guard:()=>boolean)=>Promise<unknown>;
 financeSubmit:(f:HTMLFormElement,d:FormData,submitter:HTMLElement|null,guard:()=>boolean)=>Promise<unknown>;
 availableStores:()=>unknown;activeStore:()=>{id:string};prepareMaintenanceRequest:(f:HTMLFormElement,d:FormData)=>Request;saveMaintenance:(r:Request)=>Promise<unknown>;orderScope:()=>string|null;
 makeStoreSetup:(d:FormData,stores:unknown)=>void;downloadStoreSetup:Reset;resetStoreSetup:Reset;saveAiInstructions:(f:HTMLFormElement,d:FormData,defaults:boolean)=>Promise<unknown>;
 handleMarketCouponClick:(e:MouseEvent,d:Data)=>boolean;handleMarketCouponSubmit:(f:HTMLFormElement,d:FormData)=>boolean;handleMarketAnalyticsClick:(d:Data,render:Reset)=>boolean;
 BrainAgent:{clear:Reset;discard:Reset;approve:(approve:MarketPort['approveAgent'])=>Promise<unknown>;testGemini:(scenario:string,consent:boolean,credential:MarketPort['agentCredential'])=>Promise<unknown>;ask:(q:FormDataEntryValue|null,credential:MarketPort['agentCredential'],consent?:boolean)=>Promise<unknown>};
 MarketProducts:MarketPort;
 stopChat:Reset;handleChatClick:(d:Data)=>boolean;handleChatInput:(e:Event)=>void;handleChatSubmit:(f:HTMLFormElement,d:FormData)=>unknown;
 handleMarketOrderClick:(e:MouseEvent,d:Data)=>unknown;
 MessengerInbox:{reset:Reset;load:(shop:ShopId,rpc:Port['rpc'])=>Promise<unknown>;open:(shop:ShopId,thread:number,rpc:Port['rpc'])=>Promise<unknown>;back:Reset};
 NotificationCenter:{refresh:(force:boolean)=>Promise<unknown>|void;reset:Reset;click:(d:Data)=>boolean|{page:Page;order?:string|number|null}};
};
type MarketPort={connected:()=>boolean;revokeStore:Task;switchStore:(id:string)=>Promise<unknown>;approveAgent:(proposal:unknown,guard?:()=>boolean)=>Promise<unknown>;click:(d:Data)=>Promise<unknown>;submit:(f:HTMLFormElement,d:FormData)=>Promise<unknown>;load:Task;agentCredential:()=>Promise<unknown>};
const $=(id:string)=>document.getElementById(id);
function required(id:string):HTMLElement{const node=$(id);if(!node)throw Error('Missing Controller element: '+id);return node}
const record=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
export function bindControllerActions(p:Port){
 const {localScope,idOf,findLocalProduct,prepareLocalProduct,prepareLocalOrder,prepareLocalOrderAction,note,rpc,uploadPhoto,channelNames,resetAgent,askAgent,confirmAgent,run,loadShops,refresh,render,navigate,logout,controllerState,setHomeSalesDays,selectOrderTab,focusOrder,setOrderScope,resetAiUsage,aiUsageClick,bulkCatalogClick,bulkCatalogSubmit,resetBulkCatalog,handleRestockClick,handleRestockSearch,resetRestock,resetFinance,changeFinance,financeClick,financeSubmit,availableStores,activeStore,prepareMaintenanceRequest,saveMaintenance,orderScope,makeStoreSetup,downloadStoreSetup,resetStoreSetup,saveAiInstructions,handleMarketCouponClick,handleMarketCouponSubmit,handleMarketAnalyticsClick,BrainAgent,MarketProducts,stopChat,handleChatClick,handleChatInput,handleChatSubmit,MarketState,handleMarketOrderClick,MessengerInbox,NotificationCenter}=p;
 const owner=()=>controllerState.dash?.role==='owner';
 const ready=()=>!!controllerState.session&&!controllerState.recoveryMode&&!!controllerState.shop&&String(controllerState.shop.id)===String(controllerState.dash?.shop_id)&&!controllerState.busy&&!MarketState.busy;
 const shopId=()=>{const id=controllerState.shop?.id;if(id===undefined)throw Error('দোকান নির্বাচন করুন।');return id};
 const content=required('content');
 const shopForm=required('shop-form');const shops=required('shops');
 if(!(shopForm instanceof HTMLFormElement)||!(shops instanceof HTMLSelectElement))throw Error('Invalid Controller form');

  shopForm.onsubmit = (ev) => {
    ev.preventDefault();
    if(!controllerState.session||controllerState.recoveryMode||controllerState.busy||MarketState.busy)return;
    const raw=new FormData(shopForm).get('name');const name=typeof raw==='string'?raw.trim():'';
    if(!name||name.length>160){note('সঠিক দোকানের নাম লিখুন।');return;}
    run(async () => {
      await rpc('ss_create_shop', { p_name: name });
      await loadShops();
    });
  };
  required('reload').onclick = () => ready()&&run(async () => {
      await refresh();
      await NotificationCenter.refresh(true);
    });
  required('notification-bell').onclick = () => {
    if (ready() && owner())
      run(() => navigate('notifications'));
  };
  shops.onchange = () => ready()&&run(async () => {
      const selected=controllerState.shops.find(s=>String(s.id)===shops.value);if(!selected)return;
      resetStoreSetup();
      resetFinance();
      resetRestock();
      resetBulkCatalog();
      resetAiUsage();
      MessengerInbox.reset();
      controllerState.shop = selected;
      try {
        sessionStorage.setItem('ss-last-shop', String(shopId()));
      } catch {}
      controllerState.editing = null;
      stopChat();
      if (controllerState.page === 'inbox') render();
      await refresh();
    });
  content.onclick = (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('button') : null;
    if (!b || b.disabled || !content.contains(b) || !ready()) return;
    const d = b.dataset;
    if (
      controllerState.page === 'websites' &&
      owner() &&
      d.storeDownload !== undefined
    ) {
      downloadStoreSetup();
      return;
    }
    if (
      controllerState.page === 'websites' &&
      owner() &&
      d.storeClear !== undefined
    ) {
      resetStoreSetup();
      render();
      return;
    }
    if (
      controllerState.page === 'websites' &&
      owner() &&
      d.storeRevoke !== undefined
    ) {
      if (
        !confirm(
          'এই Controller-এর Website session বন্ধ হবে; Website-এর ডেটা বা admin account মুছবে না। আবার সংযোগের জন্য লগইন করতে হবে।'
        )
      )
        return;
      run(async () => {
        stopChat();
        NotificationCenter.reset();
        resetAgent();
        resetFinance();
        resetRestock();
        resetBulkCatalog();
        resetAiUsage();
        await MarketProducts.revokeStore();
        render();
      });
      return;
    }
    if (controllerState.page === 'websites' && owner() && d.storeSelect) {
      const storeId=d.storeSelect;
      if (
        !confirm(
          'Website বদলালে চলতি Market সংযোগ ও খসড়া বন্ধ হবে। নতুন Website-এ আলাদা করে Connect করতে হবে।'
        )
      )
        return;
      run(async () => {
        stopChat();
        NotificationCenter.reset();
        resetAgent();
        await MarketProducts.switchStore(storeId);
        render();
      });
      return;
    }
    if (
      controllerState.page === 'ai-usage' &&
      Object.keys(d).some((k) => k.startsWith('aiUsage'))
    ) {
      run(async () => {
        await aiUsageClick(d, owner() && MarketProducts.connected());
        render();
      });
      return;
    }
    if (controllerState.page === 'finance' && Object.keys(d).some((k) => k.startsWith('finance'))) {
      run(async () => {
        try {
          await financeClick(
            d,
            () => owner() && MarketProducts.connected()
          );
        } finally {
          render();
        }
      });
      return;
    }
    if (
      controllerState.page === 'bulk-catalog' &&
      Object.keys(d).some((k) => k.startsWith('bulk'))
    ) {
      run(async () => {
        try {
          await bulkCatalogClick(d);
        } finally {
          render();
        }
      });
      return;
    }
    if (controllerState.page === 'notifications') {
      const action = NotificationCenter.click(d);
      if (action) {
        if (typeof action!=='boolean') {
          if (action.page==='orders' && action.order) {setOrderScope(String(shopId())+':'+activeStore().id+':'+String(MarketState.data.email||''));focusOrder(action.order);}
          run(() => navigate(action.page, { nextChannel: 'website' }));
        }
        return;
      }
    }
    if (
      controllerState.page === 'coupons' &&
      MarketProducts.connected() &&
      handleMarketCouponClick(ev, d)
    )
      return;
    if (
      controllerState.page === 'analytics' &&
      MarketProducts.connected() &&
      handleMarketAnalyticsClick(d, render)
    )
      return;
    if (
      controllerState.page === 'restock' &&
      owner() &&
      MarketProducts.connected() &&
      handleRestockClick(d, render)
    )
      return;
    if(controllerState.page==='home' && MarketProducts.connected() && d.homeSalesDays){if(setHomeSalesDays(d.homeSalesDays))render();return;}
    if (d.go) {
      run(() => navigate(d.go));
      return;
    }
    if (d.inboxChannel) {
      if (
        !Object.hasOwn(channelNames, d.inboxChannel) ||
        controllerState.channel === d.inboxChannel
      )
        return;
      run(() => navigate('inbox', { nextChannel: d.inboxChannel }));
      return;
    }
    if (
      controllerState.page === 'inbox' &&
      controllerState.channel === 'website' &&
      MarketProducts.connected()
    ) {
      if (d.chatExit !== undefined) {
        run(() => navigate('home'));
        return;
      }
      if (handleChatClick(d)) return;
    }
    if (controllerState.page === 'orders' && MarketProducts.connected() && d.orderTab) {selectOrderTab(d.orderTab);render();return;}
    if (controllerState.page === 'orders' && MarketProducts.connected() && d.order) {
      focusOrder(d.order);
      handleMarketOrderClick(ev, d);
      return;
    }
    if (d.brainClear !== undefined) {
      BrainAgent.clear();
      render();
      return;
    }
    if (d.brainDiscard !== undefined) {
      BrainAgent.discard();
      render();
      return;
    }
    if (d.brainApprove !== undefined) {
      run(async () => {
        await BrainAgent.approve(MarketProducts.approveAgent);
        render();
      });
      return;
    }
    if (d.marketOpen !== undefined) {
      run(() => navigate('products'));
      return;
    }
    if (Object.keys(d).some((k) => k.startsWith('market'))) {
      run(async () => {
        try {
          await MarketProducts.click(d);
        } finally {
          render();
          if (d.marketEdit || d.marketAdd !== undefined)
            $('market-editor')?.scrollIntoView({ block: 'start' });
        }
      });
      return;
    }
    if (d.inboxOpen !== undefined) {
      run(() => navigate('inbox', { nextChannel: 'meta' }));
      return;
    }
    if (d.inboxRefresh !== undefined) {
      run(async () => {
        MessengerInbox.reset();
        render();
        await MessengerInbox.load(shopId(), rpc);
        render();
      });
      return;
    }
    if (d.inboxThread !== undefined) {
      run(async () => {
        const raw=d.inboxThread;const thread=typeof raw==='string'&&/^\d{1,3}$/.test(raw)?Number(raw):-1;if(!Number.isSafeInteger(thread)||thread<0||thread>=100)return;
        await MessengerInbox.open(shopId(), thread, rpc);
        render();
      });
      return;
    }
    if (d.inboxBack !== undefined) {
      MessengerInbox.back();
      render();
      return;
    }
    if (d.logout !== undefined) {
      logout();
      return;
    }
    if (d.agentQuery) {
      const query=d.agentQuery;
      run(() => askAgent(query));
      return;
    }
    if (d.agentConfirm) {
      if (d.agentConfirm === 'yes') run(confirmAgent);
      else {
        controllerState.agentDraft = null;
        render();
      }
      return;
    }
    if (d.agentRun !== undefined) {
      run(async () => {
        controllerState.agentSnapshot = record(await rpc('ss_agent_run', {
          p_shop: shopId()
        }));
        render();
        note('অটোমেশন পরীক্ষা হয়েছে।');
      });
      return;
    }
    if (d.edit&&controllerState.page==='local-products') {
      if(!localScope(true))return;
      const p=findLocalProduct(d.edit);if(d.edit!=='0'&&!p)return;
      controllerState.editing=p?.id??null;render();return;
    }
    if(d.order&&controllerState.page==='local-orders'){
      const request=prepareLocalOrderAction(d);if(!request)return;
      run(async()=>{
        await rpc('ss_change_order',request.params,request.guard);
        if(localScope()!==request.source)return;
        await refresh();note('অর্ডার আপডেট হয়েছে। পেমেন্ট নথিভুক্ত করা শুধু হিসাবের জন্য।');
      });
    }
  };
  content.addEventListener('input',ev=>{if(controllerState.session&&!controllerState.recoveryMode&&controllerState.shop&&String(controllerState.shop.id)===String(controllerState.dash?.shop_id))handleChatInput(ev)});
  content.onchange = (ev) => {
    const input = ev.target;
    if(!(input instanceof HTMLElement)||!ready())return;
    if (controllerState.page === 'finance' && !controllerState.busy && changeFinance(input)) {
      render();
      return;
    }
    if (!(input instanceof HTMLInputElement) || !input.matches('[data-photo-upload]') || !input.files?.length || controllerState.busy)
      return;
    const source=localScope(true),p=findLocalProduct(input.dataset.photoUpload),file=input.files[0];
    if(!source||!p||controllerState.page!=='local-products')return;
    const guard=()=>localScope(true)===source&&controllerState.page==='local-products'&&!!findLocalProduct(p.id);
    run(async()=>{await uploadPhoto(p.id,file,guard);if(!guard())return;await refresh();note('পণ্যের ছবি সেভ হয়েছে।');});
  };
  content.onsubmit = (ev) => {
    ev.preventDefault();
    const f = ev.target;
    if(!(f instanceof HTMLFormElement)||!content.contains(f)||!ready())return;
    const d = new FormData(f);
    if (
      controllerState.page === 'websites' &&
      owner() &&
      f.dataset.form === 'store-setup'
    ) {
      run(async () => {
        makeStoreSetup(d, availableStores());
        render();
      });
      return;
    }
    if (controllerState.page === 'websites' && f.dataset.form === 'site-settings') {
      if (!owner() || !MarketProducts.connected()) return;
      let request;try{request=prepareMaintenanceRequest(f,d)}catch(e){note(e instanceof Error?e.message:'Website settings unavailable.');return;}
      if (!confirm('Website banner, announcement এবং checkout setting সেভ করবেন?')) return;
      run(async () => {
        await saveMaintenance(request);
        if(orderScope()!==request.source)return;
        await MarketProducts.load();
        render();
        note(MarketProducts.connected() ? 'Website settings সেভ হয়েছে।' : 'পরিবর্তন সেভ হয়েছে। নতুন তথ্য দেখতে আবার Connect করুন।');
      });
      return;
    }
    if (controllerState.page === 'finance' && f.dataset.form?.startsWith('finance-')) {
      run(async () => {
        try {
          await financeSubmit(
            f,
            d,
            ev.submitter,
            () => owner() && MarketProducts.connected()
          );
          note('হিসাব আপডেট হয়েছে।');
        } finally {
          render();
        }
      });
      return;
    }
    if (controllerState.page === 'bulk-catalog' && f.dataset.form?.startsWith('bulk-catalog-')) {
      run(async () => {
        try {
          await bulkCatalogSubmit(f, d);
        } finally {
          render();
          document.querySelector('.bulk-catalog-preview')?.scrollIntoView({ block: 'start' });
        }
      });
      return;
    }
    if (
      controllerState.page === 'restock' &&
      owner() &&
      MarketProducts.connected() &&
      handleRestockSearch(f, d, render)
    )
      return;
    if (controllerState.page === 'ai-instructions' && owner() && f.dataset.form === 'ai-instructions') {
      run(async () => {
        try {
          await saveAiInstructions(f, d, (ev.submitter instanceof HTMLButtonElement||ev.submitter instanceof HTMLInputElement)&&ev.submitter.value === 'defaults');
          note('AI Instructions সেভ হয়েছে।');
        } finally {
          render();
        }
      });
      return;
    }
    if (
      controllerState.page === 'coupons' &&
      MarketProducts.connected() &&
      handleMarketCouponSubmit(f, d)
    )
      return;
    if (
      controllerState.page === 'inbox' &&
      controllerState.channel === 'website' &&
      MarketProducts.connected() &&
      f.dataset.form === 'market-chat'
    ) {
      handleChatSubmit(f, d);
      return;
    }
    if (f.dataset.form === 'gemini-text-pilot') {
      run(async () => {
        await BrainAgent.testGemini(String(d.get('scenario')), d.get('consent') === 'yes', MarketProducts.agentCredential);
        render();
      });
      return;
    }
    if (f.dataset.form === 'brain-query') {
      run(async () => {
        await BrainAgent.ask(d.get('question'), MarketProducts.agentCredential, d.get('consent')==='yes');
        render();
      });
      return;
    }
    if (f.dataset.form?.startsWith('market-')) {
      run(async () => {
        try {
          await MarketProducts.submit(f, d);
        } finally {
          render();
        }
      });
      return;
    }
    if (f.dataset.form === 'agent') {
      const q = String(d.get('ask')).trim();
      if (q) run(() => askAgent(q));
      return;
    }
    if (f.dataset.form === 'agent-rules') {
      run(async () => {
        controllerState.agentSnapshot = record(await rpc('ss_agent_set_rules', {
          p_shop: shopId(),
          p_enabled: d.has('enabled'),
          p_threshold: Number(d.get('threshold'))
        }));
        render();
        note('অটোমেশন নিয়ম সেভ হয়েছে।');
      });
      return;
    }
    if (f.dataset.form==='product'&&controllerState.page==='local-products'){
      if(controllerState.busy)return;
      run(async()=>{
        const request=prepareLocalProduct(f,d);
        const result=await rpc('ss_save_product',request.params,request.guard),id=idOf(result);
        if(!id||request.params.p_product!==null&&id!==request.params.p_product)throw Error('পণ্য সেভের ফল যাচাই করা যায়নি।');
        if(localScope(true)!==request.source)return;
        const file=d.get('photo');controllerState.editing=null;
        let error='';
        if(file instanceof File&&file.size){try{await uploadPhoto(id,file,()=>localScope(true)===request.source&&controllerState.page==='local-products')}catch{error='পণ্য সেভ হয়েছে, কিন্তু ছবি আপলোড হয়নি। তালিকা থেকে আবার ছবি যোগ করুন।';}}
        if(localScope(true)!==request.source)return;
        await refresh();note(error||'পণ্য সেভ হয়েছে।');
      });return;
    }
    if (f.dataset.form==='order'&&controllerState.page==='local-orders'){
      run(async()=>{
        const request=prepareLocalOrder(d);
        const finger=JSON.stringify([request.source,request.params]);
        if(controllerState.requestFingerprint!==finger){controllerState.requestFingerprint=finger;controllerState.requestKey=crypto.randomUUID();}
        const key=controllerState.requestKey;
        const result=await rpc('ss_create_order',{...request.params,p_request_key:key},request.guard);
        if(!idOf(result))throw Error('অর্ডার সেভের ফল যাচাই করা যায়নি।');
        if(localScope()!==request.source)return;
        if(controllerState.requestKey===key){controllerState.requestKey=null;controllerState.requestFingerprint=null;}
        await refresh();note('অর্ডার যোগ হয়েছে।');
      });
    }
  };
}
