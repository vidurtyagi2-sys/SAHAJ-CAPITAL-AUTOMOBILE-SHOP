import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from './ProductCard';
import { SparePart } from '../types';
import {
  MASTER_BIKE_BRANDS,
  BikeFitmentStatus,
  buildProductSearchIndex,
  compileSearchQuery,
  getIndexedProductFitmentStatus,
  getSelectedBikeFullName,
  matchesIndexedProductSearch,
} from '../utils/bikeCompatibility';
import {
  Search,
  CheckCircle2,
  X,
  AlertCircle,
  Bike,
  RotateCcw,
  Sparkles,
  ChevronLeft,
  ChevronRight,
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
    settings,
  } = useStore();

  const ITEMS_PER_PAGE = 24;

  const [inStockOnly, setInStockOnly] = useState(false);
  const [hideNonCompatible, setHideNonCompatible] = useState(true);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'rating'>('featured');
  const [pickerBrand, setPickerBrand] = useState<string>(selectedBike?.brand || '');
  const [isBikeBarHidden, setIsBikeBarHidden] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [draftSearch, setDraftSearch] = useState<string>(searchQuery);

  const bikeBarRef = useRef<HTMLDivElement | null>(null);
  const catalogGridTopRef = useRef<HTMLDivElement | null>(null);
  const categoryTrackRef = useRef<HTMLDivElement | null>(null);
  const lastScrollYRef = useRef<number>(0);
  const isBarFocusedRef = useRef<boolean>(false);

  const [canScrollCatLeft, setCanScrollCatLeft] = useState(false);
  const [canScrollCatRight, setCanScrollCatRight] = useState(false);

  const updateCategoryScrollButtons = useCallback(() => {
    const el = categoryTrackRef.current;
    if (!el) return;
    setCanScrollCatLeft(el.scrollLeft > 2);
    setCanScrollCatRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = categoryTrackRef.current;
    if (!el) return;
    updateCategoryScrollButtons();
    const settleTimer = setTimeout(updateCategoryScrollButtons, 150);

    const handleScroll = () => updateCategoryScrollButtons();
    el.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', updateCategoryScrollButtons, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateCategoryScrollButtons());
      resizeObserver.observe(el);
    }

    return () => {
      clearTimeout(settleTimer);
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateCategoryScrollButtons);
      resizeObserver?.disconnect();
    };
  }, [categories, updateCategoryScrollButtons]);

  // Keep the selected category button smoothly visible when chosen from dropdown or URL
  useEffect(() => {
    const container = categoryTrackRef.current;
    if (!container) return;
    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>('button[data-category-btn]')
    );
    const activeBtn = buttons.find((btn) => btn.dataset.categoryBtn === selectedCategory);
    if (!activeBtn) return;

    const btnLeft = activeBtn.offsetLeft;
    const btnRight = btnLeft + activeBtn.offsetWidth;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;

    if (btnLeft < viewLeft || btnRight > viewRight) {
      const targetLeft = Math.max(0, btnLeft - (container.clientWidth - activeBtn.offsetWidth) / 2);
      container.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, [selectedCategory]);

  const handleScrollCategories = (direction: 'left' | 'right') => {
    const el = categoryTrackRef.current;
    if (!el) return;
    const scrollStep = Math.max(180, Math.round(el.clientWidth * 0.72));
    el.scrollBy({
      left: direction === 'left' ? -scrollStep : scrollStep,
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    setDraftSearch(searchQuery);
  }, [searchQuery]);

  const handleCatalogSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(draftSearch.trim());
  };

  const handleClearCatalogSearch = () => {
    setDraftSearch('');
    setSearchQuery('');
  };

  // Auto-hide sticky bike bar on downward scroll (desktop only; bar is static on mobile)
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsBikeBarHidden(false);
      return;
    }
    lastScrollYRef.current = window.scrollY;
    let ticking = false;

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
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
      });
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

  // Precompute lightweight text-only index (name, SKU, brand, category, compatible bikes) — NEVER touches image URLs
  const indexedProducts = useMemo(
    () =>
      products.map((product) => ({
        product,
        index: buildProductSearchIndex(product),
      })),
    [products]
  );

  // Compile search query tokens & mechanic synonyms once per query change (not once per product)
  const compiledSearch = useMemo(() => compileSearchQuery(searchQuery), [searchQuery]);

  // Precompute admin Category Priority Order & Home Page / Page 1 First ranks
  const categoryRankMap = useMemo(() => {
    const rankMap = new Map<string, number>();
    const rawOrder =
      Array.isArray(settings.categoryPriorityOrder) && settings.categoryPriorityOrder.length > 0
        ? settings.categoryPriorityOrder
        : categories;
    const homeFirstSet = new Set(
      (Array.isArray(settings.homePriorityCategories) ? settings.homePriorityCategories : []).map((c) =>
        c.trim().toLowerCase()
      )
    );

    const normalizedOrder: string[] = [];
    const seen = new Set<string>();
    const addKey = (cat: string) => {
      const key = cat.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        normalizedOrder.push(key);
      }
    };
    rawOrder.forEach(addKey);
    categories.forEach(addKey);

    let homeRank = 0;
    let regularRank = 1000;
    normalizedOrder.forEach((key) => {
      if (homeFirstSet.has(key)) {
        rankMap.set(key, homeRank);
        homeRank += 1;
      } else {
        rankMap.set(key, regularRank);
        regularRank += 1;
      }
    });

    return rankMap;
  }, [settings.categoryPriorityOrder, settings.homePriorityCategories, categories]);

  // Filtered & Sorted Products (operates purely on memoized text fields and scalar pricing/stock/rating)
  const { filteredProducts, exactMatchCount, universalMatchCount } = useMemo(() => {
    const categoryTarget =
      selectedCategory !== 'All' ? selectedCategory.trim().toLowerCase() : '';
    const brandLower = !selectedBike && pickerBrand ? pickerBrand.toLowerCase() : '';

    const matched: Array<{ product: SparePart; fitment: BikeFitmentStatus; categoryRank: number }> = [];
    let exactCount = 0;
    let universalCount = 0;

    for (let i = 0; i < indexedProducts.length; i += 1) {
      const { product, index } = indexedProducts[i];

      // 1. In-stock scalar check (fastest short-circuit)
      if (inStockOnly && product.stock <= 0) {
        continue;
      }

      // 2. Category filter on pre-normalized category text
      if (categoryTarget && index.categoryLower !== categoryTarget) {
        continue;
      }

      // 3. Multi-token search on lightweight text index (name, SKU, brand, compatible bikes)
      if (!compiledSearch.isEmpty && !matchesIndexedProductSearch(index, compiledSearch)) {
        continue;
      }

      // 4. Bike compatibility filter on lightweight precomputed bike index
      let fitment: BikeFitmentStatus = 'none';
      if (selectedBike) {
        fitment = getIndexedProductFitmentStatus(index, selectedBike);
        if (hideNonCompatible) {
          if (fitment === 'none') continue;
          if (fitment === 'universal' && !includeUniversalParts) continue;
        }
        if (fitment === 'exact') exactCount += 1;
        else if (fitment === 'universal') universalCount += 1;
      } else if (brandLower && hideNonCompatible) {
        const hasBrand =
          index.brandLower.includes(brandLower) ||
          index.effectiveBikesLower.some((b) => b.includes(brandLower)) ||
          index.nameLower.includes(brandLower) ||
          index.normalizedNameDesc.includes(brandLower);
        if (!hasBrand && !(index.isUniversal && includeUniversalParts)) {
          continue;
        }
      }

      const categoryRank = categoryRankMap.has(index.categoryLower)
        ? categoryRankMap.get(index.categoryLower)!
        : 2000;
      matched.push({ product, fitment, categoryRank });
    }

    if (sortBy === 'price-asc') {
      matched.sort((a, b) => a.product.price - b.product.price);
    } else if (sortBy === 'price-desc') {
      matched.sort((a, b) => b.product.price - a.product.price);
    } else if (sortBy === 'rating') {
      matched.sort((a, b) => b.product.rating - a.product.rating);
    } else if (selectedBike) {
      const rank = (st: BikeFitmentStatus) => (st === 'exact' ? 0 : st === 'universal' ? 1 : 2);
      matched.sort((a, b) => {
        const fitDiff = rank(a.fitment) - rank(b.fitment);
        if (fitDiff !== 0) return fitDiff;
        return a.categoryRank - b.categoryRank;
      });
    } else {
      // Default Home Page & All Products order: Admin Category Priority Order (Home Page / Page 1 First)
      matched.sort((a, b) => a.categoryRank - b.categoryRank);
    }

    return {
      filteredProducts: matched.map((entry) => entry.product),
      exactMatchCount: exactCount,
      universalMatchCount: universalCount,
    };
  }, [
    indexedProducts,
    categoryRankMap,
    selectedCategory,
    compiledSearch,
    selectedBike,
    pickerBrand,
    includeUniversalParts,
    hideNonCompatible,
    inStockOnly,
    sortBy,
  ]);

  // Reset to page 1 whenever search, category, bike, in-stock, or sort filters change
  useEffect(() => {
    setCurrentPage(1);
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

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const paginatedProducts = useMemo(
    () => filteredProducts.slice(pageStartIndex, pageStartIndex + ITEMS_PER_PAGE),
    [filteredProducts, pageStartIndex]
  );

  const pageStartDisplay = filteredProducts.length === 0 ? 0 : pageStartIndex + 1;
  const pageEndDisplay = Math.min(pageStartIndex + ITEMS_PER_PAGE, filteredProducts.length);

  const paginationItems = useMemo<(number | 'ellipsis')[]>(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    }
    const items: (number | 'ellipsis')[] = [1];
    const start = Math.max(2, safeCurrentPage - 1);
    const end = Math.min(totalPages - 1, safeCurrentPage + 1);
    if (start > 2) items.push('ellipsis');
    for (let p = start; p <= end; p += 1) {
      items.push(p);
    }
    if (end < totalPages - 1) items.push('ellipsis');
    items.push(totalPages);
    return items;
  }, [totalPages, safeCurrentPage]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === safeCurrentPage) return;
    setCurrentPage(clamped);
    catalogGridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      {/* Compact Auto-Hiding Sticky "Select Your Bike" Filter Bar (static on mobile to prevent navbar overlap) */}
      <div
        ref={bikeBarRef}
        onFocusCapture={() => {
          isBarFocusedRef.current = true;
          setIsBikeBarHidden(false);
        }}
        onBlurCapture={() => {
          isBarFocusedRef.current = false;
        }}
        className={`static md:sticky md:top-[92px] z-30 transition-all duration-300 ease-out ${
          isBikeBarHidden
            ? 'md:-translate-y-[130%] md:opacity-0 md:pointer-events-none'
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
                className="w-full min-w-0 lg:flex-1 bg-slate-800/90 border border-slate-700/90 hover:border-slate-500 focus:border-red-500 text-white text-[11px] sm:text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer transition-all"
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
                className={`w-full min-w-0 lg:flex-[1.35] border text-[11px] sm:text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/30 transition-all ${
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
                className="col-span-2 sm:col-span-1 w-full min-w-0 lg:flex-1 bg-slate-800/90 border border-slate-700/90 hover:border-slate-500 focus:border-red-500 text-white text-[11px] sm:text-xs font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/30 cursor-pointer transition-all"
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

        {/* Search Bar (Type part name, then click Search button) */}
        <form
          onSubmit={handleCatalogSearchSubmit}
          className="w-full md:w-[440px] flex items-center gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              placeholder="Search spare parts"
              aria-label="Search spare parts by name, SKU, or bike"
              className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100 shadow-xs transition-all"
            />
            {draftSearch && (
              <button
                type="button"
                onClick={handleClearCatalogSearch}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-red-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shrink-0 inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer active:scale-95"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
        </form>
      </div>

      {/* Interactive Category Horizontal Carousel */}
      <div
        role="region"
        aria-label="Spare parts categories"
        className="w-full max-w-full flex items-center gap-2 pb-2.5 border-b border-slate-200 overflow-x-hidden"
      >
        <button
          type="button"
          onClick={() => handleScrollCategories('left')}
          disabled={!canScrollCatLeft}
          aria-label="Scroll categories left"
          title="Previous categories"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full shrink-0 border flex items-center justify-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 bg-white border-slate-300 text-slate-700 hover:border-red-500 hover:text-red-600 hover:bg-red-50 shadow-xs cursor-pointer active:scale-95 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-300 disabled:opacity-55 disabled:shadow-none disabled:cursor-not-allowed disabled:hover:bg-slate-100 disabled:hover:border-slate-200 disabled:hover:text-slate-300"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="relative flex-1 min-w-0 overflow-hidden">
          <div
            ref={categoryTrackRef}
            className="flex items-center gap-2 overflow-x-auto scroll-smooth no-scrollbar touch-pan-x py-0.5"
          >
            {['All', ...categories].map((category) => (
              <button
                key={category}
                type="button"
                data-category-btn={category}
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-red-600 text-white shadow-md shadow-red-600/30'
                    : 'bg-white text-slate-700 hover:text-red-600 hover:border-red-300 border border-slate-200'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {canScrollCatLeft && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-slate-50 to-transparent"
            />
          )}
          {canScrollCatRight && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-slate-50 to-transparent"
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => handleScrollCategories('right')}
          disabled={!canScrollCatRight}
          aria-label="Scroll categories right"
          title="Next categories"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full shrink-0 border flex items-center justify-center transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 bg-white border-slate-300 text-slate-700 hover:border-red-500 hover:text-red-600 hover:bg-red-50 shadow-xs cursor-pointer active:scale-95 disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-300 disabled:opacity-55 disabled:shadow-none disabled:cursor-not-allowed disabled:hover:bg-slate-100 disabled:hover:border-slate-200 disabled:hover:text-slate-300"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Secondary Filters & Sort strip */}
      <div
        ref={catalogGridTopRef}
        className="scroll-mt-28 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500"
      >
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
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

          <span className="tabular-nums">
            Showing{' '}
            <strong className="text-slate-900">
              {pageStartDisplay}–{pageEndDisplay}
            </strong>{' '}
            of <strong className="text-slate-900">{filteredProducts.length}</strong> parts
          </span>

          <span className="text-slate-300 hidden sm:inline">|</span>

          <span className="font-semibold text-slate-600 tabular-nums">
            Display: 24 per page
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span>Sort by:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc' | 'rating')}
            className="bg-white border border-slate-300 text-slate-800 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-red-600 cursor-pointer"
          >
            <option value="featured">Featured First</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Top Customer Rated</option>
          </select>
        </div>
      </div>

      {/* Product Grid (Strictly 24 items per page with numbered pagination) */}
      {filteredProducts.length > 0 ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {paginatedProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onSelect={onSelectProduct}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Catalog pagination"
              className="flex flex-col items-center justify-center gap-3 pt-2"
            >
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={safeCurrentPage <= 1}
                  onClick={() => handlePageChange(safeCurrentPage - 1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:border-red-500 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>

                {paginationItems.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-2 py-2 text-xs font-bold text-slate-400 select-none"
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handlePageChange(item)}
                      aria-current={item === safeCurrentPage ? 'page' : undefined}
                      className={`min-w-[36px] px-3 py-2 rounded-xl text-xs font-extrabold tabular-nums border transition-colors cursor-pointer ${
                        item === safeCurrentPage
                          ? 'bg-red-600 text-white border-red-600 md:shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-red-500 hover:text-red-600'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => handlePageChange(safeCurrentPage + 1)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:border-red-500 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="text-[11px] text-slate-500 tabular-nums">
                Page {safeCurrentPage} of {totalPages} · Showing {pageStartDisplay}–{pageEndDisplay} of{' '}
                {filteredProducts.length} spare parts (Display: 24 per page)
              </span>
            </nav>
          )}
        </div>
      ) : (
        <div className="py-16 text-center bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm">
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
