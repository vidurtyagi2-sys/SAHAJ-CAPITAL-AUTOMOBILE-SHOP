import React, { useState, useRef, useEffect } from 'react';
import {
  ShoppingBag,
  Phone,
  PackageCheck,
  Home,
  Search,
  X,
  MoreVertical,
  Grid2x2,
  Wrench,
  Mail,
  Info,
  ShieldCheck,
  Users,
  BookOpen,
  RotateCcw,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import type { StorePageView } from '../App';

interface NavbarProps {
  activePage: StorePageView;
  onNavigatePage: (page: StorePageView, sectionId?: string) => void;
  onOpenCart: () => void;
  onOpenTrackOrder: () => void;
  onOpenCustomerPortal: () => void;
  onOpenCustomerAuth: () => void;
  paused?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  onNavigatePage,
  onOpenCart,
  onOpenTrackOrder,
  onOpenCustomerPortal,
  onOpenCustomerAuth,
  paused = false,
}) => {
  const {
    cart,
    settings,
    adminMode,
    setAdminMode,
    selectedBike,
    currentUser,
    searchQuery,
    setSearchQuery,
    setSelectedCategory,
  } = useStore();
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [draftSearch, setDraftSearch] = useState(searchQuery);
  const navMenuRef = useRef<HTMLDivElement>(null);
  const totalCartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  useEffect(() => {
    setDraftSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    if (!navMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (navMenuRef.current && !navMenuRef.current.contains(event.target as Node)) {
        setNavMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNavMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [navMenuOpen]);

  const handleNavSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminMode) setAdminMode(false);
    setSearchQuery(draftSearch.trim());
    onNavigatePage('home', 'catalog-section');
  };

  const handleClearNavSearch = () => {
    setDraftSearch('');
    setSearchQuery('');
  };

  const handleAllPartsClick = () => {
    setNavMenuOpen(false);
    setSelectedCategory('All');
    setDraftSearch('');
    setSearchQuery('');
    onNavigatePage('home', 'catalog-section');
  };

  const handleOpenPage = (page: StorePageView, sectionId?: string) => {
    setNavMenuOpen(false);
    onNavigatePage(page, sectionId);
  };

  const handleScrollToFooter = () => {
    setNavMenuOpen(false);
    if (adminMode) setAdminMode(false);
    setTimeout(() => {
      document.getElementById('footer-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 30);
  };

  return (
    <header className={`sticky top-0 z-40 border-b border-slate-200/90 shadow-xs ${paused ? 'bg-white' : 'bg-white/95 backdrop-blur-md'}`}>
      {/* Top running announcement marquee bar (single swipeable row on mobile; stopped completely when paused) */}
      <div className="bg-gradient-to-r from-red-700 via-red-600 to-red-700 text-white py-1.5 text-xs font-semibold shadow-xs overflow-x-auto no-scrollbar md:overflow-hidden">
        <div className={paused ? 'flex items-center px-3 md:px-0' : 'animate-announcement-marquee items-center px-3 md:px-0'}>
          {(paused ? [0] : [0, 1]).map((halfIdx) => (
            <div
              key={halfIdx}
              className={`${halfIdx === 1 ? 'hidden md:flex' : 'flex'} items-center shrink-0`}
              aria-hidden={halfIdx === 1}
            >
              {[0, 1].map((repIdx) => (
                <div
                  key={`${halfIdx}-${repIdx}`}
                  className={`${repIdx === 1 ? 'hidden md:flex' : 'flex'} items-center gap-4 md:gap-5 pr-4 md:pr-8 whitespace-nowrap shrink-0`}
                >
                  <span>{settings.announcement}</span>
                  <span className="opacity-60">·</span>
                  <a
                    href={`tel:${(settings.phone || '+919548984717').replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 font-bold text-white hover:text-amber-200 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-red-200 shrink-0" />
                    <span>Call: {settings.phone}</span>
                  </a>
                  <span className="opacity-60">·</span>
                  <span className="bg-white/20 px-2.5 py-0.5 rounded font-bold">
                    Free Delivery Above ₹{settings.freeShippingAbove}
                  </span>
                  <span className="hidden md:inline opacity-50 pl-3">•</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Top Bar: Row 1 (Menu + Logo + Brand | Desktop Search | Account & Cart) */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-5">
        {/* Zone 1: 3-Dot Navigation Menu beside Brand Logo & Desktop All Parts Button */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-1 md:flex-initial min-w-0">
          <div ref={navMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setNavMenuOpen((prev) => !prev)}
              aria-label="Open navigation menu"
              aria-expanded={navMenuOpen}
              aria-haspopup="menu"
              title="Menu (Home, All Parts, Bike Fitment, Track Order, Contact)"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer ${
                navMenuOpen
                  ? 'bg-red-600 text-white border-red-600 shadow-sm'
                  : 'bg-slate-50 hover:bg-red-50 text-slate-800 hover:text-red-600 border-slate-200 hover:border-red-300'
              }`}
            >
              {navMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <MoreVertical className="w-5 h-5" />
              )}
            </button>

            {navMenuOpen && (
              <nav
                role="menu"
                aria-label="Store Navigation"
                className="absolute left-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('home')}
                  className={`w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors flex items-center gap-3 cursor-pointer ${
                    activePage === 'home'
                      ? 'bg-red-50 text-red-600'
                      : 'text-slate-800 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <Home className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Home</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleAllPartsClick}
                  className="w-full px-4 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <Grid2x2 className="w-4 h-4 text-red-600 shrink-0" />
                  <span>All Parts</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('home', 'catalog-section')}
                  className="w-full px-4 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Wrench className="w-4 h-4 text-red-600 shrink-0" />
                    <span className="whitespace-nowrap">Bike Fitment</span>
                  </span>
                  {selectedBike && (
                    <span className="text-[11px] font-bold text-emerald-700 truncate max-w-[92px]">
                      {selectedBike.model}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setNavMenuOpen(false);
                    if (currentUser) {
                      onOpenCustomerPortal();
                    } else {
                      onOpenTrackOrder();
                    }
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <PackageCheck className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Track Order</span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('about')}
                  className={`w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors flex items-center gap-3 cursor-pointer ${
                    activePage === 'about'
                      ? 'bg-red-50 text-red-600'
                      : 'text-slate-800 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <Info className="w-4 h-4 text-red-600 shrink-0" />
                  <span>About Us</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('why-us')}
                  className={`w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors flex items-center gap-3 cursor-pointer ${
                    activePage === 'why-us'
                      ? 'bg-red-50 text-red-600'
                      : 'text-slate-800 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Why Choose Us</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('team')}
                  className={`w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors flex items-center gap-3 cursor-pointer ${
                    activePage === 'team'
                      ? 'bg-red-50 text-red-600'
                      : 'text-slate-800 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <Users className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Our Team</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('returns')}
                  className={`w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors flex items-center gap-3 cursor-pointer ${
                    activePage === 'returns'
                      ? 'bg-red-50 text-red-600'
                      : 'text-slate-800 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <RotateCcw className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Returns &amp; Exchanges</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleOpenPage('blog')}
                  className={`w-full px-4 py-2.5 text-left text-sm font-semibold transition-colors flex items-center gap-3 cursor-pointer ${
                    activePage === 'blog'
                      ? 'bg-red-50 text-red-600'
                      : 'text-slate-800 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Blog</span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={handleScrollToFooter}
                  className="w-full px-4 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-red-50 hover:text-red-600 transition-colors flex items-center gap-3 cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Contact</span>
                </button>
              </nav>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleOpenPage('home')}
            className="flex items-center gap-1.5 sm:gap-2 text-left min-w-0 flex-1 md:flex-initial group focus:outline-none cursor-pointer"
          >
            <BrandLogo size="sm" className="md:hidden shrink-0" />
            <BrandLogo size="md" className="hidden md:flex shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[11px] sm:text-sm lg:text-lg font-black tracking-tight text-black truncate sm:whitespace-nowrap leading-tight">
                SAHAJ CAPITAL AUTOMOBILE
              </span>
              <span className="hidden sm:block text-[10px] text-slate-500 font-semibold tracking-wide truncate">
                Bike Spare Parts &amp; Accessories
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={handleAllPartsClick}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-700 hover:text-white border border-red-200 hover:border-red-600 text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs"
            title="View All Spare Parts"
          >
            <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
            <span>All Parts</span>
          </button>
        </div>

        {/* Zone 2: Clean Desktop Quick Search Bar (Type part name, then click Search) */}
        <div className="hidden md:flex items-center flex-1 justify-center min-w-0 max-w-md mx-auto">
          <form onSubmit={handleNavSearchSubmit} className="flex items-center gap-1.5 w-full">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
                placeholder="Search spare parts"
                aria-label="Search spare parts"
                className="w-full bg-slate-100 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-red-500 rounded-xl pl-9 pr-7 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-100 transition-all"
              />
              {draftSearch && (
                <button
                  type="button"
                  onClick={handleClearNavSearch}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shrink-0 inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
          </form>
        </div>

        {/* Zone 3: Customer Account & Cart */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">

          {/* Customer Login / My Account Pill */}
          {currentUser ? (
            <button
              onClick={onOpenCustomerPortal}
              className="px-2 sm:px-3 py-1.5 bg-red-50 hover:bg-red-100/80 text-red-700 border border-red-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
              title="Customer Dashboard & Orders Tracking"
            >
              <img
                src={resolvePublicAssetUrl('assets/aistudio/person_9a5c444e.webp')}
                alt="Customer Account"
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-4 h-4 object-contain shrink-0"
              />
              <span className="max-w-[68px] sm:max-w-[100px] truncate">{currentUser.name}</span>
            </button>
          ) : (
            <button
              onClick={onOpenCustomerAuth}
              className="px-2 sm:px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 hover:text-red-600 border border-slate-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <img
                src={resolvePublicAssetUrl('assets/aistudio/person_9a5c444e.webp')}
                alt="Customer Login"
                loading="lazy"
                decoding="async"
                draggable={false}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-4 h-4 object-contain shrink-0"
              />
              <span className="hidden lg:inline">Customer Login</span>
              <span className="lg:hidden">Login</span>
            </button>
          )}

          {/* Cart Trigger */}
          <button
            onClick={onOpenCart}
            aria-label="View Shopping Cart"
            className="relative px-2.5 sm:px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-all flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shadow-md shadow-red-600/25 active:scale-95"
          >
            <ShoppingBag className="w-4 h-4 text-white" />
            <span className="hidden sm:inline">Cart</span>
            {totalCartCount > 0 && (
              <span className="bg-white text-red-600 text-xs font-black rounded-full h-5 min-w-5 px-1.5 inline-flex items-center justify-center tabular-nums shadow-xs">
                {totalCartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Row 2: Dedicated non-overlapping All Parts + Search Bar */}
      <div className="md:hidden border-t border-slate-200/80 bg-slate-50/85 px-3 py-2">
        <div className="max-w-7xl mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleAllPartsClick}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-red-50 active:bg-red-600 text-red-700 active:text-white border border-red-200 text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            title="View All Spare Parts"
          >
            <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
            <span>All Parts</span>
          </button>

          <form onSubmit={handleNavSearchSubmit} className="flex-1 min-w-0 flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
                placeholder="Search spare parts"
                aria-label="Search spare parts"
                className="w-full bg-white border border-slate-300 focus:border-red-600 rounded-xl pl-8 pr-7 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-100"
              />
              {draftSearch && (
                <button
                  type="button"
                  onClick={handleClearNavSearch}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shrink-0 inline-flex items-center gap-1 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
};
