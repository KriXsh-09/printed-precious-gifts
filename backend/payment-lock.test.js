import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

test('staging account mode rejects every payment route without Razorpay secrets', async t => {
  Object.assign(process.env, {
    PORT: '0', SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_SERVICE_ROLE_KEY: 'fixture',
    RAZORPAY_KEY_ID: 'rzp_test_fixture', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '',
    STOREFRONT_ORIGINS: 'http://localhost:5173'
  });
  const { server } = await import('./index.js');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await (await fetch(base + '/healthz')).json()).payments, 'disabled');
  for (const path of ['initiate', 'verify', 'webhook']) {
    const response = await fetch(base + '/api/orders/' + path, { method: 'POST' });
    assert.equal(response.status, 503);
  }
});
