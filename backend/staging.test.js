import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(bucket_id text); alter table storage.objects enable row level security;`);
for (const file of ['staging','phase1','phase2_samples','phase2_samples']) {
  await db.exec(fs.readFileSync(new URL('../supabase/' + file + '.sql', import.meta.url),'utf8'));
}
await db.exec('set role anon');
assert.equal((await db.query('select * from products')).rows.length,4);
await assert.rejects(db.exec('select * from orders'), e => e.code === '42501');
await db.close();
