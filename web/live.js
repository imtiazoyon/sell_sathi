import {aiUsageView,loadAiUsage,resetAiUsage,aiUsageClick} from './ai-usage.js';
import {backupSettings,bindBackupSettings} from './backup-settings.js';
import {staffSettings,bindStaffSettings} from './staff-management.js';
import {bulkCatalogView,bulkCatalogInput,bulkCatalogClick,bulkCatalogSubmit,resetBulkCatalog} from './bulk-catalog.js';
import {restockView,handleRestockClick,handleRestockSearch,resetRestock} from './restock-analysis.js';
import {financeView,loadFinance,resetFinance,changeFinance,financeClick,financeSubmit} from './controller-finance.js';
import {storeContextView,storeSettingsView} from './market-control/modules/store-connections.js';
import {activeStore,availableStores} from './market-control/modules/config.js';
import {makeStoreSetup,downloadStoreSetup,resetStoreSetup} from './market-control/modules/store-onboarding.js';
import {aiInstructionsView,saveAiInstructions} from './ai-instructions.js';
import {couponAdminView as marketCouponView,handleCouponClick as handleMarketCouponClick,handleCouponSubmit as handleMarketCouponSubmit} from './market-control/modules/coupons.js';
import {analyticsView as marketAnalyticsView,handleAnalyticsClick as handleMarketAnalyticsClick,resetAnalytics} from './market-control/modules/analytics.js';
import {BrainAgent} from "./brain-agent.js?v=controller-phase1";
import {MarketProducts} from "./market-products.js?v=controller-phase4";
import {chatView,activateChat,stopChat,handleChatClick,handleChatInput,handleChatSubmit} from "./market-control/modules/chat.js";
import {state as MarketState} from "./market-control/modules/state.js";
import {registerRenderer as registerMarketRenderer} from "./market-control/modules/ui.js";
import {orderList as marketOrderList,handleOrdersClick as handleMarketOrderClick} from "./market-control/modules/orders.js";
import {MessengerInbox} from "./messenger-inbox.js?v=inbox1";
import {NotificationCenter} from './notification-center.js?v=controller-phase2';
const BASE="https://gkugkjjgjamxqbfmbfzn.supabase.co",KEY="sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu";

const $=id=>document.getElementById(id), storeKey='ss-cloud-session-v1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2}),money=p=>'৳'+nf.format(Number(p)/100);
let recoveryMode=false;try{recoveryMode=sessionStorage.getItem('ss-recovery')==='1'}catch{};
let session=null,shops=[],shop=null,dash=null,page='home',channel='website',editing=null,busy=false,requestKey=null,requestFingerprint=null;
try{session=JSON.parse(sessionStorage.getItem(storeKey))}catch{}
function setSession(s){if(!s?.access_token){resetStoreSetup();NotificationCenter.reset();resetFinance();resetRestock();resetBulkCatalog();resetAiUsage();stopChat();MarketProducts.resetAuth();clearPhotos();resetAgent();MessengerInbox.reset();try{for(const k of ['ss-market-control-v1-account','ss-market-control-bind-v1','ss-market-control-v1','ss-market-control-v1-cart'])sessionStorage.removeItem(k)}catch{}}session=s?.access_token?{access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at??Math.floor(Date.now()/1000)+(s.expires_in??3600)}:null;try{if(session)sessionStorage.setItem(storeKey,JSON.stringify(session));else sessionStorage.removeItem(storeKey)}catch{}}
function note(text=''){const n=$('status');n.hidden=!text;n.textContent=text}
function show(view){for(const id of ['auth','recovergate','resetgate','shopgate','layout'])$(id).hidden=id!==view}
async function http(path,body,token,method='POST'){let headers={'apikey':KEY,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch(BASE+path,{method,headers,body:JSON.stringify(body??{}),cache:'no-store'});let data=await r.json().catch(()=>null);if(!r.ok){const error=new Error(data?.msg??data?.message??data?.error_description??'Request failed');error.status=r.status;error.code=data?.code??data?.error_code;throw error}return data}
let refreshing=null;
function storedSession(){try{return JSON.parse(sessionStorage.getItem(storeKey)||'null')}catch{return null}}
function syncSession(){
 const saved=storedSession();
 if(saved?.access_token){if(saved.access_token!==session?.access_token||saved.refresh_token!==session?.refresh_token||saved.expires_at!==session?.expires_at)session=saved;return true}
 if(session){setSession(null);page='home';show('auth')}
 return false;
}
const invalidRefresh=e=>['refresh_token_not_found','refresh_token_already_used','invalid_grant','session_not_found','invalid_refresh_token','bad_jwt'].includes(e?.code)||e?.status===401||(e?.status===400&&/refresh token|invalid grant|session not found/i.test(e.message||''));
async function access(force=false){
 if(!syncSession())throw new Error('লগইন করুন।');
 if(!force&&session.expires_at>Math.floor(Date.now()/1000)+45)return session.access_token;
 if(!session.refresh_token){clearAuth();throw new Error('সেশন শেষ হয়েছে। আবার লগইন করুন।')}
 if(!refreshing){
  const old=session;
  refreshing=http('/auth/v1/token?grant_type=refresh_token',{refresh_token:old.refresh_token}).then(next=>{
   const latest=storedSession();
   // A different same-tab view may have refreshed or explicitly logged out meanwhile.
   if(!latest?.access_token){setSession(null);throw new Error('সেশন শেষ হয়েছে।')}
   if(latest.refresh_token!==old.refresh_token){session=latest;return session.access_token}
   setSession(next);return session.access_token;
  }).catch(err=>{
   const latest=storedSession();
   if(latest?.refresh_token&&latest.refresh_token!==old.refresh_token){session=latest;return session.access_token}
   // Network errors/timeouts are not logout. Invalidate only a rejected real session.
   if(invalidRefresh(err)){clearAuth();throw new Error('সেশন শেষ হয়েছে। আবার লগইন করুন।')}
   throw err;
  }).finally(()=>refreshing=null);
 }
 return refreshing;
}
async function rpc(name,args={}){
 const token=await access();
 try{return await http('/rest/v1/rpc/'+name,args,token)}
 catch(err){
  if(err.status!==401||err.code==='42501')throw err;
  const refreshed=await access(true);
  return http('/rest/v1/rpc/'+name,args,refreshed);
 }
}
async function run(job){if(busy)return;busy=true;document.body.setAttribute('aria-busy','true');note();try{await job()}catch(err){note(err.message||'কাজটি হয়নি। আবার চেষ্টা করুন।')}finally{busy=false;document.body.removeAttribute('aria-busy');drainRoute()}}
async function loadShops(){shops=await rpc('ss_shops');if(!shops.length){shop=null;dash=null;show('shopgate');return}let lastShop=null;try{lastShop=sessionStorage.getItem('ss-last-shop')}catch{};shop=shops.find(s=>s.id===shop?.id)||shops.find(s=>String(s.id)===lastShop)||shops[0];$('shops').innerHTML=shops.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');$('shops').value=String(shop.id);try{sessionStorage.setItem('ss-last-shop',String(shop.id))}catch{};await refresh();show('layout');writeRoute(true)}
async function refresh(){dash=await rpc('ss_dashboard',{p_shop:shop.id});MarketProducts.setScope(shop.id,dash.role,access);if(page==='products')await MarketProducts.select('market');else await MarketProducts.load();if(page==='finance')await loadFinance(dash.role==='owner'&&MarketProducts.connected());if(page==='ai-usage')await loadAiUsage(dash.role==='owner'&&MarketProducts.connected());if(page==='agent')initAgent();if(page==='inbox'&&channel==='meta')await MessengerInbox.load(shop.id,rpc);$('shoplabel').textContent=shop.name+' · '+(dash.role==='owner'?'মালিক':'কর্মী');render()}
function formField(name,label,type='text',extra=''){return '<label>'+label+'<input name="'+name+'" type="'+type+'" required '+extra+'></label>'}
const PHOTO_BUCKET='salessathi-product-photos';
let photoUrls=[],photoRender=0;
function clearPhotos(){photoRender++;for(const u of photoUrls)URL.revokeObjectURL(u);photoUrls=[]}
function photoPath(shopId,productId){return String(shopId)+'/'+String(productId)+'.jpg'}
function photoEndpoint(path,read=false){if(!/^\d+\/\d+\.jpg$/.test(path))throw new Error('ছবির ঠিকানা সঠিক নয়।');return BASE+'/storage/v1/object/'+(read?'authenticated/':'')+PHOTO_BUCKET+'/'+path}
async function jpegPhoto(file){
 if(!file||!file.size||file.size>50*1024*1024)throw new Error('সঠিক ছবি বাছুন (সর্বোচ্চ ৫০ MB)।');
 const src=URL.createObjectURL(file);try{
 const image=new Image();image.src=src;await image.decode();
 if(!image.naturalWidth||!image.naturalHeight)throw new Error('ছবি খোলা যায়নি।');
 const ratio=Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.naturalWidth*ratio));c.height=Math.max(1,Math.round(image.naturalHeight*ratio));
 const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
 for(const quality of [0.82,0.68,0.5,0.32]){
 const b=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',quality));if(b&&b.type==='image/jpeg'&&b.size<=1048576)return b;}
 throw new Error('ছবিটি ১ MB-এর মধ্যে করা যায়নি। ছোট ছবি বাছুন।');
 }finally{URL.revokeObjectURL(src)}
}
async function uploadPhoto(productId,file){const body=await jpegPhoto(file);const r=await fetch(photoEndpoint(photoPath(shop.id,productId)),{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+await access(),'Content-Type':'image/jpeg','x-upsert':'true','cache-control':'0'},body});if(!r.ok)throw new Error('ছবি আপলোড হয়নি। আবার চেষ্টা করুন।')}
async function loadPhotos(){const generation=photoRender;const views=[...$('content').querySelectorAll('[data-photo]')];for(const el of views){if(generation!==photoRender||!session)return;try{const r=await fetch(photoEndpoint(el.dataset.photo,true),{headers:{apikey:KEY,Authorization:'Bearer '+await access()},cache:'no-store'});if(!r.ok)continue;const blob=await r.blob();if(generation!==photoRender||!el.isConnected)return;const url=URL.createObjectURL(blob);photoUrls.push(url);const img=document.createElement('img');img.alt='পণ্যের ছবি';img.src=url;img.className='product-photo';el.replaceChildren(img)}catch{} }}
function photoBadge(p){return '<span class="emoji"'+(p.photo_path?' data-photo="'+esc(p.photo_path)+'"':'')+'>📦</span>'}
function productRows(){return dash.products.map(p=>'<div class="row"><div class="product">'+photoBadge(p)+'<div><strong>'+esc(p.name)+'</strong><p>'+money(p.price_paisa)+' · স্টক '+nf.format(p.stock)+'</p></div></div>'+(dash.role==='owner'?'<div class="actions"><button data-edit="'+esc(p.id)+'">সম্পাদনা</button><label class="photo-pick">'+(p.photo_path?'ছবি পরিবর্তন':'ছবি যোগ করুন')+'<input type="file" accept="image/*" data-photo-upload="'+esc(p.id)+'" aria-label="পণ্যের ছবি বাছুন"></label></div>':'')+'</div>').join('')||'<p class="muted">এখনও কোনো পণ্য নেই।</p>'}

function marketLink(view='products'){if(dash?.role!=='owner'||!shop?.id)return '';const href='./market-control/?shop='+encodeURIComponent(String(shop.id))+'&view='+encodeURIComponent(view)+'&return=settings';return '<section class="panel market-link"><div class="row"><div><h2>E-commerce Market</h2><p class="muted">একই Marketplace-এর পণ্য, স্টক, অর্ডার ও Inbox; ডেটা আলাদা কপি নয়।</p></div><a class="market-open" href="'+esc(href)+'">'+(view==='agent'?'Market Agent খুলুন':'Market Control খুলুন')+' →</a></div></section>';}
function home(){
 const m=MarketProducts.metrics();
 if(!m)return '<section class="panel"><h2>E-commerce Market Dashboard</h2><p class="muted">সংযুক্ত Market-এর তথ্য এখানে দেখাবে। সংযোগ না থাকলে নিজের পুরোনো দোকানের হিসাব ব্যবহার করা হবে না।</p>'+(dash.role==='owner'?'<button class="primary" data-market-open>Connect Market</button>':'<p>Market-এর হিসাব দেখতে মালিকের অনুমতি প্রয়োজন।</p>')+'</section>';
 return '<section class="hero"><small>সংযুক্ত E-commerce Market</small><h2>মোট নথিভুক্ত বিক্রি</h2><p class="amount" data-market-home="sales">'+money(m.previewSales*100)+'</p><small>Preview payment · বাস্তবে টাকা কাটা হয়নি</small></section><div class="grid">'+[['products','মোট পণ্য',m.products],['pending','অপেক্ষায় অর্ডার',m.pending],['stock','মোট স্টক ইউনিট',m.stock],['low-stock','কম স্টক (৫ বা কম)',m.lowStock],['orders','মোট অর্ডার',m.totalOrders],['visible','দৃশ্যমান পণ্য',m.active]].map(([key,label,n])=>'<div class="card"><p class="muted">'+label+'</p><p class="stat" data-market-home="'+key+'">'+nf.format(n)+'</p></div>').join('')+'</div><section class="panel"><button class="primary" data-go="analytics">বিস্তারিত বিক্রির রিপোর্ট</button></section>';
}
function restock(){return dash.role==='owner'&&MarketProducts.connected()?restockView(MarketState.data,String(shop.id)+':'+MarketState.data.email):'<section class="panel"><h2>Restock বিশ্লেষণ</h2><p>সংযুক্ত Market পরিচালনার জন্য মালিকের যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।</p>'+(dash.role==='owner'?'<button data-market-open>Connect Market</button>':'')+'</section>'}
function aiUsage(){return dash.role==='owner'?aiUsageView(MarketProducts.connected()):'<section class="panel">এই হিসাব শুধু মালিকের জন্য।</section>'}
function finance(){return dash.role==='owner'?financeView(MarketProducts.connected()):'<section class="panel">এই হিসাব শুধু মালিকের জন্য।</section>'}
function analytics(){return MarketProducts.connected()?marketAnalyticsView(MarketState.data):'<section class="panel"><h2>Market analytics</h2><p>সংযোগ প্রয়োজন।</p>'+(dash.role==='owner'?'<button data-market-open>Connect Market</button>':'')+'</section>'}
function coupons(){return MarketProducts.connected()?marketCouponView():'<section class="panel"><h2>Market coupons</h2><p>ওয়েবসাইট সংযুক্ত করতে হবে।</p>'+(dash.role==='owner'?'<button data-market-open>Connect Market</button>':'')+'</section>'}
function products(){return '<div class="stack"><button data-go="settings">← সেটিংস</button>'+(dash.role==='owner'?MarketProducts.view():'<section class="panel">Market পণ্য পরিচালনা শুধু মালিকের জন্য।</section>')+'</div>'}
function localProducts(){let p=dash.products.find(p=>p.id===editing);return '<div class="stack"><button data-go="settings">← সেটিংস</button>'+(dash.role==='owner'?'<section class="panel"><h2>'+(p?'পণ্য সম্পাদনা':'পণ্য যোগ করুন')+'</h2><form data-form="product" class="form">'+formField('name','নাম','text','maxlength="160" value="'+esc(p?.name??'')+'"')+formField('price','দাম (৳)','number','min="0" max="1000000" step="0.01" value="'+esc(p?p.price_paisa/100:'')+'"')+formField('stock','স্টক','number','min="0" max="1000000" step="1" value="'+esc(p?.stock??'')+'"')+(p?'':'<label>পণ্যের ছবি (ঐচ্ছিক)<input name="photo" type="file" accept="image/*"><small>ছবি স্বয়ংক্রিয়ভাবে ছোট হবে।</small></label>')+'<button type="submit" class="primary">সেভ করুন</button>'+(p?'<button type="button" data-edit="0">বাতিল</button>':'')+'</form></section>':'')+'<section class="panel"><h2>পণ্যের তালিকা</h2>'+productRows()+'</section></div>'}
const statusText={pending:'অপেক্ষায়',confirmed:'নিশ্চিত',cancelled:'বাতিল'};
function orderButton(o,a,t){return '<button data-order="'+esc(o.id)+'" data-action="'+a+'"'+(a==='cancel'?' class="danger"':'')+'>'+t+'</button>'}
function localOrders(){const p=dash.products.filter(p=>p.active);
return '<div class="stack"><section class="panel"><h2>নতুন অর্ডার</h2>'+(p.length?'<form class="form" data-form="order">'+formField('name','ক্রেতার নাম','text','maxlength="160"')+'<label>পণ্য<select name="product">'+p.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' ('+nf.format(p.stock)+')</option>').join('')+'</select></label>'+formField('qty','পরিমাণ','number','min="1" max="1000" step="1" value="1"')+'<button type="submit" class="primary">অর্ডার যোগ করুন</button></form>':'<p>আগে পণ্য যোগ করুন।</p>')+'</section><section class="panel"><h2>অর্ডারের তালিকা</h2>'+dash.orders.map(o=>'<div class="row"><div><strong>#'+nf.format(o.id)+' · '+esc(o.customer_name)+'</strong><p>'+o.items.map(i=>esc(i.product_name)+' × '+nf.format(i.qty)).join(', ')+'</p><small>'+esc(statusText[o.status])+' · '+money(o.items.reduce((s,i)=>s+i.qty*i.unit_price_paisa,0))+(o.paid?' · পেমেন্ট পাওয়া':'')+'</small></div><div class="actions">'+(o.status==='pending'?orderButton(o,'confirm','কনফার্ম'):o.status==='confirmed'&&!o.paid?orderButton(o,'record_payment','পেমেন্ট পাওয়া গেছে'):'')+(o.status!=='cancelled'?orderButton(o,'cancel','বাতিল'):'')+'</div></div>').join('')+'</section></div>'}
let agentMessages=[],agentShop=null,agentSnapshot=null,agentDraft=null;
function resetAgent(){BrainAgent.reset();agentMessages=[];agentShop=null;agentSnapshot=null;agentDraft=null}
function initAgent(){if(agentShop!==shop.id){resetAgent();agentShop=shop.id}}
async function refreshAgent(){initAgent();agentSnapshot=await rpc('ss_agent_snapshot',{p_shop:shop.id});if(page==='agent')render()}
function agent(){initAgent();BrainAgent.configure(shop.id);return '<div class="stack">'+(dash.role==='owner'?(activeStore().ownerAI?BrainAgent.view(MarketProducts.connected()):'<section class="panel"><h2>Owner Agent</h2><p>এই Website-এর AI এখনও সংযুক্ত নয়। অন্য Website-এর AI দিয়ে পরিবর্তন করা যাবে না।</p></section>'):'<section class="panel"><h2>Owner Agent</h2><p>এই Agent শুধু দোকানের মালিক ব্যবহার করতে পারবেন।</p></section>')+'</div>'}
async function askAgent(q){initAgent();agentDraft=null;const current=shop.id;await refresh();await refreshAgent();if(current!==shop.id)return;const intent=SalesAgent.interpret(q,dash.products);agentMessages.push({mine:true,text:q},{mine:false,text:SalesAgent.reply(intent,agentSnapshot,money,n=>nf.format(n))});agentMessages=agentMessages.slice(-24);if(intent.kind==='draft')agentDraft={shopId:current,customer:intent.customer,productId:intent.product.id,price:intent.product.price_paisa,qty:intent.qty,key:crypto.randomUUID()};render()}
async function confirmAgent(){const d=agentDraft;if(!d||d.shopId!==shop.id)return;const current=await rpc('ss_dashboard',{p_shop:d.shopId}),p=current.products.find(p=>p.id===d.productId);if(!p||!p.active||p.price_paisa!==d.price||p.stock<d.qty){agentDraft=null;dash=current;render();throw new Error('দাম বা স্টক বদলেছে। নতুন করে খসড়া তৈরি করুন।')}await rpc('ss_create_order',{p_shop:d.shopId,p_customer:d.customer,p_items:[{product_id:d.productId,quantity:d.qty}],p_request_key:d.key});agentDraft=null;agentMessages.push({mine:false,text:'অপেক্ষমাণ অর্ডার তৈরি হয়েছে। অর্ডার ট্যাবে দেখে নিশ্চিত করো।'});await refresh();await refreshAgent()}
function orders(){
 if(!MarketProducts.connected())return '<section class="panel"><h2>Market অর্ডার</h2><p>Website connect করলে এখানেই connected অর্ডার দেখাবে।</p>'+(dash.role==='owner'?'<button class="primary" data-market-open>Connect Market</button>':'')+'</section>';
 return '<section class="panel"><h2>Market অর্ডার</h2><p class="muted">E-commerce-এর একই অর্ডার; Preview payment ও delivery।</p>'+marketOrderList(true)+'</section>';
}
const channelNames={website:'Website',whatsapp:'WhatsApp',meta:'Facebook / Meta',instagram:'Instagram'};
function channels(){return '<section class="panel"><h2>চ্যানেল সেটআপ</h2><div class="row"><div><strong>Website</strong><p class="muted">Market account</p></div>'+(dash.role==='owner'?'<button data-market-open>'+(MarketProducts.connected()?'সংযোগ ও পণ্য':'Connect Market')+'</button>':'<small>Owner only</small>')+'</div>'+['whatsapp','meta','instagram'].map(c=>'<details class="channel-details"><summary>'+channelNames[c]+' · '+(c==='meta'?'Messenger pilot':'সংযুক্ত নয়')+'</summary><p class="muted">'+(c==='meta'?'Messenger webhook প্রস্তুত; Meta approval ও বাস্তব message test বাকি।':'Official Meta '+channelNames[c]+' Business API সংযোগ পরে চালু করতে হবে। কোনো token এই পেজে সংরক্ষণ করা হয় না।')+'</p>'+(c==='whatsapp'?'<p class="muted">প্রথমে Meta WhatsApp Business account ও business phone প্রস্তুত করতে হবে। <a class="link" href="https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/" target="_blank" rel="noopener noreferrer">অফিসিয়াল setup guide</a></p>':'')+'</details>').join('')+'</section>'}
function inbox(){
 const tabs='<div class="inbox-tabs" role="tablist" aria-label="Inbox channels">'+Object.entries(channelNames).map(([id,label])=>'<button role="tab" aria-selected="'+(channel===id)+'" class="'+(channel===id?'primary':'')+'" data-inbox-channel="'+id+'">'+label+'</button>').join('')+'</div>';
 if(channel==='website')return tabs+(MarketProducts.connected()?'<section class="native-market-inbox">'+chatView()+'</section>':'<section class="panel"><h2>Website Inbox</h2><p>Market admin account Connect করলে একই customer chat এখানে আসবে।</p>'+(dash.role==='owner'?'<button class="primary" data-market-open>Connect Market</button>':'')+'</section>');
 if(channel==='meta')return tabs+MessengerInbox.render(shop.id,esc);
 return tabs+'<section class="panel"><h2>'+channelNames[channel]+' Inbox</h2><p class="muted">এখনও সংযুক্ত নয়। চ্যানেল সেটআপ Settings-এ আছে।</p><button data-go="settings">চ্যানেল সেটআপ</button></section>';
}
function settings(){return '<div class="stack"><section class="panel"><h2>অ্যাকাউন্ট ও দোকান</h2><p>'+esc(shop.name)+' · '+(dash.role==='owner'?'মালিক':'কর্মী')+'</p></section>'+(dash.role==='owner'?storeSettingsView(MarketProducts.connected()):'')+'<section class="panel"><h2>পণ্য ও Market পরিচালনা</h2>'+(dash.role==='owner'?'<div class="actions"><button class="primary" data-go="products">Market পণ্য ও স্টক</button><button data-go="orders">Market অর্ডার</button><button data-go="coupons">Coupon management</button></div>'+marketLink():'<p class="muted">Market পরিচালনা শুধু মালিকের জন্য।</p>')+'<details class="channel-details"><summary>পুরোনো নিজস্ব দোকানের ডেটা</summary><p class="muted">Market থেকে আলাদা। কোনো ডেটা মোছা হয়নি।</p><div class="actions"><button data-go="local-products">নিজস্ব পণ্য</button><button data-go="local-orders">নিজস্ব অর্ডার</button></div></details></section>'+(dash.role==='owner'?'<section class="panel"><h2>Business Management</h2><div class="actions"><button data-go="finance">লাভ-ক্ষতি ও খরচ</button><button data-go="restock">Stock ও Restock বিশ্লেষণ</button><button data-go="bulk-catalog">Bulk edit / Excel</button></div></section>':'')+(dash.role==='owner'?(activeStore().ownerAI?aiInstructionsView(MarketProducts.connected()):'<section class="panel"><h2>AI Instructions</h2><p>এই Website-এর AI সংযোগ বাকি।</p></section>'):'')+(dash.role==='owner'?(activeStore().id==='market'?staffSettings(MarketProducts.connected()):'<section class="panel"><h2>কর্মী ও Activity Log</h2><p>এই Website-এর Staff Portal সংযোগ বাকি।</p></section>'):'<section class="panel"><h2>Market Staff Portal</h2><p><a class="link" href="./staff-portal.html" target="_blank" rel="noopener noreferrer">নিজস্ব Market staff account দিয়ে খুলুন ↗</a></p></section>')+(dash.role==='owner'&&activeStore().id==='market'?'<section class="panel"><h2>AI ব্যবহারের হিসাব</h2><button data-go="ai-usage">AI Usage</button></section>':'')+(dash.role==='owner'?backupSettings(MarketProducts.connected()):'')+channels()+'<section class="panel"><button class="danger settings-logout" data-logout>লগআউট</button></section></div>'}
const titles={home:'বিক্রির সারাংশ',agent:'ব্যবসা এজেন্ট',products:'পণ্য ও স্টক',orders:'অর্ডার',analytics:'বিক্রির রিপোর্ট',notifications:'নোটিফিকেশন',coupons:'Coupon management',finance:'ব্যবসার হিসাব','ai-usage':'AI ব্যবহারের হিসাব',restock:'Stock ও Restock','bulk-catalog':'Bulk edit / Excel',settings:'সেটিংস',inbox:'Inbox','local-products':'পুরোনো নিজস্ব পণ্য','local-orders':'পুরোনো নিজস্ব অর্ডার'};
function render(){
 const storeContext=$('active-store-context');if(storeContext)storeContext.innerHTML=dash.role==='owner'&&!page.startsWith('local-')&&(page!=='inbox'||channel==='website')?storeContextView(MarketProducts.connected()):'';
 const chatting=page==='inbox'&&channel==='website'&&MarketProducts.connected();
 if(chatting)MarketState.page='chat';else{stopChat();MarketState.page='admin';MarketState.adminTab=page==='coupons'?'coupons':'products';}
 NotificationCenter.setOwner(dash.role==='owner',MarketProducts.connected);
 clearPhotos();$('heading').textContent=titles[page];for(const b of $('nav').querySelectorAll('[data-page]'))b.setAttribute('aria-current',String(b.dataset.page===page||(['products','coupons','finance','ai-usage','restock','bulk-catalog','local-products','local-orders'].includes(page)&&b.dataset.page==='settings')||(page==='analytics'&&b.dataset.page==='home')?'page':'false'));
 $('content').innerHTML=({home,agent,products,orders,analytics,notifications:NotificationCenter.view,coupons,finance,'ai-usage':aiUsage,restock,'bulk-catalog':bulkCatalogView,settings,inbox,'local-products':localProducts,'local-orders':localOrders})[page]();
 if(page==='settings'){bindStaffSettings();bindBackupSettings(()=>dash?.role==='owner'&&MarketProducts.connected())}
 if(chatting)activateChat();void loadPhotos();void NotificationCenter.refresh();
}
registerMarketRenderer(render);

function authMessage(err,mode){if(err.status===429||err.code==='over_email_send_rate_limit')return 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।';if(err.code==='email_not_confirmed')return 'ইমেইল এখনো যাচাই হয়নি। ইনবক্সে যাচাই লিংক দেখুন।';if(err.code==='email_address_not_authorized')return 'এই ফ্রি পরীক্ষায় শুধু অনুমোদিত প্রজেক্ট ইমেইলে বার্তা পাঠানো যায়।';if(mode==='signin'&&(err.status===400||err.status===401))return 'ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।';if(err.code==='weak_password')return 'আরও শক্তিশালী পাসওয়ার্ড দিন।';return 'কাজটি করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।'}
function markRecovery(value){recoveryMode=value;try{if(value)sessionStorage.setItem('ss-recovery','1');else sessionStorage.removeItem('ss-recovery')}catch{}}
function clearAuth(){setSession(null);markRecovery(false);page='home';channel='website';show('auth');writeRoute(true)}
const authSwitch=$('auth-switch');
function switchMode(signingUp){const submit=$('auth-submit'),pass=$('auth-form').elements.password,confirm=$('auth-form').elements.confirm;submit.value=signingUp?'signup':'signin';submit.textContent=signingUp?'ভেরিফিকেশন ইমেইল পাঠান':'লগইন করুন';$('password-label').textContent=signingUp?'নতুন পাসওয়ার্ড তৈরি করুন':'সেলসাথীর পাসওয়ার্ড';$('password-hint').textContent=signingUp?'কমপক্ষে ৮টি অক্ষর দিয়ে নতুন পাসওয়ার্ড বানান। Gmail-এর পাসওয়ার্ড নয়।':'আগে তৈরি করা সেলসাথীর পাসওয়ার্ড দিন।';authSwitch.textContent=signingUp?'আগেই অ্যাকাউন্ট আছে? লগইন করুন':'নতুন অ্যাকাউন্ট খুলুন';$('confirm-label').hidden=!signingUp;confirm.disabled=!signingUp;confirm.required=signingUp;$('forgot').hidden=signingUp;pass.autocomplete=signingUp?'new-password':'current-password';pass.value='';confirm.value='';pass.type='password';confirm.type='password';$('toggle-password').textContent='পাসওয়ার্ড দেখুন';note()}
authSwitch.onclick=()=>{if(!busy)switchMode($('auth-submit').value!=='signup')};
$('toggle-password').onclick=()=>{const pass=$('auth-form').elements.password,confirm=$('auth-form').elements.confirm;const show=pass.type==='password';pass.type=show?'text':'password';confirm.type=pass.type;$('toggle-password').textContent=show?'পাসওয়ার্ড লুকান':'পাসওয়ার্ড দেখুন'};
$('auth-form').onsubmit=ev=>{ev.preventDefault();const form=ev.target,d=new FormData(form),email=String(d.get('email')).trim(),password=String(d.get('password')),mode=$('auth-submit').value;
if(mode==='signup'&&password!==String(d.get('confirm'))){note('দুইবার দেওয়া পাসওয়ার্ড একই হতে হবে।');return}
run(async()=>{let data;try{if(mode==='signup'){data=await http('/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+'/live.html'),{email,password});form.reset();if(!data?.access_token){note('যদি এই ইমেইল যোগ করা যায়, ভেরিফিকেশন লিংক যাবে। ইনবক্স ও Spam দেখুন। লিংকে চাপলে সেলসাথীতে ফিরবেন।');return}else{note('ইমেইল যাচাই না করে লগইন করা যায় না। অ্যাডমিনকে ইমেইল যাচাই চালু রাখতে বলুন।');await http('/auth/v1/logout?scope=local',{},data.access_token).catch(()=>null);return}}
else {data=await http('/auth/v1/token?grant_type=password',{email,password});form.reset()}}catch(err){note(authMessage(err,mode));return}
markRecovery(false);page='home';channel='website';setSession(data);writeRoute(true);await loadShops()})};
$('forgot').onclick=()=>{if(busy)return;$('recover-form').elements.email.value=$('auth-form').elements.email.value;show('recovergate');note()};
$('recover-back').onclick=()=>{show('auth');note()};
$('recover-form').onsubmit=ev=>{ev.preventDefault();const email=ev.target.elements.email.value.trim();run(async()=>{try{await http('/auth/v1/recover?redirect_to='+encodeURIComponent(location.origin+'/live.html'),{email});note('অ্যাকাউন্ট থাকলে ও অনুমোদন থাকলে রিসেট লিংক ইমেইলে পাঠানো হবে। Spam-ও দেখুন।')}catch(err){note(err.status===429?authMessage(err,'recover'):'এখন রিসেট অনুরোধ করা যাচ্ছে না। পরে আবার চেষ্টা করুন।')}})};
$('reset-form').onsubmit=ev=>{ev.preventDefault();const password=ev.target.elements.password.value,confirm=ev.target.elements.confirm.value;if(password!==confirm){note('দুইবার দেওয়া পাসওয়ার্ড একই হতে হবে।');return}
run(async()=>{if(!recoveryMode||!session){clearAuth();note('রিসেট লিংক মেয়াদোত্তীর্ণ। আবার অনুরোধ করুন।');return}let token;try{token=await access();await http('/auth/v1/user',{password},token,'PUT')}catch(err){note(authMessage(err,'reset'));return}await http('/auth/v1/logout?scope=global',{},token).catch(()=>null);ev.target.reset();clearAuth();switchMode(false);note('পাসওয়ার্ড পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।')})};
$('reset-back').onclick=()=>{clearAuth();note()};
$('shop-form').onsubmit=ev=>{ev.preventDefault();const name=String(new FormData(ev.target).get('name')).trim();run(async()=>{await rpc('ss_create_shop',{p_name:name});await loadShops()})};
$('reload').onclick=()=>run(async()=>{await refresh();await NotificationCenter.refresh(true)});
$('notification-bell').onclick=()=>{if(!busy&&!MarketState.busy&&dash?.role==='owner')run(()=>navigate('notifications'))};
$('shops').onchange=()=>run(async()=>{resetStoreSetup();resetFinance();resetRestock();resetBulkCatalog();resetAiUsage();MessengerInbox.reset();shop=shops.find(s=>String(s.id)===$('shops').value);try{sessionStorage.setItem('ss-last-shop',String(shop.id))}catch{};editing=null;stopChat();if(page==='inbox')render();await refresh()});
function routeFromHash(){
 const params=new URLSearchParams(location.hash.slice(1)),p=params.get('page'),c=params.get('channel');
 return {page:Object.hasOwn(titles,p)?p:'home',channel:Object.hasOwn(channelNames,c)?c:'website'};
}
function writeRoute(replace=false){
 if(recoveryMode)return;
 const params=new URLSearchParams();params.set('page',page);if(page==='inbox')params.set('channel',channel);
 const url=location.pathname+location.search+'#'+params.toString();
 if(location.pathname+location.search+location.hash===url&&!replace)return;
 history[replace?'replaceState':'pushState']({ssPage:page,ssChannel:channel},'',url);
}
let pendingRoute=null;
function drainRoute(){
 if(!pendingRoute||busy||MarketState.busy)return;
 const target=pendingRoute;pendingRoute=null;
 setTimeout(()=>{if(session&&!recoveryMode)run(()=>navigate(target.page,{record:false,nextChannel:target.channel}));},0);
}
async function navigate(next,{record=true,nextChannel=channel}={}){
 if(!Object.hasOwn(titles,next))return;
 if(page!==next||channel!==nextChannel){if(page==='finance')resetFinance();if(page==='ai-usage')resetAiUsage();resetBulkCatalog();MessengerInbox.reset();stopChat();editing=null;}
 page=next;channel=Object.hasOwn(channelNames,nextChannel)?nextChannel:'website';note();
 if(record)writeRoute();
 if(next==='products'){await MarketProducts.select('market');}
 else if(next==='home'||next==='agent'||next==='orders'||next==='analytics'||next==='coupons'||next==='inbox'||next==='settings'||next==='notifications'||next==='finance'||next==='ai-usage'||next==='restock'||next==='bulk-catalog')await MarketProducts.load();
 if(next==='finance')await loadFinance(dash.role==='owner'&&MarketProducts.connected());
 if(next==='ai-usage')await loadAiUsage(dash.role==='owner'&&MarketProducts.connected());
 if(next==='inbox'&&channel==='meta')await MessengerInbox.load(shop.id,rpc);
 render();
 if(next==='notifications')await NotificationCenter.refresh(true);
}
window.addEventListener('popstate',()=>{
 if(!syncSession()||recoveryMode)return;
 pendingRoute=routeFromHash();
 if(MarketState.busy){const retry=()=>{if(MarketState.busy)setTimeout(retry,100);else drainRoute()};setTimeout(retry,100)}else drainRoute();
});
window.addEventListener('pageshow',e=>{
 if(e.persisted&&syncSession()&&!recoveryMode){const r=routeFromHash();page=r.page;channel=r.channel;if(!busy&&!MarketState.busy)run(loadShops);}
});
$('nav').onclick=ev=>{const b=ev.target.closest('[data-page]');if(b&&!busy&&!MarketState.busy)run(()=>navigate(b.dataset.page))};
$('content').onclick=ev=>{const b=ev.target.closest('button');if(!b||busy||MarketState.busy)return;const d=b.dataset;if(page==='settings'&&dash.role==='owner'&&d.storeDownload!==undefined){downloadStoreSetup();return}if(page==='settings'&&dash.role==='owner'&&d.storeClear!==undefined){resetStoreSetup();render();return}if(page==='settings'&&dash.role==='owner'&&d.storeRevoke!==undefined){if(!confirm('এই Controller-এর Website session বন্ধ হবে; Website-এর ডেটা বা admin account মুছবে না। আবার সংযোগের জন্য লগইন করতে হবে।'))return;run(async()=>{stopChat();NotificationCenter.reset();resetAgent();resetFinance();resetRestock();resetBulkCatalog();resetAiUsage();await MarketProducts.revokeStore();render()});return}if(page==='settings'&&d.storeSelect){if(!confirm('Website বদলালে চলতি Market সংযোগ ও খসড়া বন্ধ হবে। নতুন Website-এ আলাদা করে Connect করতে হবে।'))return;run(async()=>{stopChat();NotificationCenter.reset();resetAgent();await MarketProducts.switchStore(d.storeSelect);render()});return}if(page==='ai-usage'&&Object.keys(d).some(k=>k.startsWith('aiUsage'))){run(async()=>{await aiUsageClick(d,dash.role==='owner'&&MarketProducts.connected());render()});return}if(page==='finance'&&Object.keys(d).some(k=>k.startsWith('finance'))){run(async()=>{try{await financeClick(d,()=>dash.role==='owner'&&MarketProducts.connected())}finally{render()}});return}if(page==='bulk-catalog'&&Object.keys(d).some(k=>k.startsWith('bulk'))){run(async()=>{try{await bulkCatalogClick(d)}finally{render()}});return}if(page==='notifications'){const action=NotificationCenter.click(d);if(action){if(action.page)run(()=>navigate(action.page,{nextChannel:'website'}));return}}if(page==='coupons'&&MarketProducts.connected()&&handleMarketCouponClick(ev,d))return;if(page==='analytics'&&MarketProducts.connected()&&handleMarketAnalyticsClick(d,render))return;if(page==='restock'&&dash.role==='owner'&&MarketProducts.connected()&&handleRestockClick(d,render))return;if(d.go){run(()=>navigate(d.go));return}if(d.inboxChannel){if(!Object.hasOwn(channelNames,d.inboxChannel)||channel===d.inboxChannel)return;run(()=>navigate('inbox',{nextChannel:d.inboxChannel}));return}if(page==='inbox'&&channel==='website'&&MarketProducts.connected()){if(d.chatExit!==undefined){run(()=>navigate('home'));return}if(handleChatClick(d))return}if(page==='orders'&&MarketProducts.connected()&&d.order){handleMarketOrderClick(ev,d);return}if(d.brainClear!==undefined){BrainAgent.clear();render();return}if(d.brainDiscard!==undefined){BrainAgent.discard();render();return}if(d.brainApprove!==undefined){run(async()=>{await BrainAgent.approve(MarketProducts.approveAgent);render()});return}if(d.marketOpen!==undefined){run(()=>navigate('products'));return}if(Object.keys(d).some(k=>k.startsWith('market'))){run(async()=>{try{await MarketProducts.click(d)}finally{render();if(d.marketEdit||d.marketAdd!==undefined)$('market-editor')?.scrollIntoView({block:'start'})}});return}if(d.inboxOpen!==undefined){run(()=>navigate('inbox',{nextChannel:'meta'}));return}if(d.inboxRefresh!==undefined){run(async()=>{MessengerInbox.reset();render();await MessengerInbox.load(shop.id,rpc);render()});return}if(d.inboxThread!==undefined){run(async()=>{await MessengerInbox.open(shop.id,Number(d.inboxThread),rpc);render()});return}if(d.inboxBack!==undefined){MessengerInbox.back();render();return}if(d.logout!==undefined){logout();return}if(d.agentQuery){run(()=>askAgent(d.agentQuery));return}if(d.agentConfirm){if(d.agentConfirm==='yes')run(confirmAgent);else{agentDraft=null;render()}return}if(d.agentRun!==undefined){run(async()=>{agentSnapshot=await rpc('ss_agent_run',{p_shop:shop.id});render();note('অটোমেশন পরীক্ষা হয়েছে।')});return}if(d.edit){editing=Number(d.edit)||null;render();return}if(d.order&&page==='local-orders')run(async()=>{await rpc('ss_change_order',{p_shop:shop.id,p_order:Number(d.order),p_action:d.action});await refresh();note('অর্ডার আপডেট হয়েছে। পেমেন্ট নথিভুক্ত করা শুধু হিসাবের জন্য।')})};
$('content').addEventListener('input',handleChatInput);
$('content').onchange=ev=>{const input=ev.target;if(page==='finance'&&!busy&&changeFinance(input)){render();return}if(!input.matches('[data-photo-upload]')||!input.files?.length||busy)return;const id=Number(input.dataset.photoUpload),file=input.files[0];run(async()=>{await uploadPhoto(id,file);await refresh();note('পণ্যের ছবি সেভ হয়েছে।')})};
$('content').addEventListener('change',ev=>{if(page==='bulk-catalog')bulkCatalogInput(ev)});
$('content').onsubmit=ev=>{ev.preventDefault();const f=ev.target,d=new FormData(f);if(page==='settings'&&dash.role==='owner'&&f.dataset.form==='store-setup'){run(async()=>{makeStoreSetup(d,availableStores());render()});return}if(page==='finance'&&f.dataset.form?.startsWith('finance-')){run(async()=>{try{await financeSubmit(f,d,ev.submitter,()=>dash.role==='owner'&&MarketProducts.connected());note('হিসাব আপডেট হয়েছে।')}finally{render()}});return}if(page==='bulk-catalog'&&f.dataset.form?.startsWith('bulk-catalog-')){run(async()=>{try{await bulkCatalogSubmit(f,d)}finally{render();document.querySelector('.bulk-catalog-preview')?.scrollIntoView({block:'start'})}});return}if(page==='restock'&&dash.role==='owner'&&MarketProducts.connected()&&handleRestockSearch(f,d,render))return;if(page==='settings'&&f.dataset.form==='ai-instructions'){run(async()=>{try{await saveAiInstructions(f,d,ev.submitter?.value==='defaults');note('AI Instructions সেভ হয়েছে।')}finally{render()}});return}if(page==='coupons'&&MarketProducts.connected()&&handleMarketCouponSubmit(f,d))return;if(page==='inbox'&&channel==='website'&&MarketProducts.connected()&&f.dataset.form==='market-chat'){handleChatSubmit(f,d);return}if(f.dataset.form==='brain-query'){run(async()=>{await BrainAgent.ask(d.get('question'),MarketProducts.agentCredential);render()});return}if(f.dataset.form?.startsWith('market-')){run(async()=>{try{await MarketProducts.submit(f,d)}finally{render()}});return}if(f.dataset.form==='agent'){const q=String(d.get('ask')).trim();if(q)run(()=>askAgent(q));return}if(f.dataset.form==='agent-rules'){run(async()=>{agentSnapshot=await rpc('ss_agent_set_rules',{p_shop:shop.id,p_enabled:d.has('enabled'),p_threshold:Number(d.get('threshold'))});render();note('অটোমেশন নিয়ম সেভ হয়েছে।')});return}if(f.dataset.form==='product'&&page==='local-products')run(async()=>{const id=await rpc('ss_save_product',{p_shop:shop.id,p_name:String(d.get('name')).trim(),p_price_paisa:Math.round(Number(d.get('price'))*100),p_stock:Number(d.get('stock')),p_product:editing});const file=d.get('photo');editing=null;let error='';if(file?.size){try{await uploadPhoto(id,file)}catch(e){error='পণ্য সেভ হয়েছে, কিন্তু ছবি আপলোড হয়নি। তালিকা থেকে আবার ছবি যোগ করুন।'}}await refresh();note(error||'পণ্য সেভ হয়েছে।')});
if(f.dataset.form==='order'&&page==='local-orders')run(async()=>{const finger=JSON.stringify([shop.id,d.get('name'),d.get('product'),d.get('qty')]);if(requestFingerprint!==finger){requestFingerprint=finger;requestKey=crypto.randomUUID()}await rpc('ss_create_order',{p_shop:shop.id,p_customer:String(d.get('name')).trim(),p_items:[{product_id:Number(d.get('product')),quantity:Number(d.get('qty'))}],p_request_key:requestKey});requestKey=null;requestFingerprint=null;await refresh();note('অর্ডার যোগ হয়েছে।')})};
function logout(){return run(async()=>{resetAnalytics();const old=session?.access_token;setSession(null);markRecovery(false);shop=null;dash=null;shops=[];page='home';channel='website';pendingRoute=null;try{sessionStorage.removeItem('ss-last-shop')}catch{};writeRoute(true);editing=null;requestKey=null;requestFingerprint=null;$('content').innerHTML='';show('auth');if(old)await http('/auth/v1/logout?scope=local',{},old).catch(()=>null)})}
for(const b of document.querySelectorAll('[data-logout]'))b.onclick=logout;
const hash=new URLSearchParams(location.hash.slice(1));
if(hash.get('error')){
 if(recoveryMode||!session)clearAuth();
 history.replaceState(null,'',location.pathname+location.search);
 note('লিংকটি মেয়াদোত্তীর্ণ বা ব্যবহার করা হয়েছে। আবার অনুরোধ করুন।');
}else if(hash.get('access_token')&&hash.get('refresh_token')){
 markRecovery(hash.get('type')==='recovery');setSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token'),expires_in:Number(hash.get('expires_in'))||3600});
 page='home';channel='website';history.replaceState(null,'',location.pathname+location.search);
}else if(session){const route=routeFromHash();page=route.page;channel=route.channel;}
if(session&&recoveryMode)show('resetgate');else if(session)run(loadShops);

// Only update live Market views while visible and idle; never overwrite editing input.
setInterval(async()=>{
 if(busy||MarketState.busy||!session||!shop||document.hidden||$('layout').hidden||!MarketProducts.canPoll()||
    document.activeElement?.matches('input,textarea,select'))return;
 void NotificationCenter.refresh();
 if(!(page==='home'||page==='orders'||page==='analytics'||page==='restock'||(page==='products'&&MarketProducts.isSelected())))return;
 busy=true;
 try{if(await MarketProducts.poll())render()}finally{busy=false}
},20000);
