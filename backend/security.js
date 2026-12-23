const customGroups = ['singles', 'couples', 'family', 'pets', 'tribute', 'baby', 'career', 'avatars', 'riders', 'wedding', 'charms', 'chibi', 'diy', 'corporate', 'singles-half', 'couples-half'];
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
  requireValid(standard || customGroups.includes(product.collection_id), 409);
  const size = item.selected_size;
  requireValid(product.is_available !== false && (product.stock == null || product.stock >= item.quantity), 409);
  requireValid(typeof size === 'string' && size.endsWith('"') || standard && size === 'Standard');
  const height = size.slice(0,-1);
  let unit;
  if (standard) {
    requireValid(size === 'Standard');
    unit = paise(product.price);
  } else if (product.size_prices != null) {
    requireValid(Object.hasOwn(product.size_prices,height),409);
    unit = paise(product.size_prices[height]);
  } else {
    requireValid(['4','6','8'].includes(height));
    const variant = product['price_' + height + 'in'];
    unit = variant == null ? paise(product.price) * Number(height) / 4 : paise(variant);
  }
  requireValid(Number.isSafeInteger(unit) && unit === paise(item.price), 409);
  requireValid(Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 100);
  const photo = item.custom_photo_url ?? null;
  if (photo !== null) {
    requireValid(typeof photo === 'string' && photo.startsWith(user.id + '/') &&
      /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.jpg$/.test(photo));
  }
  requireValid(standard ? photo === null : !!photo);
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

export function productFields(body) {
  const { title, description, image, images, collection_id, is_popular } = body;
  requireValid(typeof title === 'string' && title.trim() && Array.isArray(images) &&
    images.length && images.length <= 4 && images[0] === image &&
    images.every(url => typeof url === 'string' && (url.startsWith('https://') || url === '/sample.png' || customGroups.some(id => url === '/gifts/' + id + '.webp') || /^\/collection\.webp#(divine|couples|singles|vault)$/.test(url))));
  requireValid(title.length <= 160 && (description == null || typeof description === 'string' && description.length <= 5000));
  const { stock = null, is_available = true } = body;
  requireValid(typeof is_available === 'boolean' && (stock === null ||
    Number.isInteger(stock) && stock >= 0 && stock <= 1000000));
  const common = { stock, is_available, size_prices: null, title: title.trim(), description, image, images, collection_id, is_popular };
  if (['vault','lamps','readymade'].includes(collection_id)) {
    paise(body.price);
    return { ...common, price: body.price, price_4in: null, price_6in: null, price_8in: null };
  }
  requireValid(customGroups.includes(collection_id));
  if (body.size_prices != null) {
    const sizes = body.size_prices;
    requireValid(typeof sizes === 'object' && !Array.isArray(sizes));
    const entries = Object.entries(sizes);
    requireValid(entries.length >= 1 && entries.length <= 20);
    for (const [key,value] of entries) {
      const n = Number(key);
      requireValid(String(n) === key && n >= 0.5 && n <= 99 && Number.isInteger(n*2));
      requireValid(typeof value === 'number');
      paise(value);
    }
    return { ...common, size_prices: sizes, price: Math.min(...Object.values(sizes)),
      price_4in: sizes[4] ?? null, price_6in: sizes[6] ?? null, price_8in: sizes[8] ?? null };
  }
  const { price_4in, price_6in, price_8in } = body;
  [price_4in, price_6in, price_8in].forEach(paise);
  return { ...common, price: price_4in, price_4in, price_6in, price_8in };
}
