import { Shop, ProductPage } from './components/Store';
import { ready, options, type Size } from './lib/pricing';
import { catalogOnly, previewProducts, previewNotice } from './lib/catalogPreview';
import type { User } from '@supabase/supabase-js';

import { useCallback, useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { CartDrawer } from './components/CartDrawer';
import type { CartItem } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';
import { supabase } from './lib/supabase';
import { API_BASE, api } from './lib/api';
import {Logo} from './components/Logo';
import {lazy,Suspense} from 'react';
import { CustomizeModal } from './components/CustomizeModal';
const Profile=lazy(()=>import('./components/Profile').then(m=>({default:m.Profile})));
const AdminPanel=lazy(()=>import('./components/AdminPanel').then(m=>({default:m.AdminPanel})));
const MyOrders=lazy(()=>import('./components/MyOrders').then(m=>({default:m.MyOrders})));
import { Support } from './components/Support';
import { Reviews } from './components/Reviews';
import type { Review } from './components/Reviews';

export interface Product {
  id: number;
  title: string;
  description: string;
  price: number;
  size_prices?: Record<string,number> | null;
  is_available?: boolean;
  stock?: number | null;
  revision?: number;
  price_4in?: number;
  price_6in?: number;
  price_8in?: number;
  rating: number;
  reviews: number;
  image: string;
  images?: string[];
  collection_id: string;
  is_popular: boolean;
  tag?: string;
}

function App() {
  const [loading, setLoading] = useState(!catalogOnly);
  const [selectedSize, setSelectedSize] = useState<Size>('4"');
  const [cartOwner,setCartOwner] = useState('');
  const [cartNotice,setCartNotice] = useState('');

  // Cart, Auth & Products States
  const [user, setUser] = useState<User | null>(null);
  const [adminId, setAdminId] = useState<string | null>(null);
  const isAdmin = !!user && adminId === user.id;
  const [cart, setCart] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Product[]>(catalogOnly ? previewProducts : []);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'signin' | 'register'>('signin');
  const [currentView, setCurrentView] = useState<string>('home');
  const currentViewRef = useRef(currentView);

  // Customization Modal State
  const [customizeProduct, setCustomizeProduct] = useState<Product | null>(null);
  const [pendingCustomizeProduct, setPendingCustomizeProduct] = useState<Product | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  const handleOpenCustomize = (product: Product, size: Size) => {
    setSelectedSize(size);
    if (catalogOnly) return previewNotice();
    if (!user) {
      // User not logged in — save the product and prompt login
      setPendingCustomizeProduct(product);
      setAuthTab('signin');
      setIsAuthOpen(true);
      return;
    }

    if (product.collection_id === 'vault' || product.collection_id === 'readymade' || product.collection_id === 'lamps') {
      handleAddToCart({
        cartItemId: `${product.id}-vault`,
        id: product.id,
        title: product.title,
        price: product.price,
        image: product.image,
        size: 'Standard',
      });
      return;
    }

    setCustomizeProduct(product);
  };

  useEffect(() => {
    currentViewRef.current = currentView;
  }, [currentView]);

  // Hash change listener for router
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      let nextView = 'home';
      if (hash === '#admin') {
        nextView = 'admin';
      } else if (hash === '#profile') {
        nextView='profile';
      } else if (hash === '#my-orders') {
        nextView = 'my-orders';
      } else if (hash === '#support' || hash.startsWith('#support/')) {
        nextView = 'support';
      } else if (/^#product\/\d+$/.test(hash)) {
        nextView = hash.slice(1);
      } else if (hash.startsWith('#collections/')) {
        const id = hash.replace('#collections/', '');
        nextView = `collection-${id}`;
      }

      const prevView = currentViewRef.current;
      setCurrentView(nextView);

      const isHomeAnchor = nextView === 'home' && hash &&
        !hash.startsWith('#collections/') &&
        !hash.startsWith('#support') &&
        !hash.startsWith('#my-orders') &&
        hash !== '#admin' &&
        hash !== '#' &&
        hash !== '#/';

      if (isHomeAnchor) {
        if (prevView !== 'home') {
          // Transitioning from another view to home view: wait for rendering, then scroll
          setTimeout(() => {
            const id = hash.substring(1);
            const element = document.getElementById(id);
            if (element) {
              element.scrollIntoView({ behavior: 'smooth' });
            } else {
              window.scrollTo(0, 0);
            }
          }, 100);
        } else {
          // Already on home view: let the browser/Lenis handle anchor scrolling.
          // Do NOT scroll to top.
        }
      } else {
        // Not a home anchor (e.g. going to admin, collection, or home-top), scroll to top.
        window.scrollTo(0, 0);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange(); // initial check

    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Dynamic role checker based on backend API
  useEffect(() => {
    let active = true;
    if (user) api('auth/role').then(res => res.json()).then(data => {
      if (active) setAdminId(data.role === 'admin' ? user.id : null);
    }).catch(() => { if (active) setAdminId(null); });
    return () => { active = false; };
  }, [user]);


  // Read catalog data without seeding production tables
  useEffect(() => {
    if (catalogOnly) {
      const api = import.meta.env.VITE_API_BASE_URL;
      if (!api) return;
      const controller = new AbortController();
      fetch(api + '/api/catalog', { signal: controller.signal })
        .then(res => {
          if (!res.ok) throw Error('Catalog offline');
          return res.json();
        })
        .then(rows => setProducts(rows))
        .catch(() => { if (!controller.signal.aborted) console.warn('Showing local samples'); });
      return () => controller.abort();
    }
    supabase.from('products').select('*').order('id').then(({ data, error }) => {
      setLoading(false);
      if (error) alert('Catalog unavailable. Please refresh.');
      else setProducts(data);
    });
    supabase.from('reviews').select('*').order('created_at', { ascending: false })
      .then(({ data }) => setReviews(data || []));
  }, []);

  // Supabase Auth state listener
  useEffect(() => {
    if (catalogOnly) return;
    // Listen to changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (_event === 'TOKEN_REFRESHED') return;
      if (!session) {
        setIsCartOpen(false);
        setAdminId(null);
        setCustomizeProduct(null);
      }
      if (_event === 'SIGNED_OUT') {
        window.location.hash = '';
        setCurrentView('home');
      }
    });

    return () => subscription.unsubscribe();
  }, []);


  // Persist only product references, choices and private object keys per account.
  useEffect(() => {
    const owner = user?.id ?? '';
    if (loading || cartOwner === owner) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      let restored: CartItem[] = [];
      let notice = '';
      try {
        const rows: CartItem[] = owner ? JSON.parse(localStorage.getItem('gw.cart.'+owner) || '[]') : [];
        for (const item of rows) {
          const p = products.find(p=>p.collection_id!=="divine" && p.id===item.id);
          const variant = p && options(p).find(o=>o.size===item.size);
          if (!p || p.is_available===false || p.stock===0 || (ready(p) ? item.size!=='Standard' : !variant || !item.photoPath?.startsWith(owner+'/')) ||
            !Number.isInteger(item.quantity) || item.quantity<1 || item.quantity>100) {
            notice='Unavailable items were removed.';
            continue;
          }
          const price = ready(p) ? p.price : variant!.price;
          if (price!==item.price) notice='Prices have changed. Review your total before paying.';
          restored.push({ id:p.id, title:p.title, image:p.image, cartItemId:item.cartItemId,
            size:item.size, photoPath: ready(p)?undefined:item.photoPath, quantity:item.quantity, price });
        }
      } catch { restored=[]; }
      setCartNotice(notice);
      setCart(restored);
      setCartOwner(owner);
    });
    return ()=>{ active=false; };
  }, [user, products, loading, cartOwner]);

  useEffect(()=>{
    if (!cartOwner || user?.id!==cartOwner) return;
    const rows = cart.map(({cartItemId,id,size,price,quantity,photoPath})=>({cartItemId,id,size,price,quantity,photoPath}));
    try { localStorage.setItem('gw.cart.'+cartOwner,JSON.stringify(rows)); } catch { /* Private browsing */ }
  },[cart,cartOwner,user]);

  // Product CRUD
  const handleAddProduct = async (product: Omit<Product, 'id' | 'rating' | 'reviews'>) => {
    const res = await api('products', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product) });
    const saved = await res.json();
    setProducts(prev => [...prev, saved]);
  };
  const handleUpdateProduct = async (id: number, product: Partial<Product>) => {
    const res = await api('products/' + id, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(product) });
    const saved = await res.json();
    setProducts(prev => prev.map(p => p.id === id ? saved : p));
  };
  const handleDeleteProduct = async (id: number) => {
    try {
      await api('products/' + id, { method: 'DELETE' });
      setProducts(prev => prev.filter(p => p.id !== id));
    } catch {
      alert('Product could not be deleted.');
    }
  };
  const handleAddReview = async (newReview: Omit<Review, 'id' | 'created_at'>) => {
    const { data, error } = await supabase.from('reviews').insert(newReview).select().single();
    if (error) throw error;
    setReviews(prev => [data, ...prev]);
  };

  // Cart Operations
  const handleAddToCart = (itemToAdd: Omit<CartItem, 'quantity'>) => {
    setCart((prevCart) => {
      const existingItem = prevCart.find((item) => item.cartItemId === itemToAdd.cartItemId);
      if (existingItem) {
        return prevCart.map((item) =>
          item.cartItemId === itemToAdd.cartItemId ? { ...item, quantity: Math.min(100,item.quantity + 1) } : item
        );
      }
      return [...prevCart, { ...itemToAdd, quantity: 1 }];
    });
    setIsCartOpen(true);
  };

  const handleUpdateQuantity = (cartItemId: string, delta: number) => {
    setCart((prevCart) =>
      prevCart.map((item) => {
        if (item.cartItemId === cartItemId) {
          const newQty = item.quantity + delta;
          return { ...item, quantity: Math.max(1,Math.min(100,newQty)) };
        }
        return item;
      })
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    setCart((prevCart) => prevCart.filter((item) => item.cartItemId !== cartItemId));
  };

  const handleCheckout = async (shippingDetails?: { customerName: string; mobileNumber: string; address: string }) => {
    if (!user) {
      alert('Please login to place an order.');
      return;
    }

    if (cart.length === 0) {
      alert('Your cart is empty.');
      return;
    }

    setIsCheckingOut(true);
    try {
      const payload=cart.map(item=>({
        customer_name:shippingDetails?.customerName, mobile_number:shippingDetails?.mobileNumber,
        address:shippingDetails?.address, product_id:item.id, selected_size:item.size || 'Standard',
        custom_photo_url:item.photoPath || null, price:item.price, quantity:item.quantity
      }));
      const res=await api(simulate?'simulation':'orders/initiate',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
      });
      const order=await res.json();
      try {
        localStorage.setItem('gw.attempt.'+user.id,JSON.stringify({ref:order.razorpay_order_id,
          lines:cart.map(i=>[i.cartItemId,i.quantity])}));
      } catch { /* Order history remains available. */ }
      setIsCartOpen(false);
      window.location.assign('#my-orders');
      setHistoryVersion(v=>v+1);
    } catch(err) {
      if (err instanceof Error && err.message==='active') {
        setIsCartOpen(false);
        window.location.assign('#my-orders');
        setHistoryVersion(v=>v+1);
      } else alert(err instanceof Error?err.message:'Check My Orders before retrying.');
    } finally {setIsCheckingOut(false)}
  };

  const [historyVersion,setHistoryVersion]=useState(0);
  const [simulationAvailable,setSimulationAvailable]=useState(false);
  useEffect(()=>{
    if(isAdmin) fetch(API_BASE+'/healthz').then(r=>r.json()).then(data=>setSimulationAvailable(data.simulator===true)).catch(()=>{});
  },[isAdmin]);
  const simulate=isAdmin && simulationAvailable;
  const onPaid=useCallback((ref:string)=>{
    if(!user || cartOwner!==user.id || loading) return;
    try {
      const key='gw.attempt.'+user.id;
      const attempt=JSON.parse(localStorage.getItem(key)||'null');
      if(attempt?.ref!==ref) return;
      const lines=new Map<string,number>(attempt.lines);
      setCart(prev=>prev.filter(i=>lines.get(i.cartItemId)!==i.quantity));
      localStorage.removeItem(key);
    } catch { /* Storage can be disabled. */ }
  },[user,cartOwner,loading]);

  const handleSignOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setUser(null);
      window.location.hash = '';
      setCurrentView('home');
      alert('Successfully signed out!');
    } catch (err) {
      console.error('Error signing out:', err);
    }
  };

  const handleOpenAuth = (tab: 'signin' | 'register') => {
    if (catalogOnly) return previewNotice();
    setAuthTab(tab);
    setIsAuthOpen(true);
  };

  const cartCount = user?.id!==cartOwner ? 0 : cart.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <div className="app-wrapper">
      <main className="main-content">
            <Header
              logoText="Giftworld"
              navItems={[{label:'Custom 3D',href:'#collections/custom'}, {label:'Ready-made Gifts',href:'#collections/vault'}, {label:'How it works',href:'#how'}, {label:'Support',href:'#support'}]}
              cartCount={cartCount}
              onOpenCart={() => setIsCartOpen(true)}
              currentUser={user}
              onSignOut={handleSignOut}
              onOpenAuth={handleOpenAuth}
              isAdminUser={isAdmin}
            />

            <Suspense fallback={<p role="status">Loading page…</p>}>
            {currentView === 'admin' && isAdmin && user ? (
              <AdminPanel
                products={products}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            ) : currentView==='profile' && user ? (
              <Profile cartOpen={isCartOpen} key={user.id} user={user} count={cartCount} cart={()=>setIsCartOpen(true)} logout={handleSignOut}/>
            ) : currentView === 'my-orders' && user ? (
              <MyOrders key={user.id+historyVersion} userId={user.id} onPaid={onPaid} />
            ) : currentView === 'support' ? (
              <Support />
            ) : currentView.startsWith('product/') ? (
              <ProductPage key={currentView} loading={loading} product={products.find(p=>p.collection_id!=="divine" && p.id===Number(currentView.split('/')[1]))} choose={handleOpenCustomize}/>
            ) : (
              <>
                <Shop key={currentView} products={products.filter(p=>p.collection_id!=='divine')} loading={loading}
                  category={currentView.startsWith('collection-') ? currentView.slice(11) : ''}/>
                {currentView==='home' && reviews.length>0 &&
                <Reviews
                  products={products.filter(p=>p.collection_id!=='divine')}
                  reviews={reviews}
                  currentUser={user}
                  onAddReview={handleAddReview}
                  onOpenAuth={handleOpenAuth}
                />}
              </>
            )}

            </Suspense>
            <footer className="footer-container">
              <div className="footer-content">
                <div className="footer-brand">
                  <div className="logo-link">
                    <Logo/>
                    <span>Giftworld</span>
                  </div>
                  <p className="footer-desc">Premium 3D printed custom miniatures, spiritual deity statues, and customized gifts designed to capture your special moments forever.</p>
                </div>
                <div className="footer-links-group">
                  <div className="footer-links-col">
                    <h4>Collections</h4>
                    <a href="#collections/custom">Custom 3D</a>
                    <a href="#collections/couples">Couples · Full Statue</a>
                    <a href="#collections/singles">Singles · Full Statue</a>
                    <a href="#collections/vault">Ready-made Gifts</a>
                  </div>
                  <div className="footer-links-col">
                    <h4>Support</h4>
                    <a href="#support/faq">FAQs</a>
                    <a href="#support/shipping">Shipping & Returns</a>
                    <a href="https://wa.me/917542043169" target="_blank" rel="noopener noreferrer">Contact Us</a>
                  </div>
                </div>
              </div>
              <div className="footer-bottom">
                <p>&copy; {new Date().getFullYear()} Giftworld. All rights reserved.</p>
              </div>
            </footer>

            {/* Global Drawer and Modals */}
            <CartDrawer user={user} simulate={simulate} key={user?.id+String(isCartOpen)}
              isOpen={isCartOpen}
              onClose={() => setIsCartOpen(false)}
              notice={cartNotice}
              cartItems={user?.id===cartOwner?cart:[]}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onCheckout={handleCheckout}
              isCheckingOut={isCheckingOut}
            />

            <AuthModal key={String(isAuthOpen)+authTab}
              isOpen={isAuthOpen}
              onClose={() => {
                setIsAuthOpen(false);
                // Clear pending product if user closes auth without signing in
                if (!user) setPendingCustomizeProduct(null);
              }}
              initialTab={authTab}
              onAuthSuccess={(userData) => {
                setUser(userData);
                // Auto-open customize modal or add direct if readymade
                if (pendingCustomizeProduct) {
                  const prod = pendingCustomizeProduct;
                  setPendingCustomizeProduct(null);
                  setTimeout(() => {
                    if (prod.collection_id === 'vault' || prod.collection_id === 'readymade' || prod.collection_id === 'lamps') {
                      handleAddToCart({
                        cartItemId: `${prod.id}-vault`,
                        id: prod.id,
                        title: prod.title,
                        price: prod.price,
                        image: prod.image,
                        size: 'Standard',
                      });
                    } else {
                      setCustomizeProduct(prod);
                    }
                  }, 500);
                }
              }}
            />

            <CustomizeModal key={user?.id + ':' + customizeProduct?.id}
              isOpen={customizeProduct !== null}
              onClose={() => setCustomizeProduct(null)}
              initialSize={selectedSize}
              product={customizeProduct}
              userId={user?.id}
              userEmail={user?.email}
              onAddToCart={handleAddToCart}
            />
      </main>
    </div>
  );
}

export default App;
