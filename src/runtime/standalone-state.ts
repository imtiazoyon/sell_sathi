type R=Record<string,unknown>;
export type StandaloneState={saved:R;token:unknown;role:string|null;data:R&{products:R[];orders:R[];audit:unknown[]};page:string;adminTab:string;q:string;cat:string;sort:string;limit:number;adminQ:string;adminLimit:number;busy:boolean;cart:Record<string,unknown>;chat:unknown[];draft:unknown;pendingReq:{finger:string;key:string}|null;toastTimer:number|undefined};
const record=(v:unknown):R=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:{};
export function createStandaloneState(p:{key:string;storage:()=>Storage}){
 let saved:R={},cart:R={};
 try{saved=record(JSON.parse(p.storage().getItem(p.key)||'{}'))}catch{}
 try{cart=record(JSON.parse(p.storage().getItem(p.key+'-cart')||'{}'))}catch{}
 const state:StandaloneState={saved,token:saved.token||null,role:null,data:{products:[],orders:[],audit:[]},page:'store',adminTab:'products',q:'',cat:'',sort:'',limit:24,adminQ:'',adminLimit:20,busy:false,cart,chat:[],draft:null,pendingReq:null,toastTimer:undefined};
 function persist(){try{p.storage().setItem(p.key,JSON.stringify(state.saved));p.storage().setItem(p.key+'-cart',JSON.stringify(state.cart))}catch{}}
 return {state,persist};
}
