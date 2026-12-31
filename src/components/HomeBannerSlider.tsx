import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import {
  BANNER_COMPRESS_OPTIONS,
  compressImageDataUrl,
  getDataUrlByteSize,
} from '../utils/photoCompress';

interface BannerSlide {
  id: number;
  imageUrl: string;
  alt: string;
}

const HOME_BANNERS: BannerSlide[] = [
  {
    id: 1,
    imageUrl: resolvePublicAssetUrl('assets/aistudio/two-wheeler-spare-parts_139ffd6a.webp'),
    alt: 'SAHAJ CAPITAL AUTOMOBILE - 100% Genuine Two-Wheeler Spare Parts for Hero, Bajaj, Honda, TVS & Royal Enfield',
  },
  {
    id: 2,
    imageUrl: resolvePublicAssetUrl('assets/aistudio/engine-oil-lubricants_e5255147.webp'),
    alt: 'SAHAJ CAPITAL AUTOMOBILE - Engine Oil & Lubricants: Motul, Castrol, Servo & Shell Genuine 4T Oil',
  },
  {
    id: 3,
    imageUrl: resolvePublicAssetUrl('assets/aistudio/electrical-lighting-parts_8598b064.webp'),
    alt: 'SAHAJ CAPITAL AUTOMOBILE - Electrical & Lighting Parts: Minda, Lumax, Swiss, Bosch, Osram & FIEM LED Headlights, Horns, Wiring Harness, Bulbs, Switches & CDI',
  },
  {
    id: 4,
    imageUrl: resolvePublicAssetUrl('assets/aistudio/genuine-engine-parts_8f6841a7.webp'),
    alt: 'SAHAJ CAPITAL AUTOMOBILE - Genuine Engine Spare Parts: Cylinder Blocks, Pistons, Valves, Connecting Rods, Gaskets & Crankshafts',
  },
  {
    id: 5,
    imageUrl: resolvePublicAssetUrl('assets/aistudio/drive-chain-transmission_af9729bc.webp'),
    alt: 'SAHAJ CAPITAL AUTOMOBILE - Heavy-Duty Drive Chain & Transmission: Rolon, DID, Diamond & OEM Sprocket Kits',
  },
];

interface HomeBannerSliderProps {
  paused?: boolean;
  banners?: BannerSlide[];
}

export const HomeBannerSlider: React.FC<HomeBannerSliderProps> = ({
  paused = false,
  banners = HOME_BANNERS,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [optimizedBanners, setOptimizedBanners] = useState<BannerSlide[]>(banners);
  const touchStartX = useRef<number | null>(null);

  // Auto-compress any Base64/uploaded slider banners to max 1000px WebP (quality 0.70, under 120 KB)
  useEffect(() => {
    let cancelled = false;
    const optimizeBase64Slides = async () => {
      const hasHeavyBase64 = banners.some(
        (b) => b.imageUrl.startsWith('data:image/') && getDataUrlByteSize(b.imageUrl) > 120 * 1024
      );
      if (!hasHeavyBase64) {
        setOptimizedBanners(banners);
        return;
      }

      const next = await Promise.all(
        banners.map(async (slide) => {
          if (
            slide.imageUrl.startsWith('data:image/') &&
            getDataUrlByteSize(slide.imageUrl) > 120 * 1024
          ) {
            try {
              const compressed = await compressImageDataUrl(
                slide.imageUrl,
                BANNER_COMPRESS_OPTIONS
              );
              return { ...slide, imageUrl: compressed.dataUrl };
            } catch {
              return slide;
            }
          }
          return slide;
        })
      );
      if (!cancelled) {
        setOptimizedBanners(next);
      }
    };
    void optimizeBase64Slides();
    return () => {
      cancelled = true;
    };
  }, [banners]);

  const totalSlides = optimizedBanners.length;
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (isPaused || paused) return;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setCurrentIndex((prev) => (prev + 1) % totalSlides);
    }, isMobile ? 4800 : 3800);
    return () => clearInterval(timer);
  }, [isPaused, paused, totalSlides, isMobile]);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % totalSlides);
  };

  const handleBannerClick = () => {
    const catalog = document.getElementById('catalog-section');
    catalog?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current !== null) {
      const diff = touchStartX.current - e.changedTouches[0].clientX;
      if (Math.abs(diff) > 40) {
        if (diff > 0) {
          setCurrentIndex((prev) => (prev + 1) % totalSlides);
        } else {
          setCurrentIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
        }
      }
    }
    touchStartX.current = null;
    setIsPaused(false);
  };

  const activeMobileBanner = optimizedBanners[currentIndex] || optimizedBanners[0];

  return (
    <section
      aria-label="Featured Spare Parts Banners"
      className="bg-white border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-5">
        <div
          className="relative w-full aspect-[1200/515] overflow-hidden rounded-xl border border-slate-200 shadow-sm bg-[#080b10] group cursor-pointer select-none"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={handleBannerClick}
        >
          {isMobile ? (
            <div className="w-full h-full overflow-hidden bg-[#080b10]">
              {activeMobileBanner && (
                <img
                  key={activeMobileBanner.id}
                  src={activeMobileBanner.imageUrl}
                  alt={activeMobileBanner.alt}
                  width={1200}
                  height={515}
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  fetchPriority="high"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="w-full h-full object-cover object-center select-none"
                />
              )}
            </div>
          ) : (
            <div
              className={`flex h-full ${paused ? '' : 'transition-transform duration-700 ease-in-out'}`}
              style={{ transform: `translateX(-${currentIndex * 100}%)` }}
            >
              {optimizedBanners.map((banner, idx) => {
                const isActive = idx === currentIndex;
                const shouldRenderImage = !paused || isActive;
                return (
                  <div
                    key={banner.id}
                    className="relative w-full h-full shrink-0 overflow-hidden bg-[#080b10]"
                  >
                    {shouldRenderImage && (
                      <img
                        src={banner.imageUrl}
                        alt={banner.alt}
                        width={1200}
                        height={515}
                        loading={isActive ? 'eager' : 'lazy'}
                        decoding="async"
                        draggable={false}
                        fetchPriority={isActive ? 'high' : 'low'}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover object-center select-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Left Navigation Arrow (Desktop hover only; hidden on mobile) */}
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous banner"
            className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/90 hover:bg-red-600 text-slate-900 hover:text-white border border-slate-200/80 shadow-lg items-center justify-center transition-all opacity-0 group-hover:opacity-100 active:scale-95"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          {/* Right Navigation Arrow (Desktop hover only; hidden on mobile) */}
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next banner"
            className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/90 hover:bg-red-600 text-slate-900 hover:text-white border border-slate-200/80 shadow-lg items-center justify-center transition-all opacity-0 group-hover:opacity-100 active:scale-95"
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          {/* Bottom Slide Indicators */}
          <div className="absolute bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-black/65 md:backdrop-blur-xs px-3 py-1.5 rounded-full">
            {optimizedBanners.map((banner, idx) => (
              <button
                key={banner.id}
                type="button"
                aria-label={`Show banner ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(idx);
                }}
                className={`h-2 rounded-full transition-all duration-300 ${
                  currentIndex === idx
                    ? 'w-7 bg-red-600 shadow-xs shadow-red-500/60'
                    : 'w-2 bg-white/70 hover:bg-white'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
