import {normalSession,type Session} from './main-session.js';
import type {Page,Channel,Route} from './controller-router.js';
type R=Record<string,unknown>;
const rec=(x:unknown):R|null=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x as R:null;
export type ShopId=number|string;
export const validShopId=(v:unknown):v is ShopId=>typeof v==='number'?Number.isSafeInteger(v)&&v>0:typeof v==='string'&&/^[1-9]\d{0,17}$/.test(v);
export type Role='owner'|'staff';
export type Shop={id:ShopId;name:string;role:Role};
export type Dash=R&{shop_id:ShopId;role:Role;products:unknown[];orders:unknown[]};
export type ControllerState={
 recoveryMode:boolean;session:Session|null;shops:Shop[];shop:Shop|null;dash:Dash|null;page:Page;channel:Channel;editing:number|null;busy:boolean;
 requestKey:string|null;requestFingerprint:string|null;agentMessages:{mine:boolean;text:string}[];agentShop:ShopId|null;agentSnapshot:R|null;agentDraft:unknown;pendingRoute:Route|null;
};
export function parseShops(raw:unknown):Shop[]{
 if(!Array.isArray(raw))throw Error('দোকানের তালিকা পাওয়া যায়নি।');
 const result:Shop[]=[],seen=new Set<string>();
 for(const v of raw){const s=rec(v);if(!s||!validShopId(s.id)||typeof s.name!=='string'||(s.role!=='owner'&&s.role!=='staff')||seen.has(String(s.id)))throw Error('দোকানের তালিকা যাচাই করা যায়নি।');seen.add(String(s.id));result.push({id:s.id,name:s.name,role:s.role})}
 return result;
}
export function parseDashboard(raw:unknown,shop:ShopId):Dash{
 const x=rec(raw);
 if(!x||!validShopId(x.shop_id)||String(x.shop_id)!==String(shop)||(x.role!=='owner'&&x.role!=='staff')||!Array.isArray(x.products)||!Array.isArray(x.orders))throw Error('দোকানের Dashboard যাচাই করা যায়নি।');
 return {...x,shop_id:x.shop_id,role:x.role,products:x.products,orders:x.orders};
}
export function createControllerState(raw:unknown=null,recoveryMode=false,now=Math.floor(Date.now()/1000)):ControllerState{
 return {recoveryMode,session:normalSession(raw,now,true),shops:[],shop:null,dash:null,page:'home',channel:'website',editing:null,busy:false,requestKey:null,requestFingerprint:null,agentMessages:[],agentShop:null,agentSnapshot:null,agentDraft:null,pendingRoute:null};
}
