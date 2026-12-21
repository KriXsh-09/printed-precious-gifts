import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text); alter table storage.objects enable row level security;`);
for (const file of ['staging','phase1','phase2_samples','phase2_samples','phase3','phase4']) {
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
await db.close();
