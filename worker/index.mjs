import {converse,MODEL} from './brain.mjs';
const PROJECTS=Object.freeze({
 main:{base:'https://gkugkjjgjamxqbfmbfzn.supabase.co',key:'sb_publishable_V0D7xZGiLSxvuYZ4d5revw_X6Ey4aOu'},
 market:{base:'https://frbikbjrecggtztnohrg.supabase.co',key:'sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A'}
});
const fail=(status,message)=>Object.assign(Error(message),{status});
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const bearer=(s)=>{if(typeof s!=='string'||!/^Bearer [A-Za-z0-9._-]{10,8192}$/.test(s))throw fail(401,'Please sign in and connect Market');return s};
async function db(project,path,token,body=null,fetcher=fetch){
 const config=PROJECTS[project],res=await fetcher(config.base+path,{method:body===null?'GET':'POST',headers:{apikey:config.key,'Authorization':token,'Content-Type':'application/json'},...(body===null?{}:{body:JSON.stringify(body)})});
 if(!res.ok)throw fail(res.status===401||res.status===403?403:503,'Connection or permission check failed');
 return res.json();
}
async function scope(req,body,fetcher){
 const mainToken=bearer(req.headers.get('Authorization')),marketToken=bearer(req.headers.get('X-Market-Authorization'));
 if(mainToken===marketToken)throw fail(403,'Separate project accounts required');
 if(!/^\d{1,18}$/.test(String(body.shopId??'')))throw fail(400,'Invalid shop');
 const shopId=String(body.shopId);
 const [user,shops]=await Promise.all([db('main','/auth/v1/user',mainToken,null,fetcher),db('main','/rest/v1/rpc/ss_shops',mainToken,{},fetcher)]);
 if(!user?.id||!user?.email_confirmed_at||!user.email||!Array.isArray(shops)||!shops.some(x=>String(x.id)===shopId&&x.role==='owner'))throw fail(403,'Verified shop owner required');
 // Market must be independently authenticated; never forward either token to the other project.
 const [market,main]=await Promise.all([db('market','/rest/v1/rpc/account_snapshot',marketToken,{},fetcher),db('main','/rest/v1/rpc/ss_dashboard',mainToken,{p_shop:shopId},fetcher)]);
 if(market?.role!=='admin'||String(market.email||'').toLowerCase()!==String(user.email).toLowerCase()||main?.role!=='owner'||String(main.shop_id)!==shopId||!Array.isArray(market.products)||!Array.isArray(main.products))throw fail(403,'Verified matching Market administrator required');
 return {uid:user.id,main,market};
}
async function readLimited(req,max=16000){
 if(Number(req.headers.get('Content-Length'))>max)throw fail(413,'Message too large');
 if(!req.body)throw fail(400,'Invalid JSON');
 const reader=req.body.getReader();const decoder=new TextDecoder();let size=0,out='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw fail(413,'Message too large')}out+=decoder.decode(value,{stream:true})}
  return out+decoder.decode();
 }finally{reader.releaseLock()}
}
export function createWorker(fetcher=fetch){
 return {async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(!path.startsWith('/api/agent/'))return env.ASSETS.fetch(req);
  if(path!=='/api/agent/chat')return json({error:'Not found'},404);
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  // Explicit cross-origin browser requests denied. No cookies or CORS;
  // both project bearer credentials are required even for non-browser clients.
  const origin=req.headers.get('Origin'),fetchSite=req.headers.get('Sec-Fetch-Site');
  if((origin&&origin!==new URL(req.url).origin)||fetchSite==='cross-site'||fetchSite==='same-site')return json({error:'Origin denied'},403);
  if(env.AI_DEMO_ENABLED!=='true'||!env.AI||!env.AGENT_LIMITER)return json({error:'AI pilot not enabled. Existing tools remain available.'},503);
  try{
   const raw=await readLimited(req);
   let body;try{body=JSON.parse(raw)}catch{throw fail(400,'Invalid JSON')}
   if(!body||!['owner','customer-preview'].includes(body.mode)||typeof body.message!=='string'||body.message.trim().length<1||body.message.length>1200||body.history!==undefined&&(!Array.isArray(body.history)||body.history.length>6))throw fail(400,'Invalid chat request');
   const {uid,market,main}=await scope(req,body,fetcher);
   // Rate limiting is an additional best-effort protection; provider Free plan hard cap is required.
   if(!(await env.AGENT_LIMITER.limit({key:'owner:'+uid})).success)throw fail(429,'Free demo limit reached. Try again shortly.');
   const result=await converse({provider:params=>env.AI.run(MODEL,params),mode:body.mode,message:body.message,history:body.history,market,main});
   return json(result);
  }catch(e){
   const status=Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:503;
   // Do not echo provider errors, auth tokens, prompts or sample customer data.
   return json({error:status===503?'AI temporarily unavailable or free quota reached. No action taken.':e.message||'Request failed'},status);
  }
 }};
}
export default createWorker();
