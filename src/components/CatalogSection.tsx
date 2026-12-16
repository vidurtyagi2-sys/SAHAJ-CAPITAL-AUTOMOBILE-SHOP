import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from './ProductCard';
import { SparePart } from '../types';
import {
  MASTER_BIKE_BRANDS,
  getProductFitmentStatus,
  getEffectiveCompatibleBikes,
  getSelectedBikeFullName,
  matchesProductSearch,
} from '../utils/bikeCompatibility';
import {
  Search,
  CheckCircle2,
  X,
  AlertCircle,
  Bike,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

interface CatalogSectionProps {
  onSelectProduct: (product: SparePart) => void;
}

export const CatalogSection: React.FC<CatalogSectionProps> = ({ onSelectProduct }) => {
  const {
    products,
    selectedBike,
    setSelectedBike,
    includeUniversalParts,
    setIncludeUniversalParts,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    categories,
  } = useStore();

  const INITIAL_VISIBLE_PRODUCTS = 12;
  const LOAD_MORE_STEP = 12;

  const [inStockOnly, setInStockOnly] = useState(false);
  const [hideNonCompatible, setHideNonCompatible] = useState(true);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');
  const [pickerBrand, setPickerBrand] = useState<string>(selectedBike?.brand || '');
  const [isBikeBarHidden, setIsBikeBarHidden] = useState(false);
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_PRODUCTS);

  const bikeBarRef = useRef<HTMLDivElement | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const isBarFocusedRef = useRef<boolean>(false);

  // Auto-hide sticky bike bar on downward scroll, reveal on upward scroll or above catalog
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      if (Math.abs(delta) < 6) return;

      const barEl = bikeBarRef.current;
      const barTop = barEl ? barEl.getBoundingClientRect().top : 999;

      if (currentY < 100 || barTop > 125) {
        setIsBikeBarHidden(false);
      } else if (delta > 0 && !isBarFocusedRef.current) {
        // Scrolling down while bar is stuck -> auto-hide
        setIsBikeBarHidden(true);
      } else if (delta < 0) {
        // Scrolling up -> smoothly show again
        setIsBikeBarHidden(false);
      }

      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Keep local brand dropdown synced when selectedBike changes from HeroSection or localStorage
  useEffect(() => {
    if (selectedBike?.brand) {
      setPickerBrand(selectedBike.brand);
    } else {
      setPickerBrand('');
    }
  }, [selectedBike]);

  const activeBrandGroup = useMemo(
    () => MASTER_BIKE_BRANDS.find((b) => b.brand === pickerBrand) || null,
    [pickerBrand]
  );

  const handleBrandSelect = (brand: string) => {
    setPickerBrand(brand);
    if (!brand) {
      setSelectedBike(null);
      return;
    }
    // If the currently selected bike belongs to another brand, clear model until chosen
    if (selectedBike && selectedBike.brand !== brand) {
      setSelectedBike(null);
    }
  };

  const handleModelSelect = (model: string) => {
    if (!pickerBrand || !model) {
      setSelectedBike(null);
      return;
    }
    setSelectedBike({ brand: pickerBrand, model });
  };

  const handleClearBike = () => {
    setPickerBrand('');
    setSelectedBike(null);
  };

  // Filtered & Sorted Products
  const filteredProducts = useMemo(() => {
    return products
      .filter((product) => {
        // Category filter (case-insensitive & trimmed so custom categories always match reliably)
        if (
          selectedCategory !== 'All' &&
          product.category.trim().toLowerCase() !== selectedCategory.trim().toLowerCase()
        ) {
          return false;
        }

        // Smart Multi-Token Search (Name + Description + OEM Code + Hindi/Mechanic Keywords + Compatible Bikes)
        if (searchQuery.trim() && !matchesProductSearch(product, searchQuery)) {
          return false;
        }

        // Bike Compatibility filter (checks Compatible Bikes + Part Name + Description)
        if (selectedBike) {
          const fitment = getProductFitmentStatus(product, selectedBike);
          if (hideNonCompatible) {
            if (fitment === 'none') return false;
            if (fitment === 'universal' && !includeUniversalParts) return false;
          }
        } else if (pickerBrand && hideNonCompatible) {
          // If only brand is selected (before picking a specific model), show that brand's parts + universal
          const brandLower = pickerBrand.toLowerCase();
          const effectiveBikes = getEffectiveCompatibleBikes(product);
          const hasBrand =
            effectiveBikes.some((b) => b.toLowerCase().includes(brandLower)) ||
            product.name.toLowerCase().includes(brandLower) ||
            (product.description || '').toLowerCase().includes(brandLower);
          const isUniv = Boolean(product.isUniversal);
          if (!hasBrand && !(isUniv && includeUniversalParts)) {
            return false;
          }
        }

        // In-stock only
        if (inStockOnly && product.stock <= 0) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.price - b.price;
        if (sortBy === 'price-desc') return b.price - a.price;
        if (sortBy === 'rating') return b.rating - a.rating;

        // In featured order with a selected bike, prioritize exact-fit -> universal -> non-compatible
        if (selectedBike) {
          const rank = (p: SparePart) => {
            const st = getProductFitmentStatus(p, selectedBike);
            if (st === 'exact') return 0;
            if (st === 'universal') return 1;
            return 2;
          };
          return rank(a) - rank(b);
        }
        return 0;
      });
  }, [
    products,
    selectedCategory,
    searchQuery,
    selectedBike,
    pickerBrand,
    includeUniversalParts,
    hideNonCompatible,
    inStockOnly,
    sortBy,
  ]);

  // Reset pagination to 12 items whenever filters, search, category, bike, or sort changes
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_PRODUCTS);
  }, [
    selectedCategory,
    searchQuery,
    selectedBike,
    pickerBrand,
    includeUniversalParts,
    hideNonCompatible,
    inStockOnly,
    sortBy,
  ]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount]
  );
  const remainingProductsCount = Math.max(0, filteredProducts.length - visibleProducts.length);

  const exactMatchCount = useMemo(() => {
    if (!selectedBike) return 0;
    return filteredProducts.filter((p) => getProductFitmentStatus(p, selectedBike) === 'exact').length;
  }, [filteredProducts, selectedBike]);

  const universalMatchCount = useMemo(() => {
    if (!selectedBike) return 0;
    return filteredProducts.filter((p) => getProductFitmentStatus(p, selectedBike) === 'universal').length;
  }, [filteredProducts, selectedBike]);

  return (
    <section id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      {/* Compact Auto-Hiding Sticky "Select Your Bike" Filter Bar */}
      <div
        ref={bikeBarRef}
        onFocusCapture={() => {
          isBarFocusedRef.current = true;
          setIsBikeBarHidden(false);
        }}
        onBlurCapture={() => {
          isBarFocusedRef.current = false;
        }}
        className={`sticky top-[92px] z-30 transition-all duration-300 ease-out ${
          isBikeBarHidden
            ? '-translate-y-[130%] opacity-0 pointer-events-none'
            : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="bg-slate-900 md:bg-gradient-to-r md:from-slate-900/95 md:via-[#131826]/95 md:to-slate-900/95 md:backdrop-blur-md rounded-xl sm:rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 border border-slate-800/90 md:shadow-lg md:shadow-slate-900/15 text-white">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3">
            {/* Compact Title Row */}
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-red-600/20 border border-red-500/35 flex items-center justify-center text-red-400 shrink-0">
                  <Bike className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <h3 className="text-xs sm:text-[13px] font-extrabold text-white tracking-tight leading-none">
                    Select Your Bike
                  </h3>
                  <span className="text-[10.5px] sm:text-[11px] font-semibold text-slate-400 leading-none">
                    (अपनी बाइक चुनें)
                  </span>
                </div>
              </div>

              {(selectedBike || pickerBrand) && (
                <button
                  type="button"
                  onClick={handleClearBike}
                  className="lg:hidden px-2 py-1 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {/* Compact Dropdowns Row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-1 items-center gap-1.5 sm:gap-2">
              {/* 1. Brand */}
              <select
                id="catalog-bike-brand"
                aria-label="Select Bike Brand"
                value={pickerBrand}
                onChange={(e) => handleBrandSelect(e.target.value)}
                className="w-full lg:flex-1 bg-slate-800/90 border border-slate-700/90 hover:border-slate-500 focus:border-red-500 text-white text-[11px] sm:text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer transition-all"
              >
                <option value="">All Brands</option>
                {MASTER_BIKE_BRANDS.map((group) => (
                  <option key={group.brand} value={group.brand}>
                    {group.brand}
                  </option>
                ))}
              </select>

              {/* 2. Bike Model */}
              <select
                id="catalog-bike-model"
                aria-label="Select Bike Model (BS4 / BS6)"
                value={selectedBike && selectedBike.brand === pickerBrand ? selectedBike.model : ''}
                onChange={(e) => handleModelSelect(e.target.value)}
                disabled={!activeBrandGroup}
                className={`w-full lg:flex-[1.35] border text-[11px] sm:text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/30 transition-all ${
                  activeBrandGroup
                    ? 'bg-slate-800/90 border-slate-700/90 hover:border-slate-500 focus:border-red-500 text-white cursor-pointer'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <option value="">
                  {activeBrandGroup ? `${activeBrandGroup.brand} Model...` : 'Select Model (BS4/BS6)'}
                </option>
                {activeBrandGroup?.models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>

              {/* 3. Category */}
              <select
                id="catalog-part-category"
                aria-label="Spare Part Category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="col-span-2 sm:col-span-1 w-full lg:flex-1 bg-slate-800/90 border border-slate-700/90 hover:border-slate-500 focus:border-red-500 text-white text-[11px] sm:text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer transition-all"
              >
                <option value="All">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {/* Desktop Clear Button (only visible when active) */}
              {(selectedBike || pickerBrand) && (
                <button
                  type="button"
                  onClick={handleClearBike}
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
                  title="Clear selected bike"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          {/* Slim Active Bike Fitment Strip */}
          {selectedBike && (
            <div className="mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>Fits Your Bike: {getSelectedBikeFullName(selectedBike)}</span>
                </span>
                <span className="text-[10.5px] text-slate-400">
                  {exactMatchCount} exact
                  {universalMatchCount > 0 && (!hideNonCompatible || includeUniversalParts)
                    ? ` + ${universalMatchCount} universal`
                    : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 px-2 py-1 rounded-lg transition-colors">
                  <input
                    type="checkbox"
                    checked={hideNonCompatible}
                    onChange={(e) => setHideNonCompatible(e.target.checked)}
                    className="w-3.5 h-3.5 rounded bg-slate-900 border-slate-600 text-red-500 focus:ring-red-500 cursor-pointer"
                  />
                  <span className="text-[11px] font-semibold text-slate-100">
                    Hide Non-Compatible
                  </span>
                </label>

                {hideNonCompatible && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 px-2 py-1 rounded-lg transition-colors">
                    <input
                      type="checkbox"
                      checked={includeUniversalParts}
                      onChange={(e) => setIncludeUniversalParts(e.target.checked)}
                      className="w-3.5 h-3.5 rounded bg-slate-900 border-slate-600 text-emerald-500 focus:ring-emerald-500 cursor-pointer"
                    />
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    <span className="text-[11px] font-semibold text-slate-200">
                      Universal
                    </span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section Header & Search Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-5 bg-red-600 rounded-full" />
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Motorcycle Spare Parts Catalog
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 pl-4.5">
            Browse authentic OEM replacement parts with factory warranty &amp; fast dispatch
          </p>
        </div>

        {/* Search Bar */}
        <div className="w-full md:w-96 relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder='Search "chain set", "brake shoe", OEM code or bike...'
            className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100 shadow-xs transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-2.5 text-slate-400 hover:text-red-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Category Segmented Bar */}
      <div className="w-full max-w-full flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 scrollbar-none">
        {['All', ...categories].map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelectedCategory(category)}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 ${
              selectedCategory === category
                ? 'bg-red-600 text-white md:shadow-md md:shadow-red-600/30'
                : 'bg-white text-slate-700 hover:text-red-600 hover:border-red-300 border border-slate-200'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Secondary Filters & Sort strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="rounded bg-white border-slate-300 text-red-600 focus:ring-red-500"
            />
            <span className={inStockOnly ? 'text-red-700 font-bold' : 'text-slate-600'}>
              In-Stock Only
            </span>
          </label>

          <span className="text-slate-300">|</span>

          <span>
            Showing{' '}
            <strong className="text-slate-900 tabular-nums">{visibleProducts.length}</strong> of{' '}
            <strong className="text-slate-900 tabular-nums">{filteredProducts.length}</strong> parts
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span>Sort by:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc' | 'rating')}
            className="bg-white border border-slate-300 text-slate-800 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-red-600 cursor-pointer shadow-xs"
          >
            <option value="featured">Featured First</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Top Customer Rated</option>
          </select>
        </div>
      </div>

      {/* Product Grid (12 items initially + Load More to protect mobile Chrome RAM) */}
      {filteredProducts.length > 0 ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>

          {remainingProductsCount > 0 && (
            <div className="flex flex-col items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_STEP)}
                className="px-7 py-3 bg-slate-900 hover:bg-red-600 text-white text-xs sm:text-sm font-extrabold rounded-xl md:shadow-md transition-colors cursor-pointer"
              >
                Load More ({remainingProductsCount} more part{remainingProductsCount === 1 ? '' : 's'})
              </button>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Showing {visibleProducts.length} of {filteredProducts.length} spare parts
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="py-16 text-center bg-white rounded-xl border border-slate-200 p-6 sm:p-8 md:shadow-sm">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 mb-1">No Spare Parts Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mb-4">
            {selectedBike
              ? `No matching parts found for ${getSelectedBikeFullName(selectedBike)} in this category. Try enabling "Include Universal Parts" or clearing your bike filter.`
              : "We couldn't find matching parts for this filter. Try clearing your search or category."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {selectedBike && !includeUniversalParts && (
              <button
                type="button"
                onClick={() => setIncludeUniversalParts(true)}
                className="px-4 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl hover:bg-emerald-700 transition-colors"
              >
                Show Universal Parts
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSearchQuery('');
                handleClearBike();
                setInStockOnly(false);
              }}
              className="px-5 py-2.5 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 transition-colors shadow-md shadow-red-600/20"
            >
              Reset All Filters
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
