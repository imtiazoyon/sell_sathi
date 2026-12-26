// Historical end-to-end protocol fixture for Android Java repositories + the archived Main web client.
// It never calls hosted Supabase or Cloudflare. Requires local JDK, JSON_JAR and WEB_ROOT.
import { PGlite } from "@electric-sql/pglite";
import { createRequire } from "node:module";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium: pw } = require("playwright");
const chromium = (await import("@sparticuz/chromium")).default;
assert(
  process.env.JSON_JAR && process.env.WEB_ROOT,
  "Set JSON_JAR and WEB_ROOT to a matching historical Main web checkout; see docs/android/development.md",
);
const src = "app/src/main/java/com/salessathi/frontend/online";
const work = fs.mkdtempSync(path.join(os.tmpdir(), "ss-cross-client-"));
const files = ["data", "domain"].flatMap((dir) =>
  fs
    .readdirSync(src + "/" + dir)
    .filter((x) => x.endsWith(".java"))
    .map((x) => src + "/" + dir + "/" + x),
);
execFileSync("javac", [
  "-encoding",
  "UTF-8",
  "--release",
  "8",
  "-cp",
  process.env.JSON_JAR,
  "-d",
  work,
  ...files,
  "tests/android/CrossClientFixture.java",
]);
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,aud text,role text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;grant select,insert,update,delete on storage.objects to anon,authenticated;`);
for (const f of [
  "001_initial.sql",
  "001b_private_schema.sql",
  "002_authenticated_pilot_api.sql",
  "003_product_photos.sql",
  "004_business_agent.sql",
  "006_messenger_inbox_pilot.sql",
])
  await db.exec(
    (f === "001b_private_schema.sql" ? "begin;" : "") +
      fs.readFileSync("backend/migrations/" + f, "utf8") +
      (f === "001b_private_schema.sql" ? "commit;" : ""),
  );
await db.exec(
  `insert into auth.users values('00000000-0000-0000-0000-000000000011','authenticated','authenticated'); set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000011',false);`,
);
const methods = new Set([
  "ss_shops",
  "ss_create_shop",
  "ss_dashboard",
  "ss_save_product",
  "ss_create_order",
  "ss_change_order",
  "ss_agent_snapshot",
  "ss_agent_set_rules",
  "ss_agent_run",
  "ss_messenger_status",
  "ss_messenger_threads",
  "ss_messenger_history",
]);
async function rpc(name, args = {}) {
  assert(methods.has(name));
  const entries = Object.entries(args);
  assert(entries.every(([k]) => /^p_[a-z_]+$/.test(k)));
  return (
    await db.query(
      "select public." +
        name +
        "(" +
        entries.map(([k], i) => k + "=> $" + (i + 1)).join(",") +
        ") as v",
      entries.map(([k, v]) => (k === "p_items" ? JSON.stringify(v) : v)),
    )
  ).rows[0].v;
}
async function request(path, headers, args) {
  if (path === "/auth/v1/token")
    return {
      access_token: "fixture-token",
      refresh_token: "fixture-refresh",
      expires_in: 3600,
    };
  if (path === "/auth/v1/logout") return {};
  assert.equal(headers.authorization, "Bearer fixture-token");
  assert(path.startsWith("/rest/v1/rpc/"));
  return rpc(path.split("/").at(-1), args);
}
const server = http.createServer(async (req, res) => {
  try {
    let buf = "";
    for await (const c of req) {
      buf += c;
      if (buf.length > 200000) throw Error("fixture body limit");
    }
    const data = await request(
      new URL(req.url, "http://127.0.0.1").pathname,
      req.headers,
      buf ? JSON.parse(buf) : {},
    );
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  } catch (e) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ code: e.code || "P0001", message: e.message }));
  }
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});
const origin = "http://127.0.0.1:" + server.address().port;
function java(mode) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "java",
      [
        "-cp",
        work + path.delimiter + process.env.JSON_JAR,
        "com.salessathi.frontend.online.data.CrossClientFixture",
        origin,
        mode,
      ],
      { stdio: ["ignore", "inherit", "inherit"] },
    );
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(Error("Java fixture exit " + code)),
    );
  });
}
let browser;
try {
  await java("create");
  browser = await pw.launch({
    executablePath: await chromium.executablePath(),
    args: [...chromium.args, "--no-proxy-server"],
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let out = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin !== origin) {
      out.push(u.origin);
      await route.abort();
      return;
    }
    if (
      u.pathname.startsWith("/auth/v1/") ||
      u.pathname.startsWith("/rest/v1/rpc/")
    ) {
      try {
        return route.fulfill({
          status: 200,
          json: await request(u.pathname, req.headers(), req.postDataJSON()),
        });
      } catch (e) {
        return route.fulfill({
          status: 400,
          json: { message: e.message, code: e.code || "P0001" },
        });
      }
    }
    const file = u.pathname === "/" ? "live.html" : u.pathname.slice(1);
    assert(["live.html", "live.js", "agent.js", "messenger-inbox.js"].includes(file));
    const body = fs
      .readFileSync(path.join(process.env.WEB_ROOT, "web", file), "utf8")
      .replace(/https:\/\/gkugkjjgjamxqbfmbfzn\.supabase\.co/g, origin)
      .replace(/sb_publishable_[A-Za-z0-9_-]+/g, "fixture-public-key");
    assert(!body.includes(".supabase.co"), "No hosted endpoint");
    await route.fulfill({
      status: 200,
      contentType: file.endsWith(".js")
        ? "application/javascript"
        : "text/html",
      body,
      headers: {
        "Content-Security-Policy":
          "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' blob: data:",
      },
    });
  });
  const idle = () =>
    page.waitForFunction(() => !document.body.hasAttribute("aria-busy"));
  const click = async (sel) => {
    await page.locator(sel).filter({ visible: true }).first().click();
    await idle();
  };
  await page.goto(origin + "/");
  await page.locator("#auth-form [name=email]").fill("fixture@example.invalid");
  await page.locator("#auth-form [name=password]").fill("synthetic-password");
  await click("#auth-submit");
  const shop = (await rpc("ss_shops"))[0].id;
  let d = await rpc("ss_dashboard", { p_shop: shop });
  assert.equal(d.sales_paisa, 90100);
  assert.equal(d.products[0].stock, 1);
  await click("[data-page=orders]");
  const id = d.orders[0].id;
  await page.getByText("Fictional buyer", { exact: false }).first().waitFor();
  await click('[data-order="' + id + '"][data-action=cancel]');
  d = await rpc("ss_dashboard", { p_shop: shop });
  assert.equal(d.sales_paisa, 0);
  assert.equal(d.products[0].stock, 3);
  assert.equal(d.orders[0].status, "cancelled");
  assert.deepEqual(out, []);
  assert.deepEqual(errors, []);
  await java("verify");
  await db.exec("reset role");
  await db.query("insert into salessathi.messenger_connections(page_id,shop_id,enabled) values ('1001',$1,true)",[shop]);
  await db.exec("set role service_role");
  const events=JSON.stringify([{page_id:"1001",message_id:"synthetic-mid",sender_id:"2001",message_text:"বাংলা মেসেজ",sent_ms:1760000000000}]);
  await db.query("select public.ss_messenger_ingest($1::jsonb)",[events]);
  await db.query("select public.ss_messenger_ingest($1::jsonb)",[events]);
  await db.exec("reset role;set role authenticated");
  await java("inbox");
  await click("[data-page=settings]");
  await click("[data-inbox-open]");
  assert.equal(await page.locator("[data-inbox-thread]").count(),1);
  await click("[data-inbox-thread]");
  await page.getByText("বাংলা মেসেজ",{exact:false}).waitFor();
  assert.deepEqual(out, []);
  assert.deepEqual(errors, []);
  console.log("PASS Android Java and real web UI see the same single synthetic Messenger message");
  console.log(
    "PASS: Android Java data layer and actual main web UI share a synthetic SQL database; stock, payment and cancellation synchronize. No hosted traffic.",
  );
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
  await db.close();
  fs.rmSync(work, { recursive: true, force: true });
}
