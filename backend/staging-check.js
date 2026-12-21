// Optional staging-only acceptance check. No fixture credentials leave this process.
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

export async function checkStaging(server) {
  const env = process.env;
  if (env.SUPABASE_URL !== 'https://wperpxdowjrqmrdikpzy.supabase.co') return;
  if (!server.listening) await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  const client = key => createClient(env.SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const service = client(env.SUPABASE_SERVICE_ROLE_KEY);
  const users = [];
  const bucket = service.storage.from('private-customizations');
  let path;
  let stage = 'start';
  function check(condition) {
    if (!condition) throw Error('Staging check failed');
  }
  async function account(role) {
    stage = 'create ' + role;
    const email = 'gw-check-' + randomUUID() + '@example.com';
    const password = randomBytes(32).toString('base64url') + 'aA!2';
    const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
    check(created.data.user?.id);
    const id = created.data.user.id;
    users.push(id);
    stage = 'assign ' + role;
    await service.from('user_roles').insert({user_id:id,role}).throwOnError();
    stage = 'login ' + role;
    const db = client(env.SUPABASE_PUBLISHABLE_KEY);
    const login = await db.auth.signInWithPassword({ email, password });
    check(login.data.user?.id === id);
    const request = (route, options = {}) => fetch(base + route, {
      ...options, headers: { ...options.headers, Authorization: 'Bearer ' + login.data.session.access_token }
    });
    stage = 'verify ' + role;
    check((await (await request('auth/role')).json()).role === role);
    return { db, request, id };
  }
  try {
    const customer = await account('customer');
    const staff = await account('admin');
    stage = 'order permissions';
    check((await customer.request('orders')).status === 403);
    check((await staff.request('orders')).status === 200);
    stage = 'image upload';
    const body = await sharp({create:{width:16,height:16,channels:3,background:'blue'}}).png().toBuffer();
    const response = await customer.request('photos',{ method:'POST', headers:{'Content-Type':'image/png'}, body });
    check(response.status === 201);
    path = (await response.json()).path;
    check(path.startsWith(customer.id + '/'));
    stage = 'image privacy';
    check((await bucket.download(path)).data?.type === 'image/jpeg');
    check((await staff.db.storage.from('private-customizations').download(path)).error);
    check((await client(env.SUPABASE_PUBLISHABLE_KEY).storage.from('private-customizations').download(path)).error);
    stage = 'revocation';
    await service.from('user_roles').delete().eq('user_id',staff.id).throwOnError();
    check((await staff.request('orders')).status === 403);
    console.log('GW-CHECK passed login, roles, private upload, isolation and revocation');
  } catch {
    console.error('GW-CHECK failed at ' + stage);
  } finally {
    let clean = true;
    if (path && (await bucket.remove([path])).error) clean = false;
    for (const id of users) {
      if ((await service.auth.admin.deleteUser(id)).error) clean = false;
    }
    console.log('GW-CHECK cleanup ' + (clean ? 'complete' : 'needs review'));
  }
}
