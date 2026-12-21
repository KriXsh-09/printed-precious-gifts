import { options } from '../lib/pricing';
import { useDialog } from '../lib/useDialog';
import { ProductImage } from './Store';
import React, { useState } from 'react';
import * as Icons from 'lucide-react';
import { api } from '../lib/api';
import type { Product } from '../App';
import type { CartItem } from './CartDrawer';

interface CustomizeModalProps {
  initialSize: string;
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  userId?: string;
  userEmail?: string;
  onAddToCart: (itemToAdd: Omit<CartItem, 'quantity'>) => void;
}

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  initialSize, isOpen,
  onClose,
  product,
  onAddToCart,
}) => {
  const [selectedSize, setSelectedSize] = useState(initialSize);
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string>('');
  const [photoPath, setPhotoPath] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number>(0);

  // Form error state
  const [orderError, setOrderError] = useState<string | null>(null);

  const dialog = useDialog(isOpen, onClose);
  if (!isOpen || !product) return null;

  // Build product images array (with fallback to single image)
  const productImages = (product.images && product.images.length > 0)
    ? product.images
    : [product.image];

  const activeDisplayImage = productImages[selectedImageIndex] || productImages[0] || product.image;

  // Pricing based on selected size
  const getPriceForSize = () => options(product).find(o=>o.size===selectedSize)!.price;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      if (file.size > 5 * 1024 * 1024) throw new Error();
      const response = await api('photos', { method: 'POST', body: file });
      setPhotoPath((await response.json()).path);
      setCustomPhotoUrl(URL.createObjectURL(file));
    } catch {
      setUploadError('Uploads require an approved staging account and an active API. Use a test JPEG, PNG or WebP up to 5 MB.');
    } finally {
      setIsUploading(false);
      // Reset input element value so the same file can be re-uploaded if desired
      e.target.value = '';
    }
  };

  const handleAddToCartClick = () => {
    setOrderError(null);
    if (['divine', 'singles', 'couples'].includes(product.collection_id) && !customPhotoUrl) {
      setOrderError('Please upload a reference photo.');
      return;
    }
    const currentPrice = getPriceForSize();
    const cartItemId = `${product.id}-${selectedSize}-${Date.now()}`;

    onAddToCart({
      cartItemId,
      id: product.id,
      title: product.title,
      price: currentPrice,
      image: activeDisplayImage,
      size: selectedSize,
      customPhotoUrl: customPhotoUrl || undefined,
      photoPath: customPhotoUrl ? photoPath : undefined,
    });

    onClose();
  };

  const currentPrice = getPriceForSize();

  return (
    <div className="admin-modal-overlay" onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Customize your gift" className="admin-modal customize-modal" data-lenis-prevent onClick={(e) => e.stopPropagation()}>
        <button className="admin-modal-close" onClick={onClose} aria-label="Close customization">
          <Icons.X size={18} />
        </button>

        {/* Modal Header details with Interactive Image Gallery */}
        <div className="cust-gallery-container">
          <div className="cust-featured-image-wrapper">
            <ProductImage src={activeDisplayImage} alt={product.title} className="cust-featured-image" />
          </div>

          {/* Thumbnail strip if multiple images */}
          {productImages.length > 1 && (
            <div className="cust-thumbnails-strip">
              {productImages.map((imgUrl, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`cust-thumb-btn ${idx === selectedImageIndex ? 'active' : ''}`}
                  onClick={() => setSelectedImageIndex(idx)}
                >
                  <ProductImage src={imgUrl} alt={`${product.title} thumbnail ${idx + 1}`} className="cust-thumb-img" />
                </button>
              ))}
            </div>
          )}

          <div className="cust-product-meta">
            <h3 className="admin-modal-title">{product.title}</h3>
            <p className="cust-product-desc">{product.description}</p>
          </div>
        </div>

        <div className="cust-divider"></div>

        {/* Size Option Selector */}
        <div className="cust-form-section">
          <h4 className="cust-section-title">Select Dimensions (Height)</h4>
          <div className="size-selector-grid">
            {options(product).map(o=><button key={o.size} type="button"
              className={'size-btn-option '+(selectedSize===o.size?'active':'')}
              onClick={()=>setSelectedSize(o.size)}>
              <div className="size-label">{o.size}</div>
              <div className="size-price">₹{o.price.toFixed(2)}</div>
            </button>)}
          </div>
        </div>

        <div className="cust-divider"></div>

        {/* Image upload section */}
        <div className="cust-form-section">
          <h4 className="cust-section-title">Upload Reference Photo {['divine','couples','singles'].includes(product.collection_id) ? '(required)' : '(optional)'}</h4>
          <p className="cust-section-subtitle">
            Use a clear photo of the statue or people you want us to model. Use sample photos on staging.
          </p>

          <div className="cust-upload-area">
            {!customPhotoUrl ? (
              <div className="cust-upload-dropzone">
                <label htmlFor="cust-photo-upload" className="cust-upload-trigger-btn">
                  <Icons.UploadCloud size={24} />
                  <span>Choose Photo</span>
                </label>
                <input
                  id="cust-photo-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoUpload}
                  disabled={isUploading}
                  className="file-input"
                />
              </div>
            ) : (
              <div className="cust-uploaded-preview">
                <ProductImage src={customPhotoUrl} alt="Uploaded custom view" className="cust-preview-image" />
                <button
                  type="button"
                  className="cust-preview-remove-btn"
                  onClick={() => setCustomPhotoUrl('')}
                  aria-label="Remove image"
                >
                  <Icons.Trash2 size={16} />
                  <span>Change Photo</span>
                </button>
              </div>
            )}

            {isUploading && (
              <div className="cust-upload-loading">
                <Icons.Loader size={18} className="spinner" />
                <span>Uploading picture to Supabase...</span>
              </div>
            )}

            {uploadError && (
              <div className="cust-upload-error">
                <Icons.AlertCircle size={16} />
                <span>{uploadError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Error Message */}
        {orderError && (
          <div className="cust-order-error">
            <Icons.AlertCircle size={16} />
            <span>{orderError}</span>
          </div>
        )}

        <div className="cust-divider"></div>

        {/* Bottom Add to Cart Button */}
        <button
          type="button"
          className="cust-add-cart-btn"
          onClick={handleAddToCartClick}
          disabled={isUploading}
        >
          <Icons.ShoppingBag size={18} />
          <span>Add to Cart • ₹{currentPrice.toFixed(2)}</span>
        </button>
      </div>
    </div>
  );
};
