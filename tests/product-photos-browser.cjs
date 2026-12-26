const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert');
(async()=>{
const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
try{
 const page=await b.newPage({viewport:{width:390,height:844}});const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNg+M8AAAICAQB7CYF4AAAAAElFTkSuQmCC','base64');
 let data={shop_id:1,role:'owner',sales_paisa:0,products:[],orders:[]},stored=null,uploads=0;
 await page.route('https://sales.test/**',async route=>{const p=new URL(route.request().url()).pathname;const file=p==='/'?'/index.html':p;await route.fulfill({contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html',body:fs.readFileSync('web'+file)})});
 await page.route('https://gkugkjjgjamxqbfmbfzn.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.includes('/storage/v1/object/')){
   assert(req.headers()['authorization']==='Bearer dummy');assert(p.endsWith('/1/7.jpg'));
   if(req.method()==='POST'){assert(req.headers()['content-type']==='image/jpeg');assert(req.headers()['x-upsert']==='true');stored=req.postDataBuffer();assert(stored.length<=1048576);assert(stored[0]===255&&stored[1]===216);uploads++;data.products[0].photo_path='1/7.jpg';return route.fulfill({headers,json:{Key:'1/7.jpg'}})}
   return route.fulfill({headers,contentType:'image/jpeg',body:stored});
  }
  if(p==='/auth/v1/token')return route.fulfill({headers,json:{access_token:'dummy',refresh_token:'dummy',expires_in:3600}});
  const name=p.split('/').at(-1);
  if(name==='ss_shops')return route.fulfill({headers,json:[{id:1,name:'Test',role:'owner'}]});
  if(name==='ss_dashboard')return route.fulfill({headers,json:data});
  if(name==='ss_save_product'){const o=req.postDataJSON();data.products=[{id:7,name:o.p_name,price_paisa:o.p_price_paisa,stock:o.p_stock,photo_path:null,active:true}];return route.fulfill({headers,json:7})}
  throw Error(p);
 });
 await page.goto('https://sales.test/');
 await page.locator('#auth-form [name=email]').fill('test@example.invalid');await page.locator('#auth-form [name=password]').fill('password123');await page.locator('#auth-submit').click();
 await page.locator('[data-page=settings]').click();await page.getByText('পুরোনো নিজস্ব দোকানের ডেটা',{exact:true}).click();await page.locator('[data-go=local-products]').click();
 await page.locator('[data-form=product] [name=name]').fill('Test Product');
 await page.locator('[data-form=product] [name=price]').fill('450.50');
 await page.locator('[data-form=product] [name=stock]').fill('3');
 await page.locator('[data-form=product] [name=photo]').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:png});
 await page.locator('[data-form=product] [type=submit]').click();
 await page.locator('.product-photo').waitFor({timeout:10000});await page.locator('.product-photo[src^="blob:"]').waitFor();assert(await page.locator('.product-photo').evaluate(img=>img.naturalWidth>0 || img.decode().then(()=>img.naturalWidth>0)));
 assert.equal(uploads,1);assert.equal(data.products[0].stock,3);
 await page.locator('[data-photo-upload]').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:png});
 await page.locator('#status').filter({hasText:'ছবি সেভ হয়েছে'}).waitFor();
 assert.equal(uploads,2);assert.equal(data.products[0].stock,3);
 await page.locator('[data-page=home]').click();assert.equal(await page.locator('.product-photo').count(),0);
 console.log('PASS mobile web add product + compressed JPEG upload, authenticated image render, replacement, stock unchanged and no legacy product in Home');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
