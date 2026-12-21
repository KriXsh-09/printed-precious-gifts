import { paise, requireValid } from './security.js';

export function validateDelivery(rows) {
  const first=rows[0];
  requireValid(/^.+, PIN [1-9]\d{5}$/s.test(first.address) &&
    rows.every(r=>r.address===first.address && r.customer_name===first.customer_name &&
      r.mobile_number===first.mobile_number));
}

export async function recover(rows, owner, reference, gateway, settle, key_id) {
  requireValid(rows.length && rows.every(r=>r.user_id===owner && r.razorpay_order_id===reference),404);
  if (rows.every(r=>r.payment_status==='paid')) return {state:'paid'};
  if (rows.some(r=>r.payment_status!=='pending')) return {state:'review'};
  requireValid(gateway,503);
  const {items}=await gateway.orders.fetchPayments(reference);
  requireValid(Array.isArray(items) && items.every(p=>p.order_id===reference),502);
  const captured=items.find(p=>p.status==='captured');
  if (captured) {
    if (await settle(reference,captured.id,owner)==='review') return {state:'review'};
    return {state:'paid'};
  }
  if (items.some(p=>p.status!=='failed')) return {state:'waiting'};
  const seconds=Math.floor((Math.min(...rows.map(r=>Date.parse(r.reserved_until)))-Date.now())/1000);
  if (!(seconds>30)) return {state:'expired'};
  return {state:'resume',key_id,razorpay_order_id:reference,timeout:seconds,
    currency:'INR',amount:rows.reduce((n,r)=>n+paise(r.price)*r.quantity,0)};
}
