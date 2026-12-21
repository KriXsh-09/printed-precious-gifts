import {liveShop} from '../lib/release';
import type {User} from "@supabase/supabase-js";
import {AddressFields} from "./AddressFields";
import {blank,address,readDelivery,saveDelivery} from "../lib/delivery";
import { PrivatePhoto } from './PrivatePhoto';
import { useDialog } from '../lib/useDialog';
import { ProductImage } from './Store';
import React from 'react';
import * as Icons from 'lucide-react';

export interface CartItem {
  cartItemId: string;
  id: number;
  title: string;
  price: number;
  image: string;
  quantity: number;
  size?: string;
  customPhotoUrl?: string;
  photoPath?: string;
}

interface CartDrawerProps {
  user:User|null;
  notice: string;
  simulate: boolean;
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  onUpdateQuantity: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onCheckout: (shippingDetails: { customerName: string; mobileNumber: string; address: string }) => Promise<void>;
  isCheckingOut: boolean;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  notice, simulate, cartItems,user,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
  isCheckingOut,
}) => {
  const [step,move]=React.useState(0);
  const [delivery,setDelivery]=React.useState(blank(user));
  const [saved,setSaved]=React.useState(false);
  const [remember,save]=React.useState(false);
  const [saving,lock]=React.useState(false);
  const [message,notify]=React.useState('');
  const [ready,setReady]=React.useState(false);
  const owner=user?.id;
  React.useEffect(()=>{
    if(!isOpen||!owner)return;
    let active=true;
    readDelivery(owner).then(data=>{
      if(active && data){setDelivery(data);setSaved(true)}
    }).catch(()=>{if(active)notify('Saved address unavailable. Enter delivery details below.')})
      .finally(()=>{if(active)setReady(true)});
    return ()=>{active=false};
  },[isOpen,owner]);
  const busy=saving||isCheckingOut;
  const close=()=>{if(!busy)onClose()};
  const dialog=useDialog(isOpen,close);
  const body=React.useRef<HTMLDivElement>(null);
  if(!isOpen)return null;
  const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n);
  const total=cartItems.reduce((sum,i)=>sum+Math.round(i.price*100)*i.quantity,0)/100;
  const count=cartItems.reduce((sum,i)=>sum+i.quantity,0);
  function change(next:number){
    move(next);body.current?.scrollTo(0,0);body.current?.focus();
  }
  async function submit(e:React.FormEvent){
    e.preventDefault();
    if(!owner||busy)return;
    if(step===0)return change(1);
    if(step===1){
      if(remember){
        lock(true);
        try{await saveDelivery(owner,delivery);setSaved(true);save(false)}
        catch{notify('Could not save. Uncheck the box to continue without saving.');return}
        finally{lock(false)}
      }
      notify('');change(2);return;
    }
    await onCheckout({customerName:delivery.recipient.trim(),mobileNumber:delivery.mobile,address:address(delivery)});
  }
  const titles=['Shopping cart','Delivery details','Review order'];
  return <div className="cart-overlay" onClick={close}>
    <div ref={dialog} className="cart-drawer bag" role="dialog" aria-modal="true" aria-label={titles[step]} data-lenis-prevent onClick={e=>e.stopPropagation()}>
      <header>
        <div>{step>0&&<button disabled={busy} aria-label="Back" onClick={()=>change(step-1)}><Icons.ArrowLeft/></button>}
          <h2>{titles[step]}</h2>{step===0&&<span>{count}</span>}
          <button disabled={busy} className="cart-close-btn" onClick={close} aria-label="Close cart"><Icons.X/></button>
        </div>
        {!!count&&<ol>{['Cart','Delivery','Review'].map((label,i)=><li key={label} className={step>=i?'done':''} aria-current={step===i?'step':undefined}>{label}</li>)}</ol>}
      </header>
      <form onSubmit={submit}>
        <div className="bag-scroll" ref={body} tabIndex={-1}>
          {notice&&<p role="status">{notice}</p>}
          {!count?<div className="bag-empty"><Icons.ShoppingBag size={40}/><h3>Your cart is empty</h3>
            <a href="#collection" onClick={close}>Explore gifts →</a></div>:step===1?
            ready?<><AddressFields value={delivery} change={setDelivery}/>
              <label className="remember"><input type="checkbox" checked={remember} onChange={e=>save(e.target.checked)}/>
                {saved?'Update my default address':'Save as my default address'}</label>
              <small>Leave unchecked for a one-time gift delivery.</small></>:<p>Loading delivery details…</p>:<>
            {step===2&&<section className="delivery-review">
              <strong>{delivery.recipient} · +91 {delivery.mobile}</strong><p>{address(delivery)}</p>
              <button type="button" disabled={busy} onClick={()=>change(1)}>Edit delivery</button>
            </section>}
            {cartItems.map(i=><article key={i.cartItemId} className="cart-item-card">
              <ProductImage src={i.image} alt={i.title} className="bag-image"/>
              <div className="bag-item">
                <div><h3>{i.title}</h3><strong>{money(i.price*i.quantity)}</strong></div>
                <p>{i.size==='Standard'?'Ready-made':'Custom · '+i.size}{i.quantity>1?' · '+money(i.price)+' each':''}</p>
                {i.photoPath&&<div className="bag-photo">{i.customPhotoUrl?<img src={i.customPhotoUrl} alt="Your reference"/>:<PrivatePhoto path={i.photoPath}/>}<span>Reference photo</span></div>}
                {step===0?<div className="bag-actions">
                  <div><button type="button" aria-label={'Decrease '+i.title} disabled={i.quantity<=1} onClick={()=>onUpdateQuantity(i.cartItemId,-1)}><Icons.Minus size={14}/></button>
                    <span>{i.quantity}</span>
                    <button type="button" aria-label={'Increase '+i.title} disabled={i.quantity>=100} onClick={()=>onUpdateQuantity(i.cartItemId,1)}><Icons.Plus size={14}/></button></div>
                  <button type="button" aria-label={'Remove '+i.title} onClick={()=>onRemoveItem(i.cartItemId)}><Icons.Trash2 size={17}/></button>
                </div>:<p>Qty {i.quantity}</p>}
              </div>
            </article>)}
            {step===0&&<a href="#collection" onClick={close}>← Continue shopping</a>}
          </>}
        </div>
        {!!count&&<footer>
          {message&&<p role="alert">{message}</p>}
          {step===0&&<div><span>Subtotal · {count} {count===1?'item':'items'}</span><span>{money(total)}</span></div>}
          <div className="bag-total" aria-live="polite">Order total <strong>{money(total)}</strong></div>
          {liveShop&&<p role="status">Checkout is temporarily unavailable. Your cart is saved.</p>}
          {simulate&&<small>Staging simulation · No money will be taken</small>}
          <button className="cart-checkout-btn" disabled={(liveShop&&step===2)||busy||(step===1&&!ready)}>
            {liveShop&&step===2?'Checkout paused':busy?'Please wait…':step===0?'Continue to delivery':step===1?'Review order':simulate?'Start simulation':'Continue to payment'} <Icons.ArrowRight size={18}/>
          </button>
        </footer>}
      </form>
    </div>
  </div>
};
