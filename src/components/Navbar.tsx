import React, { useState } from 'react';
import { ShoppingBag, Phone, PackageCheck, Home, Search, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import { resolvePublicAssetUrl } from '../utils/imageUrl';

interface NavbarProps {
  onOpenCart: () => void;
  onOpenTrackOrder: () => void;
  onOpenCustomerPortal: () => void;
  onOpenCustomerAuth: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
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
  const totalCartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const handleNavSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminMode) setAdminMode(false);
    setMobileSearchOpen(false);
    setTimeout(() => {
      const el = document.getElementById('catalog-section');
      el?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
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

      {/* Top Bar Contract: 3 clean zones with integrated Quick Search */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 lg:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => {
            if (adminMode) setAdminMode(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2 text-left shrink-0 group focus:outline-none"
        >
          <BrandLogo size="md" />
          <div className="flex flex-col">
            <span className="text-sm sm:text-base lg:text-lg font-black tracking-tight text-black whitespace-nowrap leading-tight">
              SAHAJ CAPITAL AUTOMOBILE
            </span>
            <span className="text-[10px] text-slate-500 font-semibold tracking-wide">
              Bike Spare Parts &amp; Accessories
            </span>
          </div>
        </button>

        {/* Zone 2: Clean single-line nav links + Quick Search */}
        <div className="hidden md:flex items-center gap-4 lg:gap-5 flex-1 justify-center min-w-0">
          <nav className="flex items-center gap-3.5 lg:gap-5 text-sm font-semibold text-slate-700">
            <button
              onClick={() => {
                if (adminMode) setAdminMode(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-red-600 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <Home className="w-3.5 h-3.5 text-red-600" />
              <span>Home</span>
            </button>

            <button
              onClick={() => {
                if (adminMode) setAdminMode(false);
                const el = document.getElementById('catalog-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-red-600 transition-colors whitespace-nowrap shrink-0"
            >
              All Parts
            </button>

            <button
              onClick={() => {
                if (adminMode) setAdminMode(false);
                const el = document.getElementById('catalog-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-red-600 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              Bike Fitment
              {selectedBike && (
                <span className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-bold max-w-[110px] truncate">
                  {selectedBike.model}
                </span>
              )}
            </button>

            <button
              onClick={currentUser ? onOpenCustomerPortal : onOpenTrackOrder}
              className="hover:text-red-600 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <PackageCheck className="w-3.5 h-3.5 text-red-600" />
              <span>Track Order</span>
            </button>

            <button
              onClick={() => {
                if (adminMode) setAdminMode(false);
                const el = document.getElementById('footer-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hidden xl:inline-block hover:text-red-600 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </button>
          </nav>

          {/* Desktop Quick Search Bar */}
          <form onSubmit={handleNavSearchSubmit} className="hidden lg:block relative w-56 xl:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search "chain set", SKU, bike...'
              aria-label="Search spare parts"
              className="w-full bg-slate-100 hover:bg-slate-50 focus:bg-white border border-slate-200 focus:border-red-500 rounded-xl pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-100 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-2 text-slate-400 hover:text-red-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </div>

        {/* Zone 3: Quick Search (Mobile/Tablet), Customer Account & Cart */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            aria-label="Search spare parts"
            className="lg:hidden p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-red-50 text-slate-700 hover:text-red-600 transition-colors"
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          {/* Customer Login / My Account Pill */}
          {currentUser ? (
            <button
              onClick={onOpenCustomerPortal}
              className="px-3 py-1.5 bg-red-50 hover:bg-red-100/80 text-red-700 border border-red-200 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
              title="Customer Dashboard & Orders Tracking"
            >
              <img
                src={resolvePublicAssetUrl('assets/aistudio/person_9a5c444e.png')}
                alt="Customer Account"
                className="w-4 h-4 object-contain shrink-0"
              />
              <span className="max-w-[90px] sm:max-w-[100px] truncate">{currentUser.name}</span>
            </button>
          ) : (
            <button
              onClick={onOpenCustomerAuth}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 hover:text-red-600 border border-slate-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <img
                src={resolvePublicAssetUrl('assets/aistudio/person_9a5c444e.png')}
                alt="Customer Login"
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
            className="relative px-3.5 sm:px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-all flex items-center gap-2 whitespace-nowrap shadow-md shadow-red-600/25 active:scale-95"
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

      {/* Expandable Mobile/Tablet Search Bar */}
      {mobileSearchOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-2.5">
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
