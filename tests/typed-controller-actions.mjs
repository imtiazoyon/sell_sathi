import assert from 'node:assert/strict';
import {bindControllerActions} from '../web/modules/controller/typed/controller-actions-runtime.js';
class ElementStub{
 constructor(dataset={}){this.dataset=dataset;this.disabled=false;this.children=[]}
 closest(s){return s==='button'?this:null}
 contains(n){return this.children.includes(n)}
 addEventListener(_,cb){this.input=cb}
}
class FormStub extends ElementStub {}
class SelectStub extends ElementStub {value='1'}
class InputStub extends ElementStub {}
globalThis.Element=globalThis.HTMLElement=ElementStub;
globalThis.HTMLFormElement=FormStub;globalThis.HTMLSelectElement=SelectStub;globalThis.HTMLInputElement=InputStub;globalThis.HTMLButtonElement=ElementStub;
const content=new ElementStub(),shops=new SelectStub();
const nodes={content,shops,'shop-form':new FormStub(),reload:new ElementStub(),'notification-bell':new ElementStub()};
globalThis.document={getElementById:id=>nodes[id]};
Object.defineProperty(globalThis,'sessionStorage',{value:{setItem(){}},configurable:true});
const a={id:1,name:'Owner',role:'owner'},b={id:2,name:'Second',role:'staff'};
const s={session:{access_token:'fixture'},recoveryMode:false,shop:a,shops:[a,b],dash:{shop_id:1,role:'owner'},page:'websites',channel:'website',busy:false};
const events=[],market={busy:false,data:{email:'fixture'}},jobs=[];
const no=()=>{},port=new Proxy({controllerState:s,MarketState:market,run:job=>{const p=job();jobs.push(p);return p},navigate:async(page,opts)=>events.push(['navigate',page,opts]),downloadStoreSetup:()=>events.push('download'),resetStoreSetup:()=>events.push('reset'),refresh:async()=>{s.dash={shop_id:s.shop.id,role:s.shop.role};events.push('refresh')},MarketProducts:{connected:()=>true,switchStore:async id=>events.push(['switch',id])},NotificationCenter:{click:()=>true,reset:no},MessengerInbox:{reset:no,open:async(shop,index)=>events.push(['thread',shop,index])},channelNames:{website:'Website'},logout:()=>events.push('logout'),handleChatInput:()=>events.push('input')},{get:(o,k)=>o[k]??no});
globalThis.confirm=()=>true;
bindControllerActions(port);
function click(d,{attached=true,disabled=false}={}){const target=new ElementStub(d);target.disabled=disabled;content.children=attached?[target]:[];content.onclick({target})}
click({storeDownload:''});assert.deepEqual(events,['download']);click({storeSelect:'second'});await Promise.all(jobs);assert(events.some(e=>Array.isArray(e)&&e[0]==='switch'&&e[1]==='second'));
const before=events.length;click({storeDownload:''},{attached:false});click({storeDownload:''},{disabled:true});market.busy=true;click({logout:''});market.busy=false;s.recoveryMode=true;click({logout:''});s.recoveryMode=false;s.dash.shop_id=2;click({logout:''});content.input({});assert.equal(events.length,before);s.dash.shop_id=1;
shops.value='unknown';await shops.onchange();assert.equal(s.shop.id,1);shops.value='2';await shops.onchange();assert.equal(s.shop.id,2);assert.equal(s.dash.role,'staff');assert(events.includes('refresh'));const last=events.length;
click({storeDownload:''});assert.equal(events.length,last);content.input({});assert.equal(events.at(-1),'input');
s.page='notifications';click({noticeReadAll:''});assert.equal(events.at(-1),'input');
click({logout:''});assert.equal(events.at(-1),'input'); // a handled notification must not fall through
s.page='settings';click({logout:''});assert.equal(events.at(-1),'logout');
s.page='inbox';click({inboxThread:'0'});await Promise.all(jobs);assert.deepEqual(events.at(-1),['thread',2,0]);const count=events.length;click({inboxThread:'-1'});click({inboxThread:'100'});await Promise.all(jobs);assert.equal(events.length,count);
console.log('PASS typed Controller interactions: exact shop selection, session and scope checks, disabled/detached controls, owner gating, notification precedence');
