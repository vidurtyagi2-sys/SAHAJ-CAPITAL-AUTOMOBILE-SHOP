import React, { useState, useEffect } from 'react';
import { SparePart } from '../types';
import { useStore } from '../context/StoreContext';
import {
  getValidProductImages,
  getOptimizedProductImageUrl,
  getWatermarkedImageUrl,
  handleImageErrorFallback,
  FALLBACK_PRODUCT_IMAGE,
} from '../utils/imageUrl';
import { ImageWatermarkOverlay } from './ImageWatermarkOverlay';
import { ProductImageZoomModal } from './ProductImageZoomModal';
import {
  getProductFitmentStatus,
  getEffectiveCompatibleBikes,
  doesBikeTagMatch,
  isProductUniversal,
  getSelectedBikeFullName,
  matchesProductSearch,
} from '../utils/bikeCompatibility';
import { X, Check, ShieldCheck, Truck, RefreshCw, ShoppingBag, ArrowRight, Star, Heart, Layers, Sparkles, AlertCircle, Bike, MessageCircle, ZoomIn } from 'lucide-react';

interface ProductDetailModalProps {
  product: SparePart | null;
  onClose: () => void;
  onOpenCheckoutWithItem: (part: SparePart, quantity: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onOpenCheckoutWithItem,
}) => {
  const { addToCart, wishlist, toggleWishlist, selectedBike, settings } = useStore();
  const [quantity, setQuantity] = useState(1);
  const [userBikeCheck, setUserBikeCheck] = useState('');
  const [isAdded, setIsAdded] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  // 0 = optimized URL, 1 = original rawUrl fallback, 2 = local WebP fallback
  const [mainFallbackStage, setMainFallbackStage] = useState<0 | 1 | 2>(0);
  const [mainImageLoaded, setMainImageLoaded] = useState<boolean>(false);
  const [isZoomOpen, setIsZoomOpen] = useState<boolean>(false);

  useEffect(() => {
    setActiveImageIndex(0);
    setMainFallbackStage(0);
    setMainImageLoaded(false);
    setIsZoomOpen(false);
    setQuantity(1);
  }, [product?.id, product?.imageUrl]);

  useEffect(() => {
    if (!product) return;

    const prevTitle = document.title;
    const descMeta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const ogTitleMeta = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
    const ogDescMeta = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');

    const prevDesc = descMeta?.getAttribute('content') ?? null;
    const prevOgTitle = ogTitleMeta?.getAttribute('content') ?? null;
    const prevOgDesc = ogDescMeta?.getAttribute('content') ?? null;

    const productTitle = `${product.name} - Buy Online | SAHAJ CAPITAL AUTOMOBILE`;
    const bikes = getEffectiveCompatibleBikes(product);
    const compatibleSummary = isProductUniversal(product)
      ? 'Universal Fit (Hero, Honda, Bajaj, TVS, Royal Enfield & Yamaha)'
      : bikes.length > 0
        ? bikes.slice(0, 4).join(', ') + (bikes.length > 4 ? ` +${bikes.length - 4} more` : '')
        : 'Popular Indian bikes & scooters';

    const productDesc = `Buy ${product.name} (SKU: ${product.partNumber}) online at ₹${product.price.toLocaleString('en-IN')} from SAHAJ CAPITAL AUTOMOBILE. Compatible with ${compatibleSummary}. 100% genuine OEM/OES quality with Pan-India shipping.`;

    document.title = productTitle;
    if (descMeta) descMeta.setAttribute('content', productDesc);
    if (ogTitleMeta) ogTitleMeta.setAttribute('content', productTitle);
    if (ogDescMeta) ogDescMeta.setAttribute('content', productDesc);

    return () => {
      document.title = prevTitle;
      if (descMeta && prevDesc !== null) descMeta.setAttribute('content', prevDesc);
      if (ogTitleMeta && prevOgTitle !== null) ogTitleMeta.setAttribute('content', prevOgTitle);
      if (ogDescMeta && prevOgDesc !== null) ogDescMeta.setAttribute('content', prevOgDesc);
    };
  }, [product]);

  if (!product) return null;

  const productImages = getValidProductImages(product.imageUrl, product.images);
  const safeIndex = activeImageIndex < productImages.length ? activeImageIndex : 0;
  const rawSelectedImage = productImages[safeIndex] || productImages[0] || FALLBACK_PRODUCT_IMAGE;
  const currentRawImage = getWatermarkedImageUrl(rawSelectedImage);
  const currentOptimizedImage = getWatermarkedImageUrl(
    getOptimizedProductImageUrl(rawSelectedImage, 700)
  );
  const activeMainSrc =
    mainFallbackStage === 0
      ? currentOptimizedImage
      : mainFallbackStage === 1
        ? currentRawImage
        : FALLBACK_PRODUCT_IMAGE;

  const isWishlisted = wishlist.includes(product.id);
  const discountPercent = Math.round(((product.mrp - product.price) / product.mrp) * 100);
  const bikesList = getEffectiveCompatibleBikes(product);
  const universalFlag = isProductUniversal(product);
  const selectedBikeFitment = getProductFitmentStatus(product, selectedBike);

  const bikeFitMatch = userBikeCheck.trim()
    ? universalFlag || matchesProductSearch(product, userBikeCheck)
    : null;

  const rawWaDigits = (settings.whatsapp || '919548984717').replace(/\D/g, '');
  const whatsappNumber =
    rawWaDigits.length === 10
      ? `91${rawWaDigits}`
      : rawWaDigits.startsWith('91') && rawWaDigits.length >= 12
        ? rawWaDigits
        : '919548984717';
  const bikeLabelForWhatsApp = selectedBike
    ? getSelectedBikeFullName(selectedBike)
    : userBikeCheck.trim() || 'Not selected yet';
  const whatsappFitmentText = [
    'Hello Sahaj Capital Automobile, please confirm fitment for this spare part:',
    `• Part Name: ${product.name}`,
    `• SKU / OEM Code: ${product.partNumber}`,
    `• Price: ₹${product.price.toLocaleString('en-IN')}`,
    `• My Bike Model: ${bikeLabelForWhatsApp}`,
  ].join('\n');
  const whatsappFitmentUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappFitmentText)}`;

  const handleAddToCart = () => {
    addToCart(product, quantity);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1500);
  };

  const handleBuyNow = () => {
    addToCart(product, quantity);
    onClose();
    onOpenCheckoutWithItem(product, quantity);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 md:backdrop-blur-sm flex items-center justify-center p-4 sm:p-6">
      <div className="relative w-full max-w-4xl bg-white border border-slate-200 rounded-3xl md:shadow-2xl overflow-hidden my-8">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 md:shadow-sm flex items-center justify-center transition-colors"
          aria-label="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 max-h-[90vh] overflow-y-auto">
          {/* Left Column: 4-Photo Interactive Gallery & Authenticity Badge */}
          <div className="md:col-span-5 bg-[#f8fafc] p-6 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-200">
            <div className="space-y-4">
              {/* Main Active Image Box */}
              <div
                onClick={() => setIsZoomOpen(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIsZoomOpen(true);
                  }
                }}
                aria-label={`Zoom ${product.name} photo`}
                className="group relative min-h-[220px] md:aspect-square rounded-2xl overflow-hidden bg-white flex items-center justify-center p-4 pb-8 border border-slate-200 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-red-500/40"
              >
                {!mainImageLoaded && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-4 rounded-xl bg-slate-200/75 animate-pulse"
                  />
                )}
                <img
                  src={activeMainSrc}
                  alt={`${product.name} - View ${safeIndex + 1}`}
                  width={360}
                  height={280}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onLoad={() => setMainImageLoaded(true)}
                  onError={() => {
                    if (
                      mainFallbackStage === 0 &&
                      currentOptimizedImage !== currentRawImage &&
                      currentRawImage !== FALLBACK_PRODUCT_IMAGE
                    ) {
                      setMainFallbackStage(1);
                    } else if (mainFallbackStage !== 2) {
                      setMainFallbackStage(2);
                    } else {
                      setMainImageLoaded(true);
                    }
                  }}
                  className={`max-h-[260px] w-full object-contain select-none transition-opacity duration-200 md:group-hover:scale-[1.03] md:transition-transform ${
                    mainImageLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                  referrerPolicy="no-referrer"
                />
                {mainImageLoaded && <ImageWatermarkOverlay imageUrl={activeMainSrc} size="md" />}
                {discountPercent > 0 && (
                  <div className="absolute top-3 left-3 bg-red-600 text-white text-xs font-black px-2.5 py-1 rounded-lg md:shadow-md md:shadow-red-600/30 pointer-events-none">
                    {discountPercent}% OFF
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsZoomOpen(true);
                  }}
                  aria-label="Open full-screen photo zoom"
                  title="Tap to zoom photo"
                  className="absolute bottom-2 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white text-[10px] font-bold transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-3 h-3" />
                  <span>Zoom</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleWishlist(product.id);
                  }}
                  className={`absolute top-3 right-3 z-10 p-2 rounded-full md:backdrop-blur transition-colors ${
                    isWishlisted
                      ? 'bg-red-600 text-white md:shadow-md'
                      : 'bg-white/95 text-slate-500 hover:text-red-600 border border-slate-200'
                  }`}
                  title="Save to wishlist"
                >
                  <Heart className="w-4 h-4 fill-current" />
                </button>
              </div>

              {/* Clickable Photo Thumbnails */}
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5 font-semibold">
                  <span className="flex items-center gap-1 text-slate-700">
                    <Layers className="w-3.5 h-3.5 text-red-600" />
                    <span>Product Photos ({productImages.length} {productImages.length === 1 ? 'Photo' : 'Angles Available'}):</span>
                  </span>
                  <span>Photo {safeIndex + 1} of {productImages.length}</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {productImages.map((img, idx) => (
                    <button
                      key={`${idx}-${img}`}
                      type="button"
                      onClick={() => {
                        setActiveImageIndex(idx);
                        setMainFallbackStage(0);
                        setMainImageLoaded(false);
                      }}
                      className={`relative aspect-square rounded-xl overflow-hidden border p-1 bg-white transition-colors ${
                        safeIndex === idx
                          ? 'border-red-600 ring-2 ring-red-200 md:scale-105 md:shadow-sm'
                          : 'border-slate-200 hover:border-slate-300 opacity-85 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={getWatermarkedImageUrl(getOptimizedProductImageUrl(img, 200))}
                        alt={`Thumbnail ${idx + 1}`}
                        width={96}
                        height={96}
                        loading="lazy"
                        decoding="async"
                        fetchPriority="low"
                        draggable={false}
                        onError={(e) => handleImageErrorFallback(e, img)}
                        className="max-h-[96px] w-full h-full object-contain select-none"
                        referrerPolicy="no-referrer"
                      />
                      <span className="absolute bottom-0.5 right-0.5 bg-slate-900/80 text-[8px] text-white px-1 rounded font-mono font-bold">
                        #{idx + 1}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Authenticity card */}
            <div className="mt-6 p-4 rounded-2xl bg-red-50/70 border border-red-200 text-xs space-y-2">
              <div className="flex items-center gap-2 text-red-700 font-bold">
                <ShieldCheck className="w-4 h-4 text-red-600" />
                <span>100% Genuine OEM Guaranteed · Sahaj Capital</span>
              </div>
              <p className="text-slate-600 leading-relaxed font-normal">
                Directly sourced from certified automotive component suppliers. Holographic security seal & batch serial validation included.
              </p>
              <div className="pt-2 border-t border-red-200 flex items-center justify-between text-[11px] text-slate-600">
                <span>OEM Part No: <span className="text-slate-900 font-mono font-bold">{product.partNumber}</span></span>
                <span>Brand: <span className="text-slate-900 font-bold">{product.brand}</span></span>
              </div>
            </div>
          </div>

          {/* Right Column: Title, Fitment, Price & Checkout */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-white">
            <div className="space-y-4">
              {/* Category & Status */}
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span className="text-red-600 font-bold uppercase tracking-wider">{product.category}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="text-slate-700 font-semibold">{product.brand}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <div className="flex items-center gap-1 text-amber-500 font-bold">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>{product.rating}</span>
                  <span className="text-slate-400 font-normal">({product.reviewCount} reviews)</span>
                </div>
              </div>

              {/* Title */}
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                {product.name}
              </h2>

              {/* Price Block */}
              <div className="flex items-baseline gap-3 p-4 bg-red-50/60 rounded-2xl border border-red-100">
                <span className="text-3xl font-black text-red-600 tabular-nums tracking-tight">
                  ₹{product.price.toLocaleString('en-IN')}
                </span>
                {product.mrp > product.price && (
                  <span className="text-sm text-slate-400 line-through tabular-nums font-semibold">
                    MRP ₹{product.mrp.toLocaleString('en-IN')}
                  </span>
                )}
                <span className="text-xs text-emerald-700 font-bold ml-auto bg-emerald-100 px-2.5 py-1 rounded-lg">
                  Inclusive of all GST taxes
                </span>
              </div>

              {/* Selected Bike Fitment Status Banner */}
              {selectedBike && (
                <div
                  className={`p-3.5 rounded-2xl border flex items-center gap-3 text-xs font-bold ${
                    selectedBikeFitment === 'exact' || selectedBikeFitment === 'universal'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {selectedBikeFitment === 'exact' ? (
                    <>
                      <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-emerald-900 font-extrabold">
                          ✓ Fits your {getSelectedBikeFullName(selectedBike)}
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          Verified OEM direct fitment for your selected two-wheeler.
                        </p>
                      </div>
                    </>
                  ) : selectedBikeFitment === 'universal' ? (
                    <>
                      <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-emerald-900 font-extrabold">
                          ✓ Universal Fit (Compatible with {getSelectedBikeFullName(selectedBike)})
                        </p>
                        <p className="text-[11px] text-emerald-700 font-medium">
                          Universal two-wheeler part suitable across major Indian bikes &amp; scooters.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                        <AlertCircle className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-amber-950 font-extrabold">
                          Check fitment for {getSelectedBikeFullName(selectedBike)}
                        </p>
                        <p className="text-[11px] text-amber-800 font-medium">
                          Not listed for your selected model. Review compatible vehicles below or call +91 9548984717.
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Interactive Fitment Checker & Complete Compatible Vehicles List */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Bike className="w-4 h-4 text-red-600" />
                    <span>Compatible Vehicles &amp; Fitment Check</span>
                  </span>
                  {universalFlag && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10.5px] font-bold">
                      <Sparkles className="w-3 h-3" /> Universal Fit
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={userBikeCheck}
                    onChange={(e) => setUserBikeCheck(e.target.value)}
                    placeholder="Motorcycle brand & model"
                    className="flex-1 bg-white border border-slate-300 text-xs text-slate-900 rounded-xl px-3 py-2 font-medium focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100"
                  />
                  {userBikeCheck && (
                    <button
                      type="button"
                      onClick={() => setUserBikeCheck('')}
                      className="px-2 py-1 text-xs text-slate-400 hover:text-red-600 font-bold"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {userBikeCheck && (
                  <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                    bikeFitMatch
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}>
                    {bikeFitMatch ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          <strong>{universalFlag ? '✓ Universal Fit' : '100% Guaranteed Fit'}</strong> for {userBikeCheck}!
                        </span>
                      </>
                    ) : (
                      <span>
                        ⚠️ Custom fitment check needed. Contact WhatsApp/Call (+91 9548984717) for verification.
                      </span>
                    )}
                  </div>
                )}

                {/* Complete Compatible Vehicles Chip List */}
                <div className="pt-1">
                  <p className="text-[11px] text-slate-500 mb-2 font-bold uppercase tracking-wider">
                    Compatible Vehicles ({universalFlag ? 'Universal' : bikesList.length}):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {universalFlag && (
                      <span className="bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-xs inline-flex items-center gap-1">
                        <Check className="w-3 h-3" /> Universal Fit (All / Most Bikes)
                      </span>
                    )}
                    {bikesList.map((bike) => {
                      const matchesSelected = selectedBike ? doesBikeTagMatch(bike, selectedBike) : false;
                      return (
                        <span
                          key={bike}
                          className={`text-[11px] px-2.5 py-1 rounded-lg shadow-xs inline-flex items-center gap-1 ${
                            matchesSelected
                              ? 'bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold'
                              : 'bg-white border border-slate-200 text-slate-700 font-medium'
                          }`}
                        >
                          {matchesSelected && <Check className="w-3 h-3 text-emerald-600 shrink-0" />}
                          <span>{bike}</span>
                        </span>
                      );
                    })}
                    {!universalFlag && bikesList.length === 0 && (
                      <span className="text-xs text-slate-500">
                        Contact support (+91 9548984717) to confirm model fitment.
                      </span>
                    )}
                  </div>
                </div>

                {/* Confirm Fitment on WhatsApp CTA */}
                <div className="pt-2 border-t border-slate-200/80">
                  <a
                    href={whatsappFitmentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/25 transition-all active:scale-[0.99]"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Confirm Fitment on WhatsApp</span>
                    <span className="hidden sm:inline text-emerald-100 font-semibold text-[11px]">
                      ({selectedBike ? selectedBike.model : product.partNumber})
                    </span>
                  </a>
                </div>
              </div>

              {/* Description */}
              <p className="text-sm text-slate-600 leading-relaxed font-normal">
                {product.description}
              </p>

              {/* Technical Specifications Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                <div className="bg-slate-50 px-3.5 py-2.5 font-bold text-slate-800 border-b border-slate-200">
                  Technical Specifications
                </div>
                <div className="divide-y divide-slate-100 bg-white">
                  {product.specs.material && (
                    <div className="px-3.5 py-2 grid grid-cols-3">
                      <span className="text-slate-500">Material</span>
                      <span className="col-span-2 text-slate-900 font-semibold">{product.specs.material}</span>
                    </div>
                  )}
                  {product.specs.warranty && (
                    <div className="px-3.5 py-2 grid grid-cols-3">
                      <span className="text-slate-500">Warranty</span>
                      <span className="col-span-2 text-slate-900 font-semibold">{product.specs.warranty}</span>
                    </div>
                  )}
                  {product.specs.placement && (
                    <div className="px-3.5 py-2 grid grid-cols-3">
                      <span className="text-slate-500">Placement</span>
                      <span className="col-span-2 text-slate-900 font-semibold">{product.specs.placement}</span>
                    </div>
                  )}
                  {product.specs.boxContents && (
                    <div className="px-3.5 py-2 grid grid-cols-3">
                      <span className="text-slate-500">In the Box</span>
                      <span className="col-span-2 text-slate-900 font-semibold">{product.specs.boxContents}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons: Quantity, Add to Cart & Buy Now */}
            <div className="mt-6 pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center gap-4">
                {/* Quantity Stepper */}
                <div className="flex items-center bg-white border border-slate-300 rounded-xl shadow-xs">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    className="px-3.5 py-2 text-slate-600 hover:text-red-600 disabled:opacity-30 font-bold text-base"
                  >
                    -
                  </button>
                  <span className="px-3 py-2 text-sm font-black text-slate-900 tabular-nums">
                    {quantity}
                  </span>
                  <button
                    onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                    disabled={quantity >= product.stock}
                    className="px-3.5 py-2 text-slate-600 hover:text-red-600 disabled:opacity-30 font-bold text-base"
                  >
                    +
                  </button>
                </div>

                <div className="text-xs font-semibold">
                  {product.stock > 0 ? (
                    <span className="text-emerald-700">
                      ✓ {product.stock} units available in Ghaziabad warehouse
                    </span>
                  ) : (
                    <span className="text-red-600">Currently Out of Stock</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={handleAddToCart}
                  disabled={product.stock === 0}
                  className={`py-3.5 px-4 font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-2 ${
                    isAdded
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                      : 'bg-white hover:bg-red-50 text-red-600 border-2 border-red-600'
                  }`}
                >
                  {isAdded ? (
                    <>
                      <Check className="w-4 h-4" /> Added to Cart!
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4" /> Add to Cart
                    </>
                  )}
                </button>

                <button
                  onClick={handleBuyNow}
                  disabled={product.stock === 0}
                  className="py-3.5 px-4 bg-red-600 hover:bg-red-700 text-white font-black text-sm rounded-xl transition-colors flex items-center justify-center gap-2 md:shadow-lg md:shadow-red-600/30 md:hover:scale-[1.01] md:active:scale-95"
                >
                  <span>Book Now (Instant UPI/COD)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Quick assurance */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 font-medium">
                <span className="flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 text-red-600" /> Dispatched within 24h
                </span>
                <span className="flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5 text-red-600" /> 7-Day Easy Replacement
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ProductImageZoomModal
        isOpen={isZoomOpen}
        images={productImages}
        activeIndex={safeIndex}
        productName={product.name}
        onSelectIndex={(idx) => {
          if (idx !== safeIndex) {
            setActiveImageIndex(idx);
            setMainFallbackStage(0);
            setMainImageLoaded(false);
          }
        }}
        onClose={() => setIsZoomOpen(false)}
      />
    </div>
  );
};
