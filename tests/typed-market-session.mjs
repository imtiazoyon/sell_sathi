import assert from 'node:assert/strict';
import {createMarketSession,AuthError,friendly} from '../web/modules/controller/typed/market-session-runtime.js';
const connectors={market:{id:'market',base:'https://a.invalid',key:'public-a'},second:{id:'second',base:'https://b.invalid',key:'public-b'}};
let current='market',epoch=0,stored=null,session=null,gen=0,now=100,requests=[],mode='normal',release=null;
const jwt=id=>'x.'+Buffer.from(JSON.stringify({sub:id})).toString('base64url')+'.x';
const response=(data,status=200)=>new Response(JSON.stringify(data),{status});
const engine=createMarketSession({
 connector:()=>connectors[current],primary:()=> 'market',fingerprint:()=>current+'-finger',epoch:()=>epoch,sameStore:(id,e)=>current===id&&epoch===e,
 read:()=>stored,write:s=>stored=s,now:()=>now,redirect:()=> 'https://example.com/',reload:()=>{},lock:fn=>fn(),changed:(s,g)=>{session=s;gen=g},
 fetcher:async(url,init)=>{requests.push({url,headers:init.headers,body:init.body});const captured=current;
 if(url.includes('grant_type=refresh_token')){
  if(mode==='pending')await new Promise(r=>release=r);
  if(mode==='transient')return response({message:'temporary'},503);
  if(mode==='invalid')return response({error_code:'refresh_token_not_found'},401);
  return response({access_token:jwt(captured),refresh_token:'ref-new-'+captured,expires_in:120});
 }
 if(url.includes('grant_type=password'))return response({access_token:jwt(captured),refresh_token:'ref-'+captured,expires_in:120});
 if(url.includes('/signup'))return response(mode==='unexpected-signup'?{access_token:'bad'}:{user:{id:'fixture'}});
 return response({});
 }});
await engine.signIn('fixture@example.invalid','fixture-password');assert.equal(session.store_id,'market');assert.equal(session.store_fingerprint,'market-finger');assert.equal(await engine.currentAccess(),jwt('market'));
await engine.signUp('Sample','fixture@example.invalid','fixture-password');assert.equal(stored.access_token,jwt('market'));assert.equal(JSON.parse(requests.at(-1).body).data.name,'Sample');assert(!Object.hasOwn(JSON.parse(requests.at(-1).body),'role'));
mode='unexpected-signup';await assert.rejects(()=>engine.signUp('Sample','fixture@example.invalid','fixture-password'),e=>e instanceof AuthError&&e.code==='verification_disabled');
mode='transient';now=300;await assert.rejects(()=>engine.currentAccess(),e=>e.status===503);assert.equal(stored.refresh_token,'ref-market');
mode='normal';const before=requests.length;await Promise.all([engine.currentAccess(),engine.currentAccess()]);assert.equal(requests.length,before+1);assert.equal(stored.refresh_token,'ref-new-market');
mode='pending';now=500;const late=engine.currentAccess();await new Promise(r=>setTimeout(r,0));assert(release);
current='second';epoch++;engine.storeChanged();assert.equal(session,null);await engine.logoutAccount();assert.equal(stored.store_id,'market');mode='normal';await engine.signIn('fixture@example.invalid','fixture-password');release();await assert.rejects(late,/Store connection changed/);assert.equal(stored.store_id,'second');assert.equal(stored.access_token,jwt('second'));assert.equal(requests.at(-1).headers.apikey,'public-b');
mode='pending';now=700;const onLogout=engine.currentAccess();await new Promise(r=>setTimeout(r,0));await engine.logoutAccount();release();await assert.rejects(onLogout);assert.equal(stored,null);
assert.equal(engine.handleRedirect('#access_token=a&refresh_token=b&type=recovery','',()=>{}),'recovery');assert.equal(stored.recovery,true);mode='normal';await engine.updatePassword('synthetic-new-pass');assert.equal(stored,null);
assert.equal(engine.handleRedirect('#error=expired','',()=>{}),'error');assert.match(friendly(new AuthError('bad','invalid_credentials',400)),/Incorrect/);
mode='normal';await engine.signIn('fixture@example.invalid','fixture-password');now=900;mode='invalid';await assert.rejects(()=>engine.currentAccess());assert.equal(stored,null);
console.log('PASS Market auth runtime: separate store envelope and header, verification guard, transient refresh, dedup, store switch/late logout, recovery and invalidation');
