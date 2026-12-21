// Fixed-size loopback rehearsal. No external API calls or writes.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {quote} from './security.js';
import assert from 'node:assert/strict';
const mock=createServer((req,res)=>{
  res.setHeader('content-type','application/json');
  res.end(req.url.startsWith('/auth/v1/user')?'{"id":"fixture"}':'[{"role":"customer"}]');
});
mock.listen(0,'127.0.0.1');
await once(mock,'listening');
Object.assign(process.env,{NODE_TEST_CONTEXT:'fixture',PORT:'0',SUPABASE_URL:'http://127.0.0.1:'+mock.address().port,
  SUPABASE_SERVICE_ROLE_KEY:'fixture',RAZORPAY_KEY_ID:'',STOREFRONT_ORIGINS:'http://localhost'});
const {server}=await import('./index.js');
await once(server,'listening');
try {
  const samples=[];
  const start=performance.now();
  await Promise.all(Array.from({length:8},async()=>{
    for(let i=0;i<30;i++){
      const t=performance.now();
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/auth/role',
        {headers:{Authorization:'Bearer fixture'}});
      assert.equal(response.status,200);
      assert.equal((await response.json()).role,'customer');
      samples.push(performance.now()-t);
    }
  }));
  samples.sort((a,b)=>a-b);
  console.log('240 mocked role checks, 8 workers, ms',Math.round(performance.now()-start),
    'p50',Math.round(samples[119]),'p95',Math.round(samples[227]));
  const then=performance.now();
  for(let i=0;i<10000;i++){
    const row=quote({product_id:1,selected_size:'Standard',price:199,quantity:2,
      mobile_number:'9999999999',customer_name:'Test',address:'Test street, PIN 400001'},
      {id:1,collection_id:'vault',price:199,stock:2},{id:'fixture'});
    assert.equal(row.quantity*row.price,398);
  }
  console.log('10000 local price validations, ms',Math.round(performance.now()-then));
}finally{server.close();mock.close()}
