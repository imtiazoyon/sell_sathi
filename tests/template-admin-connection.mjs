import assert from 'node:assert/strict';
import {createTemplateAdminConnection,adminEmail,adminStores} from '../web/modules/controller/typed/template-admin-connection.js';
const token=id=>'header.'+Buffer.from(JSON.stringify({session_id:id})).toString('base64url')+'.signature';
let owner={uid:'main-owner',shop:'1',token:token('main-session')},time=1000,active=new Map(),log=[],counter=0;
const storage=new Map();
const p=createTemplateAdminConnection({base:'https://market.example.invalid',key:'public-key',owner:async()=>owner,now:()=>time,storage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetcher:async(url,o)=>{
 const data=JSON.parse(o.body);const path=new URL(url).pathname,auth=o.headers.Authorization?.slice(7),entry=active.get(auth);
 assert.equal(new URL(url).origin,'https://market.example.invalid');
 assert.notEqual(auth,owner.token);
 log.push({path,data,auth});
 if(path==='/auth/v1/token'){
  let s;
  if(url.includes('grant_type=password')){
   if(data.password!=='fixture-password')return Response.json({error_code:'invalid_credentials'},{status:400});
   s=Number(data.email.match(/fixture([1-8])@/)?.[1]||0)-1;
  }else{s=active.get(data.refresh_token)?.s;if(s===undefined)return Response.json({error_code:'refresh_token_not_found'},{status:400})}
  const a='access-'+(++counter),r='refresh-'+counter;active.set(a,{s});active.set(r,{s});return Response.json({access_token:a,refresh_token:r,expires_in:120});
 }
 if(path==='/auth/v1/logout'){active.delete(auth);return new Response(null,{status:204})}
 const s=adminStores.findIndex(([id])=>path.endsWith('ss_'+id+'_account_v1'));
 assert.equal(data.p_slug,'ss-demo-'+adminStores[s][0]);
 if(!entry)return Response.json({code:'42501'},{status:403});
 if(data.p_action==='session')return Response.json({verified:true,owner:entry.s===s});
 if(entry.s!==s)return Response.json({code:'42501'},{status:403});
 return Response.json({store:s,action:data.p_action});
}});
const yes=()=>true;
assert.equal(adminEmail('imtiazahmedoyon21'),'imtiazahmedoyon21@example.invalid');
assert.equal(adminEmail('Actual@Domain.com'),'actual@domain.com');
assert.equal(adminEmail('imtiazahmedoyon21@gmail.com'),'imtiazahmedoyon21@gmail.com');
for(const [i,[store]] of adminStores.entries()){
 await p.connect(store,'fixture'+(i+1)+'@example.invalid','fixture-password',yes);
 assert.equal((await p.action(store,'seller_catalog',{},yes)).store,i);
}
assert.equal((await p.list(yes)).length,8);
assert(!JSON.stringify([...storage.values()]).includes('fixture-password'));
await assert.rejects(p.connect('boutique','fixture2@example.invalid','fixture-password',yes),/Admin account/);
await assert.rejects(p.connect('boutique','fixture1@example.invalid','incorrect',yes));
assert.equal((await p.action('boutique','seller_catalog',{},yes)).store,0);
await assert.rejects(p.action('invalid','seller_catalog',{},yes));
await assert.rejects(p.action('boutique','unapproved',{},yes));
await assert.rejects(p.action('boutique','seller_catalog',{},()=>false));
time=1200;
assert.equal((await p.action('boutique','seller_catalog',{},yes)).store,0);
assert(log.some(x=>x.data.refresh_token));
await p.disconnect('boutique',yes);assert.equal((await p.list(yes)).length,7);
await assert.rejects(p.action('boutique','seller_catalog',{},yes));
owner={...owner,token:token('new-main-session')};assert.deepEqual(await p.list(yes),[]);
await p.connect('boutique','fixture1@example.invalid','fixture-password',yes);p.clear();assert.deepEqual(await p.list(yes),[]);
console.log('PASS eight scoped admin logins, wrong store/password, separate identity, refresh, disconnect, logout, no stored passwords');
