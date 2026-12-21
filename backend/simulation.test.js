import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

test('staging simulation is admin-only, owner-bound and separate from provider orders',async t=>{
  let role='customer',rows=[];
  const fixture=createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    const send=value=>res.end(JSON.stringify(value));
    if(req.url.startsWith('/auth/v1/user')) return send({id:'me',email:'me@example.invalid'});
    if(req.url.startsWith('/rest/v1/user_roles')) return send([{role}]);
    if(req.url.startsWith('/rest/v1/products')) return send([{id:1,collection_id:'vault',price:100,title:'Test'}]);
    if(req.url.startsWith('/rest/v1/orders')) {
      let body='';
      for await(const c of req) body+=c;
      if(req.method==='POST') rows=JSON.parse(body).map(r=>({...r,reserved_until:new Date(Date.now()+900000)}));
      if(req.method==='PATCH') rows=rows.map(r=>({...r,...JSON.parse(body)}));
      return send(rows);
    }
    res.writeHead(404).end();
  });
  fixture.listen(0,'127.0.0.1');
  await once(fixture,'listening');
  t.after(()=>fixture.close());
  Object.assign(process.env,{PORT:'0',SUPABASE_URL:'http://127.0.0.1:'+fixture.address().port,
    STAGING_PROJECT_REF:'wperpxdowjrqmrdikpzy',SUPABASE_SERVICE_ROLE_KEY:'test',
    RAZORPAY_KEY_ID:'',RAZORPAY_KEY_SECRET:'',RAZORPAY_WEBHOOK_SECRET:'',STOREFRONT_ORIGINS:'http://localhost'});
  const {server}=await import('./index.js');
  await once(server,'listening');
  t.after(()=>server.close());
  const post=(path,body={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,
    {method:'POST',headers:{authorization:'Bearer test','content-type':'application/json'},body:JSON.stringify(body)});
  const lines=[{product_id:1,quantity:2,selected_size:'Standard',price:100,customer_name:'Test',
    mobile_number:'9999999999',address:'Test, PIN 400001'}];
  assert.equal((await post('simulation',lines)).status,403);
  role='admin';
  const result=await post('simulation',lines);
  assert.equal(result.status,201);
  const {razorpay_order_id:ref}=await result.json();
  assert.match(ref,/^sim_/);
  assert.equal((await post('simulation/order_real')).status,400);
  assert.equal((await (await post('orders/'+ref+'/check')).json()).amount,20000);
  rows[0].user_id='other';
  assert.equal((await post('simulation/'+ref)).status,404);
  rows[0].user_id='me';
  assert.equal((await post('simulation/'+ref)).status,200);
  assert.equal(rows[0].payment_status,'paid');
  assert.equal(rows[0].status,'processing');
});
