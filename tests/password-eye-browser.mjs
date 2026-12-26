import fs from 'node:fs';import {fileURLToPath} from 'node:url';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';
import {chromium} from 'playwright';
if(!process.env.MARKET_SOURCE)throw Error('Set MARKET_SOURCE to the Market checkout');
const roots={controller:fileURLToPath(new URL('../web',import.meta.url)),market:path.join(process.env.MARKET_SOURCE,'web')};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost');const [,kind,...parts]=url.pathname.split('/');
 const file=path.join(roots[kind]??'/nonexistent',parts.join('/')||'index.html');
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 const ext=path.extname(file);res.setHeader('content-type',ext==='.js'?'text/javascript':ext==='.css'?'text/css':'text/html');res.end(fs.readFileSync(file));});
await new Promise(r=>server.listen(39162,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM || await (await import('@sparticuz/chromium')).default.executablePath(),args:['--no-sandbox','--disable-dev-shm-usage']});
try{for(const width of [320,390,1200]){
 const page=await browser.newPage({viewport:{width,height:900}});
 await page.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'[]'}));
 await page.goto('http://127.0.0.1:39162/controller/index.html'); 
 const input=page.locator('#auth-form input[name=password]'),eye=page.locator('#auth-form .password-eye').first();
 await eye.waitFor();assert.equal(await page.locator('#password-hint').isVisible(),false);await input.fill('sample-pass-123');assert.equal(await input.getAttribute('type'),'password');
 await eye.click();assert.equal(await input.getAttribute('type'),'text');assert.equal(await input.inputValue(),'sample-pass-123');
 await eye.click();assert.equal(await input.getAttribute('type'),'password');assert.equal(await eye.getAttribute('aria-pressed'),'false');
 const size=await eye.boundingBox();assert.ok(size.width>=44&&size.height>=44);
 await eye.click();await page.locator('#auth-switch').click();assert.equal(await input.getAttribute('type'),'password');
 assert.equal(await page.locator('#confirm-label').isVisible(),true);assert.equal(await page.locator('#password-hint').isVisible(),true);assert.equal(await page.locator('#auth-form .password-eye').count(),2);
 const confirm=page.locator('#auth-form input[name=confirm]');await confirm.fill('second-pass-123');await page.locator('#auth-form .password-eye').nth(1).click();assert.equal(await confirm.getAttribute('type'),'text');assert.equal(await input.getAttribute('type'),'password');
 await page.locator('#auth-switch').click();assert.equal(await confirm.getAttribute('type'),'password');assert.equal(await page.locator('#auth-form .password-eye').nth(1).isVisible(),false);
 await page.goto('http://127.0.0.1:39162/controller/staff-portal.html');const staff=page.locator('#staff-login .password-eye');await staff.waitFor();await page.locator('#staff-login input[name=password]').fill('sample-pass-123');await staff.click();assert.equal(await page.locator('#staff-login input[name=password]').getAttribute('type'),'text');await staff.click();
 await page.goto('http://127.0.0.1:39162/market/index.html');await page.locator('[data-nav=login]').first().click();
 const market=page.locator('.auth-portal input[name=password]'),me=page.locator('.auth-portal .password-eye').first();await me.waitFor();await market.fill('sample-pass-123');await me.click();assert.equal(await market.getAttribute('type'),'text');await me.click();assert.equal(await market.getAttribute('type'),'password');
 await page.locator('[data-auth-mode=register]').click();assert.equal(await page.locator('.auth-portal .password-eye').count(),2);assert.equal(await page.locator('.auth-portal input[name=password]').getAttribute('type'),'password');
 console.log('PASS',width,'Controller / staff / Market login + registration, mask/value/44px');
 await page.close();
}}finally{await browser.close();server.close();}
