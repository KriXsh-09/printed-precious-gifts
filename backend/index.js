import { recover, validateDelivery } from './recovery.js';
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

const production=process.env.SUPABASE_URL?.trim()==='https://nealakkkimmolutfdjiy.supabase.co' &&
  !process.env.STAGING_PROJECT_REF;
if (!production && process.env.NODE_TEST_CONTEXT === undefined) {
  const ref = setting("STAGING_PROJECT_REF");
  if (!/^[a-z0-9]{20}$/.test(ref) || ref === "nealakkkimmolutfdjiy" ||
      setting("SUPABASE_URL") !== "https://" + ref + ".supabase.co" ||
      (process.env.RAZORPAY_KEY_ID && !setting("RAZORPAY_KEY_ID").startsWith("rzp_test_"))) throw Error("Staging requires isolated resources and test keys");
}
const db = createClient(setting('SUPABASE_URL'), setting('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false }
});
const paymentsReady = !production && ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']
  .every(name => process.env[name]?.trim());
const key_id = paymentsReady && setting('RAZORPAY_KEY_ID');
const key_secret = paymentsReady && setting('RAZORPAY_KEY_SECRET');
const webhookSecret = paymentsReady && setting('RAZORPAY_WEBHOOK_SECRET');
const gateway = paymentsReady ? new Razorpay({ key_id, key_secret }) : null;
const photos = db.storage.from('private-customizations');
const app = express();
app.disable('x-powered-by');
app.get("/healthz", (_req, res) => res.json({ environment: production?'production':'staging', mode: "accounts", simulator: simulator, payments: paymentsReady ? "test" : "disabled" }));
app.use(cors({ origin: production?['https://giftworldonline.com','https://www.giftworldonline.com']:setting('STOREFRONT_ORIGINS').split(',').map(s => s.trim()) }));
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
app.get('/api/photos/:file', authenticated, tester, limitPerMinute(90), route(async (req,res)=>{
  requireValid(/^[a-f0-9-]{36}\.jpg$/.test(req.params.file));
  const {data,error}=await photos.download(req.user.id+'/'+req.params.file);
  requireValid(data && !error,404);
  res.type('jpg').send(Buffer.from(await data.arrayBuffer()));
}));
app.post('/api/photos', authenticated, tester, ...upload);
app.post('/api/products/image', authenticated, admin, ...upload);

const simulator = !paymentsReady && process.env.STAGING_PROJECT_REF === 'wperpxdowjrqmrdikpzy';
async function settle(orderId, paymentId, owner, simulated=false) {
  requireValid((simulated ? simulator && owner && /^sim_[a-f0-9]{32}$/.test(orderId) : /^order_[a-zA-Z0-9]+$/.test(orderId)) && /^pay_[a-zA-Z0-9]+$/.test(paymentId));
  const { data: rows } = await db.from('orders').select('user_id,price,quantity,status,payment_status,razorpay_order_id,razorpay_payment_id')
    .eq('razorpay_order_id', orderId).throwOnError();
  requireValid(rows.length && (!owner || rows.every(row => row.user_id === owner)), 404);
  const payment = simulated ? {id:paymentId,order_id:orderId,status:'captured',captured:true,
    amount:rows.reduce((sum,r)=>sum+paise(r.price)*r.quantity,0),currency:'INR'}
    : await gateway.payments.fetch(paymentId);
  requireValid(payment.id === paymentId, 409);
  if (rows.every(r=>r.payment_status==='review' && r.razorpay_payment_id===paymentId)) return 'review';
  checkCapture(rows, payment);
  if (rows.every(row => row.payment_status === 'paid')) return;
  // One conditional update covers every line. A duplicate callback cannot reopen a shipment.
  const { data,error } = await db.from('orders').update({ payment_status: 'paid', status: 'processing',
    razorpay_payment_id: paymentId }).eq('razorpay_order_id', orderId)
    .eq('payment_status', 'pending').eq('status', 'pending').select('id');
  if (error?.code==='PT409') {
    // Captured after a stock conflict. Never release a print job.
    await db.from('orders').update({payment_status:'review',razorpay_payment_id:paymentId,
      reserved_until:null}).eq('razorpay_order_id',orderId).eq('payment_status','pending').throwOnError();
    return 'review';
  }
  if (error) throw error;
  requireValid(data.length === rows.length, 409);
}

if (!paymentsReady) {
  app.use(['/api/orders/initiate', '/api/orders/verify', '/api/orders/webhook'], (_req, res) =>
    res.status(503).json({ error: production?'paused':'Test payments are disabled' }));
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
  requireValid(await settle(order,payment,req.user.id)!=='review',409);
  res.json({ status: 'success' });
}));

const initiate = simulated => route(async (req, res) => {
  const items = req.body;
  requireValid(Array.isArray(items) && items.length && items.length <= 30 &&
    items.every(i => Number.isSafeInteger(i?.product_id) && i.product_id > 0));
  const { data } = await db.from('products').select('*').in('id', items.map(i => i.product_id)).throwOnError();
  const rows = items.map(i => quote(i, data.find(p => p.id === i.product_id), req.user));
  validateDelivery(rows);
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
  const order = simulated ? {id:'sim_'+randomUUID().replaceAll('-',''),amount,currency:'INR'} : await gateway.orders.create({ amount, currency: 'INR', receipt: randomUUID() });
  requireValid(order.id && Number(order.amount) === amount && order.currency === 'INR', 502);
  await db.from('orders').insert(rows.map(row => ({ ...row, razorpay_order_id: order.id }))).throwOnError();
  res.status(201).json({ razorpay_order_id: order.id, amount, currency: 'INR', key_id, simulated });
});
app.post('/api/orders/initiate',authenticated,tester,limitPerMinute(8),initiate(false));
if (simulator) {
  app.post('/api/simulation',authenticated,admin,limitPerMinute(8),initiate(true));
  app.post('/api/simulation/:reference',authenticated,admin,limitPerMinute(12),route(async(req,res)=>{
    const ref=req.params.reference;
    requireValid(/^sim_[a-f0-9]{32}$/.test(ref));
    const {data}=await db.from('orders').select('reserved_until').eq('user_id',req.user.id)
      .eq('razorpay_order_id',ref).eq('payment_status','pending').throwOnError();
    requireValid(data.length && data.every(r=>Date.parse(r.reserved_until)>Date.now()),409);
    const state=await settle(ref,'pay_'+ref.slice(4),req.user.id,true);
    res.json({state:state || 'paid'});
  }));
}

app.post('/api/orders/:reference/check', authenticated, limitPerMinute(12), route(async(req,res)=>{
  const {reference}=req.params;
  const simulated=simulator && /^sim_[a-f0-9]{32}$/.test(reference);
  requireValid(simulated ? await isAdmin(req.user) : /^order_[a-zA-Z0-9]+$/.test(reference));
  const {data}=await db.from('orders').select('user_id,razorpay_order_id,price,quantity,reserved_until,payment_status')
    .eq('user_id',req.user.id).eq('razorpay_order_id',reference).throwOnError();
    const provider=simulated ? {orders:{fetchPayments:async()=>({items:[]})}} : gateway;
  res.json({...await recover(data,req.user.id,reference,provider,settle,key_id),simulated});
}));
app.get('/api/orders', authenticated, admin, route(async (req, res) => {
  const rows=[];
  for (;;) {
    const query=db.from('orders').select('*,order_events(action,occurred_at,note,actor,amount)');
    if(production)query.eq('legacy',false);
    const {data}=await query
      .in('payment_status',['paid','review']).order('created_at',{ascending:false}).order('id')
      .range(rows.length,rows.length+249).throwOnError();
    rows.push(...data);
    if(data.length<250) break;
  }
  res.json(rows.map(({razorpay_signature,...order})=>order));
}));
app.get('/api/intake',authenticated,admin,route(async(req,res)=>{
  const {data}=await db.from('intake').select('paused,daily_units,revision').eq('id',true).single().throwOnError();
  res.json(data);
}));
app.put('/api/intake',authenticated,admin,limitPerMinute(15),route(async(req,res)=>{
  requireValid(!production,403);
  const {paused,daily_units,revision}=req.body||{};
  requireValid(typeof paused==='boolean' && Number.isSafeInteger(revision) &&
    (daily_units===null || Number.isInteger(daily_units) && daily_units>=1 && daily_units<=100000));
  const {data}=await db.from('intake').update({paused,daily_units,revision:revision+1,
    changed_by:req.user.id,changed_at:new Date().toISOString()}).eq('id',true).eq('revision',revision)
    .select('paused,daily_units,revision').maybeSingle().throwOnError();
  requireValid(data,409);
  res.json(data);
}));
app.get('/api/finance/:day',authenticated,admin,route(async(req,res)=>{
  const day=req.params.day;
  requireValid(/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)));
  const rows=[];
  for (;;) {
    const {data}=await db.rpc('daily_finance',{day_ist:day}).order('reference')
      .range(rows.length,rows.length+249).throwOnError();
    rows.push(...data);
    if(data.length<250) break;
  }
  res.json(rows);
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
app.post('/api/orders/:id/actions',authenticated,admin,limitPerMinute(60),route(async(req,res)=>{
  requireValid(!production,403);
  const {version,action,reason,amount,carrier,tracking,date}=req.body || {};
  requireValid(/^[0-9a-f-]{36}$/.test(req.params.id) && Number.isSafeInteger(version) &&
    typeof action==='string' && typeof reason==='string' && reason.length<=500);
  const shipping=['ship','ship replacement'].includes(action);
  if(shipping) requireValid(typeof carrier==='string' && typeof tracking==='string');
  if(action==='refund') paise(amount);
  if(action==='schedule') requireValid(/^\d{4}-\d{2}-\d{2}$/.test(date));
  await db.rpc('staff_action',{line:req.params.id,staff:req.user.id,expected:version,op:action,
    reason:reason.trim(),value_inr:action==='refund'?amount:null,courier:shipping?carrier.trim():null,
    waybill:shipping?tracking.trim():null,deadline:action==='schedule'?date:null}).throwOnError();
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
  if(error.code==='PT503') return res.status(503).json({error:'paused'});
  const status = error.code==='PT400' ? 400 : error.code==='PT403' ? 403 : error.code==='PT423' ? 423 : error.code === "PT409" ? 409 : [400,401,403,404,409,413,502,503].includes(error.status) ? error.status : 500;
  console.error(req.method, req.route?.path, status);
  res.status(status).json({ error: 'Request could not be completed' });
});
export const server = app.listen(process.env.PORT || 5000);
