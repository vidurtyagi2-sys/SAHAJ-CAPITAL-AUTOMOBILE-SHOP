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
}

export const Navbar: React.FC<NavbarProps> = ({
  activePage,
  onNavigatePage,
  onOpenCart,
  onOpenTrackOrder,
  onOpenCustomerPortal,
  onOpenCustomerAuth,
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
  } = useStore();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const navMenuRef = useRef<HTMLDivElement>(null);
  const totalCartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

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
    setMobileSearchOpen(false);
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
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs">
      {/* Top running announcement marquee bar */}
      <div className="bg-gradient-to-r from-red-700 via-red-600 to-red-700 text-white py-1.5 text-xs font-semibold shadow-xs overflow-hidden">
        <div className="animate-announcement-marquee items-center">
          {[0, 1].map((halfIdx) => (
            <div key={halfIdx} className="flex items-center shrink-0">
              {[0, 1].map((repIdx) => (
                <div
                  key={`${halfIdx}-${repIdx}`}
                  className="flex items-center gap-5 pr-8 whitespace-nowrap shrink-0"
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
                  <span className="opacity-50 pl-3">•</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Top Bar: 3-dot Menu + Brand Wordmark | Quick Search | Account & Cart */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-6">
        {/* Zone 1: 3-Dot Navigation Menu beside Brand Logo */}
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
                  onClick={() => handleOpenPage('home', 'catalog-section')}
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
            <BrandLogo size="md" className="shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-xs sm:text-base lg:text-lg font-black tracking-tight text-black truncate sm:whitespace-nowrap leading-tight">
                SAHAJ CAPITAL AUTOMOBILE
              </span>
              <span className="text-[9.5px] sm:text-[10px] text-slate-500 font-semibold tracking-wide truncate">
                Bike Spare Parts &amp; Accessories
              </span>
            </div>
          </button>
        </div>

        {/* Zone 2: Clean Desktop Quick Search Bar */}
        <div className="hidden md:flex items-center flex-1 justify-center min-w-0 max-w-md mx-auto">
          <form onSubmit={handleNavSearchSubmit} className="relative w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-2.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search "chain set", brake shoe, SKU, or bike...'
              aria-label="Search spare parts"
              className="w-full bg-slate-100 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-red-500 rounded-xl pl-10 pr-8 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-100 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-red-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </div>

        {/* Zone 3: Quick Search (Mobile), Customer Account & Cart */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            aria-label="Search spare parts"
            className="md:hidden p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-red-50 text-slate-700 hover:text-red-600 transition-colors"
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          {/* Customer Login / My Account Pill */}
          {currentUser ? (
            <button
              onClick={onOpenCustomerPortal}
              className="px-2 sm:px-3 py-1.5 bg-red-50 hover:bg-red-100/80 text-red-700 border border-red-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
              title="Customer Dashboard & Orders Tracking"
            >
              <img
                src={resolvePublicAssetUrl('assets/aistudio/person_9a5c444e.png')}
                alt="Customer Account"
                loading="lazy"
                decoding="async"
                draggable={false}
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
                src={resolvePublicAssetUrl('assets/aistudio/person_9a5c444e.png')}
                alt="Customer Login"
                loading="lazy"
                decoding="async"
                draggable={false}
                className="w-4 h-4 object-contain shrink-0"
              />
              <span className="hidden sm:inline">Customer Login</span>
              <span className="sm:hidden">Login</span>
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

      {/* Expandable Mobile Search Bar */}
      {mobileSearchOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-2.5">
          <form onSubmit={handleNavSearchSubmit} className="max-w-7xl mx-auto flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='Search "chain set", "brake shoe", OEM code or bike...'
                className="w-full bg-slate-50 border border-slate-300 focus:border-red-600 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-red-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shrink-0"
            >
              Find
            </button>
          </form>
        </div>
      )}
    </header>
  );
};
