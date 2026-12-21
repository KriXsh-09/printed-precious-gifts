import {useEffect,useState} from 'react';
import {ArrowUpRight,MapPin,Package,ShoppingBag,UserRound,CheckCircle2,LogOut} from 'lucide-react';
import type {User} from '@supabase/supabase-js';
import {supabase} from '../lib/supabase';
import {address,blank,readDelivery,saveDelivery,type Delivery} from '../lib/delivery';
import {AddressFields} from './AddressFields';
import {PhoneAuth} from './PhoneAuth';

export function Profile({user,count,cart,logout,cartOpen}:{cartOpen:boolean;user:User;count:number;cart:()=>void;logout:()=>void}){
  const full=String(user.user_metadata?.full_name||'');
  const [name,setName]=useState(full);
  const [email,setEmail]=useState(user.email||'');
  const [saved,setSaved]=useState<Delivery|null>();
  const [draft,setDraft]=useState(blank(user));
  const [edit,setEdit]=useState(false);
  const [message,notify]=useState('');
  const [busy,lock]=useState(false);
  useEffect(()=>{
    let active=true;
    readDelivery(user.id).then(d=>{if(active)setSaved(d)}).catch(()=>{if(active)notify('Could not load delivery details. Refresh to retry.')});
    return ()=>{active=false};
  },[user.id,cartOpen]);
  async function run(task:()=>Promise<void>,success:string){
    lock(true);notify('');
    try{await task();notify(success)}catch{notify('Changes could not be saved. Check the details and try again.')}
    finally{lock(false)}
  }
  return <main className="account-page">
    <a href="#collection">← Continue shopping</a>
    <h1>My profile</h1>
    <div className="account-grid">
      <aside>
        <div className="identity"><span>{(full||user.email||'G').slice(0,1).toUpperCase()}</span>
          <div><strong>{full||'Giftworld customer'}</strong><p>{user.email||'+'+user.phone}</p></div></div>
        <a href="#my-orders"><Package/>My orders<ArrowUpRight/></a>
        <button onClick={cart}><ShoppingBag/>Shopping cart ({count})<ArrowUpRight/></button>
        <button onClick={logout}><LogOut/>Sign out</button>
      </aside>
      <div>
        <section><h2><UserRound/>Personal details</h2>
          <form className="contact-form" onSubmit={e=>{
            e.preventDefault();
            const change=email.trim()!==user.email && !!email.trim();
            void run(async()=>{
              const {error}=await supabase.auth.updateUser({data:{full_name:name.trim()},...(change?{email:email.trim()}:{})});
              if(error)throw error;
            },change?'Check your inbox to confirm the email change.':'Personal details saved.');
          }}>
            <label>Full name<input autoComplete="name" required pattern=".*\S.*" value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
            <label>Email address<input autoComplete="email" type="email" required={!!user.email} value={email} onChange={e=>setEmail(e.target.value)}/></label>
            <button className="account-action" disabled={busy}>Save details</button>
          </form>
          {user.phone_confirmed_at&&user.phone?<p className="verified"><CheckCircle2 size={17}/> Verified mobile · +{user.phone}</p>:
            <details><summary>Link a mobile number for OTP sign-in</summary><PhoneAuth mode="link" done={()=>notify('Mobile verified.')}/></details>}
        </section>
        <section><h2><MapPin/>Default delivery address</h2>
          {edit?<form onSubmit={e=>{e.preventDefault();void run(async()=>{
            await saveDelivery(user.id,draft);setSaved(draft);setEdit(false);
          },'Address saved.')}}>
            <AddressFields value={draft} change={setDraft}/>
            <button className="account-action" disabled={busy}>Save address</button>
            <button type="button" disabled={busy} onClick={()=>setEdit(false)}>Cancel</button>
          </form>:saved===undefined?<p>Loading delivery details…</p>:<>
            {saved?<><strong>{saved.recipient}</strong><p>{address(saved)}</p><p>+91 {saved.mobile}</p></>:<p>Save a delivery address to speed up checkout. You can choose a different recipient for each gift.</p>}
            <button className="account-action" onClick={()=>{setDraft(saved||blank(user));setEdit(true)}}>{saved?'Edit address':'Add address'}</button>
            {saved&&<button disabled={busy} onClick={()=>{if(confirm('Remove your saved delivery address?'))void run(async()=>{
              const {error}=await supabase.from('delivery_defaults').delete().eq('user_id',user.id);
              if(error)throw error;
              setSaved(null);
            },'Address removed.')}}>Remove</button>}
          </>}
        </section>
        {message&&<p role="status" className="account-message">{message}</p>}
      </div>
    </div>
  </main>
}
