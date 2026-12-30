import assert from 'node:assert/strict';
import {createConnectorRuntime} from '../web/modules/controller/typed/connector-runtime.js';
import {createOwnerGate} from '../web/modules/controller/typed/main-owner-runtime.js';
import {createScopedMarketApi} from '../web/modules/controller/typed/scoped-market-api.js';
const a={id:'a',label:'A',website:'https://a.invalid/',base:'https://api-a.invalid',key:'public-a',ownerAI:true};
const b={id:'b',label:'B',website:'https://b.invalid/',base:'https://api-b.invalid',key:'public-b',ownerAI:false,workspaceId:'12345678-1234-1234-1234-123456789abc'};
let storedId='unapproved',change=0;
const registry=createConnectorRuntime([a,b],{read:()=>storedId,write:id=>storedId=id,changed:()=>change++});
assert.equal(registry.activeStore(),a);assert.throws(()=>registry.setActiveStore('https://evil.invalid'));assert.equal(change,0);
registry.setActiveStore('b');assert.equal(change,1);assert.equal(storedId,'b');assert(!registry.sameStore('a',0));assert.equal(registry.connectorFingerprint(),JSON.stringify(['b',b.base,b.workspaceId]));registry.setActiveStore('a');assert.equal(storedId,null);
let main={access_token:'main-token',refresh_token:'main-refresh',expires_at:9999},binding=null,now=100000,role='owner',confirmed=true,recovery=false,ownerCalls=[],hold=null;
const response=(x,status=200)=>new Response(JSON.stringify(x),{status});
const gate=createOwnerGate({base:'https://main.invalid',key:'public-main',initialShop:'7',recovery:()=>recovery,now:()=>now,readMain:()=>main,writeMain:s=>main=s,readBinding:()=>binding,writeBinding:s=>binding=s,activeStore:()=>registry.activeStore().id,primaryStore:()=>registry.primaryStore(),fingerprint:()=>registry.connectorFingerprint(),lock:fn=>fn(),
 fetcher:async(url,opt)=>{ownerCalls.push([url,opt.headers.Authorization]);assert.equal(opt.headers.Authorization,'Bearer main-token');if(hold)await hold;if(url.endsWith('/auth/v1/user'))return response({id:'owner-1',email:'Owner@example.invalid',email_confirmed_at:confirmed?'2026-01-01':null});if(url.endsWith('/ss_shops'))return response([{id:7,role,name:'Sample'}]);throw Error('Unexpected Main call')}});
const owner=await gate.ensureMain();assert.equal(owner.email,'owner@example.invalid');assert.equal(ownerCalls.length,2);assert.equal((await gate.ensureMain()).uid,owner.uid);assert.equal(ownerCalls.length,2);
gate.bindOwner(owner);assert(gate.matches(owner));assert(!Object.hasOwn(binding,'token'));registry.setActiveStore('b');assert(!gate.matches(owner));registry.setActiveStore('a');
role='staff';await assert.rejects(()=>gate.ensureMain(true));role='owner';confirmed=false;await assert.rejects(()=>gate.ensureMain(true));confirmed=true;recovery=true;await assert.rejects(()=>gate.ensureMain());recovery=false;
let release;hold=new Promise(r=>release=r);const pending=gate.ensureMain(true);gate.configureMainScope('8',null);release();await assert.rejects(pending);hold=null;gate.configureMainScope('7',null);await gate.ensureMain(true);
const state={role:'admin',data:{role:'admin',email:owner.email,products:[],orders:[],audit:[]},pendingReq:null};let acct=1,session=true,matched=true,loggedOut=0,cleared=0,requests=[],behavior='ok',guardPass=true,seq=0;
const api=createScopedMarketApi({connector:()=>registry.activeStore(),epoch:()=>registry.storeGeneration(),primaryStore:()=>registry.primaryStore(),sameStore:(id,e)=>registry.sameStore(id,e),accountGeneration:()=>acct,state:()=>state,hasSession:()=>session,currentAccess:async()=> 'market-token',logoutAccount:async()=>{loggedOut++;session=false;acct++},ensureMain:async force=>{if(force)seq++;return owner},matches:()=>matched,clearBinding:()=>cleared++,requestKey:()=> 'key-'+requests.length,toast:()=>{},render:()=>{},fetcher:async(url,opts)=>{const n=url.split('/').at(-1);requests.push({url,body:JSON.parse(opts.body)});assert.equal(opts.headers.Authorization,'Bearer market-token');assert.equal(opts.headers.apikey,registry.activeStore().key);
 if(n==='controller_connector_identity')return response({protocol:'salessathi-market-controller',version:1,workspace_id:behavior==='bad-proof'?'wrong':b.workspaceId});
 if(n==='account_snapshot')return response({role:'admin',email:owner.email,products:[],orders:[]});
 if(behavior==='fail-once'){behavior='ok';return response({message:'temporary'},503)}
 if(behavior==='switch'){registry.setActiveStore('b');return response({ok:true})}
 if(behavior==='new-account'){acct++;return response({ok:true})}
 return response({ok:true});
}});
await assert.rejects(()=>api.rpc('unapproved'));assert.equal(requests.length,0);matched=false;await assert.rejects(()=>api.rpc('account_snapshot'));assert.equal(requests.length,0);matched=true;
await api.refresh();assert.equal(state.role,'admin');
behavior='fail-once';await assert.rejects(()=>api.mutate('product_edit',{id:1}),/temporary/);const first=state.pendingReq.key;await api.mutate('product_edit',{id:1});assert.equal(requests.at(-1).body.p_key,first);assert.equal(state.pendingReq,null);assert(seq>0);
guardPass=false;await assert.rejects(()=>api.mutate('product_edit',{id:1},null,()=>guardPass),/changed/);guardPass=true;
behavior='new-account';await assert.rejects(()=>api.rpc('account_coupons'),/changed/);behavior='switch';await assert.rejects(()=>api.rpc('account_coupons'),/changed/);assert.equal(registry.activeStore().id,'b');assert.equal(loggedOut,0);
behavior='ok';await assert.rejects(()=>api.rpc('controller_ai_usage_report'),/primary/);await api.rpc('account_coupons');assert(requests.at(-2).url.endsWith('controller_connector_identity'));
behavior='bad-proof';await assert.rejects(()=>api.rpc('account_coupons'),/compatibility/);assert.equal(loggedOut,1);assert.equal(cleared,1);assert.equal(state.role,null);assert.equal(session,false);
console.log('PASS trusted registry, Main owner identity and cache/scope, binding without tokens, Market allowlist/credentials, idempotency, late account/store switch and secondary compatibility');
