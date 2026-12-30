import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {chromium as pw} from "playwright";
const chromium=process.env.COMMERCE_CHROMIUM?null:(await import("@sparticuz/chromium")).default;
import {PGlite} from "@electric-sql/pglite";
import {handle} from "../supabase/functions/salessathi-meta-verify/handler.js";
import {storeInbound} from "../supabase/functions/salessathi-meta-verify/inbox.js";
const db=new PGlite();
try {
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,aud text,role text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;`);
for(const f of ["001_initial.sql","001b_private_schema.sql","002_authenticated_pilot_api.sql","006_messenger_inbox_pilot.sql"]){
  await db.exec((f==="001b_private_schema.sql"?"begin;":"")+readFileSync("backend/migrations/"+f,"utf8")+(f==="001b_private_schema.sql"?"commit;":""));
}
const owner="00000000-0000-0000-0000-000000000001",other="00000000-0000-0000-0000-000000000002";
const who=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false)`);
const rpc=async(sql,args=[]) => (await db.query(sql,args)).rows[0].v;
await db.exec(`insert into auth.users values('${owner}','authenticated','authenticated'),('${other}','authenticated','authenticated');`);
await who(owner);const shop=await rpc("select public.ss_create_shop('Own test') as v");
await who(other);const otherShop=await rpc("select public.ss_create_shop('Other test') as v");
await db.exec("reset role");
await db.query("insert into salessathi.messenger_connections(page_id,shop_id,enabled) values ('1001',$1,true),('1002',$2,false)",[shop,otherShop]);
const env=k=>({META_VERIFY_TOKEN:"synthetic-verify-token-for-tests",META_APP_SECRET:"synthetic-secret-for-testing-only",SUPABASE_URL:"https://synthetic.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"synthetic-private-key"}[k]);
let logs=[],fail=false;
const writer=async (url,init)=>{
  assert.equal(url,"https://synthetic.supabase.co/rest/v1/rpc/ss_messenger_ingest");
  assert.equal(init.headers.apikey,"synthetic-private-key");
  if(fail)return new Response("unavailable",{status:503});
  await db.exec("reset role;set role service_role");
  try {
    const v=await rpc("select public.ss_messenger_ingest($1::jsonb) as v",[JSON.stringify(JSON.parse(init.body).p_events)]);
    return Response.json(v);
  } finally {await db.exec("reset role");}
};
const post=async (event,invalid=false)=>{
  const body=JSON.stringify(event),signature=createHmac("sha256",env("META_APP_SECRET")).update(body).digest("hex");
  return handle(new Request("https://example.test/webhook",{method:"POST",body,headers:{"x-hub-signature-256":"sha256="+(invalid?"0".repeat(64):signature)}}),env,s=>logs.push(s),events=>storeInbound(events,env,writer));
};
const msg=(page,mid,customer="2001",text="PRIVATE_TEXT")=>({sender:{id:customer},recipient:{id:page},timestamp:1760000000000,message:{mid,text}});
const event=(page,messaging)=>({object:"page",entry:[{id:page,messaging}]});
assert.equal((await post(event("1001",[msg("1001","m1")]),true)).status,401);
assert.equal((await post(event("1001",[msg("1001","m1"),msg("1001","m1"),msg("1001","m2","2002","বাংলা টেস্ট"),msg("1002","wrong-recipient"),{...msg("1001","echo"),message:{mid:"echo",text:"echo",is_echo:true}},msg("1001","self","1001")]))).status,200);
assert.equal((await post(event("1001",[msg("1001","m1")]))).status,200);
assert.equal((await post(event("1002",[msg("1002","disabled")]))).status,200);
assert.equal((await post(event("9999",[msg("9999","unmapped")]))).status,200);
assert.equal((await post({object:"instagram",entry:[{id:"1001",messaging:[msg("1001","ig")]}]})).status,200);
await who(owner);
assert.deepEqual(await rpc("select public.ss_messenger_status($1) as v",[shop]),[{page_id:"1001",enabled:true}]);
const threads=await rpc("select public.ss_messenger_threads($1) as v",[shop]);
assert.equal(threads.length,2);assert(threads.some(t=>t.message_text==="বাংলা টেস্ট"));
const history=await rpc("select public.ss_messenger_history($1,'1001','2001',null) as v",[shop]);
assert.equal(history.length,1);assert.equal(history[0].message_text,"PRIVATE_TEXT");
await assert.rejects(rpc("select public.ss_messenger_threads($1) as v",[otherShop]),/Shop access denied/);
await assert.rejects(rpc("select public.ss_messenger_ingest('[]') as v"),/permission denied/);
await who(other);
assert.deepEqual(await rpc("select public.ss_messenger_threads($1) as v",[otherShop]),[]);
await assert.rejects(rpc("select public.ss_messenger_history($1,'1001','2001',null) as v",[otherShop]),/Page access denied/);
await assert.rejects(rpc("select public.ss_messenger_threads($1) as v",[shop]),/Shop access denied/);
await db.exec("reset role;set role anon");
await assert.rejects(rpc("select public.ss_messenger_threads($1) as v",[shop]),/permission denied/);
fail=true;assert.equal((await post(event("1001",[msg("1001","m3")]))).status,503);
fail=false;assert.equal((await post(event("1001",[msg("1001","m3")]))).status,200);
await who(owner);
assert.equal((await rpc("select public.ss_messenger_history($1,'1001','2001',null) as v",[shop])).length,2);
assert(!logs.join(" ").includes("PRIVATE_TEXT"));assert(!logs.join(" ").includes("synthetic-private-key"));
// Browser uses the actual web assets and scoped RPCs against this same synthetic database.
const browser=await pw.launch({executablePath:process.env.COMMERCE_CHROMIUM||await chromium.executablePath(),args:chromium?.args||["--no-sandbox","--disable-dev-shm-usage"],headless:true});
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  let errors=[],outside=[];
  page.on("pageerror",e=>errors.push(e.message));
  const origin="https://fixture.test";
  const allowed=new Set(["ss_shops","ss_dashboard","ss_messenger_status","ss_messenger_threads","ss_messenger_history"]);
  await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin){outside.push(url.origin);return route.abort()}
    if(url.pathname.startsWith("/auth/v1/token"))return route.fulfill({status:200,json:{access_token:"fixture",refresh_token:"fixture",expires_in:3600}});
    if(url.pathname==="/auth/v1/user")return route.fulfill({status:200,json:{id:owner,email:"synthetic@example.invalid",email_confirmed_at:"2026-01-01T00:00:00Z"}});
    if(url.pathname.startsWith("/auth/v1/logout"))return route.fulfill({status:200,json:{}});
    if(url.pathname.startsWith("/rest/v1/rpc/")){
      assert.equal(req.headers().authorization,"Bearer fixture");
      const name=url.pathname.split("/").at(-1);
      assert(allowed.has(name));
      const args=Object.entries(req.postDataJSON()||{});
      assert(args.every(([k])=>/^p_[a-z_]+$/.test(k)));
      try {
        await who(owner);
        const result=await rpc("select public."+name+"("+args.map(([k],i)=>k+"=>$"+(i+1)).join(",")+") as v",args.map(e=>e[1]));
        return route.fulfill({status:200,json:result});
      } catch(e){return route.fulfill({status:400,json:{message:e.message}})}
    }
    const f=url.pathname==="/"?"live.html":url.pathname.slice(1);
    assert(/^(?:[a-z][a-z0-9-]*\/)*[a-z][a-z0-9-]*\.(?:html|js|css|svg)$/.test(f));
    return route.fulfill({status:200,contentType:f.endsWith(".js")?"application/javascript":f.endsWith(".css")?"text/css":"text/html",
      body:readFileSync("web/"+f,"utf8").replace(/https:\/\/gkugkjjgjamxqbfmbfzn\.supabase\.co/g,origin),
      headers:{"Content-Security-Policy":"default-src 'self' data: blob:;style-src 'self' 'unsafe-inline';script-src 'self';connect-src 'self';img-src 'self' data: blob:"}});
  });
  const idle=()=>page.locator("body[aria-busy=true]").waitFor({state:"hidden"});
  await page.goto(origin+"/");await page.locator("#auth-form [name=email]").fill("synthetic@example.invalid");await page.locator("#auth-form [name=password]").fill("synthetic-password");
  await page.locator("#auth-submit").click();await idle();
  await page.locator('[data-page=settings]').click();await idle();
  await page.locator('[data-page=inbox]').click();await idle();if((await page.locator('[data-inbox-channel=meta]').getAttribute('aria-selected'))!=='true'){await page.locator('[data-inbox-channel=meta]').click();await idle();}
  assert.equal(await page.locator('[data-inbox-thread]').count(),2);
  await page.getByRole("button",{name:/বাংলা টেস্ট/}).click();await idle();
  assert(await page.getByText("বাংলা টেস্ট",{exact:false}).isVisible());
  await page.locator('[data-inbox-back]').click();await page.locator('[data-inbox-refresh]').click();await idle();assert.equal(await page.locator('[data-inbox-thread]').count(),2);
  await page.locator('[data-inbox-thread]').first().click();await idle();
  assert.equal(await page.locator('[data-inbox-back]').count(),1);
  await page.locator('[data-page=settings]').click();await idle();
  assert.equal(await page.locator('[data-inbox-thread]').count(),0);
  await page.locator('[data-page=inbox]').click();await idle();if((await page.locator('[data-inbox-channel=meta]').getAttribute('aria-selected'))!=='true'){await page.locator('[data-inbox-channel=meta]').click();await idle();}
  assert.equal(await page.locator('[data-inbox-thread]').count(),2);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await page.locator('[data-page=settings]').click();await idle();
  await page.locator('[data-logout]:visible').first().click();await idle();
  assert.equal(await page.locator('[data-inbox-thread]').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log("PASS actual 390px web login, settings, inbox, conversation, refresh, navigation, logout, no hosted traffic");
}finally{await browser.close()}
console.log("PASS: signed webhook > actual PostgreSQL > shop inbox; retries, UTF8, entry/recipient mismatch, echo, unknown/disabled page, Instagram, tenant and anon denied, service-only ingest, storage retry, no message/secret logs");
} finally {await db.close();}
