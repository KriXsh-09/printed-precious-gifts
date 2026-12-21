import {liveShop} from '../lib/release';
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { supabase } from '../lib/supabase';
import { ProductImage } from './Store';
import { PrivatePhoto } from './PrivatePhoto';

type Line = {
  paused:boolean;carrier:string;tracking:string;refunded:number;replacement:string;
  replacement_carrier:string;replacement_tracking:string;
  id:string; razorpay_order_id:string; created_at:string; reserved_until:string;
  product_title:string; product_image:string; quantity:number; price:number;
  selected_size:string; custom_photo_url:string; payment_status:string; status:string;
  customer_name:string; mobile_number:string; address:string;
};
type Verification = {razorpay_order_id:string;razorpay_payment_id:string;razorpay_signature:string};
declare global {
  interface Window { Razorpay?: new (options:object)=>{open():void} }
}
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const total=(rows:Line[])=>rows.reduce((sum,row)=>sum+Math.round(row.price*100)*row.quantity,0);

function Receipt({rows,reload,now}:{now:number;rows:Line[];reload:()=>void}) {
  const first=rows[0];
  const ref=first.razorpay_order_id||first.id;
  const simulated=ref.startsWith('sim_');
  const credits=rows.reduce((sum,r)=>sum+Math.round(Number(r.refunded||0)*100),0);
  const paid=first.payment_status==='paid';
  const pending=!liveShop && first.payment_status==='pending';
  const active=Date.parse(first.reserved_until)>now;
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const uncertain='Payment unconfirmed. Check status before paying again. If debited, contact support with this reference.';
  async function check(pay:boolean) {
    let opened=false;
    setBusy(true);
    setMessage('');
    try {
      const result=await (await api('orders/'+ref+'/check',{method:'POST'})).json();
      if(result.state!=='resume' || !pay) {
        const messages:Record<string,string>={
          waiting:'Payment is being confirmed. Please wait.',
          review:'Payment received. Please contact support before placing another order.',
          expired:'Reservation expired. If you were debited, contact support before retrying.',
          paid:'Payment confirmed.',resume:'No payment received yet. You can continue this checkout.'
        };
        setMessage(messages[result.state] || uncertain);
        reload();
        return;
      }
      if(result.razorpay_order_id!==ref || result.amount!==total(rows)) throw Error();
      if(simulated && result.simulated) {
        await api('simulation/'+ref,{method:'POST'});
        reload();
        return;
      }
      if(!simulated && !window.Razorpay) {
        await new Promise<void>((resolve,reject)=>{
          const script=document.createElement('script');
          script.src='https://checkout.razorpay.com/v1/checkout.js';
          const timer=setTimeout(()=>{script.remove();reject(Error())},12000);
          script.onload=()=>{clearTimeout(timer);resolve()};
          script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error())};
          document.head.append(script);
        });
      }
      if(!window.Razorpay || simulated) throw Error();
      const checkout=new window.Razorpay({
        key:result.key_id,order_id:ref,amount:result.amount,currency:'INR',name:'Giftworld',
        timeout:result.timeout,prefill:{name:first.customer_name,contact:first.mobile_number},
        modal:{ondismiss:()=>{setMessage('Checkout closed. Check payment status before retrying.');setBusy(false);reload()}},
        handler:async(response:Verification)=>{
          try {
            await api('orders/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(response)});
          } catch {setMessage(uncertain)}
          finally {setBusy(false);reload()}
        }
      });
      checkout.open();
      opened=true;
      return;
    } catch {setMessage(uncertain);reload()}
    finally {if(!opened) setBusy(false)}
  }
  return <article className="receipt">
    <header><div><small>{new Date(first.created_at).toLocaleString('en-IN')} {simulated && ' · Simulation'}</small>
      <h2>{liveShop?'Previous order · '+first.status:credits===total(rows)?'Refunded':paid?'Payment confirmed':pending?active?'Awaiting payment':'Reservation expired':first.payment_status==='review'?'Payment received · Contact support':'Payment failed'}</h2>
      <code>{ref}</code></div><strong>{money.format(total(rows)/100)}</strong></header>
    {rows.map(row=><div className="receipt-line" key={row.id}>
      <ProductImage src={row.product_image||'/sample.png'} alt="" />
      <div><strong>{row.product_title}</strong>
        <p>{row.selected_size==='Standard'?'Ready-made':row.selected_size} · Qty {row.quantity} · {money.format(row.price*row.quantity)}</p>
        <b>{row.paused?'On hold':row.status}</b>
        {row.tracking && <p>{row.carrier} · {row.tracking}</p>}
        {row.refunded>0 && <p>Refunded {money.format(row.refunded)}</p>}
        {row.replacement && <p>Replacement · {row.replacement} {row.replacement_carrier} {row.replacement_tracking}</p>}</div>
      {row.custom_photo_url && <PrivatePhoto path={row.custom_photo_url}/>}
    </div>)}
    {credits>0 && <p>Refunded {money.format(credits/100)} · Net {money.format((total(rows)-credits)/100)}</p>}
    <section><strong>Delivery</strong>
      <p>{first.customer_name} · {first.mobile_number}</p><p>{first.address}</p></section>
    {pending && <p>{active?'Reserved until '+new Date(first.reserved_until).toLocaleTimeString('en-IN'):'Check payment status before placing a new order.'}</p>}
    <p role="status">{!paid && message}</p>
    <footer>
      {pending && active && <button disabled={busy} onClick={()=>check(true)}>{simulated?'Simulate payment · No charge':'Pay '+money.format(total(rows)/100)}</button>}
      {pending && <button disabled={busy} onClick={()=>check(false)}>Check payment status</button>}
      {paid && !liveShop && <button onClick={e=>{
        const el=e.currentTarget.closest('article')!;
        el.classList.add('printing');
        window.print();
        el.classList.remove('printing');
      }}>Print receipt</button>}
      <a href="#support">Order support</a>
    </footer>
  </article>;
}

export function MyOrders({userId,onPaid}:{userId:string;onPaid:(ref:string)=>void}) {
  const [orders,setOrders]=useState<Line[]>();
  const [now,setNow]=useState(Date.now);
  const previous=useRef(new Map<string,string>());
  const [version,setVersion]=useState(0);
  const [notice,setNotice]=useState('');
  const reload=()=>setVersion(v=>v+1);
  useEffect(()=>{
    let active=true;
    let request=0;
    const refresh=async()=>{
      const id=++request;
      const {data,error}=await supabase.from('orders')
        .select('paused,carrier,tracking,refunded,replacement,replacement_carrier,replacement_tracking,id,razorpay_order_id,created_at,reserved_until,product_title,product_image,quantity,price,selected_size,custom_photo_url,payment_status,status,customer_name,mobile_number,address')
        .eq('user_id',userId).order('created_at',{ascending:false}).order('id');
      if(!active || id!==request)return;
      if(error){setNotice('Orders could not be refreshed. Please retry.');return}
      setNow(Date.now());
      setOrders(data);
      const updates=new Set<string>();
      for(const row of data){
        const state=[row.payment_status,row.paused?'on hold':row.status,row.replacement,
          row.refunded>0?'Refunded '+money.format(row.refunded):null].filter(Boolean).join(' · ');
        const prior=previous.current.get(row.id);
        if(prior && prior!==state) updates.add(row.product_title+' · '+state);
        previous.current.set(row.id,state);
      }
      for(const row of data) if(row.payment_status==='paid') onPaid(row.razorpay_order_id);
      setNotice(updates.size ? Array.from(updates).join(' / ') : 'Updated at '+new Date().toLocaleTimeString('en-IN'));
    };
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},30000);
    window.addEventListener('focus',reload);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',reload)};
  },[userId,version,onPaid]);
  const groups=new Map<string,Line[]>();
  for(const row of orders||[]){
    const key=liveShop?row.id:row.razorpay_order_id||row.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(row);
  }
  return <main className="history">
    <a href="#collection">← Browse gifts</a>
    <h1>My orders</h1>
    <button onClick={reload}>Refresh orders</button>
    <p role="status">{notice || 'Loading orders…'}</p>
    {orders?.length===0 && <p>No orders yet.</p>}
    <div aria-live="polite">{Array.from(groups,([key,rows])=><Receipt now={now} key={key} rows={rows} reload={reload}/>)}</div>
  </main>;
}
