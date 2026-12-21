import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHmac } from 'node:crypto';

test('API rejects untrusted writes and does not mutate on verification failure', async t => {
  const writes = [];
  const fixture = createServer((req, res) => {
    if (req.method !== 'GET') writes.push(req.url);
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/auth/v1/user')) return res.end(JSON.stringify({ id: 'user1' }));
    if (req.url.startsWith('/rest/v1/orders')) return res.end('[{"user_id":"user2"}]');
    res.end('[]');
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');
  t.after(() => fixture.close());
  Object.assign(process.env, {
    PORT: '0', SUPABASE_URL: 'http://127.0.0.1:' + fixture.address().port,
    SUPABASE_SERVICE_ROLE_KEY: 'test', RAZORPAY_KEY_ID: 'test', RAZORPAY_KEY_SECRET: 'test',
    RAZORPAY_WEBHOOK_SECRET: 'testhook', STOREFRONT_ORIGINS: 'http://localhost:5173'
  });
  const { server } = await import('./index.js');
  t.after(() => server.close());
  await once(server, 'listening');
  const request = async (path, body, expected, token = true) => {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer user1' }) },
      body: JSON.stringify(body)
    });
    assert.equal(res.status, expected, path);
  };
  for(const method of ['GET','PUT'])assert.equal((await fetch('http://127.0.0.1:'+server.address().port+'/api/intake',{method,headers:{Authorization:'Bearer user1'}})).status,403);
  await request('orders', {}, 404);
  await request('orders/00000000-0000-0000-0000-000000000001/actions', {action:'refund'},403);
  await request('orders/order_1/check', {}, 404);
  await request('orders/initiate', [], 401, false);
  await request('orders/initiate', [], 403);
  await request('photos', {}, 403);
  await request('products', {}, 403);
  await request('orders/webhook', {}, 400);
  const payload = { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'invalid' };
  await request('orders/verify', payload, 400);
  payload.razorpay_signature = createHmac('sha256','test').update('order_1|pay_1').digest('hex');
  await request('orders/verify', payload, 404);
  assert.deepEqual(writes, []);
});
