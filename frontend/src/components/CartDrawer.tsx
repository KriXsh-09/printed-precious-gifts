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
  notice, simulate, cartItems,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
  isCheckingOut,
}) => {
  const [shippingName, setShippingName] = React.useState('');
  const [shippingMobile, setShippingMobile] = React.useState('');
  const [shippingAddress, setShippingAddress] = React.useState('');


  const [pin,setPin] = React.useState('');
  const [message,setMessage] = React.useState('');
  const [review,setReview]=React.useState(false);
  const list=React.useRef<HTMLDivElement>(null);
  const switchStep=(value:boolean)=>{
    setReview(value);
    list.current?.scrollTo(0,0);
    requestAnimationFrame(()=>list.current?.focus());
  };
  const handleCheckoutClick = () => {
    if (!shippingName.trim()) {
      setMessage('Please enter your full name for shipping.');
      return;
    }
    if (!/^\+?\d{10,15}$/.test(shippingMobile.trim())) {
      setMessage('Please enter a valid mobile number (at least 10 digits).');
      return;
    }
    if (!shippingAddress.trim()) {
      setMessage('Please enter your delivery address.');
      return;
    }

    if (!/^[1-9]\d{5}$/.test(pin)) {
      setMessage('Enter a six-digit Indian PIN code.');
      return;
    }
    setMessage('');
    if (!review) return switchStep(true);
    onCheckout({
      customerName: shippingName.trim(),
      mobileNumber: shippingMobile.trim(),
      address: shippingAddress.trim() + ', PIN ' + pin
    });
  };

  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const dialog = useDialog(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div className="cart-overlay" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Shopping cart" className="cart-drawer" data-lenis-prevent onClick={(e) => e.stopPropagation()}>
        {/* Drawer Header */}
        <div className="cart-drawer-header">
          <h3>{review?'Review order':'Your Cart'} ({cartItems.reduce((acc, item) => acc + item.quantity, 0)})</h3>
          <button className="cart-close-btn" onClick={onClose} aria-label="Close cart">
            <Icons.X size={22} />
          </button>
        </div>

        {notice && <p role="status">{notice}</p>}
        <div className="cart-drawer-content" tabIndex={-1} ref={list}>
          {cartItems.length === 0 ? (
            <div className="cart-empty-state">
              <Icons.ShoppingBag size={48} className="empty-cart-icon" />
              <h4>Your cart is empty</h4>
              <p>Explore our beautiful collections to find the perfect customized 3D printed gift.</p>
              <button className="cart-shop-btn" onClick={onClose}>
                Start Shopping
              </button>
            </div>
          ) : (
            <div className="cart-items-list">
              {review && <section className="delivery-review">
                <h4>Deliver all items to</h4>
                <p>{shippingName} · {shippingMobile}</p>
                <p>{shippingAddress}, PIN {pin}</p>
                <button disabled={isCheckingOut} onClick={()=>switchStep(false)}>Edit cart or delivery</button>
              </section>}
              {cartItems.map((item) => (
                <div key={item.cartItemId} className="cart-item-card">
                  <ProductImage src={item.image} alt={item.title} className="cart-item-img" />
                  <div className="cart-item-info">
                    <h4 className="cart-item-title">{item.title}</h4>

                    {/* Show size and customization details */}
                    {item.size && item.size !== 'Standard' && (
                      <span className="cart-item-size-badge">
                        <Icons.Ruler size={12} />
                        Size: {item.size}
                      </span>
                    )}

                    {item.photoPath && !item.customPhotoUrl && <PrivatePhoto path={item.photoPath}/>}
                    {item.customPhotoUrl && (
                      <div className="cart-item-details-list">
                        <span className="cart-item-custom-badge">Custom Photo</span>
                        <ProductImage src={item.customPhotoUrl} alt="Custom print upload" className="cart-item-custom-thumb" />
                      </div>
                    )}

                    {!review && <p className="cart-item-price">₹{item.price.toFixed(2)}</p>}
                    
                    {review ? <strong>Qty {item.quantity} · ₹{(item.quantity*item.price).toFixed(2)}</strong> : <div className="cart-item-controls">
                      <div className="quantity-selector">
                        <button 
                          className="qty-btn" 
                          aria-label="Decrease quantity" onClick={() => onUpdateQuantity(item.cartItemId, -1)}
                          disabled={item.quantity <= 1}
                        >
                          <Icons.Minus size={12} />
                        </button>
                        <span className="qty-val">{item.quantity}</span>
                        <button 
                          className="qty-btn" 
                          aria-label="Increase quantity" disabled={item.quantity>=100} onClick={() => onUpdateQuantity(item.cartItemId, 1)}
                        >
                          <Icons.Plus size={12} />
                        </button>
                      </div>
                      <button 
                        className="item-remove-btn" 
                        onClick={() => onRemoveItem(item.cartItemId)}
                        aria-label="Remove item"
                      >
                        <Icons.Trash2 size={16} />
                      </button>
                    </div>}
                  </div>
                </div>
              ))}
              {!review &&
              <div className="cart-shipping-form" style={{ marginTop: '24px', padding: '16px', backgroundColor: 'rgba(0,0,0,0.02)', borderRadius: '16px', border: '1px solid rgba(0,0,0,0.05)' }}>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-dark)' }}>
                  <Icons.MapPin size={16} />
                  <span>Delivery Address</span>
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div className="form-group" style={{ gap: '2px' }}>
                    <label htmlFor="cart-ship-name" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-dark)' }}>Full Name *</label>
                    <input
                      id="cart-ship-name" maxLength={120} autoComplete="name"
                      type="text"
                      placeholder="e.g. Rahul Sharma"
                      value={shippingName}
                      onChange={(e) => setShippingName(e.target.value)}
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '0.85rem', width: '100%', outline: 'none' }}
                    />
                  </div>
                  <div className="form-group" style={{ gap: '2px' }}>
                    <label htmlFor="cart-ship-mobile" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-dark)' }}>Mobile Number *</label>
                    <input
                      id="cart-ship-mobile" autoComplete="tel"
                      type="tel"
                      placeholder="e.g. 9876543210"
                      value={shippingMobile}
                      onChange={(e) => setShippingMobile(e.target.value)}
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '0.85rem', width: '100%', outline: 'none' }}
                    />
                  </div>
                  <div className="form-group" style={{ gap: '2px' }}>
                    <label htmlFor="cart-ship-address" style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-dark)' }}>Shipping Address *</label>
                    <textarea
                      id="cart-ship-address" maxLength={588} autoComplete="street-address"
                      rows={2}
                      placeholder="House, street, city and state"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '0.85rem', width: '100%', fontFamily: 'inherit', resize: 'vertical', outline: 'none' }}
                    />
                  </div>
                  <label className="pin-field">PIN code *
                    <input inputMode="numeric" maxLength={6} autoComplete="postal-code" value={pin}
                      onChange={e=>setPin(e.target.value.replace(/[^0-9]/g,''))} placeholder="Six digits" />
                  </label>
                </div>
              </div>}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {cartItems.length > 0 && (
          <div className="cart-drawer-footer">
            {review && simulate && <small>Staging simulation · No money will be taken</small>}
            {message && <p role="alert">{message}</p>}
            <div className="cart-summary-row">
              <span>{review?'Order total':'Subtotal'}</span>
              <span className="cart-subtotal-val">₹{subtotal.toFixed(2)}</span>
            </div>
            <p className="cart-tax-notice" style={{ fontStyle: 'italic', marginBottom: '10px' }}>
              {cartItems.some(i=>i.size!=='Standard') ? 'Custom orders · Allow 5–9 business days in India.' : 'Vault · Allow 3–5 business days after dispatch.'}
            </p>
            <button 
              className="cart-checkout-btn" 
              onClick={handleCheckoutClick}
              disabled={isCheckingOut}
            >
              {isCheckingOut ? (
                <>
                  <Icons.Loader size={16} className="spinner" />
                  <span>Placing Order...</span>
                </>
              ) : (
                <>
                  <span>{!review?'Review order':simulate?'Start simulation':'Continue to payment'} • ₹{subtotal.toFixed(2)}</span>
                  <Icons.ArrowRight size={16} />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
