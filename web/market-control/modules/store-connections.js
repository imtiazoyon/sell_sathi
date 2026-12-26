import {storeSetupView} from './store-onboarding.js';
import {activeStore,availableStores} from './config.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function storeContextView(connected){
 const store=activeStore();
 return '<div class="store-context" aria-live="polite" data-active-store="'+esc(store.id)+'"><span>Website: '+esc(store.label)+'</span><small>'+ (connected?'যাচাইকৃত সংযোগ':'সংযোগ প্রয়োজন')+'</small></div>';
}
export function storeSettingsView(connected){
 const active=activeStore(),stores=availableStores();
 return '<section class="panel store-preferences"><h2>Website connections</h2><p class="muted">একবারে একটি স্বাধীন Website পরিচালনা করুন। পণ্য, অর্ডার, Inbox বা ব্যবসার হিসাব অন্য Website-এর সঙ্গে মিলিয়ে দেখানো হয় না। Website বদলালে নতুন করে তার যাচাইকৃত admin account দিয়ে Connect করতে হবে।</p><div class="store-list">'+stores.map(s=>'<article class="store-entry" data-store-entry="'+esc(s.id)+'"><div><strong>'+esc(s.label)+'</strong><small><a href="'+esc(s.website)+'" target="_blank" rel="noopener noreferrer">'+esc(new URL(s.website).hostname)+'</a></small><span class="store-status">'+(s===active?(connected?'নির্বাচিত · সংযুক্ত':'নির্বাচিত · Connect বাকি'):'সংযোগের জন্য প্রস্তুত · লগইন বাকি')+'</span></div><div>'+(s===active?(connected?'<button type="button" data-store-revoke>সংযোগ বন্ধ করুন</button>':'<button class="primary" data-market-open>Connect Market</button>'):'<button type="button" data-store-select="'+esc(s.id)+'">Website নির্বাচন</button>')+'</div></article>').join('')+'</div><p class="muted store-help">নতুন Website যোগ করতে তার আলাদা Market-compatible backend, যাচাইকৃত admin account এবং অনুমোদিত সংযোগ configuration লাগবে। অপরীক্ষিত URL বা token দিয়ে সরাসরি সংযোগ হয় না। '+(stores.length===1?'এখন একটি Website-ই অনুমোদিত।':'')+'</p>'+storeSetupView()+'</section>';
}
