import React, { useState, useEffect, useRef } from 'react';
import { SparePart } from '../types';
import { useStore } from '../context/StoreContext';
import {
  normalizeImageUrl,
  getOptimizedProductImageUrl,
  getWatermarkedImageUrl,
  FALLBACK_PRODUCT_IMAGE,
} from '../utils/imageUrl';
import { ImageWatermarkOverlay } from './ImageWatermarkOverlay';
import {
  getProductFitmentStatus,
  getEffectiveCompatibleBikes,
  formatCompactBikeName,
  isProductUniversal,
  getSelectedBikeFullName,
} from '../utils/bikeCompatibility';
import { ShoppingBag, Check, AlertCircle, Eye, Sparkles } from 'lucide-react';

interface ProductCardProps {
  product: SparePart;
  onSelect: (product: SparePart) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  const { addToCart, selectedBike } = useStore();
  const rawImageUrl = getWatermarkedImageUrl(
    normalizeImageUrl(product.imageUrl) || FALLBACK_PRODUCT_IMAGE
  );
  const optimizedImageUrl = getWatermarkedImageUrl(
    getOptimizedProductImageUrl(rawImageUrl, 320)
  );
  const [imgSrc, setImgSrc] = useState<string>(optimizedImageUrl);
  const [isImageLoaded, setIsImageLoaded] = useState<boolean>(false);
  const [addedAnimation, setAddedAnimation] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setImgSrc(optimizedImageUrl);
    setIsImageLoaded(false);
  }, [optimizedImageUrl]);

  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setIsImageLoaded(true);
    }
  }, [imgSrc]);

  const discountPercent = Math.round(((product.mrp - product.price) / product.mrp) * 100);
  const fitmentStatus = getProductFitmentStatus(product, selectedBike);
  const universalFlag = isProductUniversal(product);
  const bikesList = getEffectiveCompatibleBikes(product);
  const compactBikes = bikesList.map(formatCompactBikeName).filter(Boolean);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToCart(product, 1);
    setAddedAnimation(true);
    setTimeout(() => setAddedAnimation(false), 1200);
  };

  return (
    <div
      onClick={() => onSelect(product)}
      className="catalog-card-contain group cursor-pointer bg-white border border-slate-200 hover:border-red-500 rounded-xl overflow-hidden md:transition-all md:duration-300 flex flex-col h-full md:shadow-sm md:hover:shadow-xl md:hover:shadow-red-950/10 min-w-0 select-none"
    >
      {/* Product Image Container (fixed height prevents layout shifts) */}
      <div className="relative h-[220px] bg-[#f8fafc] border-b border-slate-100 overflow-hidden flex items-center justify-center px-3 pb-3 pt-9">
        {!isImageLoaded && (
          <div
            aria-hidden="true"
            className="absolute inset-x-3 bottom-3 top-9 rounded-lg bg-slate-200/75 animate-pulse"
          />
        )}
        <img
          ref={imgRef}
          src={imgSrc}
          alt={product.name}
          width={260}
          height={176}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          draggable={false}
          onLoad={() => setIsImageLoaded(true)}
          onError={() => {
            if (imgSrc !== rawImageUrl && rawImageUrl !== FALLBACK_PRODUCT_IMAGE) {
              setImgSrc(rawImageUrl);
            } else if (imgSrc !== FALLBACK_PRODUCT_IMAGE) {
              setImgSrc(FALLBACK_PRODUCT_IMAGE);
            } else {
              setIsImageLoaded(true);
            }
          }}
          referrerPolicy="no-referrer"
          className={`max-h-[176px] w-full object-contain transition-opacity duration-200 md:group-hover:scale-105 md:transition-all md:duration-300 select-none ${
            isImageLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {isImageLoaded && <ImageWatermarkOverlay imageUrl={imgSrc} size="sm" />}

        {/* Non-overlapping top badges bar */}
        <div className="absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between gap-1.5 pointer-events-none">
          <div className="shrink-0">
            {discountPercent > 0 ? (
              <span className="inline-block bg-red-600 text-white text-[10.5px] font-black px-2 py-0.5 rounded-lg md:shadow-md md:shadow-red-600/30 tracking-tight">
                {discountPercent}% OFF
              </span>
            ) : null}
          </div>

          <div className="min-w-0 max-w-[60%] ml-auto">
            {selectedBike ? (
              fitmentStatus === 'exact' ? (
                <span className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 md:shadow-md truncate">
                  <Check className="w-3 h-3 text-white shrink-0" />
                  <span className="truncate">Fits Your Bike</span>
                </span>
              ) : fitmentStatus === 'universal' ? (
                <span className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 md:shadow-md truncate">
                  <Check className="w-3 h-3 text-white shrink-0" />
                  <span className="truncate">Universal Fit</span>
                </span>
              ) : (
                <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 truncate">
                  <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                  <span className="truncate">Not for {selectedBike.model}</span>
                </span>
              )
            ) : universalFlag ? (
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-lg flex items-center gap-1 truncate">
                <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                <span className="truncate">Universal Fit</span>
              </span>
            ) : null}
          </div>
        </div>

        {/* Quick view button overlay (desktop hover only; omitted on mobile to avoid extra GPU layers & backdrop-blur) */}
        <div className="hidden md:flex absolute inset-0 bg-red-950/20 opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center gap-2 md:backdrop-blur-[2px]">
          <span className="bg-white text-slate-900 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-lg border border-slate-200">
            <Eye className="w-3.5 h-3.5 text-red-600" /> View Details
          </span>
        </div>
      </div>

      {/* Card Content Section */}
      <div className="p-4 sm:p-5 flex flex-col flex-1 justify-between gap-3 min-w-0">
        <div>
          {/* Metadata: Category & OEM Part Number */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5">
            <span className="text-red-600 font-bold uppercase tracking-wider text-[11px]">{product.category}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono text-[11px] text-slate-500 font-semibold">{product.partNumber}</span>
          </div>

          {/* Product Title */}
          <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-red-600 transition-colors">
            {product.name}
          </h3>

          {/* Fitment Trust Badge or Compact Compatible Summary */}
          {selectedBike ? (
            <div className="mt-2">
              {fitmentStatus === 'exact' ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold max-w-full">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">Fits Your Bike · {getSelectedBikeFullName(selectedBike)}</span>
                </div>
              ) : fitmentStatus === 'universal' ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Universal Fit · Fits Your Bike</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Verify fitment for {selectedBike.model}</span>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 line-clamp-1 mt-1.5 font-medium">
              {compactBikes.length > 0 ? (
                <>
                  Fits: {compactBikes.slice(0, 2).join(', ')}
                  {compactBikes.length > 2 && ` +${compactBikes.length - 2} more`}
                </>
              ) : universalFlag ? (
                <span className="text-emerald-700 font-semibold">✓ Universal Fit (Most Two-Wheelers)</span>
              ) : (
                <span>OEM Direct Replacement</span>
              )}
            </p>
          )}
        </div>

        {/* Pricing & Cart Action Bar */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black text-red-600 tabular-nums tracking-tight">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {product.mrp > product.price && (
                <span className="text-xs text-slate-400 line-through tabular-nums font-medium">
                  ₹{product.mrp.toLocaleString('en-IN')}
                </span>
              )}
            </div>

            {/* Stock status indicator */}
            <div className="text-[11px] mt-0.5 font-semibold">
              {product.stock > 5 ? (
                <span className="text-emerald-600 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                  In Stock ({product.stock})
                </span>
              ) : product.stock > 0 ? (
                <span className="text-red-600 font-bold">Only {product.stock} left in stock!</span>
              ) : (
                <span className="text-slate-400">Out of Stock</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={product.stock === 0}
            aria-label={`Add ${product.name} to cart`}
            className={`px-3.5 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 md:shadow-md ${
              addedAnimation
                ? 'bg-emerald-600 text-white md:shadow-emerald-600/30'
                : product.stock === 0
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none'
                : 'bg-red-600 hover:bg-red-700 text-white md:shadow-red-600/25 md:active:scale-95'
            }`}
          >
            {addedAnimation ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span>Added!</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5 text-white" />
                <span>Add</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
