import assert from 'node:assert/strict';
import {createControllerState,parseShops,parseDashboard} from '../web/modules/controller/typed/controller-state.js';
import {createDashboard,navCurrent,titles} from '../web/modules/controller/typed/controller-dashboard-runtime.js';
const s=createControllerState({access_token:'fake',refresh_token:'fake-r',expires_at:99999});assert.equal(s.page,'home');
const shops=parseShops([{id:1,name:'Shop <safe>',role:'owner',token:'private'},{id:2,name:'Shop 2',role:'staff'}]);assert(!Object.hasOwn(shops[0],'token'));assert.throws(()=>parseShops([{id:1,name:'Bad',role:'admin'}]));assert.throws(()=>parseShops([...shops,shops[0]]));
const board={shop_id:1,role:'owner',products:[],orders:[],sales_paisa:0};assert.deepEqual(parseDashboard(board,1),board);assert.throws(()=>parseDashboard(board,2));assert.throws(()=>parseDashboard({...board,role:'bad'},1));assert.equal(navCurrent('local-products','settings'),'page');assert.equal(navCurrent('analytics','home'),'page');assert.equal(navCurrent('orders','home'),'false');
class FakeElement{
 constructor(){this.textContent='';this.innerHTML='';this.children=[];this.dataset={};this.attrs={}}
 replaceChildren(...children){this.children=children}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 querySelectorAll(){return this.children}
}
class FakeSelect extends FakeElement{value=''}
globalThis.HTMLSelectElement=FakeSelect;
const nodes=new Map([['shops',new FakeSelect()],['heading',new FakeElement()],['nav',new FakeElement()],['content',new FakeElement()],['shoplabel',new FakeElement()],['active-store-context',new FakeElement()]]);
const navBtn=new FakeElement();navBtn.dataset.page='home';nodes.get('nav').children=[navBtn];
globalThis.document={getElementById:id=>nodes.get(id),createElement:()=>new FakeElement(),body:new FakeElement()};
const store=new Map();Object.defineProperty(globalThis,'sessionStorage',{value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},configurable:true});
const events=[],no=()=>{},asyncNo=async()=>{};let readBad=false,inFlight=null;
const engine=createDashboard({state:()=>s,rpc:async(n,args)=>{assert(n==='ss_shops'||n==='ss_dashboard');if(n==='ss_shops')return shops;if(inFlight)await inFlight;return readBad?{...board,shop_id:2}:board},access:async()=> 'fake',note:msg=>events.push(['note',msg]),show:view=>events.push(['show',view]),writeRoute:()=>events.push('history'),drainRoute:()=>events.push('drain'),setMarketScope:(id,role)=>events.push(['scope',id,role]),selectMarket:asyncNo,loadMarket:async()=>events.push('market-load'),connected:()=>false,loadFinance:asyncNo,loadAiUsage:asyncNo,initAgent:no,loadMeta:asyncNo,listenCalls:no,setMarketPage:no,stopChat:no,activateChat:no,setNotificationOwner:no,clearPhotos:no,loadPhotos:asyncNo,refreshNotifications:no,unmounts:[()=>events.push('unmount')],mountStoreContext:no,views:Object.fromEntries(Object.keys(titles).map(x=>[x,()=>x])),mounts:{home:()=>events.push('home-mounted')}});
await engine.run(()=>engine.loadShops());assert.equal(s.shop.id,1);assert.equal(nodes.get('shops').children[0].textContent,'Shop <safe>');assert.equal(nodes.get('heading').textContent,titles.home);assert.equal(navBtn.attrs['aria-current'],'page');assert(events.indexOf('unmount')<events.indexOf('home-mounted'));assert(events.some(x=>Array.isArray(x)&&x[0]==='show'&&x[1]==='layout'));assert(!s.busy);
readBad=true;await assert.rejects(()=>engine.refresh(),/যাচাই/);assert.equal(s.dash.shop_id,1);readBad=false;
let release;inFlight=new Promise(r=>release=r);const pending=engine.refresh();s.shop=shops[1];release();await assert.rejects(pending,/সংযোগ পরিবর্তন/);assert.equal(s.dash.shop_id,1);
console.log('PASS typed state and dashboard runtime: role/shop parsing, literal option text, view/mount lifecycle, busy and stale snapshot guard');
