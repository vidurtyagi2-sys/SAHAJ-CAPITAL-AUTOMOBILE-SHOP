import React, { useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { ShieldCheck, Award, Lock } from 'lucide-react';

interface OemBrandItem {
  id: string;
  name: string;
  searchKey: string;
  matchPattern: RegExp;
  renderLogo: () => React.ReactNode;
}

const OEM_BRANDS: OemBrandItem[] = [
  {
    id: 'glx-gold',
    name: 'GLX Gold Cables',
    searchKey: 'GLX',
    matchPattern: /\bglx\b|\bglxgold\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-slate-950 font-black text-[11px] tracking-tight shadow-xs">
          GLX
        </div>
        <div className="leading-none text-left">
          <span className="block text-[14px] font-black tracking-wider text-slate-900">GLX GOLD</span>
          <span className="block text-[8px] font-bold uppercase tracking-widest text-amber-600">Cables</span>
        </div>
      </div>
    ),
  },
  {
    id: 'tata-bearings',
    name: 'TATA Bearings',
    searchKey: 'TATA',
    matchPattern: /\btata\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-[#004A98] flex items-center justify-center text-white font-black text-[10px] tracking-tight shadow-xs">
          TATA
        </div>
        <div className="leading-none text-left">
          <span className="block text-[14px] font-black tracking-wider text-[#004A98]">TATA</span>
          <span className="block text-[8px] font-bold uppercase tracking-widest text-slate-500">Bearings</span>
        </div>
      </div>
    ),
  },
  {
    id: 'motul',
    name: 'MOTUL',
    searchKey: 'Motul',
    matchPattern: /\bmotul\b/i,
    renderLogo: () => (
      <div className="px-3 py-1 rounded-md bg-[#E11D2E] shadow-xs">
        <span className="text-[16px] font-black italic tracking-wider text-white leading-none block">MOTUL</span>
      </div>
    ),
  },
  {
    id: 'brembo',
    name: 'Brembo',
    searchKey: 'Brembo',
    matchPattern: /\bbrembo\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="w-6 h-6 rounded-full bg-[#D91F26] text-white font-black text-xs flex items-center justify-center shrink-0">
          b
        </span>
        <span className="text-[16px] font-black lowercase tracking-tight text-[#D91F26]">brembo</span>
      </div>
    ),
  },
  {
    id: 'mk-auto-clutch',
    name: 'MK Auto Clutch Co',
    searchKey: 'MK',
    matchPattern: /\bmk\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-red-600 text-white font-black text-xs flex items-center justify-center shrink-0">
          MK
        </div>
        <div className="leading-none text-left">
          <span className="block text-[11px] font-black text-slate-900">MK Auto</span>
          <span className="block text-[9px] font-bold text-slate-500">Clutch Co</span>
        </div>
      </div>
    ),
  },
  {
    id: 'spark-rpm',
    name: 'SPARK RPM',
    searchKey: 'Spark RPM',
    matchPattern: /\bspark\s*rpm\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-black tracking-wider">SPARK</span>
        <span className="text-[14px] font-black tracking-widest text-slate-900">RPM</span>
      </div>
    ),
  },
  {
    id: 'ask',
    name: 'ASK Automotive',
    searchKey: 'ASK',
    matchPattern: /\bask\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-lg bg-[#C8102E] flex items-center justify-center text-white font-black text-xs tracking-tight shadow-xs">
          ASK
        </div>
        <div className="leading-none text-left">
          <span className="block text-[15px] font-black tracking-wider text-slate-900">ASK</span>
          <span className="block text-[8px] font-bold uppercase tracking-widest text-slate-500">Automotive</span>
        </div>
      </div>
    ),
  },
  {
    id: 'castrol',
    name: 'Castrol',
    searchKey: 'Castrol',
    matchPattern: /\bcastrol\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" aria-hidden="true">
          <circle cx="18" cy="18" r="16" fill="#009B4D" />
          <path d="M22 6 A12 12 0 1 0 22 30 L18 22 A5 5 0 1 1 18 14 Z" fill="#FFFFFF" />
          <path d="M18 14 L32 10 L30 18 L18 18 Z" fill="#E31837" />
        </svg>
        <span className="text-[17px] font-black italic tracking-tight text-[#008542]">Castrol</span>
      </div>
    ),
  },
  {
    id: 'gulf',
    name: 'Gulf Oil',
    searchKey: 'Gulf',
    matchPattern: /\bgulf\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-[#FF6319] border-2 border-[#002776] flex items-center justify-center text-white font-black text-[10px] shadow-xs">
          Gulf
        </div>
        <span className="text-[16px] font-black tracking-tight text-[#002776]">Gulf</span>
      </div>
    ),
  },
  {
    id: 'ceat',
    name: 'CEAT',
    searchKey: 'CEAT',
    matchPattern: /\bceat\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="text-[20px] font-black italic tracking-tight text-[#004C97]">CEAT</span>
        <span className="w-2 h-2 rounded-full bg-[#F37021]" />
      </div>
    ),
  },
  {
    id: 'dexo',
    name: 'DEXO',
    searchKey: 'DEXO',
    matchPattern: /\bdexo\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="px-2.5 py-1 rounded bg-slate-900 text-white text-[15px] font-black tracking-widest leading-none">
          DEX<span className="text-red-500">O</span>
        </span>
      </div>
    ),
  },
  {
    id: 'diamond',
    name: 'DIAMOND',
    searchKey: 'Diamond',
    matchPattern: /\bdiamond\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" aria-hidden="true">
          <polygon points="18,3 33,18 18,33 3,18" fill="#0047AB" />
          <polygon points="18,9 27,18 18,27 9,18" fill="#E31837" />
        </svg>
        <span className="text-[15px] font-black tracking-wider text-[#0047AB]">DIAMOND</span>
      </div>
    ),
  },
  {
    id: 'endurance',
    name: 'Endurance Technologies',
    searchKey: 'Endurance',
    matchPattern: /\bendurance\b/i,
    renderLogo: () => (
      <div className="leading-none text-left">
        <span className="block text-[14px] font-black tracking-wider text-[#B91C1C]">ENDURANCE</span>
        <span className="block text-[8.5px] font-bold tracking-widest text-slate-600 uppercase mt-0.5">
          Technologies
        </span>
      </div>
    ),
  },
  {
    id: 'ensons',
    name: 'ENSONS',
    searchKey: 'ENSONS',
    matchPattern: /\bensons\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="w-2 h-5 rounded-xs bg-[#1D4ED8]" />
        <span className="text-[16px] font-black tracking-widest text-[#1E3A8A]">ENSONS</span>
      </div>
    ),
  },
  {
    id: 'gabriel',
    name: 'GABRIEL',
    searchKey: 'Gabriel',
    matchPattern: /\bgabriel\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 36" className="w-7 h-7 shrink-0" aria-hidden="true">
          <circle cx="18" cy="18" r="15" fill="#D91F26" />
          <path d="M9 18 H27 M18 9 V27" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span className="text-[16px] font-black tracking-wider text-[#1E293B]">GABRIEL</span>
      </div>
    ),
  },
  {
    id: 'goetze',
    name: 'GOETZE',
    searchKey: 'Goetze',
    matchPattern: /\bgoetze\b|\bmahle\b/i,
    renderLogo: () => (
      <div className="px-3 py-1 rounded-md border-2 border-[#881337] bg-[#FFF1F2]">
        <span className="text-[14px] font-black tracking-widest text-[#881337] leading-none block">GOETZE</span>
      </div>
    ),
  },
  {
    id: 'lumax',
    name: 'LUMAX',
    searchKey: 'Lumax',
    matchPattern: /\blumax\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="text-[18px] font-black italic tracking-tight text-[#DC2626]">LUMAX</span>
      </div>
    ),
  },
  {
    id: 'mukut',
    name: 'MUKUT',
    searchKey: 'Mukut',
    matchPattern: /\bmukut\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 32" className="w-7 h-6 shrink-0" aria-hidden="true">
          <path d="M4 24 L8 9 L14 16 L18 6 L22 16 L28 9 L32 24 Z" fill="#D97706" />
          <rect x="4" y="25.5" width="28" height="3" rx="1.5" fill="#1E3A8A" />
        </svg>
        <span className="text-[16px] font-black tracking-wider text-[#1E3A8A]">MUKUT</span>
      </div>
    ),
  },
  {
    id: 'pricol',
    name: 'PRICOL',
    searchKey: 'Pricol',
    matchPattern: /\bpricol\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
        <span className="text-[17px] font-black tracking-wider text-[#0369A1]">PRICOL</span>
      </div>
    ),
  },
  {
    id: 'rolon',
    name: 'ROLON',
    searchKey: 'Rolon',
    matchPattern: /\brolon\b/i,
    renderLogo: () => (
      <div className="px-3 py-1 rounded-md bg-[#EA580C] shadow-xs">
        <span className="text-[15px] font-black italic tracking-wider text-white leading-none block">ROLON</span>
      </div>
    ),
  },
  {
    id: 'sf-sonic',
    name: 'SF SONIC',
    searchKey: 'SF Sonic',
    matchPattern: /\bsf\s*sonic\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8] text-white text-[12px] font-black">SF</span>
        <span className="text-[15px] font-black italic tracking-tight text-[#DC2626]">SONIC</span>
      </div>
    ),
  },
  {
    id: 'spark-minda',
    name: 'Spark MINDA',
    searchKey: 'Minda',
    matchPattern: /\bminda\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
          <path d="M14 2 L17 11 L26 14 L17 17 L14 26 L11 17 L2 14 L11 11 Z" fill="#E31837" />
        </svg>
        <div className="leading-none text-left">
          <span className="block text-[9px] font-extrabold uppercase tracking-widest text-red-600">Spark</span>
          <span className="block text-[14px] font-black tracking-wider text-[#0F172A]">MINDA</span>
        </div>
      </div>
    ),
  },
  {
    id: 'techlon',
    name: 'TECHLON',
    searchKey: 'Techlon',
    matchPattern: /\btechlon\b/i,
    renderLogo: () => (
      <span className="text-[15px] font-black tracking-widest text-slate-900">
        TECH<span className="text-red-600">LON</span>
      </span>
    ),
  },
  {
    id: 'ucal',
    name: 'UCAL',
    searchKey: 'UCAL',
    matchPattern: /\bucal\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="px-2.5 py-1 rounded bg-[#0F294A] text-white text-[15px] font-black tracking-widest leading-none">
          UCAL
        </span>
      </div>
    ),
  },
  {
    id: 'uno-minda',
    name: 'UNO MINDA',
    searchKey: 'Uno Minda',
    matchPattern: /\buno\s*minda\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <span className="text-[15px] font-black tracking-tight text-[#DC2626]">UNO</span>
        <span className="text-[15px] font-black tracking-tight text-[#1E3A8A]">MINDA</span>
      </div>
    ),
  },
  {
    id: 'varroc',
    name: 'VARROC',
    searchKey: 'Varroc',
    matchPattern: /\bvarroc\b/i,
    renderLogo: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" aria-hidden="true">
          <path d="M4 7 L16 26 L28 7 H21.5 L16 17 L10.5 7 Z" fill="#0055A5" />
          <circle cx="16" cy="8" r="3" fill="#84CC16" />
        </svg>
        <span className="text-[16px] font-black tracking-wider text-[#0055A5]">VARROC</span>
      </div>
    ),
  },
  {
    id: 'vega',
    name: 'VEGA',
    searchKey: 'Vega',
    matchPattern: /\bvega\b/i,
    renderLogo: () => (
      <div className="px-3 py-1 rounded bg-black border-b-2 border-red-600">
        <span className="text-[15px] font-black italic tracking-widest text-white leading-none block">VEGA</span>
      </div>
    ),
  },
];

interface OemBrandsMarqueeProps {
  paused?: boolean;
}

export const OemBrandsMarquee: React.FC<OemBrandsMarqueeProps> = ({ paused = false }) => {
  const { products, setSearchQuery, setSelectedBike, setSelectedCategory } = useStore();

  // Only show OEM brand logos that actually have live spare parts in the store catalog
  const liveOemBrands = useMemo(() => {
    if (!products || products.length === 0) return [];
    const searchableTexts = products.map((p) => `${p.brand} ${p.name} ${p.description || ''}`);
    return OEM_BRANDS.filter((brand) =>
      searchableTexts.some((text) => brand.matchPattern.test(text))
    );
  }, [products]);

  const trackItems = useMemo(() => {
    if (liveOemBrands.length === 0) return [];
    const repeatCount = Math.max(1, Math.ceil(12 / liveOemBrands.length));
    const expanded: { brand: OemBrandItem; repeatIdx: number }[] = [];
    for (let r = 0; r < repeatCount; r += 1) {
      for (const brand of liveOemBrands) {
        expanded.push({ brand, repeatIdx: r });
      }
    }
    return expanded;
  }, [liveOemBrands]);

  const handleSelectOemBrand = (brand: OemBrandItem) => {
    setSelectedBike(null);
    setSelectedCategory('All');
    setSearchQuery(brand.searchKey);
    const catalog = document.getElementById('catalog-section');
    catalog?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Genuine OEM Spare Parts Brands"
      className="bg-white border-t border-slate-200 py-8 sm:py-10 overflow-hidden select-none"
    >
      {liveOemBrands.length > 0 && (
        <>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-5 text-center">
            <div className="inline-flex items-center gap-2 mb-1">
              <span className="w-6 h-0.5 rounded-full bg-red-600" />
              <h2 className="text-lg sm:text-2xl font-black tracking-widest text-slate-900 uppercase">
                LIVE BRANDS ({liveOemBrands.length})
              </h2>
              <span className="w-6 h-0.5 rounded-full bg-red-600" />
            </div>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Available Genuine &amp; OEM-Grade Spare Parts Brands In Stock Now
            </p>
          </div>

          {/* Infinite Scrolling Live OEM Brand Logos on Desktop; Swipeable Single Track on Mobile */}
          <div className="relative w-full overflow-x-auto no-scrollbar md:overflow-hidden">
            <div
              className="hidden md:block pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-white to-transparent z-10"
              aria-hidden="true"
            />
            <div
              className="hidden md:block pointer-events-none absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-white to-transparent z-10"
              aria-hidden="true"
            />

            <div
              className={
                paused
                  ? 'flex items-center py-2 px-4 md:px-0'
                  : 'animate-oem-brand-marquee items-center py-2 px-4 md:px-0'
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
                      onClick={() => handleSelectOemBrand(brand)}
                      title={`Explore ${brand.name} Spare Parts`}
                      tabIndex={trackCopy === 1 || repeatIdx > 0 ? -1 : 0}
                      className="h-14 sm:h-16 min-w-[148px] sm:min-w-[168px] px-4 rounded-xl bg-slate-50/80 hover:bg-white border border-slate-200/90 hover:border-red-300 shadow-2xs hover:shadow-md flex items-center justify-center md:transition-all md:duration-200 md:hover:-translate-y-0.5 cursor-pointer shrink-0"
                    >
                      {brand.renderLogo()}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Bottom Trust Strip: 100% Genuine · OEM-Grade Parts · Secure Payment */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 pt-5 border-t border-slate-100">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6">
          <div className="flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <ShieldCheck className="w-5 h-5 text-red-600 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-800">100% Genuine</span>
          </div>
          <div className="flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <Award className="w-5 h-5 text-red-600 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-800">OEM-Grade Parts</span>
          </div>
          <div className="flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <Lock className="w-5 h-5 text-red-600 shrink-0" />
            <span className="text-xs sm:text-sm font-bold text-slate-800">Secure Payment</span>
          </div>
        </div>
      </div>
    </section>
  );
};
