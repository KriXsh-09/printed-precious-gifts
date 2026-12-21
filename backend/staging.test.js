import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid',true)::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text); alter table storage.objects enable row level security;`);
for (const file of ['staging','phase1','phase2_samples','phase2_samples','phase3','phase4','phase5','phase6','customer_address']) {
  await db.exec(fs.readFileSync(new URL('../supabase/' + file + '.sql', import.meta.url),'utf8'));
}
await db.exec('set role anon');
assert.equal((await db.query('select * from products')).rows.length,4);
await assert.rejects(db.exec('select * from orders'), e => e.code === '42501');
await db.exec(`reset role;
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
set role service_role;
update products set stock=1,size_prices='{"10.5":700}' where id=1;`);
const insert = `insert into orders(user_id,customer_name,mobile_number,address,product_id,
  product_title,price,quantity,selected_size,custom_photo_url,razorpay_order_id)
  values ('00000000-0000-0000-0000-000000000001','test','1234567890','test',1,
  'test',700,1,'10.5"','photo','order_1')`;
const conflict = sql => assert.rejects(db.exec(sql),e=>e.code==='PT409');
await conflict(insert.replace('700','699'));
await conflict(insert.replace('10.5','4'));
await conflict(insert+', '+insert.split('values ')[1]);
await db.exec(insert);
await conflict(insert);
await assert.rejects(db.exec(insert.replace('order_1','order_3')),e=>e.code==='PT423');
await conflict('update products set stock=0 where id=1');
await db.exec("update orders set reserved_until=now()-interval '1 hour'");
await db.exec(insert.replace('order_1','order_2'));
const paid = "update orders set payment_status='paid',status='processing',razorpay_payment_id='pay_test' where razorpay_order_id=";
await conflict(paid+"'order_1'");
const stock = async () => (await db.query('select stock from products where id=1')).rows[0].stock;
for(let i=0;i<2;i++) await db.exec(paid+"'order_2'");
assert.equal(await stock(),0);
for(let i=0;i<2;i++) await db.exec("update orders set status='cancelled' where payment_status='paid'");
assert.equal(await stock(),1);
await db.exec('update products set is_available=false where id=1');
await conflict(insert);

const staff='00000000-0000-0000-0000-000000000001';
const ref='sim_'+'a'.repeat(32);
await db.exec(`reset role;insert into user_roles values('${staff}','admin');
set role service_role;update products set stock=5,is_available=true where id=1`);
for(let i=0;i<3;i++)await db.exec(insert.replace('order_1',ref));
await db.exec(paid+"'"+ref+"'");
const lines=(await db.query("select id from orders where razorpay_order_id='"+ref+"'")).rows;
const act=(n,v,op,amt='null',note='damaged item')=>`select staff_action('${lines[n].id}','${staff}',${v},'${op}','${note}',${amt},'Carrier','ABC123',null)`;
await db.exec(act(2,0,'cancel'));
await conflict(act(2,0,'cancel'));
assert.equal(await stock(),3);
for(const n of [0,1]){
  await db.exec(act(n,0,'pause'));
  await conflict(act(n,1,'approve'));
  await db.exec(act(n,1,'resume'));
  await conflict(act(n,2,'ship'));
  for(const [i,op] of ['approve','print','inspect','pack','ship','deliver'].entries())
    await db.exec(act(n,i+2,op));
}
await conflict(act(0,8,'refund',120,''));
await db.exec(act(0,8,'refund',120.25));
await conflict(act(0,8,'refund',120.25));
await conflict(act(0,9,'refund',580));
await db.exec(act(1,8,'replace'));
await conflict(act(1,9,'replace'));
await db.exec(act(1,9,'ship replacement'));
await db.exec(act(1,10,'deliver replacement'));
assert.equal(await stock(),2);
const report=(await db.query("select * from daily_finance((now() at time zone 'Asia/Kolkata')::date) where reference='"+ref+"'")).rows[0];
assert.deepEqual([+report.gross,+report.refunds,+report.net],[2100,820.25,1279.75]);
await db.exec('set role authenticated');
for(const sql of [act(0,9,'refund',5),'select * from order_events','select * from daily_finance(current_date)'])
  await assert.rejects(db.exec(sql),e=>e.code==='42501');
await assert.rejects(db.exec('select * from intake'),e=>e.code==='42501');
await db.exec('set role service_role; update intake set daily_units=3');
const next=insert.replace('order_1','order_6');
await db.exec(next);
await conflict(next);
await db.exec('update intake set paused=true,daily_units=1');
await assert.rejects(db.exec(next),e=>e.code==='PT503');
await db.exec(paid+"'order_6'");
assert.equal(await stock(),1);
await db.exec('reset role');
const snapshot=async engine=>(await engine.query(`select
  (select json_agg(o order by id) from orders o) orders,
  (select json_agg(e order by id) from order_events e) events,
  (select json_agg(p order by id) from products p) catalog,
  (select json_agg(i) from intake i) controls,
  (select json_agg(r) from user_roles r) roles`)).rows;
const before=await snapshot(db);
const backup=await db.dumpDataDir();
await db.close();
const start=performance.now();
const recovered=new PGlite({loadDataDir:backup});
assert.deepEqual(await snapshot(recovered),before);
await recovered.exec('set role authenticated');
await assert.rejects(recovered.exec('select * from order_events'),e=>e.code==='42501');
await recovered.exec('set role service_role');
await assert.rejects(recovered.exec(next),e=>e.code==='PT503');
console.log('Synthetic recovery verified',backup.size,'bytes',Math.round(performance.now()-start),'ms');
await recovered.exec(`reset role;
  grant usage on schema auth to authenticated;
  insert into auth.users values('00000000-0000-0000-0000-000000000002');
  set role authenticated;
  set app.uid='${staff}';
  insert into delivery_defaults(user_id,recipient,mobile,street,area,city,region,pin)
  values('${staff}','Test','9000000000','Test street','Area','Mumbai','MH','400001');
`);
assert.equal((await recovered.query('select * from delivery_defaults')).rows.length,1);
await recovered.exec("set app.uid='00000000-0000-0000-0000-000000000002'");
assert.equal((await recovered.query('select * from delivery_defaults')).rows.length,0);
assert.equal((await recovered.query('delete from delivery_defaults returning user_id')).rows.length,0);
await assert.rejects(recovered.exec(`insert into delivery_defaults(user_id,recipient,mobile,street,area,city,region,pin)
  values('${staff}','Other','9000000000','Test','Test','Test','MH','400001')`),e=>e.code==='42501');
await recovered.close();
