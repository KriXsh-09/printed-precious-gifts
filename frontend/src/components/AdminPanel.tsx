import { options } from '../lib/pricing';
import { useDialog } from '../lib/useDialog';
import { ProductImage } from './Store';
import React, { useState } from 'react';
import * as Icons from 'lucide-react';
import { api } from '../lib/api';
import type { Product } from '../App';

interface Order {
  id: string;
  user_id: string;
  payment_status: string;
  razorpay_order_id: string;
  user_email: string;
  customer_name: string;
  mobile_number: string;
  address: string;
  product_id: number;
  product_title: string;
  product_image: string | null;
  selected_size: string;
  custom_photo_url: string | null;
  price: number;
  quantity: number;
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  created_at: string;
  updated_at: string;
}

interface AdminPanelProps {
  products: Product[];
  onAddProduct: (product: Omit<Product, 'id' | 'rating' | 'reviews'>) => void;
  onUpdateProduct: (id: number, product: Partial<Product>) => void;
  onDeleteProduct: (id: number) => void;
}

const collectionsList = [
  { id: 'divine', label: 'Divine Statues' },
  { id: 'couples', label: 'Customized Couples' },
  { id: 'singles', label: 'Customized Singles' },
  { id: 'vault', label: 'Vault' },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  products,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  const [activeTab, setActiveTab] = useState<'products' | 'orders'>('products');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const dialog = useDialog(isFormOpen, () => setIsFormOpen(false));
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selling, setSelling] = useState('');
  const [variants,setVariants] = useState<{height:string;price:string}[]>([]);
  const [stock,setStock] = useState('');
  const [available,setAvailable] = useState(true);
  const [images, setImages] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState('divine');
  const vault = ['vault','readymade','lamps'].includes(collectionId);
  const [isPopular, setIsPopular] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Upload States
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Orders State
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [togglingOrderId, setTogglingOrderId] = useState<string | null>(null);

  const fetchOrders = async () => {
    setOrdersLoading(true);
    setOrdersError(null);

    try {
      setOrders(await (await api('orders')).json());
    } catch (err) {
      console.error('Error fetching orders:', err);
      setOrdersError(err instanceof Error ? err.message : 'Failed to load orders.');
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleStatusChange = async (orderId: string, newStatus: Order['status']) => {
    setTogglingOrderId(orderId);

    try {
      await api('orders/' + orderId + '/status', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });

      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );
    } catch (err) {
      console.error('Error updating order status:', err);
      alert(`Failed to update status: ${err instanceof Error ? err.message : 'Please retry'}`);
    } finally {
      setTogglingOrderId(null);
    }
  };

  const handleDownloadPhoto = async (url: string, productTitle: string) => {
    try {
      const response = await api('orders/' + url + '/photo');
      if (!response.ok) throw new Error('Network response was not ok');
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${productTitle.replace(/\s+/g, '_')}_custom_photo.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      alert('Photo unavailable. Please check the order and try again.');
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (images.length >= 4) {
      setUploadError('Maximum 4 images allowed per product.');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const { publicUrl } = await (await api('products/image', { method: 'POST', body: file })).json();
      setImages(prev => [...prev, publicUrl]);
    } catch (err) {
      console.error('Error uploading image:', err);
      setUploadError(err instanceof Error ? err.message : 'Failed to upload image. Make sure the storage bucket "product-images" is created and public.');
    } finally {
      setIsUploading(false);
      // Reset the file input so the same file can be re-selected
      e.target.value = '';
    }
  };

  const handleRemoveImage = (index: number) => {
    setImages(prev => prev.filter((_, i) => i !== index));
  };

  const openAddForm = () => {
    setEditingProduct(null);
    setTitle('');
    setVariants(['4','6','8'].map(height=>({height,price:''})));
    setStock('');
    setAvailable(true);
    setDescription('');
    setImages([]);
    setSelling('');
    setCollectionId('divine');
    setIsPopular(false);
    setErrorMsg(null);
    setUploadError(null);
    setIsUploading(false);
    setIsFormOpen(true);
  };

  const openEditForm = (product: Product) => {
    setEditingProduct(product);
    setSelling(String(product.price));
    setTitle(product.title);
    setDescription(product.description);
    setVariants(options(product).map(o=>({height:o.size.slice(0,-1),price:String(o.price)})));
    setStock(String(product.stock??''));
    setAvailable(product.is_available!==false);
    // Populate images from product.images array, or fall back to single image
    const productImages = (product.images && product.images.length > 0) ? product.images : [product.image];
    setImages(productImages);
    setCollectionId(product.collection_id);
    setIsPopular(product.is_popular);
    setErrorMsg(null);
    setUploadError(null);
    setIsUploading(false);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const prices = Object.fromEntries(variants.map(v=>[Number(v.height),Number(v.price)]));

    if (vault && !(Number(selling) > 0)) {
      setErrorMsg('Enter a positive price.');
      return;
    }
    if (!vault && Object.keys(prices).length !== variants.length) {
      setErrorMsg('Each height needs to be unique.');
      return;
    }

    if (!title.trim() || images.length === 0) {
      setErrorMsg('Title and at least one image are required.');
      return;
    }

    const payload = {
      title,
      description,
      price: vault ? Number(selling) : Math.min(...Object.values(prices)),
      ...(!vault && { size_prices: prices }),
      stock: stock==='' ? null : Number(stock),
      is_available: available,
      revision: editingProduct?.revision,
      image: images[0], // primary thumbnail for backward compatibility
      images, // full images array
      collection_id: collectionId,
      is_popular: isPopular,
    };

    try {
      if (editingProduct) await onUpdateProduct(editingProduct.id, payload);
      else await onAddProduct(payload);
      setIsFormOpen(false);
    } catch {
      setErrorMsg('Save failed. Refresh to check for stock changes and try again.');
    }
  };

  const handleDelete = (id: number, productTitle: string) => {
    if (window.confirm(`Are you sure you want to delete "${productTitle}"?`)) {
      onDeleteProduct(id);
    }
  };

  // Stats Calculations
  const totalProducts = products.length;
  const popularCount = products.filter((p) => p.is_popular).length;
  const divineCount = products.filter((p) => p.collection_id === 'divine').length;
  const couplesCount = products.filter((p) => p.collection_id === 'couples').length;
  const singlesCount = products.filter((p) => p.collection_id === 'singles').length;
  const lampsCount = products.filter((p) => p.collection_id === 'lamps' || p.collection_id === 'readymade' || p.collection_id === 'vault').length;
  const pendingOrders = orders.filter((o) => o.status === 'pending').length;
  const deliveredOrders = orders.filter((o) => o.status === 'delivered').length;

  return (
    <div className="admin-panel-container">
      {/* Admin Nav Header */}
      <div className="admin-nav-header">
        <a href="#" className="back-home-btn">
          <Icons.ArrowLeft size={16} />
          <span>Back to Storefront</span>
        </a>
      </div>

      <div className="admin-header-section">
        <div>
          <h1 className="admin-title">Admin Dashboard</h1>
          <p className="admin-subtitle">Manage products, orders, and configure your storefront.</p>
        </div>
        {activeTab === 'products' && (
          <button className="admin-add-btn" onClick={openAddForm}>
            <Icons.Plus size={16} />
            <span>Add New Product</span>
          </button>
        )}
        {activeTab === 'orders' && (
          <button className="admin-add-btn" onClick={fetchOrders}>
            <Icons.RefreshCw size={16} />
            <span>Refresh Orders</span>
          </button>
        )}
      </div>

      {/* Tab Bar */}
      <div className="admin-tab-bar">
        <button
          className={`admin-tab-btn ${activeTab === 'products' ? 'active' : ''}`}
          onClick={() => setActiveTab('products')}
        >
          <Icons.Package size={16} />
          <span>Products</span>
          <span className="admin-tab-count">{totalProducts}</span>
        </button>
        <button
          className={`admin-tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
          onClick={() => { setActiveTab('orders'); void fetchOrders(); }}
        >
          <Icons.ShoppingCart size={16} />
          <span>Orders</span>
          {orders.length > 0 && <span className="admin-tab-count">{orders.length}</span>}
        </button>
      </div>

      {/* PRODUCTS TAB */}
      {activeTab === 'products' && (
        <>
          {/* Stats Board */}
          <div className="admin-stats-board">
            <div className="stat-card">
              <div className="stat-icon-wrapper blue">
                <Icons.Layers size={20} />
              </div>
              <div className="stat-info">
                <span className="stat-val">{totalProducts}</span>
                <span className="stat-label">Total Products</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon-wrapper gold">
                <Icons.Award size={20} />
              </div>
              <div className="stat-info">
                <span className="stat-val">{popularCount}</span>
                <span className="stat-label">Popular Items</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-info-mini-grid">
                <div className="mini-stat">
                  <span className="mini-val">{divineCount}</span>
                  <span className="mini-label">Divine</span>
                </div>
                <div className="mini-stat">
                  <span className="mini-val">{couplesCount}</span>
                  <span className="mini-label">Couples</span>
                </div>
                <div className="mini-stat">
                  <span className="mini-val">{singlesCount}</span>
                  <span className="mini-label">Singles</span>
                </div>
                 <div className="mini-stat">
                  <span className="mini-val">{lampsCount}</span>
                  <span className="mini-label">Vault</span>
                </div>
              </div>
            </div>
          </div>

          {/* Data Table */}
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Product Info</th>
                  <th>Collection</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="admin-table-empty">
                      No products available. Click "Add New Product" to create one.
                    </td>
                  </tr>
                ) : (
                  products.map((product) => {
                    const collectionName = collectionsList.find((c) => c.id === product.collection_id)?.label || 'None';
                    const thumbImg = (product.images && product.images.length > 0) ? product.images[0] : product.image;
                    return (
                      <tr key={product.id}>
                        <td>
                          <div className="admin-prod-cell">
                            <ProductImage src={thumbImg} alt={product.title} className="admin-prod-thumb" />
                            <div>
                              <div className="admin-prod-title">{product.title}</div>
                              <div className="admin-prod-desc">{product.description || 'No description provided.'}</div>
                              {product.images && product.images.length > 1 && (
                                <div className="admin-prod-img-count">
                                  <Icons.Images size={12} />
                                  <span>{product.images.length} images</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`admin-collection-badge ${product.collection_id}`}>
                            {collectionName}
                          </span>
                        </td>
                        <td>
                          <span className="admin-price-cell">₹{product.price.toFixed(2)}</span>
                          <div className="admin-prod-desc">{product.is_available===false?'Paused':product.stock==null?'Untracked':product.stock+' remaining'}</div>
                        </td>
                        <td>
                          {product.is_popular ? (
                            <span className="admin-popular-badge">
                              <Icons.Sparkles size={12} />
                              <span>Most Popular</span>
                            </span>
                          ) : (
                            <span className="admin-standard-badge">Standard</span>
                          )}
                        </td>
                        <td>
                          <div className="admin-actions-cell">
                            <button className="admin-action-btn edit" onClick={() => openEditForm(product)} aria-label="Edit product">
                              <Icons.Edit2 size={15} />
                            </button>
                            <button className="admin-action-btn delete" onClick={() => handleDelete(product.id, product.title)} aria-label="Delete product">
                              <Icons.Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ORDERS TAB */}
      {activeTab === 'orders' && (
        <>
          {/* Orders Stats */}
          <div className="admin-stats-board">
            <div className="stat-card">
              <div className="stat-icon-wrapper blue">
                <Icons.ShoppingCart size={20} />
              </div>
              <div className="stat-info">
                <span className="stat-val">{orders.length}</span>
                <span className="stat-label">Total Orders</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon-wrapper gold">
                <Icons.Clock size={20} />
              </div>
              <div className="stat-info">
                <span className="stat-val">{pendingOrders}</span>
                <span className="stat-label">Pending</span>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(16, 185, 129, 0.08)', color: '#10b981' }}>
                <Icons.CheckCircle size={20} />
              </div>
              <div className="stat-info">
                <span className="stat-val">{deliveredOrders}</span>
                <span className="stat-label">Delivered</span>
              </div>
            </div>
          </div>

          {/* Orders Loading */}
          {ordersLoading && (
            <div className="admin-orders-loading">
              <Icons.Loader size={24} className="spinner" />
              <span>Loading orders...</span>
            </div>
          )}

          {/* Orders Error */}
          {ordersError && (
            <div className="admin-orders-error">
              <Icons.AlertCircle size={18} />
              <span>{ordersError}</span>
            </div>
          )}

          {/* Orders Table */}
          {!ordersLoading && !ordersError && (
            <div className="admin-table-wrapper">
              <table className="admin-table admin-orders-table">
                <thead>
                  <tr>
                    <th>Order Info</th>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="admin-table-empty">
                        No orders received yet. Orders from customers will appear here.
                      </td>
                    </tr>
                  ) : (
                    orders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <div className="admin-order-id-cell">
                            <span className="admin-order-id">#{order.id.slice(0, 8).toUpperCase()}</span>
                            <span className="admin-order-date">{formatDate(order.created_at)}</span>
                          </div>
                        </td>
                        <td>
                          <div className="admin-customer-cell">
                            <span className="admin-customer-name">{order.customer_name}</span>
                            <span className="admin-customer-email">{order.user_email}</span>
                            <span className="admin-customer-phone">
                              <Icons.Phone size={11} />
                              {order.mobile_number}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="admin-order-product-cell">
                            {order.product_image && (
                              <ProductImage src={order.product_image} alt={order.product_title} className="admin-prod-thumb" />
                            )}
                            <div>
                              <div className="admin-prod-title">{order.product_title} × {order.quantity}</div>
                              <small>{order.razorpay_order_id}</small>
                              <div className="admin-prod-desc">{order.selected_size==='Standard' ? 'Ready-made' : 'Size: '+order.selected_size}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="admin-price-cell">₹{(Number(order.price)*order.quantity).toFixed(2)}</span>
                        </td>
                        <td>
                          <div className="admin-status-select-wrapper">
                            {order.payment_status==='review' ? <strong>Payment review · Hold fulfillment</strong> : togglingOrderId === order.id ? (
                              <div className="admin-status-loading-spinner" style={{ padding: '6px 14px', display: 'inline-flex', alignItems: 'center' }}>
                                <Icons.Loader size={14} className="spinner" />
                              </div>
                            ) : (
                              <select
                                className={`admin-status-select ${order.status}`}
                                value={order.status}
                                onChange={(e) => handleStatusChange(order.id, e.target.value as Order['status'])}
                                disabled={togglingOrderId === order.id}
                              >
                                <option value="pending">Pending</option>
                                <option value="processing">Processing</option>
                                <option value="shipped">Shipped</option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="admin-actions-cell">
                            {order.custom_photo_url && (
                              <button
                                className="admin-action-btn download"
                                onClick={() => handleDownloadPhoto(order.id, order.product_title)}
                                aria-label="Download custom photo"
                                title="Download custom photo"
                              >
                                <Icons.Download size={15} />
                              </button>
                            )}
                            <button
                              className="admin-action-btn view"
                              onClick={() => {
                                alert(
                                  `Order Details:\n\nOrder ID: ${order.id}\nCustomer: ${order.customer_name}\nEmail: ${order.user_email}\nPhone: ${order.mobile_number}\nAddress: ${order.address}\n\nProduct: ${order.product_title}\n${order.selected_size==='Standard'?'Ready-made':'Size: '+order.selected_size}\nPrice: ₹${(Number(order.price)*order.quantity).toFixed(2)}\nStatus: ${order.status}\n\nOrdered: ${formatDate(order.created_at)}`
                                );
                              }}
                              aria-label="View order details"
                              title="View full details"
                            >
                              <Icons.Eye size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {/* Add / Edit Form Modal */}
      {isFormOpen && (
        <div className="admin-modal-overlay" onClick={() => setIsFormOpen(false)}>
          <div ref={dialog} role="dialog" aria-modal="true" aria-label="Product details" className="admin-modal" data-lenis-prevent onClick={(e) => e.stopPropagation()}>
            <button className="admin-modal-close" onClick={() => setIsFormOpen(false)} aria-label="Close form">
              <Icons.X size={18} />
            </button>

            <h3 className="admin-modal-title">
              {editingProduct ? 'Edit Product details' : 'Add New Product'}
            </h3>
            <p className="admin-modal-subtitle">
              {vault ? 'One price. Ready to ship without customization.' : 'Customers select a size and provide a reference photo.'}
            </p>

            {errorMsg && (
              <div className="auth-message error">
                <Icons.AlertCircle size={16} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="editor-scroll">
            <form id="product-editor" onSubmit={handleSubmit} className="admin-form">
              <div className="kind-switch" role="group" aria-label="Product type">
                <button type="button" aria-pressed={!vault} onClick={() => vault && setCollectionId('divine')}>Customized</button>
                <button type="button" aria-pressed={vault} onClick={() => setCollectionId('vault')}>Vault · Ready-made</button>
              </div>
              {!vault && <div className="form-group">
                <label htmlFor="prod-collection">Collection *</label>
                <select id="prod-collection" value={collectionId} onChange={e => setCollectionId(e.target.value)}>
                  {collectionsList.filter(c => c.id !== 'vault').map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>}
              <div className="form-group">
                <label htmlFor="prod-title">Product Title *</label>
                <input
                  id="prod-title"
                  type="text"
                  placeholder="e.g., Mini Portrait Bust"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                {vault ? <>
                  <label htmlFor="selling-price">Selling price (₹) *</label>
                  <input type="number" min="0.01" step="0.01" id="selling-price" required value={selling} onChange={e => setSelling(e.target.value)} />
                </> : <>
                {variants.map((v,i)=><div className="height-row" key={i}>
                  <label>Height (in)
                    <input type="number" min="0.5" max="99" step="0.5" required value={v.height}
                      onChange={e=>setVariants(variants.map((row,j)=>i===j?{...row,height:e.target.value}:row))}/>
                  </label>
                  <label>Price (₹)
                    <input type="number" min="0.01" step="0.01" required value={v.price}
                      onChange={e=>setVariants(variants.map((row,j)=>i===j?{...row,price:e.target.value}:row))}/>
                  </label>
                  <button type="button" aria-label={'Remove height '+(i+1)} disabled={variants.length<=1}
                    onClick={()=>setVariants(variants.filter((_,j)=>i!==j))}><Icons.Minus size={16}/></button>
                </div>)}
                <button className="add-height" type="button" disabled={variants.length>=20}
                  onClick={()=>setVariants([...variants,{height:'',price:''}])}>+ Add height</button>
                </>}
              </div>
              <div className="form-group">
                <label htmlFor="stock">{vault?'Stock on hand':'Production slots across all heights'}</label>
                <input id="stock" type="number" min="0" max="1000000" placeholder="Leave blank for unlimited" value={stock} onChange={e=>setStock(e.target.value)}/>
                <label className="checkbox-label"><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/> Accept orders</label>
              </div>

              <div className="form-group">
                <label htmlFor="prod-desc" >Description</label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  placeholder={vault ? 'Describe this ready-made gift' : 'Describe the customization options and finish'}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Product Images * <span style={{ fontSize: '0.78rem', color: '#9ca3af', fontWeight: 400 }}>(up to 4)</span></label>
                
                {/* Image Grid */}
                <div className="admin-images-grid">
                  {images.map((imgUrl, index) => (
                    <div key={index} className="admin-image-slot filled">
                      <ProductImage src={imgUrl} alt={`Product ${index + 1}`} className="admin-image-preview" />
                      <button
                        type="button"
                        className="admin-image-remove-btn"
                        onClick={() => handleRemoveImage(index)}
                        aria-label={`Remove image ${index + 1}`}
                      >
                        <Icons.X size={14} />
                      </button>
                      {index === 0 && <span className="admin-image-primary-tag">Primary</span>}
                    </div>
                  ))}

                  {/* Add image slot (only show if < 4 images) */}
                  {images.length < 4 && (
                    <div className="admin-image-slot empty">
                      <label htmlFor="file-upload" className="admin-image-add-label">
                        <Icons.Plus size={22} />
                        <span>Add Photo</span>
                      </label>
                      <input
                        id="file-upload"
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={isUploading}
                        style={{ display: 'none' }}
                      />
                    </div>
                  )}
                </div>

                {isUploading && (
                  <div className="upload-status loading">
                    <Icons.Loader size={16} className="spinner" />
                    <span>Uploading image to Supabase...</span>
                  </div>
                )}

                {uploadError && (
                  <div className="upload-status error">
                    <Icons.AlertCircle size={16} />
                    <span>{uploadError}</span>
                  </div>
                )}
              </div>

              <div className="form-row">
                <div className="form-group checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={isPopular}
                      onChange={(e) => setIsPopular(e.target.checked)}
                    />
                    <span>Feature first in the shop</span>
                  </label>
                </div>
              </div>

            </form>
            </div>
              <button form="product-editor" type="submit" disabled={isUploading} className="admin-submit-btn">
                <span>{editingProduct ? 'Save Product changes' : 'Publish Product'}</span>
                <Icons.ArrowRight size={16} />
              </button>
          </div>
        </div>
      )}
    </div>
  );
};
