import React, { useState, useEffect, useRef } from 'react';
import { BIKE_BRANDS } from '../data/initialProducts';
import { useStore } from '../context/StoreContext';
import { useLiveVisitors } from '../context/LiveVisitorsContext';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import {
  Search,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Truck,
  RotateCcw,
  CreditCard,
} from 'lucide-react';

const FEATURE_CARDS = [
  {
    title: '100% Genuine OEM',
    subtitle: 'Authentic manufacturer certified parts',
    Icon: ShieldCheck,
    badgeClass: 'bg-red-50 text-red-600 border-red-200',
  },
  {
    title: 'All India Delivery',
    subtitle: 'Doorstep delivery with live tracking',
    Icon: Truck,
    badgeClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
  {
    title: 'Easy returns',
    subtitle: 'Hassle-free process',
    Icon: RotateCcw,
    badgeClass: 'bg-amber-50 text-amber-600 border-amber-200',
  },
  {
    title: 'Instant Online Payment',
    subtitle: 'Google Pay QR, UPI & COD options',
    Icon: CreditCard,
    badgeClass: 'bg-blue-50 text-blue-600 border-blue-200',
  },
];

interface HeroSectionProps {
  paused?: boolean;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ paused = false }) => {
  const { selectedBike, setSelectedBike } = useStore();
  const { liveCount, activeRegions } = useLiveVisitors();
  const defaultBrand = BIKE_BRANDS[0]?.brand || 'Hero';
  const defaultModel = BIKE_BRANDS[0]?.models[1] || BIKE_BRANDS[0]?.models[0] || 'Splendor Plus BS6';
  const [chosenBrand, setChosenBrand] = useState<string>(selectedBike?.brand || defaultBrand);
  const [chosenModel, setChosenModel] = useState<string>(selectedBike?.model || defaultModel);

  useEffect(() => {
    if (selectedBike) {
      setChosenBrand(selectedBike.brand);
      setChosenModel(selectedBike.model);
    }
  }, [selectedBike]);

  // Scroll-triggered count-up metrics state
  const metricsRef = useRef<HTMLDivElement | null>(null);
  const [partsCount, setPartsCount] = useState<number>(15000);
  const [dispatchHours, setDispatchHours] = useState<number>(48);
  const [fitmentPercent, setFitmentPercent] = useState<number>(100);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;
    const node = metricsRef.current;
    if (!node) return;

    let rafId: number | null = null;
    let wasVisible = false;

    const runCountAnimation = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      const duration = 1600;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Smooth ease-out cubic curve
        const eased = 1 - Math.pow(1 - progress, 3);

        setPartsCount(Math.round(15000 * eased));
        setDispatchHours(Math.round(48 * eased));
        setFitmentPercent(Math.round(100 * eased));

        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          rafId = null;
        }
      };

      rafId = requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !wasVisible) {
          wasVisible = true;
          runCountAnimation();
        } else if (!entry?.isIntersecting) {
          wasVisible = false;
        }
      },
      { threshold: 0.3 }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [paused]);

  const brandObject = BIKE_BRANDS.find(b => b.brand === chosenBrand) || BIKE_BRANDS[0];

  const handleApplyBike = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedBike({ brand: chosenBrand, model: chosenModel });
    const catalog = document.getElementById('catalog-section');
    catalog?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleClearBike = () => {
    setSelectedBike(null);
  };

  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-white via-red-50/30 to-slate-50 border-b border-slate-200">
      {/* Background Hero Image with clean measured scrim */}
      <div className="absolute inset-0 z-0">
        <img
          src={resolvePublicAssetUrl('assets/aistudio/hero_motorcycle_workshop.webp')}
          alt="Motorcycle spare parts workshop"
          loading="lazy"
          decoding="async"
          draggable={false}
          className="w-full h-full object-cover object-center opacity-15 md:contrast-125 select-none"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-white via-white/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-white via-white/70 to-transparent" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Column: Headline and Trust */}
          <div className="lg:col-span-7 space-y-6 min-w-0">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 max-w-full text-[11px] sm:text-xs font-bold tracking-wide text-red-700 bg-red-100/80 border border-red-300/80 px-3 py-1.5 rounded-xl shadow-xs">
              <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse shrink-0" />
              <span>SAHAJ CAPITAL AUTOMOBILE</span>
              <span aria-hidden="true">·</span>
              <span>100% OEM GENUINE SPARES</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight leading-tight text-balance">
              Bike Spare Parts Online Shopping –{' '}
              <span className="text-red-600">India’s Most Trusted Store for Genuine Parts</span>
            </h1>

            <div className="space-y-3 text-xs sm:text-[13.5px] text-slate-600 max-w-2xl leading-relaxed font-normal">
              <p>
                India’s largest online store for bike spare parts and motorcycle accessories. Whether you ride a Honda scooter, a Royal Enfield thumper, a Bajaj commuter, a KTM supernaked, or an Ola electric scooter,{' '}
                <strong className="text-slate-900 font-bold sm:whitespace-nowrap">
                  SAHAJ CAPITAL AUTOMOBILE
                </strong>{' '}
                is your one-stop destination for genuine, original, and first-quality bike spare parts online — all at the best prices with fast delivery across India.
              </p>
              <p>
                We stock bike spare parts for 16+ of India’s most popular two-wheeler brands — covering 100+ motorcycle and scooter models and thousands of individual components, including engine parts, brake systems, electrical parts, body panels, clutch assemblies, chain and sprocket kits, filters, cables, suspension components, and much more.
              </p>
            </div>

            {/* Quick Proof metrics strip + Real-time All India Live Viewers */}
            <div ref={metricsRef} className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 max-w-2xl">
              <div>
                <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
                  {partsCount.toLocaleString('en-US')}+
                </p>
                <p className="text-xs font-semibold text-red-600 uppercase tracking-wider mt-0.5">Parts Delivered</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
                  {dispatchHours} Hours
                </p>
                <p className="text-xs font-semibold text-red-600 uppercase tracking-wider mt-0.5">Express Dispatch</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
                  {fitmentPercent}%
                </p>
                <p className="text-xs font-semibold text-red-600 uppercase tracking-wider mt-0.5">Fitment Guarantee</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"
                    aria-hidden="true"
                  />
                  <span>{liveCount.toLocaleString('en-IN')}</span>
                </p>
                <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wider mt-0.5">
                  Live Now · All India
                </p>
                {activeRegions.length > 0 && (
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate" title={activeRegions.join(', ')}>
                    Active: {activeRegions.slice(0, 2).join(', ')}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Bike Compatibility Finder Tool */}
          <div id="bike-finder-section" className="lg:col-span-5 min-w-0">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 lg:p-7 shadow-sm">
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <span className="w-2 h-4 bg-red-600 rounded-full inline-block" />
                    <span>Select Your Motorcycle</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">अपनी बाइक चुनें ताकि सही स्पेयर पार्ट्स दिखें</p>
                </div>
                {selectedBike && (
                  <button
                    onClick={handleClearBike}
                    className="text-xs text-red-600 font-bold hover:underline"
                  >
                    Clear Filter
                  </button>
                )}
              </div>

              <form onSubmit={handleApplyBike} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Motorcycle Brand / Manufacturer
                  </label>
                  <select
                    value={chosenBrand}
                    onChange={(e) => {
                      const brand = e.target.value;
                      setChosenBrand(brand);
                      const bObj = BIKE_BRANDS.find(b => b.brand === brand);
                      if (bObj && bObj.models.length > 0) {
                        setChosenModel(bObj.models[0]);
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100 transition-all cursor-pointer"
                  >
                    {BIKE_BRANDS.map(b => (
                      <option key={b.brand} value={b.brand}>
                        {b.brand}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Bike Model & Variant
                  </label>
                  <select
                    value={chosenModel}
                    onChange={(e) => setChosenModel(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100 transition-all cursor-pointer"
                  >
                    {brandObject.models.map(model => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 px-4 bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 hover:scale-[1.01] active:scale-95"
                >
                  <Search className="w-4 h-4 text-white" />
                  <span>Find Spare Parts for {chosenModel}</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>
              </form>

              {selectedBike && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-xs text-red-900">
                  <span className="flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-red-600" />
                    Filtered for: <strong className="text-red-700 font-bold">{selectedBike.brand} {selectedBike.model}</strong>
                  </span>
                  <button
                    onClick={handleClearBike}
                    className="text-red-600 underline font-bold hover:text-red-800"
                  >
                    Show All
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Feature Value Props with Lightweight Crisp SVG Icons */}
        <div id="why-genuine-section" className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
          {FEATURE_CARDS.map(({ title, subtitle, Icon, badgeClass }) => (
            <div
              key={title}
              className="flex items-center gap-3.5 p-3.5 rounded-xl bg-white border border-slate-200 shadow-sm hover:shadow-md hover:border-red-200 transition-all"
            >
              <div className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${badgeClass}`}>
                <Icon className="w-6 h-6 stroke-[2.2]" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 leading-snug">{title}</h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-snug">{subtitle}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
