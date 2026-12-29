import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {pathToFileURL} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href:'@electric-sql/pglite');const db=new PGlite();await db.waitReady;
const read=f=>readFileSync(new URL('../backend/reference-market/'+f+'.sql',import.meta.url),'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
 await db.exec(read('schema'));await db.exec(read('public_catalog'));await db.exec("insert into commerce_lab.templates select n,'Synthetic SKU '||n,'fixture',500+n,10,0,0,'','fixture',n,1 from generate_series(1,500)n");await db.exec(read('account_auth'));await db.exec(read('controller_bulk_catalog'));
 await db.exec(`insert into auth.users values('00000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{}'),('00000000-0000-4000-8000-000000000002','buyer@example.invalid',now(),'{}');insert into commerce_lab.account_admins values('00000000-0000-4000-8000-000000000001');`);
 const auth=async id=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-00000000000${id}',false);`);
 const call=async(rows,k)=>(await db.query('select public.account_bulk_catalog($1::jsonb,$2::uuid) as result',[JSON.stringify(rows),k])).rows[0].result;
 const key=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const row=(id,rev=1,expected=10,stock=9,price=600)=>({id,revision:rev,title:'Synthetic changed '+id,category:'fixture',description:'fixture',price,stock,active:true,expected_stock:expected});
 await auth(1);const added={id:null,revision:null,title:'Synthetic new',category:'fixture',description:'new',price:42,stock:4,active:true,expected_stock:null};const batch=[row(1),added];const r=await call(batch,key(1));assert.deepEqual(r,{updated:1,created:1,skipped:0});assert.deepEqual(await call(batch,key(1)),r);await assert.rejects(()=>call([row(1,2,9,8)],key(1)),/Request key reused/);
 // A stale second row rejects the first mutation atomically.
 await assert.rejects(()=>call([row(2),row(1,1,10)],key(2)),/changed/);await db.exec('reset role');assert.equal((await db.query('select stock from commerce_lab.products where id=2')).rows[0].stock,10);
 await auth(2);await assert.rejects(()=>call([row(2)],key(3)),/admin access/);await auth(1);await assert.rejects(()=>call([row(2),row(2)],key(4)),/Duplicate/);
 // Actual deployed SQL limit, intentionally not changed: oversized legacy catalog also rejects bulk update.
 await db.exec('reset role');await db.exec("insert into commerce_lab.products(workspace,id,title,category,price,stock) select workspace,n,'Large synthetic','fixture',1,1 from commerce_lab.account_store cross join generate_series(502,551)n");await auth(1);await assert.rejects(()=>call([row(2)],key(5)),/Demo product limit/);

 await db.exec('reset role');await db.exec(readFileSync(new URL('../backend/candidate-market/bulk_update_only_oversized.sql',import.meta.url),'utf8'));
 await auth(1);const update=await call([row(2)],key(5));assert.deepEqual(update,{updated:1,created:0,skipped:0});assert.deepEqual(await call([row(2)],key(5)),update);
 await assert.rejects(()=>call([added],key(6)),/Demo product limit/);
 await assert.rejects(()=>call([row(3),row(2,1,10)],key(7)),/changed/);
 await auth(2);await assert.rejects(()=>call([row(3)],key(8)),/admin access/);
 await db.exec('reset role');assert.equal((await db.query('select stock from commerce_lab.products where id=3')).rows[0].stock,10);assert.equal((await db.query('select count(*)::int as n from commerce_lab.products where deleted_at is null')).rows[0].n,551);
 console.log('PASS existing oversized catalog blocked by old SQL; candidate updates existing SKU only, creation still capped, stale transaction rollback, replay and role guard. Not deployed.');
}finally{await db.close();}
