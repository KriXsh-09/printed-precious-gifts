import test from 'node:test';
import assert from 'node:assert/strict';
import { recover,validateDelivery } from './recovery.js';
const row={price:500,quantity:2,user_id:'me',payment_status:'pending',razorpay_order_id:'order_test',
  reserved_until:new Date(Date.now()+600000).toISOString(),customer_name:'Test',mobile_number:'9000000000',address:'New street, PIN 400001'};
const rows=[row,{...row,price:750,quantity:1}];
const check=(status,settle,data=rows)=>recover(data,'me','order_test',
  {orders:{fetchPayments:async()=>({items:[{status,order_id:'order_test',id:'pay_test'}]})}},settle,'test_key');
test('delivery edits apply to the entire checkout',()=>{
  validateDelivery(rows);
  for(const address of ['Old street, PIN 400001','Missing PIN']) {
    assert.throws(()=>validateDelivery([row,{...row,address}]));
  }
  assert.throws(()=>validateDelivery([{...row,address:'Missing PIN'}]));
});
test('recovery only resumes the original unpaid order within its hold',async()=>{
  const result=await check('failed');
  assert.equal(result.amount,175000);
  assert.equal(result.razorpay_order_id,'order_test');
  assert.equal((await check('authorized')).state,'waiting');
  assert.equal((await check('failed',null,[{...row,reserved_until:null}])).state,'expired');
  await assert.rejects(check('failed',null,[{...row,user_id:'other'}]),{status:404});
});
test('captured payments require server settlement, including review',async()=>{
  assert.equal((await check('captured',(...args)=>assert.deepEqual(args,['order_test','pay_test','me']))).state,'paid');
  assert.equal((await check('captured',()=> 'review')).state,'review');
  await assert.rejects(check('captured',()=>{throw Error('invalid capture')}));
});
