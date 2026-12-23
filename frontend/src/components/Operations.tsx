import {liveShop} from '../lib/release';
import {useEffect,useState} from 'react';
import {api} from '../lib/api';
import {ProductImage} from './Store';

type Event={action:string;note:string;occurred_at:string;amount:number;actor:string};
type Line={
  id:string;ops_version:number;status:string;payment_status:string;paused:boolean;
  razorpay_order_id:string;razorpay_payment_id:string;product_title:string;product_image:string;
  selected_size:string;quantity:number;price:number;refunded:number;custom_photo_url:string;
  customer_name:string;mobile_number:string;address:string;user_email:string;
  carrier:string;tracking:string;replacement:string;replacement_carrier:string;replacement_tracking:string;
  due_date:string;created_at:string;order_events:Event[];
};
type Report={reference:string;gross:number;refunds:number;net:number};
type Download=(id:string,title:string)=>void;
const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n);
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
const simulation=(r:Line)=>r.razorpay_order_id.startsWith('sim_');
const balance=(r:Line)=>(Math.round(r.price*100)*r.quantity-Math.round(r.refunded*100))/100;
function stage(r:Line){
  if(r.status==='cancelled')return 'Cancelled';
  if(r.payment_status==='review')return 'Payment review';
  if(r.paused)return 'On hold';
  if(r.replacement)return 'Replacement · '+r.replacement;
  if(r.status==='processing')return r.selected_size==='Standard'?'Ready for inspection':r.custom_photo_url?'Artwork approval':'Missing artwork';
  return r.status==='approved'?'Ready to print':r.status;
}
function actions(r:Line){
  const cancel=simulation(r)?['cancel']:[];
  if(r.status==='cancelled')return [];
  if(r.payment_status==='review')return cancel;
  if(r.paused)return ['resume',...cancel];
  if(r.replacement)return r.replacement==='preparing'?['ship replacement']:r.replacement==='shipped'?['deliver replacement']:[];
  if(['delivered','shipped'].includes(r.status))return [
    ...(r.status==='shipped'?['deliver']:r.refunded===0?['replace']:[]),
    ...(simulation(r)&&balance(r)>0?['refund']:[])];
  const next:Record<string,string>={processing:r.selected_size==='Standard'?'inspect':r.custom_photo_url?'approve':'',
    approved:'print',printing:'inspect','quality check':'pack',packed:'ship'};
  return [next[r.status],'pause','schedule',...cancel].filter(Boolean);
}
const labels:Record<string,string>={approve:'Approve artwork',print:'Start printing',inspect:'Start quality check',
  pack:'Pass inspection and pack',ship:'Dispatch',deliver:'Confirm delivery',pause:'Place on hold',resume:'Resume',
  schedule:'Set due date',refund:'Simulate refund',cancel:'Cancel and simulate refund',replace:'Replace one damaged unit',
  'ship replacement':'Dispatch replacement','deliver replacement':'Confirm replacement delivery'};

function Job({row:r,refresh,download}:{row:Line;refresh:()=>void;download:Download}){
  const choices=actions(r);
  const [action,choose]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const shipping=action.startsWith('ship');
  const credit=action==='cancel'||action==='refund';
  return <details className="job">
    <summary>
      <ProductImage src={r.product_image||'/sample.png'} alt=""/>
      <div><strong>{r.product_title} × {r.quantity}</strong>
        <p>{r.customer_name} · {r.selected_size} · {money(r.price*r.quantity)}</p>
        <small>{r.razorpay_order_id}</small></div>
      <div><b>{stage(r)}</b>{r.due_date&&<p>Due {r.due_date}</p>}</div>
    </summary>
    <div className="job-body">
      <section>
        <h4>Delivery</h4>
        <p>{r.address}</p><p>{r.mobile_number} · {r.user_email}</p>
        {r.tracking&&<p>{r.carrier} · {r.tracking}</p>}
        {r.replacement_tracking&&<p>Replacement · {r.replacement_carrier} · {r.replacement_tracking}</p>}
        <h4>{simulation(r)?'Simulation':'Payment'} · {r.payment_status}</h4>
        <p>{r.razorpay_payment_id}</p>
        <p>Refunded {money(r.refunded)} · Net {money(balance(r))}</p>
        {r.custom_photo_url&&r.payment_status==='paid'&&<button onClick={()=>download(r.id,r.product_title)}>Download private photo</button>}
        <h4>Activity</h4>
        <p>Ordered {new Date(r.created_at).toLocaleString('en-IN')}</p>
        {[...r.order_events].sort((a,b)=>b.occurred_at.localeCompare(a.occurred_at)).map(e=>
          <p key={e.occurred_at+e.action} title={e.actor||'System'}>{new Date(e.occurred_at).toLocaleString('en-IN')} · {e.action} {e.amount!==0&&money(e.amount)} {e.note}</p>)}
      </section>
      {choices.length>0&&<form onSubmit={async e=>{
        e.preventDefault();
        const fields=Object.fromEntries(new FormData(e.currentTarget));
        if(credit&&!confirm('Confirm simulated refund of '+money(action==='cancel'?balance(r):Number(fields.amount))+' for '+r.product_title+'?'))return;
        setBusy(true);setError('');
        try{
          await api('orders/'+r.id+'/actions',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({...fields,action,version:r.ops_version})});
          refresh();
        }catch{setError('Update unconfirmed. Refresh orders and check the activity, stock and refund balance before retrying.')}
        finally{setBusy(false)}
      }}>
        <label>Next action<select required value={action} onChange={e=>choose(e.target.value)}>
          <option value="">Choose action</option>
          {choices.map(c=><option key={c} value={c}>{labels[c]}</option>)}
        </select></label>
        {shipping&&<><label>Courier<input name="carrier" required minLength={2} maxLength={60}/></label>
          <label>Tracking number<input name="tracking" required pattern="(?:[A-Za-z0-9_]|-){3,80}" /></label></>}
        {action==='schedule'&&<label>Due date<input type="date" name="date" required/></label>}
        {action==='refund'&&<label>Refund in ₹ · Up to {money(balance(r))}<input name="amount" type="number" required min="0.01" step="0.01" max={balance(r)}/></label>}
        {action==='cancel'&&<p>Restores tracked stock and credits {money(balance(r))} in the simulation.</p>}
        {action==='replace'&&<p>Uses one stock unit or production slot. No new charge.</p>}
        {action&&<><label>Staff note {['schedule','pause','refund','cancel','replace'].includes(action)?'(required)':'(optional)'}
          <textarea name="reason" minLength={3} maxLength={500} required={['schedule','pause','refund','cancel','replace'].includes(action)}/></label>
          <button disabled={busy}>{busy?'Updating…':labels[action]}</button></>}
        {error&&<p role="alert">{error}</p>}
      </form>}
    </div>
  </details>;
}

function Finance({day}:{day:string}){
  const [rows,set]=useState<Report[]>();
  const [error,fail]=useState(false);
  useEffect(()=>{
    let live=true;
    api('finance/'+day).then(r=>r.json()).then(data=>{if(live)set(data)}).catch(()=>{if(live)fail(true)});
    return ()=>{live=false};
  },[day]);
  if(!rows)return <p>{error?'Unable to load totals. Refresh orders.':'Loading totals…'}</p>;
  const sum=(key:'gross'|'refunds'|'net')=>money(rows.reduce((n,r)=>n+Math.round(r[key]*100),0)/100);
  return <>
    <div className="ops-stats">{(['gross','refunds','net'] as const).map(k=><div key={k}>{k}<strong>{sum(k)}</strong></div>)}</div>
    <details><summary>Daily breakdown · {rows.length} payment references</summary>
      {rows.map(r=><p key={r.reference}>{r.reference} · {money(r.gross)} − {money(r.refunds)} = {money(r.net)}</p>)}
    </details>
  </>;
}

export function Operations({download}:{download:Download}){
  const [orders,set]=useState<Line[]>();
  const [error,fail]=useState('');
  const [version,bump]=useState(0);
  const [query,search]=useState('');
  const [filter,select]=useState('Active');
  const [day,date]=useState(today);
  useEffect(()=>{
    let live=true;
    api('orders').then(r=>r.json()).then(data=>{if(live){set(data);fail('')}})
      .catch(()=>{if(live)fail('Unable to load the queue. Refresh orders.')});
    return ()=>{live=false};
  },[version]);
  const matches=(orders||[]).filter(r=>{
    const active=!['Cancelled','delivered','Replacement · delivered'].includes(stage(r));
    return (filter==='All'||(filter==='Active'?active:stage(r)===filter))&&
      [r.razorpay_order_id,r.razorpay_payment_id,r.customer_name,r.product_title,r.mobile_number,r.tracking,r.replacement_tracking]
        .join(' ').toLowerCase().includes(query.trim().toLowerCase());
  }).sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')||a.created_at.localeCompare(b.created_at));
  return <section className="ops">
    {liveShop?<p role="status">New checkout is paused for launch preparation.</p>:<Intake/>}
    {orders?.some(r=>stage(r)==='Payment review')&&<p role="alert">Payment review required. Hold affected jobs until reconciled.</p>}
    {orders?.some(r=>r.due_date && r.due_date<today() && !['delivered','shipped','cancelled'].includes(r.status))&&
      <p role="alert">Dispatch overdue. Check the earliest due dates in Active.</p>}
    <div className="ops-tools"><h2>Daily totals</h2><label>India time<input type="date" value={day} onChange={e=>date(e.target.value)}/></label></div>
    {day&&<Finance key={day+version} day={day}/>}
    <div className="ops-tools"><h2>Work queue · {matches.length}</h2>
      <input type="search" aria-label="Search orders" placeholder="Reference, customer or item" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Filter stage" value={filter} onChange={e=>select(e.target.value)}>
        {[...new Set(['Active','All',filter,...(orders||[]).map(stage)])].map(f=><option key={f}>{f}</option>)}
      </select></div>
    {error?<p role="alert">{error}</p>:!orders?<p>Loading orders…</p>:!matches.length?<p>No matching items. Select All to include completed orders.</p>:
      matches.map(r=><Job key={r.id+r.ops_version} row={r} download={download} refresh={()=>bump(v=>v+1)}/>)}
  </section>;
}

type Control={paused:boolean;daily_units:number|null;revision:number};
function Intake(){
  const [config,set]=useState<Control>();
  const [message,notify]=useState('');
  const [busy,lock]=useState(false);
  useEffect(()=>{
    api('intake').then(r=>r.json()).then(set).catch(()=>notify('Checkout controls unavailable. Refresh orders.'));
  },[]);
  return <details className="intake">
    <summary>Checkout controls · {config?config.paused?'Paused':'Open':'Checking…'} · {config?.daily_units?config.daily_units+' custom units per day':'No daily custom limit'}</summary>
    {config&&<form key={config.revision} className="ops-tools" onSubmit={async e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const daily_units=data.get('units')?Number(data.get('units')):null;
      const paused=data.has('paused');
      if(!confirm((paused?'Pause':'Allow')+' new checkouts with '+(daily_units===null?'no daily limit':daily_units+' custom units per day')+'?'))return;
      lock(true);
      try{
        set(await (await api('intake',{method:'PUT',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({paused,daily_units,revision:config.revision})})).json());
        notify('Checkout settings saved.');
      }catch{notify('Save unconfirmed. Refresh orders before retrying.')}
      finally{lock(false)}
    }}>
      <label>Custom units per day · IST<input name="units" type="number" min="1" max="100000" defaultValue={config.daily_units??''} placeholder="Blank for unlimited"/></label>
      <label>Pause new checkouts<input name="paused" type="checkbox" defaultChecked={config.paused}/></label>
      <button disabled={busy}>Save controls</button>
      <p>Pausing includes ready-made gifts. Existing checkout references can still settle.</p>
    </form>}
    <p role="status">{message}</p>
  </details>;
}
