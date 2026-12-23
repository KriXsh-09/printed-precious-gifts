import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { productFields, quote, checkCapture, verifySignature } from './security.js';

const user = { id: 'd64ac32a-3490-47a8-ae9e-5a8970f91506' };
const product = { id: 1, title: 'Gift', price: 500, price_6in: 799.99, collection_id: 'singles' };
const input = { custom_photo_url: user.id + '/' + user.id + '.jpg', product_id: 1, price: 799.99, quantity: 2, selected_size: '6"', address: 'Test',
  customer_name: 'Demo', mobile_number: '1234567890', payment_status: 'paid', user_id: 'other', product_title: 'fake' };
const row = { ...quote(input, product, user), razorpay_order_id: 'order_1' };
const payment = { id: 'pay_1', amount: 159998, currency: 'INR', captured: true, status: 'captured', order_id: 'order_1' };
test('only trusted fields set price, identity, title and payment state', () => {
  assert.equal(row.user_id, user.id);
  assert.equal(row.product_title, product.title);
  assert.equal(row.payment_status, 'pending');
  assert.equal(row.price, product.price_6in);
});
test('reject stale prices, invalid sizes and non-integer or unbounded quantities', () => {
  for (const change of [{ price: 2 }, { selected_size: 'Standard' }, { quantity: 0 },
    { quantity: 1.2 }, { quantity: '2' }, { quantity: 101 }])
    assert.throws(() => quote({ ...input, ...change }, product, user));
});
test('require owner-scoped references on portrait orders', () => {
  const portrait = { ...product, collection_id: 'couples' };
  for (const path of [null, 'https://example.org/photo', 'data:image', user.id + '/../other', 'a'.repeat(36) + '/' + user.id + '.jpg'])
    assert.throws(() => quote({ ...input, custom_photo_url: path }, portrait, user));
  quote({ ...input, custom_photo_url: user.id + '/' + user.id + '.jpg' }, portrait, user);
});
test('check raw signed bytes and reject absent configuration', () => {
  const mac = createHmac('sha256', 'test').update('body').digest('hex');
  verifySignature(Buffer.from('body'), mac, 'test');
  assert.throws(() => verifySignature('body ', mac, 'test'));
  assert.throws(() => verifySignature('body', mac, ''));
  assert.throws(() => verifySignature('body', undefined, 'test'));
});
test('settle the exact captured INR total across all lines', () => {
  checkCapture([row, row], { ...payment, amount: 319996 });
  for (const change of [{ amount: 1 }, { currency: 'USD' }, { order_id: 'order_2' },
    { status: 'authorized' }, { captured: false }])
    assert.throws(() => checkCapture([row], { ...payment, ...change }));
});
test('paid replay must refer to the same payment, cancelled orders stay closed', () => {
  const delivered = { ...row, status: 'delivered', payment_status: 'paid', razorpay_payment_id: payment.id };
  checkCapture([delivered], payment);
  assert.throws(() => checkCapture([delivered], { ...payment, id: 'pay_2' }));
  assert.throws(() => checkCapture([{ ...row, status: 'cancelled' }], payment));
});

test('custom collections require photo and three prices, Vault accepts one', () => {
  const fields = { ...product, image: '/sample.png', images: ['/sample.png'] };
  for (const collection_id of ['singles', 'couples', 'family', 'pets', 'tribute', 'baby', 'career', 'avatars', 'riders', 'wedding', 'charms', 'chibi', 'diy', 'corporate', 'singles-half', 'couples-half']) {
    const p = { ...fields, collection_id };
    assert.throws(() => productFields(p));
    assert.throws(() => quote({ ...input, custom_photo_url: null }, p, user));
    const saved = productFields({ ...p, price_4in: 400, price_8in: 1200 });
    assert.equal(saved.price, 400);
    assert.equal(quote(input, { ...saved, id: 1 }, user).price, 799.99);
  }
  const vault = { ...productFields({ ...fields, collection_id: 'vault' }), id: 1 };
  assert.equal(vault.price_6in, null);
  const item = { ...input, price: 500, selected_size: 'Standard', custom_photo_url: null };
  assert.equal(quote(item,vault,user).price,500);
  assert.throws(() => quote({ ...item, selected_size: '4"' },vault,user));
  assert.throws(() => quote({ ...item, custom_photo_url: input.custom_photo_url },vault,user));
});

import { limitPerMinute } from './limits.js';
test('custom heights, stock and paused listings', () => {
  const fields = { ...product, image:'/sample.png', images:['/sample.png'], stock:2, size_prices:{'10.5':700,'3':200} };
  const saved = { ...productFields(fields), id:1 };
  assert.equal(saved.price,200);
  const item = {...input,selected_size:'10.5"',price:700};
  assert.equal(quote(item,saved,user).price,700);
  assert.throws(()=>quote(input,saved,user));
  for (const change of [{stock:1},{is_available:false}])
    assert.throws(()=>quote(item,{...saved,...change},user));
  for (const change of [{stock:-1},{stock:0.5},{size_prices:{}},{size_prices:{'3.1':5}},{size_prices:{'12':-9}}])
    assert.throws(()=>productFields({...fields,...change}));
});
test('limits isolate authenticated accounts', () => {
  const limit=limitPerMinute(1);
  const request=id=>limit({user:{id}},{set(){return this},sendStatus:code=>code},()=>200);
  assert.deepEqual(['a','a','b'].map(request),[200,429,200]);
});
