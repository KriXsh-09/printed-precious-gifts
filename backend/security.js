import { createHmac, timingSafeEqual } from 'node:crypto';

export function requireValid(condition, status = 400) {
  if (!condition) throw Object.assign(new Error('Rejected request'), { status });
}

export function verifySignature(bytes, signature, secret) {
  requireValid(secret && typeof signature === 'string' && /^[a-f0-9]{64}$/.test(signature), 400);
  const digest = createHmac('sha256', secret).update(bytes).digest();
  requireValid(timingSafeEqual(digest, Buffer.from(signature, 'hex')));
}

export function paise(value) {
  requireValid(/^\d{1,9}(\.\d{1,2})?$/.test(String(value)) && Number(value) > 0);
  return Math.round(Number(value) * 100);
}

export function quote(item, product, user) {
  requireValid(product && item.product_id === product.id);
  const standard = ['vault', 'readymade', 'lamps'].includes(product.collection_id);
  const size = item.selected_size;
  requireValid(standard ? size === 'Standard' : ['4"', '6"', '8"'].includes(size));
  const base = paise(product.price);
  const variant = standard ? product.price : product['price_' + size[0] + 'in'];
  const unit = variant == null ? base * Number(size[0]) / 4 : paise(variant);
  requireValid(Number.isSafeInteger(unit) && unit === paise(item.price), 409);
  requireValid(Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100);
  const photo = item.custom_photo_url ?? null;
  if (photo !== null) {
    requireValid(typeof photo === 'string' && photo.startsWith(user.id + '/') &&
      /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.jpg$/.test(photo));
  }
  if (['couples', 'singles'].includes(product.collection_id)) requireValid(photo);
  const field = (key, max) => {
    const value = item[key];
    requireValid(typeof value === 'string' && value.trim() && value.length <= max);
    return value.trim();
  };
  const mobile = field('mobile_number', 20);
  requireValid(/^\+?\d{10,15}$/.test(mobile));
  return {
    user_id: user.id, user_email: user.email, product_id: product.id,
    product_title: product.title, product_image: product.image, selected_size: size,
    price: unit / 100, quantity: item.quantity, custom_photo_url: photo,
    customer_name: field('customer_name', 120), mobile_number: mobile,
    address: field('address', 600), status: 'pending', payment_status: 'pending'
  };
}

export function checkCapture(rows, payment) {
  const amount = rows.reduce((sum, row) => sum + paise(row.price) * row.quantity, 0);
  requireValid(rows.length && payment.status === 'captured' && payment.captured === true &&
    payment.currency === 'INR' && payment.amount === amount &&
    rows.every(row => row.user_id === rows[0].user_id && row.razorpay_order_id === payment.order_id &&
      (row.payment_status === 'pending' && row.status === 'pending' ||
       row.payment_status === 'paid' && row.razorpay_payment_id === payment.id)), 409);
}
