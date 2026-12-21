import { catalogOnly, previewProducts, previewNotice } from './lib/catalogPreview';
import type { User } from '@supabase/supabase-js';

interface PaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}
declare global {
  interface Window {
    Razorpay?: new (options: object) => { open(): void };
  }
}
import { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { MostPopular } from './components/MostPopular';
import { WhyChooseUs } from './components/WhyChooseUs';
import { OurCollection } from './components/OurCollection';
import { CartDrawer } from './components/CartDrawer';
import type { CartItem } from './components/CartDrawer';
import { AuthModal } from './components/AuthModal';
import { supabase } from './lib/supabase';
import { API_BASE, api } from './lib/api';
import * as Icons from 'lucide-react';
import Lenis from 'lenis';
import { AdminPanel } from './components/AdminPanel';
import { CollectionView } from './components/CollectionView';
import { CustomizeModal } from './components/CustomizeModal';
import { MyOrders } from './components/MyOrders';
import { Support } from './components/Support';
import { Reviews } from './components/Reviews';
import type { Review } from './components/Reviews';

interface BackendData {
  logo: {
    text: string;
    icon: string;
  };
  navigation: Array<{ label: string; href: string }>;
  hero: {
    title: string;
    subtitle: string;
    cta: {
      text: string;
      href: string;
    };
  };
}

export interface Product {
  id: number;
  title: string;
  description: string;
  price: number;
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
  const [data] = useState<BackendData | null>({
    logo: {
      text: 'Giftworld',
      icon: 'Gift'
    },
    navigation: [
      { label: 'Most Popular', href: '#most-popular' },
      { label: 'Our Collection', href: '#collection' },
      { label: 'Vault', href: '#collections/vault' },
      { label: 'Support', href: '#support' }
    ],
    hero: {
      title: 'Perfect Gifts for your loved ones',
      subtitle: 'Discover beautifully detailed deity statues, custom couple figurines, and personalized gifts crafted to perfection.',
      cta: {
        text: 'Explore Collection',
        href: '#collection'
      }
    }
  });
  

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

  const handleOpenCustomize = (product: Product) => {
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
        cartItemId: `${product.id}-vault-${crypto.randomUUID()}`,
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

  // Initialize Lenis smooth scroll
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    function raf(time: number) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }

    requestAnimationFrame(raf);

    return () => {
      lenis.destroy();
    };
  }, []);

  // Hash change listener for router
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      let nextView = 'home';
      if (hash === '#admin') {
        nextView = 'admin';
      } else if (hash === '#my-orders') {
        nextView = 'my-orders';
      } else if (hash === '#support' || hash.startsWith('#support/')) {
        nextView = 'support';
      } else if (hash.startsWith('#collections/')) {
        const id = hash.replace('#collections/', '');
        nextView = `collection-${id}`;
      }

      const prevView = currentViewRef.current;
      setCurrentView(nextView);

      const isHomeAnchor = hash && 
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
      if (error) alert('Catalog unavailable. Please refresh.');
      else setProducts(data);
    });
    supabase.from('reviews').select('*').order('created_at', { ascending: false })
      .then(({ data }) => setReviews(data || []));
  }, []);

  // Supabase Auth state listener
  useEffect(() => {
    if (catalogOnly) return;
    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setUser(session.user);
      }
    });

    // Listen to changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setUser(session.user);
        // Force redirect to home on sign in
        window.location.hash = '';
        setCurrentView('home');
      } else {
        setCart([]);
        setIsCartOpen(false);
        setAdminId(null);
        setCustomizeProduct(null);
        setUser(null);
        // Force redirect to home on sign out
        window.location.hash = '';
        setCurrentView('home');
      }
    });

    return () => subscription.unsubscribe();
  }, []);


  // Product CRUD Handlers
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
          item.cartItemId === itemToAdd.cartItemId ? { ...item, quantity: item.quantity + 1 } : item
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
          return { ...item, quantity: newQty > 0 ? newQty : 1 };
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
      const health = await fetch(API_BASE + '/healthz', { cache: 'no-store' });
      if (!health.ok || (await health.json()).payments !== 'test') {
        setIsCheckingOut(false);
        alert('Test payments are disabled. Your cart is saved for this session.');
        return;
      }
    } catch {
      setIsCheckingOut(false);
      alert('Staging API unavailable. Please retry in a moment.');
      return;
    }
    if (!window.Razorpay) {
      setIsCheckingOut(false);
      alert('Razorpay payment gateway script is not loaded yet. Please check your internet connection or try again.');
      return;
    }

    setIsCheckingOut(true);

    try {
      const orderPayloads = cart.map(item => ({
        customer_name: shippingDetails?.customerName,
        mobile_number: shippingDetails?.mobileNumber,
        address: shippingDetails?.address,
        product_id: item.id,
        selected_size: item.size || 'Standard',
        custom_photo_url: item.photoPath || null,
        price: item.price,
        quantity: item.quantity,
      }));

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      // Initiate order on the backend to create Razorpay Order
      const res = await fetch(`${API_BASE}/api/orders/initiate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(orderPayloads)
      });

      if (!res.ok) {
        throw new Error(res.status === 409 ? 'Price changed. Refresh and review your cart.' : 'Checkout unavailable. Check your details and try again.');
      }

      const orderData = await res.json();

      // Open Razorpay Checkout Modal
      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'Giftworld',
        description: 'Payment for your 3D printed gifts',
        order_id: orderData.razorpay_order_id,
        handler: async function (response: PaymentResponse) {
          setIsCheckingOut(true);
          try {
            // Verify payment on backend
            const verifyRes = await fetch(`${API_BASE}/api/orders/verify`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              })
            });

            if (!verifyRes.ok) {
              throw new Error('Payment verification failed');
            }

            setCart([]);
            setIsCartOpen(false);
            alert('Payment successful and order placed!');
            window.location.hash = '#my-orders';
          } catch (verifyErr) {
            console.error('Error during signature verification:', verifyErr);
            alert('Confirming payment. Check My Orders before paying again.');
            setIsCartOpen(false);
            window.location.hash = '#my-orders';
          } finally {
            setIsCheckingOut(false);
          }
        },
        prefill: {
          name: shippingDetails?.customerName || user.user_metadata?.full_name || 'Customer',
          contact: shippingDetails?.mobileNumber || '',
          email: user.email || ''
        },
        theme: {
          color: '#4f46e5'
        },
        modal: {
          ondismiss: function () {
            setIsCheckingOut(false);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Checkout unavailable.');
      setIsCheckingOut(false);
    }
  };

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

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <div className="app-wrapper">
      <main className="main-content">
            <Header 
              logoText={data?.logo?.text} 
              navItems={data?.navigation}
              cartCount={cartCount}
              onOpenCart={() => setIsCartOpen(true)}
              currentUser={user}
              onSignOut={handleSignOut}
              onOpenAuth={handleOpenAuth}
              isAdminUser={isAdmin}
            />

            {/* Dynamic View rendering */}
            {currentView === 'admin' && isAdmin && user ? (
              <AdminPanel
                products={products}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            ) : currentView === 'my-orders' && user ? (
              <MyOrders key={user.id} userId={user.id} />
            ) : currentView === 'support' ? (
              <Support />
            ) : currentView.startsWith('collection-') ? (
              <CollectionView
                collectionId={currentView.replace('collection-', '')}
                products={products}
                onAddToCart={handleOpenCustomize}
              />
            ) : (
              <>
                <Hero 
                  title={data?.hero?.title} 
                  subtitle={data?.hero?.subtitle} 
                  ctaText={data?.hero?.cta?.text} 
                  ctaHref={data?.hero?.cta?.href} 
                />
                <MostPopular 
                  onAddToCart={handleOpenCustomize} 
                  // Pass down only marked popular items
                  popularProducts={products.filter((p) => p.is_popular)} 
                />
                <WhyChooseUs />
                <OurCollection />
                <Reviews
                  products={products}
                  reviews={reviews}
                  currentUser={user}
                  onAddReview={handleAddReview}
                  onOpenAuth={handleOpenAuth}
                />
              </>
            )}
            
            {/* Elegant Footer */}
            <footer className="footer-container">
              <div className="footer-content">
                <div className="footer-brand">
                  <div className="logo-link">
                    <Icons.Gift className="logo-icon" size={24} strokeWidth={2.2} />
                    <span>Giftworld</span>
                  </div>
                  <p className="footer-desc">Premium 3D printed custom miniatures, spiritual deity statues, and customized gifts designed to capture your special moments forever.</p>
                </div>
                <div className="footer-links-group">
                  <div className="footer-links-col">
                    <h4>Collections</h4>
                    <a href="#collections/divine">Divine Statues</a>
                    <a href="#collections/couples">Custom Couples</a>
                    <a href="#collections/singles">Custom Singles</a>
                    <a href="#collections/vault">Vault</a>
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
                <div className="footer-socials">
                  <a href="#instagram" aria-label="Instagram" className="social-icon-link">
                    <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                    </svg>
                  </a>
                  <a href="#facebook" aria-label="Facebook" className="social-icon-link">
                    <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
                    </svg>
                  </a>
                  <a href="#twitter" aria-label="Twitter" className="social-icon-link">
                    <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"></path>
                    </svg>
                  </a>
                </div>
              </div>
            </footer>

            {/* Global Drawer and Modals */}
            <CartDrawer key={user?.id}
              isOpen={isCartOpen}
              onClose={() => setIsCartOpen(false)}
              cartItems={cart}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onCheckout={handleCheckout}
              isCheckingOut={isCheckingOut}
            />

            <AuthModal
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
                        cartItemId: `${prod.id}-vault-${crypto.randomUUID()}`,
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
