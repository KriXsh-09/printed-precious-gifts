import {useState,useEffect} from 'react';
import type {User} from '@supabase/supabase-js';
import {supabase} from '../lib/supabase';

export function PhoneAuth({mode,done}:{mode:'signin'|'register'|'link';done:(u:User)=>void}){
  const [enabled,enable]=useState<boolean>();
  const [mobile,number]=useState('');
  const [name,rename]=useState('');
  const [token,code]=useState('');
  const [sent,mark]=useState(false);
  const [wait,delay]=useState(0);
  const [busy,lock]=useState(false);
  const [error,notify]=useState('');
  useEffect(()=>{
    fetch(import.meta.env.VITE_SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:import.meta.env.VITE_SUPABASE_ANON_KEY}})
      .then(r=>r.json()).then(s=>enable(s.external?.phone===true)).catch(()=>enable(false));
  },[]);
  useEffect(()=>{
    if(!wait)return;
    const timer=setTimeout(()=>delay(wait-1),1000);
    return ()=>clearTimeout(timer);
  },[wait]);
  if(!enabled)return <p className="sms-info" role="status">{enabled===undefined?'Checking SMS availability…':'Mobile verification is currently unavailable. '+(mode==='link'?'Your delivery number can still be saved.':'Please use email to continue.')}</p>;
  const phone='+91'+mobile;
  async function run(verify:boolean){
    if(busy||(!verify&&wait))return;
    lock(true);notify('');
    try{
      if(verify){
        const {data,error}=await supabase.auth.verifyOtp({phone,token,type:mode==='link'?'phone_change':'sms'});
        if(error||!data.user)throw Error();
        done(data.user);
      }else{
        const {error}=mode==='link'?await supabase.auth.updateUser({phone}):
          await supabase.auth.signInWithOtp({phone,options:{shouldCreateUser:mode==='register',
            ...(mode==='register'?{data:{full_name:name.trim()}}:{})}});
        if(error)throw Error();
        mark(true);delay(60);code('');
      }
    }catch{notify(verify?'Code invalid or expired. Try again.':'Could not send a code. Check the number and try again later.')}
    finally{lock(false)}
  }
  return <form className="contact-form" onSubmit={e=>{e.preventDefault();void run(sent)}}>
    {sent?<><p>Enter the SMS code sent to +91 {mobile}.</p>
      <label>Verification code<input autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={token} onChange={e=>code(e.target.value)}/></label></>:
      <>{mode==='register'&&<label>Full name<input autoComplete="name" required pattern=".*\S.*" maxLength={100} value={name} onChange={e=>rename(e.target.value)}/></label>}
      <label>Indian mobile number (+91)<input required autoComplete="tel-national" inputMode="tel" pattern="[6-9][0-9]{9}" maxLength={10} placeholder="10-digit mobile number" value={mobile} onChange={e=>number(e.target.value.replace(/\D/g,''))}/></label>
      {mode==='register'&&<small>Already use email? Sign in with email and link your mobile in My profile to keep your orders.</small>}</>}
    {error&&<p role="alert">{error}</p>}
    <button className="account-action" disabled={busy||(!sent&&!!wait)}>{busy?'Please wait…':sent?'Verify code':wait?'Retry in '+wait+'s':'Send OTP'}</button>
    {sent&&<div className="phone-tools"><button type="button" disabled={busy} onClick={()=>{mark(false);code('');notify('')}}>Edit number</button>
    <button type="button" disabled={busy||!!wait} onClick={()=>run(false)}>Resend {wait?wait+'s':''}</button></div>}
  </form>;
}
