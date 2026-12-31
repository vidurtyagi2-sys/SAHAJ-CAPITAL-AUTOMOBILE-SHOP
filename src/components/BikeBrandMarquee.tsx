import React, { useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { getEffectiveCompatibleBikes } from '../utils/bikeCompatibility';

interface BikeCompanyLogo {
  id: string;
  name: string;
  searchKey: string;
  matchPattern: RegExp;
  renderLogo: () => React.ReactNode;
}

const BIKE_COMPANY_LOGOS: BikeCompanyLogo[] = [
  {
    id: 'hero',
    name: 'Hero MotoCorp',
    searchKey: 'Hero',
    matchPattern: /\bhero\b|\bsplendor\b|\bhf[\s-]*deluxe\b|\bpassion\b|\bglamour\b|\bxpulse\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <path d="M5 6 L13 4 L13 31 L5 33 Z" fill="#E31837" />
          <path d="M23 4 L31 6 L31 33 L23 31 Z" fill="#111827" />
          <path d="M13 15 L23 12 L23 20 L13 23 Z" fill="#E31837" />
        </svg>
        <div className="leading-none">
          <span className="block text-[17px] font-black tracking-tight text-black">Hero</span>
          <span className="block text-[8px] font-bold tracking-widest text-red-600 uppercase">MotoCorp</span>
        </div>
      </div>
    ),
  },
  {
    id: 'honda',
    name: 'Honda',
    searchKey: 'Honda',
    matchPattern: /\bhonda\b|\bactiva\b|\bshine\b|\bunico[rn]n?\b|\bhornet\b|\bdream\s*yuga\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 40 32" className="w-9 h-7 shrink-0" aria-hidden="true">
          <path d="M4 24 C10 10, 24 6, 36 5 C29 11, 20 14, 12 24 Z" fill="#CC0000" />
          <path d="M10 24 C16 14, 26 11, 35 11 C28 16, 21 18, 16 24 Z" fill="#CC0000" opacity="0.88" />
          <path d="M16 24 C21 18, 28 16, 34 17 C28 20, 24 21, 21 24 Z" fill="#CC0000" opacity="0.72" />
          <rect x="4" y="25.5" width="32" height="2.5" rx="1.2" fill="#CC0000" />
        </svg>
        <span className="text-[17px] font-black tracking-wider text-[#CC0000]">HONDA</span>
      </div>
    ),
  },
  {
    id: 'bajaj',
    name: 'Bajaj',
    searchKey: 'Bajaj',
    matchPattern: /\bbajaj\b|\bpulsar\b|\bplatina\b|\bct[\s-]*100\b|\bavenger\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="7" fill="#00529B" />
          <path
            d="M11 9 H21 C24.5 9 26 11 26 13.5 C26 15.5 24.8 16.8 23 17.5 C25.2 18.2 26.5 19.8 26.5 22 C26.5 25 24.5 27 20.5 27 H11 V9 Z M15.5 13 V16 H20 C21.2 16 21.8 15.3 21.8 14.5 C21.8 13.6 21.2 13 20 13 H15.5 Z M15.5 19.5 V23 H20.2 C21.5 23 22.2 22.3 22.2 21.2 C22.2 20.2 21.5 19.5 20.2 19.5 H15.5 Z"
            fill="#FFFFFF"
          />
        </svg>
        <span className="text-[17px] font-black tracking-wider text-[#00529B]">BAJAJ</span>
      </div>
    ),
  },
  {
    id: 'royal-enfield',
    name: 'Royal Enfield',
    searchKey: 'Royal Enfield',
    matchPattern: /\broyal\s*enfield\b|\bclassic\s*350\b|\bbullet\s*350\b|\bhunter\s*350\b|\bmeteor\s*350\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 38 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <circle cx="19" cy="18" r="16" fill="#18181B" stroke="#D97706" strokeWidth="2" />
          <path d="M9 21 L12 12 L16 17 L19 10 L22 17 L26 12 L29 21 Z" fill="#F59E0B" />
          <rect x="10" y="22.5" width="18" height="3" rx="1" fill="#DC2626" />
        </svg>
        <div className="leading-none">
          <span className="block text-[13px] font-black tracking-wider text-[#B91C1C]">ROYAL</span>
          <span className="block text-[13px] font-black tracking-wider text-slate-900">ENFIELD</span>
        </div>
      </div>
    ),
  },
  {
    id: 'tvs',
    name: 'TVS Motor',
    searchKey: 'TVS',
    matchPattern: /\btvs\b|\bapache\b|\bjupiter\b|\braider\b|\bxl[\s-]*100\b|\bradeon\b|\bstar\s*city\b|\bstar\s*sport\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 40 32" className="w-9 h-7 shrink-0" aria-hidden="true">
          <path d="M4 22 C8 14, 15 9, 25 8 L22 13 L35 12 C28 18, 20 22, 9 25 Z" fill="#D91F26" />
          <path d="M12 26 H34" stroke="#1D4ED8" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
        <div className="leading-none">
          <span className="block text-[19px] font-black italic tracking-tight text-[#1E3A8A]">TVS</span>
          <span className="block text-[7.5px] font-extrabold tracking-widest text-red-600 uppercase">Racing</span>
        </div>
      </div>
    ),
  },
  {
    id: 'yamaha',
    name: 'Yamaha',
    searchKey: 'Yamaha',
    matchPattern: /\byamaha\b|\bfz[\s-]*s?\b|\br[\s-]*15\b|\bmt[\s-]*15\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <circle cx="18" cy="18" r="15.5" fill="#C8102E" />
          <circle cx="18" cy="18" r="12.5" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M18 8 V28 M9.5 13 L26.5 23 M26.5 13 L9.5 23" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
        <span className="text-[16px] font-black tracking-wider text-[#111827]">YAMAHA</span>
      </div>
    ),
  },
  {
    id: 'suzuki',
    name: 'Suzuki',
    searchKey: 'Suzuki',
    matchPattern: /\bsuzuki\b|\baccess\s*125\b|\bgixxer\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <path d="M18 4 L29 11 L21 16 L29 22 L18 32 L7 25 L15 20 L7 14 Z" fill="#E30613" />
        </svg>
        <span className="text-[16px] font-black tracking-wider text-[#003399]">SUZUKI</span>
      </div>
    ),
  },
  {
    id: 'ktm',
    name: 'KTM',
    searchKey: 'KTM',
    matchPattern: /\bktm\b|\bduke\s*(200|250|390)\b|\brc\s*(200|390)\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="px-2.5 py-1 rounded-md bg-[#FF6600] shadow-xs">
          <span className="text-[16px] font-black italic tracking-tight text-white leading-none block">KTM</span>
        </div>
        <span className="text-[9px] font-extrabold tracking-widest text-slate-700 uppercase">Ready To Race</span>
      </div>
    ),
  },
  {
    id: 'ola-electric',
    name: 'Ola Electric',
    searchKey: 'Ola',
    matchPattern: /\bola\s*(electric|s1)\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="text-[20px] font-black tracking-tight text-black leading-none">OLA</span>
        <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 uppercase tracking-wider">
          Electric
        </span>
      </div>
    ),
  },
  {
    id: 'kawasaki',
    name: 'Kawasaki',
    searchKey: 'Kawasaki',
    matchPattern: /\bkawasaki\b|\bninja\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="7" fill="#111827" />
          <path d="M10 8 H15 V17 L22 8 H28 L20 18 L28 28 H22 L15 19 V28 H10 Z" fill="#69BE28" />
        </svg>
        <span className="text-[15px] font-black tracking-tight text-slate-900">Kawasaki</span>
      </div>
    ),
  },
  {
    id: 'jawa',
    name: 'Jawa',
    searchKey: 'Jawa',
    matchPattern: /\bjawa\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="px-3 py-1 rounded-full bg-[#7C1420] border-2 border-[#D4AF37]">
          <span className="text-[13px] font-black tracking-widest text-[#FDE68A] leading-none block">JAWA</span>
        </div>
      </div>
    ),
  },
  {
    id: 'yezdi',
    name: 'Yezdi',
    searchKey: 'Yezdi',
    matchPattern: /\byezdi\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <path d="M18 3 L31 8 V19 C31 26 25 31 18 33 C11 31 5 26 5 19 V8 Z" fill="#111827" stroke="#DC2626" strokeWidth="2" />
          <path d="M11 11 L18 19 L25 11 M18 19 V27" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[16px] font-black tracking-widest text-slate-900">YEZDI</span>
      </div>
    ),
  },
  {
    id: 'ather',
    name: 'Ather Energy',
    searchKey: 'Ather',
    matchPattern: /\bather\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" aria-hidden="true">
          <path d="M18 5 L30 29 H24 L18 16 L12 29 H6 Z" fill="#0F172A" />
          <path d="M14 23 H22" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span className="text-[15px] font-black tracking-widest text-slate-900">ATHER</span>
      </div>
    ),
  },
  {
    id: 'aprilia',
    name: 'Aprilia',
    searchKey: 'Aprilia',
    matchPattern: /\baprilia\b/i,
    renderLogo: () => (
      <div className="px-3 py-1 rounded bg-[#D9161D] shadow-xs">
        <span className="text-[15px] font-black lowercase tracking-tight text-white leading-none block">aprilia</span>
      </div>
    ),
  },
  {
    id: 'vespa',
    name: 'Vespa',
    searchKey: 'Vespa',
    matchPattern: /\bvespa\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
        <span className="text-[17px] font-black italic tracking-tight text-[#0F766E]">Vespa</span>
      </div>
    ),
  },
  {
    id: 'triumph',
    name: 'Triumph',
    searchKey: 'Triumph',
    matchPattern: /\btriumph\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="text-[15px] font-black tracking-widest text-black border-b-2 border-black pb-0.5 leading-none">
          TRIUMPH
        </span>
      </div>
    ),
  },
];

interface BikeBrandMarqueeProps {
  paused?: boolean;
}

export const BikeBrandMarquee: React.FC<BikeBrandMarqueeProps> = ({ paused = false }) => {
  const { products, setSearchQuery, setSelectedBike, setSelectedCategory } = useStore();

  // Only show bike company logos that actually have live spare parts in the store catalog
  const liveBrands = useMemo(() => {
    if (!products || products.length === 0) return [];
    const searchableTexts = products.map((p) => {
      const bikes = getEffectiveCompatibleBikes(p);
      return `${p.name} ${p.brand} ${p.description || ''} ${bikes.join(' ')}`;
    });

    return BIKE_COMPANY_LOGOS.filter((brand) =>
      searchableTexts.some((text) => brand.matchPattern.test(text))
    );
  }, [products]);

  const trackItems = useMemo(() => {
    if (liveBrands.length === 0) return [];
    const repeatCount = Math.max(1, Math.ceil(12 / liveBrands.length));
    const expanded: { brand: BikeCompanyLogo; repeatIdx: number }[] = [];
    for (let r = 0; r < repeatCount; r += 1) {
      for (const brand of liveBrands) {
        expanded.push({ brand, repeatIdx: r });
      }
    }
    return expanded;
  }, [liveBrands]);

  const handleSelectBrand = (brand: BikeCompanyLogo) => {
    setSelectedBike(null);
    setSelectedCategory('All');
    setSearchQuery(brand.searchKey);
    const catalog = document.getElementById('catalog-section');
    catalog?.scrollIntoView({ behavior: 'smooth' });
  };

  if (liveBrands.length === 0) return null;

  return (
    <section
      aria-label="Supported Motorcycle & Scooter Brands"
      className="bg-white border-b border-slate-200/90 py-3.5 overflow-hidden select-none"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 rounded-full bg-red-600 inline-block" />
          <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-800">
            Live Two-Wheeler Brands Genuine Spare Parts
          </p>
        </div>
        <span className="hidden sm:inline-block text-[11px] font-semibold text-slate-500">
          {liveBrands.length} Live Bike {liveBrands.length === 1 ? 'Brand' : 'Brands'}
        </span>
      </div>

      {/* Infinite Scrolling Marquee on Desktop; Swipeable Single Track on Mobile */}
      <div className="relative w-full overflow-x-auto no-scrollbar md:overflow-hidden">
        <div
          className="hidden md:block pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-white to-transparent z-10"
          aria-hidden="true"
        />
        <div
          className="hidden md:block pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-white to-transparent z-10"
          aria-hidden="true"
        />

        <div
          className={
            paused
              ? 'flex items-center py-1 px-4 md:px-0'
              : 'animate-bike-brand-marquee items-center py-1 px-4 md:px-0'
          }
        >
          {(paused ? [0] : [0, 1]).map((trackCopy) => (
            <div
              key={trackCopy}
              className={`${trackCopy === 1 ? 'hidden md:flex' : 'flex'} items-center gap-3.5 sm:gap-4 pr-3.5 sm:pr-4 shrink-0`}
              aria-hidden={trackCopy === 1}
            >
              {trackItems.map(({ brand, repeatIdx }) => (
                <button
                  key={`${trackCopy}-${repeatIdx}-${brand.id}`}
                  type="button"
                  onClick={() => handleSelectBrand(brand)}
                  title={`Shop ${brand.name} Genuine Spare Parts`}
                  tabIndex={trackCopy === 1 || repeatIdx > 0 ? -1 : 0}
                  className="h-13 sm:h-14 min-w-[146px] sm:min-w-[164px] px-4 rounded-xl bg-slate-50/70 hover:bg-white border border-slate-200/90 hover:border-red-300 shadow-2xs hover:shadow-md flex items-center justify-center md:transition-all md:duration-200 md:hover:-translate-y-0.5 cursor-pointer shrink-0"
                >
                  {brand.renderLogo()}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
