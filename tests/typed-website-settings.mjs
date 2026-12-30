import assert from 'node:assert/strict';
import {baseCfg,projectSettings,projectAudit,settingsRevision,prepareSiteSettings,validSiteReceipt,storeProjection,setupRequest} from '../web/modules/controller/typed/website-settings-react.js';
const config={hero_title:'Sample title',hero_subtitle:'Sample subtitle',announcement:'Sample announcement',maintenance:false};
assert.deepEqual(projectSettings({...config,key:'private',token:'private'}),config);
assert.equal(projectSettings({maintenance:'true'}).maintenance,false);assert.equal(projectSettings({hero_title:''}).hero_title,baseCfg.hero_title);
function form(x){const f=new FormData();for(const [k,v] of Object.entries(x))if(k!=='maintenance'||v)f.set(k,k==='maintenance'?'on':v);return f}
assert.deepEqual(prepareSiteSettings(form({...config,hero_title:' Sample title '})),config);
assert.equal(prepareSiteSettings(form({...config,maintenance:true})).maintenance,true);
assert.throws(()=>prepareSiteSettings(form({...config,announcement:' '})),/সঠিকভাবে/);
assert.throws(()=>prepareSiteSettings(form({...config,hero_title:'a'.repeat(81)})),/সঠিকভাবে/);
assert.notEqual(settingsRevision(config),settingsRevision({...config,maintenance:true}));
assert(validSiteReceipt({site_updated:true}));assert(!validSiteReceipt({site_updated:'true'}));assert(!validSiteReceipt(null));
assert.deepEqual(projectAudit([{kind:'site_update',created_at:'2026-12-30T00:00:00Z',email:'private'}, {kind:'bad',created_at:'invalid'}]),[{kind:'site_update',created_at:'2026-12-30T00:00:00Z'}]);
const projected=storeProjection([{id:'sample',label:'Sample store',website:'https://store.example.com/',base:'https://backend.example.com',key:'private'},{id:'bad',label:'Bad',website:'javascript:alert(1)'}]);
assert.deepEqual(projected,[{id:'sample',label:'Sample store',website:'https://store.example.com/',hostname:'store.example.com'}]);
assert.throws(()=>setupRequest('Duplicate','https://store.example.com/',projected),/ইতিমধ্যে/);
const draft=setupRequest('Second store','https://second.example.com');assert.equal(draft.status,'review_required');assert(!Object.hasOwn(draft,'key'));assert.equal(draft.website,'https://second.example.com/');
console.log('PASS typed website settings, strict form, boolean and receipt, audit privacy, registry projection and local-only setup draft');
