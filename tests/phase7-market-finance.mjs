import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href:'@electric-sql/pglite');const db=new PGlite();await db.waitReady;
const read=f=>readFileSync(new URL('../backend/reference-market/'+f+'.sql',import.meta.url),'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 await db.exec(read('schema'));await db.exec(read('public_catalog'));await db.exec("insert into commerce_lab.templates select n,'Synthetic SKU '||n,'fixture',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");for(const f of ['account_auth','account_checkout','phase1_fulfillment','phase2_variants','phase2_coupons','controller_agent_order_guard','controller_finance'])await db.exec(read(f));
 await db.exec(`insert into auth.users values('00000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),('00000000-0000-4000-8000-000000000002','buyer@example.invalid',now(),'{}');insert into commerce_lab.account_admins values('00000000-0000-4000-8000-000000000001');`);
 const auth=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000000${id}',false);`);
 const one=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];const key=n=>'11000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const coupon=(p,k)=>one('select public.account_coupon_save($1::jsonb,$2::uuid)',[JSON.stringify(p),k]);const ordinary=(op,p,k)=>one('select public.account_action($1,$2::jsonb,$3::uuid)',[op,JSON.stringify(p),k]);
 const guard=(op,p,e,k)=>one('select public.account_agent_order($1,$2::jsonb,$3::jsonb,$4::uuid)',[op,JSON.stringify(p),JSON.stringify(e),k]);const snapshot=()=>one('select public.account_snapshot()');const expected=o=>Object.fromEntries(['status','paid','fulfillment_version','fulfillment_status','refund_status','fulfillment_events'].map(k=>[k,o[k]]));

 const report=()=>one("select public.controller_finance_report(7)");
 const cost=(product,revision,value)=>one("select public.controller_cost_save($1,$2,$3::numeric)",[product,revision,value]);
 const expense=(k,day,amount)=>one("select public.controller_expense_add($1::uuid,$2::date,'rent','Synthetic expense',$3::numeric)",[k,day,amount]);
 async function paidOrder(n){await auth(2);const payload={items:[{id:1,quantity:1,price:501,variant_family:null,variant_size:null,variant_color:null}],payment_method:'cod_preview',delivery_address:{name:'Synthetic buyer',phone:'01700000000',district:'Dhaka',area:'Sample area',street:'Synthetic sample street',postal:'',notes:''},preview_ack:true,fulfillment_version:1,delivery_fee_quote:60};const r=await ordinary('checkout',payload,key(n));await auth(1);for(const [i,op] of ['confirm','pack','ship','deliver','pay'].entries()){const order=(await snapshot()).orders.find(o=>o.id===r.order_id);await guard(op,{order_id:r.order_id},expected(order),key(n+i+1));}return r.order_id;}
 await auth(1);const today=await one("select timezone('Asia/Dhaka',now())::date::text");let c=await cost(1,0,100.25);assert.equal(c.revision,1);
 const known=await paidOrder(10);let f=await report();assert.equal(f.net_sales,501);assert.equal(f.delivery_fees,60);assert.equal(f.known_cogs,100.25);assert.equal(f.net_result,460.75);
 c=await cost(1,1,125.50);assert.equal(c.revision,2);await assert.rejects(()=>cost(1,1,125));assert.equal((await report()).known_cogs,100.25);
 assert.deepEqual(await expense(key(30),today,50.25),await expense(key(30),today,50.25));await assert.rejects(()=>expense(key(30),today,51));f=await report();assert.equal(f.expenses,50.25);assert.equal(f.net_result,410.5);
 await one("select public.controller_expense_void($1::uuid)",[key(30)]);f=await report();assert.equal(f.expenses,0);assert.equal(f.expense_count,1);assert.equal(f.expense_rows[0].voided,true);
 await cost(1,2,null);const unknown=await paidOrder(40);f=await report();assert.equal(f.net_sales,1002);assert.equal(f.known_cogs,100.25);assert.equal(f.missing_cost_units,1);assert.equal(f.net_result,null);
 await cost(1,3,99);assert.equal((await report()).missing_cost_units,1);
 await auth(2);await assert.rejects(()=>report(),/administrator/);await assert.rejects(()=>cost(1,4,5),/administrator/);await assert.rejects(()=>expense(key(70),today,50),/administrator/);
 await ordinary('request_return',{order_id:known},key(71));await auth(1);f=await report();assert.equal(f.return_orders,1);assert.equal(f.net_result,null);
 console.log('PASS actual isolated Market finance: exact order-time cost, historical unknown, stale revision, expense idempotency/void audit, role denial, return result withheld');
}finally{await db.close()}
