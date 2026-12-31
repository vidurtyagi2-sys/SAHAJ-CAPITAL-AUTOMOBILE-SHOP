import React from 'react';
import { Truck } from 'lucide-react';

interface CourierPartner {
  id: string;
  name: string;
  renderBadge: () => React.ReactNode;
}

/**
 * Ultra-lightweight inline vector SVG brand marks (0 KB external image downloads)
 * so website speed and customer mobile data usage stay completely unaffected.
 */
const COURIER_PARTNERS: CourierPartner[] = [
  {
    id: 'india-post',
    name: 'India Post',
    renderBadge: () => (
      <div className="flex items-center gap-2">
        <svg viewBox="0 0 36 24" className="w-7 h-5 shrink-0" aria-hidden="true">
          <path d="M2 5 L34 5 L28 10 L8 10 Z" fill="#DA251D" />
          <path d="M6 12 L30 12 L24 16.5 L12 16.5 Z" fill="#F8C300" />
          <path d="M11 18.5 L25 18.5 L18 22.5 Z" fill="#DA251D" />
        </svg>
        <div className="leading-none text-left">
          <span className="block text-[12.5px] font-black tracking-tight text-[#B91C1C]">India Post</span>
          <span className="block text-[7.5px] font-bold tracking-wider text-amber-600 uppercase">Speed Post</span>
        </div>
      </div>
    ),
  },
  {
    id: 'delhivery',
    name: 'Delhivery',
    renderBadge: () => (
      <div className="flex items-center gap-1">
        <span className="text-[14px] font-black tracking-tight text-slate-900">DELHIVERY</span>
        <svg viewBox="0 0 10 10" className="w-2.5 h-2.5 shrink-0 -mt-2" aria-hidden="true">
          <circle cx="5" cy="5" r="4.5" fill="#E31E24" />
        </svg>
      </div>
    ),
  },
  {
    id: 'blue-dart',
    name: 'Blue Dart',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 28 24" className="w-6 h-5 shrink-0" aria-hidden="true">
          <polygon points="2,4 26,12 2,20 7,12" fill="#0038A8" />
          <polygon points="7,12 26,12 2,20" fill="#00A651" />
        </svg>
        <span className="text-[13.5px] font-black italic tracking-tight text-[#0038A8]">
          BLUE <span className="text-[#009A49]">DART</span>
        </span>
      </div>
    ),
  },
  {
    id: 'dtdc',
    name: 'DTDC',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="3" fill="#00338D" />
          <path d="M5 12 H19 M14 8 L19 12 L14 16" stroke="#E31837" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
        <span className="text-[15px] font-black tracking-wider text-[#00338D]">DTDC</span>
      </div>
    ),
  },
  {
    id: 'ecom-express',
    name: 'Ecom Express',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="20" height="18" rx="4" fill="#E31E24" />
          <path d="M7 9 H17 M7 12.5 H14 M7 16 H17" stroke="#FFD100" strokeWidth="2.3" strokeLinecap="round" />
        </svg>
        <div className="leading-none text-left">
          <span className="block text-[12px] font-black text-slate-900">Ecom</span>
          <span className="block text-[9.5px] font-extrabold text-[#E31E24]">Express</span>
        </div>
      </div>
    ),
  },
  {
    id: 'ekart-logistics',
    name: 'Ekart Logistics',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 26 24" className="w-6 h-5 shrink-0" aria-hidden="true">
          <rect x="1" y="3" width="24" height="18" rx="4" fill="#2874F0" />
          <path d="M6 12 H16 L13 8 M16 12 L13 16" stroke="#FFE500" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
        <div className="leading-none text-left">
          <span className="block text-[13px] font-black italic text-[#2874F0]">ekart</span>
          <span className="block text-[8px] font-bold uppercase tracking-wider text-slate-600">Logistics</span>
        </div>
      </div>
    ),
  },
  {
    id: 'xpressbees',
    name: 'XpressBees',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="#F59E0B" />
          <path d="M8 9 L16 15 M16 9 L8 15" stroke="#0F2A5F" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <span className="text-[13px] font-black tracking-tight text-[#0F2A5F]">
          Xpress<span className="text-amber-500">Bees</span>
        </span>
      </div>
    ),
  },
  {
    id: 'amazon-shipping',
    name: 'Amazon Shipping',
    renderBadge: () => (
      <div className="flex flex-col items-start leading-none">
        <span className="text-[12px] font-black tracking-tight text-slate-900">
          amazon <span className="font-bold text-slate-600">shipping</span>
        </span>
        <svg viewBox="0 0 84 12" className="w-16 h-2.5 mt-0.5" aria-hidden="true">
          <path d="M4 3 Q36 12 72 4" stroke="#FF9900" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M68 2 L74 4 L70 9" stroke="#FF9900" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
  },
  {
    id: 'shadowfax',
    name: 'Shadowfax',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <polygon points="13,2 4,14 11,14 10,22 20,10 13,10" fill="#F59E0B" />
        </svg>
        <span className="text-[13px] font-black tracking-tight text-slate-900">
          Shadow<span className="text-amber-600">fax</span>
        </span>
      </div>
    ),
  },
  {
    id: 'velocity-express',
    name: 'Velocity Express',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 26 24" className="w-6 h-5 shrink-0" aria-hidden="true">
          <path d="M2 5 L11 19 L23 5 H17.5 L11 14 L7.5 5 Z" fill="#1D4ED8" />
          <path d="M16 14 L24 14 L20 19 Z" fill="#06B6D4" />
        </svg>
        <div className="leading-none text-left">
          <span className="block text-[12px] font-black italic text-[#1E3A8A]">Velocity</span>
          <span className="block text-[8px] font-bold uppercase tracking-wider text-sky-600">Express</span>
        </div>
      </div>
    ),
  },
  {
    id: 'gati',
    name: 'Gati',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#C8102E" />
          <path d="M16 9 A5 5 0 1 0 17 13 H12" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </svg>
        <span className="text-[15px] font-black tracking-widest text-[#C8102E]">GATI</span>
      </div>
    ),
  },
  {
    id: 'tci-express',
    name: 'TCI Express',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <span className="px-1.5 py-0.5 rounded bg-[#0B2D6B] text-white text-[11px] font-black tracking-wider">
          TCI
        </span>
        <span className="text-[12.5px] font-black italic tracking-tight text-[#D91F26]">EXPRESS</span>
      </div>
    ),
  },
  {
    id: 'movin',
    name: 'Movin',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <path d="M3 18 V6 L12 13 L21 6 V18" stroke="#1E3A8A" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M16 16 L22 12 L16 8" fill="#F97316" />
        </svg>
        <span className="text-[14px] font-black tracking-wider text-[#1E3A8A]">
          MOV<span className="text-orange-500">IN</span>
        </span>
      </div>
    ),
  },
  {
    id: 'elasticrun',
    name: 'ElasticRun',
    renderBadge: () => (
      <div className="flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="4" fill="#0F766E" />
          <path d="M6 12 H15 M12 8 L17 12 L12 16" stroke="#FFFFFF" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>
        <span className="text-[13px] font-black tracking-tight text-slate-900">
          Elastic<span className="text-teal-700">Run</span>
        </span>
      </div>
    ),
  },
];

interface CourierPartnersMarqueeProps {
  paused?: boolean;
}

export const CourierPartnersMarquee: React.FC<CourierPartnersMarqueeProps> = ({
  paused = false,
}) => {
  return (
    <div
      aria-label="Our Courier Partners"
      className="mt-4 bg-slate-900/50 border border-slate-800/80 rounded-xl px-4 py-3.5 select-none overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2.5">
        <h4 className="text-white font-bold uppercase tracking-wider text-[10.5px] flex items-center gap-1.5">
          <Truck className="w-3.5 h-3.5 text-red-500 shrink-0" />
          <span>Our Courier Partners</span>
        </h4>
        <span className="text-[10px] text-slate-400 font-medium">
          Pan-India Verified Delivery Network
        </span>
      </div>

      {/* Infinite marquee on Desktop; Swipeable Single Track on Mobile */}
      <div className="relative w-full overflow-x-auto no-scrollbar md:overflow-hidden">
        <div
          className="hidden md:block pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-[#111726] to-transparent z-10"
          aria-hidden="true"
        />
        <div
          className="hidden md:block pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-[#111726] to-transparent z-10"
          aria-hidden="true"
        />

        <div
          className={
            paused
              ? 'flex items-center py-1'
              : 'animate-courier-partners-marquee items-center py-1'
          }
        >
          {(paused ? [0] : [0, 1]).map((copyIdx) => (
            <div
              key={copyIdx}
              className={`${copyIdx === 1 ? 'hidden md:flex' : 'flex'} items-center gap-2.5 sm:gap-3 pr-2.5 sm:pr-3 shrink-0`}
              aria-hidden={copyIdx === 1}
            >
              {COURIER_PARTNERS.map((partner) => (
                <div
                  key={`${copyIdx}-${partner.id}`}
                  title={partner.name}
                  className="h-10 sm:h-11 min-w-[132px] sm:min-w-[148px] px-3 rounded-lg bg-white/95 border border-slate-200/80 shadow-2xs flex items-center justify-center shrink-0"
                >
                  {partner.renderBadge()}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
