import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  getOptimizedProductImageUrl,
  getWatermarkedImageUrl,
  FALLBACK_PRODUCT_IMAGE,
} from '../utils/imageUrl';
import { ImageWatermarkOverlay } from './ImageWatermarkOverlay';

interface ProductImageZoomModalProps {
  isOpen: boolean;
  images: string[];
  activeIndex: number;
  productName: string;
  onSelectIndex: (index: number) => void;
  onClose: () => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.5;

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

export const ProductImageZoomModal: React.FC<ProductImageZoomModalProps> = ({
  isOpen,
  images,
  activeIndex,
  productName,
  onSelectIndex,
  onClose,
}) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [fallbackStage, setFallbackStage] = useState<0 | 1 | 2>(0);
  const [imageLoaded, setImageLoaded] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(
    null
  );
  const movedDuringDragRef = useRef(false);
  const pinchStartRef = useRef<{ distance: number; startScale: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const safeIndex = images.length > 0 ? clamp(activeIndex, 0, images.length - 1) : 0;
  const rawImage = images[safeIndex] || FALLBACK_PRODUCT_IMAGE;
  const watermarkedHighRes = getWatermarkedImageUrl(getOptimizedProductImageUrl(rawImage, 1200));
  const watermarkedOriginal = getWatermarkedImageUrl(rawImage);
  const activeSrc =
    fallbackStage === 0
      ? watermarkedHighRes
      : fallbackStage === 1
        ? watermarkedOriginal
        : FALLBACK_PRODUCT_IMAGE;

  const clampOffset = useCallback((nextX: number, nextY: number, targetScale: number) => {
    if (targetScale <= 1) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const width = stage?.clientWidth || window.innerWidth;
    const height = stage?.clientHeight || window.innerHeight;
    const maxX = ((width * (targetScale - 1)) / 2) * 0.9;
    const maxY = ((height * (targetScale - 1)) / 2) * 0.9;
    return {
      x: clamp(nextX, -maxX, maxX),
      y: clamp(nextY, -maxY, maxY),
    };
  }, []);

  const resetZoom = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setIsDragging(false);
    dragStartRef.current = null;
    pinchStartRef.current = null;
  }, []);

  const applyScale = useCallback(
    (nextScale: number) => {
      const clamped = clamp(Number(nextScale.toFixed(2)), MIN_SCALE, MAX_SCALE);
      setScale(clamped);
      setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
    },
    [clampOffset]
  );

  const handleZoomIn = useCallback(() => {
    applyScale(scale + ZOOM_STEP);
  }, [applyScale, scale]);

  const handleZoomOut = useCallback(() => {
    applyScale(scale - ZOOM_STEP);
  }, [applyScale, scale]);

  const handlePrev = useCallback(() => {
    if (images.length <= 1) return;
    const next = (safeIndex - 1 + images.length) % images.length;
    onSelectIndex(next);
  }, [images.length, onSelectIndex, safeIndex]);

  const handleNext = useCallback(() => {
    if (images.length <= 1) return;
    const next = (safeIndex + 1) % images.length;
    onSelectIndex(next);
  }, [images.length, onSelectIndex, safeIndex]);

  // Reset zoom and fallback whenever image changes or modal opens
  useEffect(() => {
    if (!isOpen) return;
    resetZoom();
    setFallbackStage(0);
    setImageLoaded(false);
  }, [isOpen, safeIndex, rawImage, resetZoom]);

  // Lock background scroll & keyboard controls while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen, onClose, handleZoomIn, handleZoomOut, resetZoom, handlePrev, handleNext]);

  // Non-passive wheel zoom listener so wheel zooming never logs passive-listener warnings
  useEffect(() => {
    if (!isOpen) return;
    const stage = stageRef.current;
    if (!stage) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      setScale((prev) => {
        const clamped = clamp(Number((prev + delta).toFixed(2)), MIN_SCALE, MAX_SCALE);
        setOffset((curr) => clampOffset(curr.x, curr.y, clamped));
        return clamped;
      });
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      stage.removeEventListener('wheel', onWheel);
    };
  }, [isOpen, clampOffset]);

  if (!isOpen) return null;

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || scale <= 1) return;
    e.preventDefault();
    movedDuringDragRef.current = false;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      movedDuringDragRef.current = true;
    }
    setOffset(clampOffset(dragStartRef.current.originX + dx, dragStartRef.current.originY + dy, scale));
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    e.stopPropagation();
    if (movedDuringDragRef.current) {
      movedDuringDragRef.current = false;
      return;
    }
    if (scale > 1) {
      resetZoom();
    } else {
      applyScale(2);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        distance: getTouchDistance(e.touches[0], e.touches[1]),
        startScale: scale,
      };
      dragStartRef.current = null;
      setIsDragging(false);
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        if (scale > 1) {
          resetZoom();
        } else {
          applyScale(2.2);
        }
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;

      if (scale > 1) {
        movedDuringDragRef.current = false;
        setIsDragging(true);
        dragStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          originX: offset.x,
          originY: offset.y,
        };
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      if (e.cancelable) e.preventDefault();
      const currentDist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchStartRef.current.distance > 0) {
        const ratio = currentDist / pinchStartRef.current.distance;
        applyScale(pinchStartRef.current.startScale * ratio);
      }
      return;
    }

    if (e.touches.length === 1 && dragStartRef.current && scale > 1) {
      if (e.cancelable) e.preventDefault();
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        movedDuringDragRef.current = true;
      }
      setOffset(
        clampOffset(dragStartRef.current.originX + dx, dragStartRef.current.originY + dy, scale)
      );
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
    dragStartRef.current = null;
    setIsDragging(false);
  };

  const zoomPercent = Math.round(scale * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${productName} - Zoom View`}
      className="fixed inset-0 z-[70] bg-black/95 flex flex-col select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top Controls Bar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-slate-950/90 border-b border-white/10 shrink-0">
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-bold text-white truncate">{productName}</p>
          <p className="text-[11px] text-slate-400">
            Photo {safeIndex + 1} of {images.length} · Tap, pinch, or scroll to zoom
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= MIN_SCALE}
            aria-label="Zoom out"
            title="Zoom Out (-)"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <span className="min-w-[52px] text-center text-xs font-mono font-bold text-white bg-white/10 rounded-xl px-2 py-2 tabular-nums">
            {zoomPercent}%
          </span>

          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= MAX_SCALE}
            aria-label="Zoom in"
            title="Zoom In (+)"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={resetZoom}
            disabled={scale === 1 && offset.x === 0 && offset.y === 0}
            aria-label="Reset zoom"
            title="Reset Zoom (0)"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close zoom view"
            title="Close (Esc)"
            className="ml-1 w-9 h-9 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Zoom Stage */}
      <div
        ref={stageRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          if (e.target === e.currentTarget && !movedDuringDragRef.current) {
            onClose();
          }
          movedDuringDragRef.current = false;
        }}
        className={`relative flex-1 overflow-hidden flex items-center justify-center p-4 sm:p-8 touch-none ${
          scale > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
      >
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              aria-label="Previous photo"
              className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              aria-label="Next photo"
              className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </>
        )}

        {/* White-backed Product Canvas so dark parts & watermark remain sharp */}
        <div
          className={`relative max-w-full max-h-full bg-white rounded-2xl overflow-hidden flex items-center justify-center shadow-2xl ${
            isDragging ? '' : 'transition-transform duration-150 ease-out'
          }`}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          }}
        >
          {!imageLoaded && (
            <div
              aria-hidden="true"
              className="w-[260px] h-[260px] sm:w-[420px] sm:h-[420px] bg-slate-200 animate-pulse"
            />
          )}
          <img
            src={activeSrc}
            alt={`${productName} - Zoom View ${safeIndex + 1}`}
            draggable={false}
            referrerPolicy="no-referrer"
            onClick={handleImageClick}
            onLoad={() => setImageLoaded(true)}
            onError={() => {
              if (
                fallbackStage === 0 &&
                watermarkedHighRes !== watermarkedOriginal &&
                watermarkedOriginal !== FALLBACK_PRODUCT_IMAGE
              ) {
                setFallbackStage(1);
              } else if (fallbackStage !== 2) {
                setFallbackStage(2);
              } else {
                setImageLoaded(true);
              }
            }}
            className={`max-h-[72vh] max-w-[88vw] sm:max-w-[78vw] object-contain select-none p-3 sm:p-5 ${
              imageLoaded ? 'block opacity-100' : 'hidden opacity-0'
            }`}
          />
          {imageLoaded && <ImageWatermarkOverlay imageUrl={activeSrc} size="lg" />}
        </div>
      </div>

      {/* Bottom Thumbnail Strip for multi-photo products */}
      {images.length > 1 && (
        <div className="px-4 py-3 bg-slate-950/90 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          {images.map((img, idx) => (
            <button
              key={`${idx}-${img}`}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white p-1 border-2 shrink-0 overflow-hidden transition-all cursor-pointer ${
                safeIndex === idx
                  ? 'border-red-500 scale-105 opacity-100'
                  : 'border-white/20 opacity-60 hover:opacity-100'
              }`}
              aria-label={`View photo ${idx + 1}`}
            >
              <img
                src={getWatermarkedImageUrl(getOptimizedProductImageUrl(img, 160))}
                alt={`Thumbnail ${idx + 1}`}
                loading="lazy"
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
