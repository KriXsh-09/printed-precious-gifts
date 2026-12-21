import { limitPerMinute } from './limits.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import Razorpay from 'razorpay';
import sharp from 'sharp';
import { requireValid, quote, productFields, paise, verifySignature, checkCapture } from './security.js';

function setting(name) {
  const value = process.env[name]?.trim();
  if (!value || /placeholder/i.test(value)) throw new Error('Missing configuration: ' + name);
  return value;
}

if (process.env.NODE_TEST_CONTEXT === undefined) {
  const ref = setting("STAGING_PROJECT_REF");
  if (!/^[a-z0-9]{20}$/.test(ref) || ref === "nealakkkimmolutfdjiy" ||
      setting("SUPABASE_URL") !== "https://" + ref + ".supabase.co" ||
      (process.env.RAZORPAY_KEY_ID && !setting("RAZORPAY_KEY_ID").startsWith("rzp_test_"))) throw Error("Staging requires isolated resources and test keys");
}
const db = createClient(setting('SUPABASE_URL'), setting('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false }
});
const paymentsReady = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']
  .every(name => process.env[name]?.trim());
const key_id = paymentsReady && setting('RAZORPAY_KEY_ID');
const key_secret = paymentsReady && setting('RAZORPAY_KEY_SECRET');
const webhookSecret = paymentsReady && setting('RAZORPAY_WEBHOOK_SECRET');
const gateway = paymentsReady ? new Razorpay({ key_id, key_secret }) : null;
const photos = db.storage.from('private-customizations');
const app = express();
app.disable('x-powered-by');
app.get("/healthz", (_req, res) => res.json({ environment: "staging", mode: "accounts", payments: paymentsReady ? "test" : "disabled" }));
app.use(cors({ origin: setting('STOREFRONT_ORIGINS').split(',').map(s => s.trim()) }));
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
const route = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const authenticated = route(async (req, res, next) => {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  requireValid(token, 401);
  const { data, error } = await db.auth.getUser(token);
  requireValid(!error && data.user, 401);
  req.user = data.user;
  next();
});
async function isAdmin(user) {
  const { data } = await db.from('user_roles').select('role').eq('user_id', user.id).maybeSingle().throwOnError();
  return data?.role === 'admin';
}
const admin = route(async (req, res, next) => {
  requireValid(await isAdmin(req.user), 403);
  next();
});
app.get('/api/hero', (req, res) => {
  res.json({
    logo: {
      text: 'Giftworld',
      icon: 'Gift'
    },
    navigation: [
      { label: 'Most Popular', href: '#most-popular' },
      { label: 'Our Collection', href: '#collection' },
      { label: 'Vault', href: '#collections/vault' },
      { label: 'Support', href: '#support' }
    ],
    hero: {
      title: 'Perfect Gifts for your loved ones',
      subtitle: 'Discover beautifully detailed deity statues, custom couple figurines, and personalized gifts crafted to perfection.',
      cta: {
        text: 'Explore Collection',
        href: '#collection'
      }
    }
  });
});
app.get('/api/auth/role', authenticated, route(async (req, res) => {
  res.json({ role: await isAdmin(req.user) ? 'admin' : 'customer' });
}));

const upload = [limitPerMinute(30), express.raw({ type: ['image/jpeg','image/png','image/webp'], limit: '5mb' }),
  route(async (req, res) => {
    requireValid(Buffer.isBuffer(req.body));
    const image = sharp(req.body, { limitInputPixels: 20000000 });
    const metadata = await image.metadata().catch(() => null);
    requireValid(['jpeg','png','webp'].includes(metadata?.format));
    const buffer = await image.rotate().resize({ width: 3000, height: 3000, fit: 'inside',
      withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer();
    if (req.path === '/api/products/image') {
      const bucket = db.storage.from('product-images');
      const name = 'products/' + randomUUID() + '.jpg';
      const { error } = await bucket.upload(name, buffer, { contentType: 'image/jpeg' });
      if (error) throw error;
      return res.status(201).json(bucket.getPublicUrl(name).data);
    }
    const path = req.user.id + '/' + randomUUID() + '.jpg';
    const { error } = await photos.upload(path, buffer, { contentType: 'image/jpeg' });
    if (error) throw error;
    res.status(201).json({ path });
  })];
const tester = route(async (req, res, next) => {
  const { data } = await db.from('user_roles').select('role').eq('user_id', req.user.id).maybeSingle().throwOnError();
  requireValid(['admin', 'customer'].includes(data?.role), 403);
  next();
});
app.post('/api/photos', authenticated, tester, ...upload);
app.post('/api/products/image', authenticated, admin, ...upload);

async function settle(orderId, paymentId, owner) {
  requireValid(/^order_[a-zA-Z0-9]+$/.test(orderId) && /^pay_[a-zA-Z0-9]+$/.test(paymentId));
  const { data: rows } = await db.from('orders').select('user_id,price,quantity,status,payment_status,razorpay_order_id,razorpay_payment_id')
    .eq('razorpay_order_id', orderId).throwOnError();
  requireValid(rows.length && (!owner || rows.every(row => row.user_id === owner)), 404);
  const payment = await gateway.payments.fetch(paymentId);
  requireValid(payment.id === paymentId, 409);
  checkCapture(rows, payment);
  if (rows.every(row => row.payment_status === 'paid')) return;
  // One conditional update covers every line. A duplicate callback cannot reopen a shipment.
  const { data } = await db.from('orders').update({ payment_status: 'paid', status: 'processing',
    razorpay_payment_id: paymentId }).eq('razorpay_order_id', orderId)
    .eq('payment_status', 'pending').eq('status', 'pending').select('id').throwOnError();
  requireValid(data.length === rows.length, 409);
}

if (!paymentsReady) {
  app.use(['/api/orders/initiate', '/api/orders/verify', '/api/orders/webhook'], (_req, res) =>
    res.status(503).json({ error: 'Test payments are disabled' }));
}
app.post('/api/orders/webhook', express.raw({ type: 'application/json' }), route(async (req, res) => {
  requireValid(Buffer.isBuffer(req.body));
  verifySignature(req.body, req.get('x-razorpay-signature'), webhookSecret);
  const event = JSON.parse(req.body.toString());
  if (['order.paid','payment.captured'].includes(event.event)) {
    const payment = event.payload?.payment?.entity;
    await settle(payment?.order_id, payment?.id);
  }
  res.sendStatus(200);
}));
app.use(express.json());
app.post('/api/orders/verify', authenticated, route(async (req, res) => {
  const { razorpay_order_id: order, razorpay_payment_id: payment, razorpay_signature } = req.body;
  verifySignature(order + '|' + payment, razorpay_signature, key_secret);
  await settle(order, payment, req.user.id);
  res.json({ status: 'success' });
}));

app.post('/api/orders/initiate', authenticated, tester, limitPerMinute(8), route(async (req, res) => {
  const items = req.body;
  requireValid(Array.isArray(items) && items.length && items.length <= 30 &&
    items.every(i => Number.isSafeInteger(i?.product_id) && i.product_id > 0));
  const { data } = await db.from('products').select('*').in('id', items.map(i => i.product_id)).throwOnError();
  const rows = items.map(i => quote(i, data.find(p => p.id === i.product_id), req.user));
  rows.sort((a,b)=>a.product_id-b.product_id);
  const totals = new Map();
  for (const row of rows) {
    const count = (totals.get(row.product_id) || 0) + row.quantity;
    totals.set(row.product_id,count);
    const {stock} = data.find(p=>p.id===row.product_id);
    requireValid(stock == null || count <= stock,409);
    if (row.custom_photo_url) {
      const result = await photos.exists(row.custom_photo_url);
      requireValid(!result.error && result.data);
    }
  }
  const amount = rows.reduce((sum, row) => sum + paise(row.price) * row.quantity, 0);
  const order = await gateway.orders.create({ amount, currency: 'INR', receipt: randomUUID() });
  requireValid(order.id && Number(order.amount) === amount && order.currency === 'INR', 502);
  await db.from('orders').insert(rows.map(row => ({ ...row, razorpay_order_id: order.id }))).throwOnError();
  res.status(201).json({ razorpay_order_id: order.id, amount, currency: 'INR', key_id });
}));

app.get('/api/orders', authenticated, admin, route(async (req, res) => {
  const { data } = await db.from('orders').select('*').eq('payment_status', 'paid')
    .order('created_at', { ascending: false }).throwOnError();
  res.json(data.map(({ razorpay_signature, ...order }) => order));
}));
app.get('/api/orders/:id/photo', authenticated, admin, route(async (req, res) => {
  const { data } = await db.from('orders').select('custom_photo_url,user_id')
    .eq('id', req.params.id).eq('payment_status', 'paid').maybeSingle().throwOnError();
  const path = data?.custom_photo_url;
  requireValid(path?.startsWith(data.user_id + '/') && /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.jpg$/.test(path), 404);
  const file = await photos.download(path);
  requireValid(file.data, 404);
  res.type('jpg').send(Buffer.from(await file.data.arrayBuffer()));
}));
app.put('/api/orders/:id/status', authenticated, admin, route(async (req, res) => {
  const from = new Map([['processing',['pending']], ['shipped',['processing']],
    ['delivered',['shipped']], ['cancelled',['pending','processing']]]);
  const status = req.body.status;
  requireValid(from.has(status));
  const { data } = await db.from('orders').update({ status }).eq('id', req.params.id)
    .eq('payment_status', 'paid').in('status', from.get(status)).select('id').throwOnError();
  requireValid(data.length === 1, 409);
  res.sendStatus(204);
}));

app.post('/api/products', authenticated, admin, route(async (req, res) => {
  const { data } = await db.from('products').insert(productFields(req.body)).select().single().throwOnError();
  res.status(201).json(data);
}));
app.put('/api/products/:id', authenticated, admin, route(async (req, res) => {
  const { revision } = req.body;
  requireValid(Number.isSafeInteger(revision),409);
  const { data } = await db.from('products').update({...productFields(req.body),revision:revision+1})
    .eq('id', req.params.id).eq('revision',revision).select().maybeSingle().throwOnError();
  requireValid(data,409);
  res.json(data);
}));
app.delete('/api/products/:id', authenticated, admin, route(async (req, res) => {
  await db.from('products').delete().eq('id', req.params.id).select('id').single().throwOnError();
  res.sendStatus(204);
}));
app.use((error, req, res, next) => {
  const status = error.code === "PT409" ? 409 : [400,401,403,404,409,413,502].includes(error.status) ? error.status : 500;
  console.error(req.method, req.route?.path, status);
  res.status(status).json({ error: 'Request could not be completed' });
});
export const server = app.listen(process.env.PORT || 5000);
