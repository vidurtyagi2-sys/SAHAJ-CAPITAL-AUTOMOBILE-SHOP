import React, { useState, useRef, useEffect } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../../firebase';
import { SparePart } from '../../types';
import { exportPartsToExcel } from '../../utils/excelExport';
import { normalizeImageUrl, handleImageErrorFallback, DEFAULT_PART_IMAGE } from '../../utils/imageUrl';
import { LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE } from '../../utils/safeStorage';
import { getEffectiveCompatibleBikes } from '../../utils/bikeCompatibility';
import { AdminSaveButton, SaveVisualState } from './AdminSaveButton';
import {
  compressImageDataUrl,
  getDataUrlByteSize,
  PRODUCT_PHOTO_COMPRESS_OPTIONS,
} from '../../utils/photoCompress';
import {
  Search,
  FileSpreadsheet,
  Database,
  FolderPlus,
  Plus,
  Trash2,
  AlertTriangle,
  Link2,
  Edit3,
  FlaskConical,
  Minimize2,
  Loader2,
  CheckCircle2,
  ImageOff,
  X,
} from 'lucide-react';

interface RowDraft {
  price: number;
  mrp: number;
  stock: number;
}

interface AdminProductsTabProps {
  products: SparePart[];
  filteredProducts: SparePart[];
  categories: string[];
  adminSearch: string;
  setAdminSearch: (q: string) => void;
  adminCategory: string;
  setAdminCategory: (cat: string) => void;
  selectedProductIds: string[];
  setSelectedProductIds: React.Dispatch<React.SetStateAction<string[]>>;
  onSelectAllProducts: () => void;
  onToggleSelectProduct: (id: string) => void;
  onOpenBulkDeleteConfirm: () => void;
  onOpenStorageInfo: () => void;
  onOpenCategoryManager: () => void;
  onOpenAddPartModal: () => void;
  onOpenQuickPhotoModal: (part: SparePart) => void;
  onOpenEditModal: (part: SparePart) => void;
  onDeletePartRequest: (part: SparePart) => void;
  onUpdateStock: (id: string, delta: number) => void;
  onQuickSaveProduct: (id: string, updates: Partial<SparePart>, partName: string) => void;
  onCompressProductPhotos: (id: string, updates: Partial<SparePart>) => Promise<boolean>;
  onNotify?: (message: string, subText?: string) => void;
  activeTestProduct: SparePart | null;
  onToggleTestProduct: () => void;
}

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  products,
  filteredProducts,
  categories,
  adminSearch,
  setAdminSearch,
  adminCategory,
  setAdminCategory,
  selectedProductIds,
  setSelectedProductIds,
  onSelectAllProducts,
  onToggleSelectProduct,
  onOpenBulkDeleteConfirm,
  onOpenStorageInfo,
  onOpenCategoryManager,
  onOpenAddPartModal,
  onOpenQuickPhotoModal,
  onOpenEditModal,
  onDeletePartRequest,
  onQuickSaveProduct,
  onCompressProductPhotos,
  onNotify,
  activeTestProduct,
  onToggleTestProduct,
}) => {
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowDraft>>({});
  const [rowSaveStates, setRowSaveStates] = useState<Record<string, SaveVisualState>>({});
  const [bulkCompressing, setBulkCompressing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    current: number;
    total: number;
    compressedProducts: number;
    compressedPhotos: number;
    savedKb: number;
  } | null>(null);
  const [bulkSummary, setBulkSummary] = useState<string | null>(null);
  const [showClearHeavyConfirm, setShowClearHeavyConfirm] = useState(false);
  const [bulkClearingHeavy, setBulkClearingHeavy] = useState(false);
  const [clearHeavyProgress, setClearHeavyProgress] = useState<{
    current: number;
    total: number;
    cleanedCount: number;
    syncedCount: number;
  } | null>(null);
  const [clearHeavyAlert, setClearHeavyAlert] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const HEAVY_PHOTO_THRESHOLD_BYTES = 50 * 1024; // 50 KB

  const isHeavyOrBase64ImageUrl = (raw: unknown): boolean => {
    if (typeof raw !== 'string') return false;
    const trimmed = raw.trim();
    if (!trimmed) return false;
    if (trimmed === LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE) return false;
    if (trimmed.startsWith('data:image/')) return true;
    if (trimmed.includes('Gemini_Generated_Image')) return true;
    // Any external http(s) URL or unusually long URL counts as heavy compared to local fallback WebP
    if (/^https?:\/\//i.test(trimmed) || trimmed.length > 160) return true;
    return false;
  };

  const handleClearAllHeavyProductImages = async () => {
    if (bulkClearingHeavy || bulkCompressing) return;
    setShowClearHeavyConfirm(false);
    setBulkClearingHeavy(true);
    setClearHeavyAlert(null);

    // Fetch raw Firestore product docs directly so even >80 KB Base64 strings stripped in memory are detected & cleaned
    type RawProductImageRecord = {
      id: string;
      rawImageUrl: string;
      rawLegacyImage: string;
      rawImages: string[];
    };

    const recordsMap = new Map<string, RawProductImageRecord>();
    for (const p of products) {
      recordsMap.set(p.id, {
        id: p.id,
        rawImageUrl: typeof p.imageUrl === 'string' ? p.imageUrl : '',
        rawLegacyImage: '',
        rawImages: Array.isArray(p.images) ? p.images : [],
      });
    }

    try {
      const snap = await getDocs(query(collection(db, 'products'), limit(500)));
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        recordsMap.set(docSnap.id, {
          id: docSnap.id,
          rawImageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
          rawLegacyImage: typeof d.image === 'string' ? d.image : '',
          rawImages: Array.isArray(d.images) ? d.images.map((x) => String(x || '')) : [],
        });
      });
    } catch (err) {
      console.warn('[ClearHeavyImages] Falling back to in-memory product list:', err);
    }

    const allRecords = Array.from(recordsMap.values());
    if (allRecords.length === 0) {
      setBulkClearingHeavy(false);
      return;
    }

    let cleanedCount = 0;
    let syncedCount = 0;
    setClearHeavyProgress({
      current: 0,
      total: allRecords.length,
      cleanedCount: 0,
      syncedCount: 0,
    });

    for (let i = 0; i < allRecords.length; i++) {
      const rec = allRecords[i];
      setClearHeavyProgress({
        current: i + 1,
        total: allRecords.length,
        cleanedCount,
        syncedCount,
      });

      // Yield briefly to keep UI responsive while showing "Cleaning X of Y products..."
      await new Promise((r) => window.setTimeout(r, 15));

      const needsCleaning =
        isHeavyOrBase64ImageUrl(rec.rawImageUrl) ||
        isHeavyOrBase64ImageUrl(rec.rawLegacyImage) ||
        rec.rawImages.some((img) => isHeavyOrBase64ImageUrl(img));

      if (!needsCleaning) continue;

      try {
        const synced = await onCompressProductPhotos(rec.id, {
          imageUrl: LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE,
          images: [LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE],
        });
        cleanedCount += 1;
        if (synced) syncedCount += 1;
      } catch (err) {
        console.warn(`[ClearHeavyImages] Failed cleaning product ${rec.id}:`, err);
      }
    }

    const completionTitle =
      cleanedCount > 0
        ? `Cleared Heavy Images on ${cleanedCount} of ${allRecords.length} Products!`
        : 'All Products Are Already Lightweight!';
    const completionMessage =
      cleanedCount > 0
        ? `Replaced Base64/heavy image URLs with ${LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE} across ${cleanedCount} product(s) (${
            syncedCount > 0
              ? `${syncedCount} updated in Firestore`
              : 'saved locally — sign in as Admin to sync Firestore'
          }). All product names, prices, SKUs, categories, and stock remain 100% intact.`
        : `Scanned all ${allRecords.length} products in Firestore — no heavy Base64 or bloated image URLs were found. Zero products were modified or deleted.`;

    setClearHeavyProgress(null);
    setBulkClearingHeavy(false);
    setClearHeavyAlert({ title: completionTitle, message: completionMessage });
    onNotify?.(completionTitle, completionMessage);
  };

  const heavyProductsCount = products.filter((p) => {
    const primaryHeavy =
      typeof p.imageUrl === 'string' &&
      p.imageUrl.startsWith('data:image/') &&
      getDataUrlByteSize(p.imageUrl) > HEAVY_PHOTO_THRESHOLD_BYTES;
    const galleryHeavy =
      Array.isArray(p.images) &&
      p.images.some(
        (img) =>
          typeof img === 'string' &&
          img.startsWith('data:image/') &&
          getDataUrlByteSize(img) > HEAVY_PHOTO_THRESHOLD_BYTES
      );
    return primaryHeavy || galleryHeavy;
  }).length;

  const handleCompressAllExistingPhotos = async () => {
    if (bulkCompressing) return;
    const snapshotProducts = [...products];
    if (snapshotProducts.length === 0) return;

    setBulkCompressing(true);
    setBulkSummary(null);

    let compressedProducts = 0;
    let compressedPhotos = 0;
    let totalSavedBytes = 0;
    let syncedToFirestore = 0;

    setBulkProgress({
      current: 0,
      total: snapshotProducts.length,
      compressedProducts: 0,
      compressedPhotos: 0,
      savedKb: 0,
    });

    for (let i = 0; i < snapshotProducts.length; i++) {
      const product = snapshotProducts[i];
      setBulkProgress({
        current: i + 1,
        total: snapshotProducts.length,
        compressedProducts,
        compressedPhotos,
        savedKb: Math.round(totalSavedBytes / 1024),
      });

      // Yield briefly to browser paint loop so the live counter renders smoothly
      await new Promise((r) => window.setTimeout(r, 15));

      let productChanged = false;
      let nextImageUrl = product.imageUrl || '';
      const sourceImages =
        Array.isArray(product.images) && product.images.length > 0
          ? [...product.images]
          : nextImageUrl
            ? [nextImageUrl]
            : [];
      const nextImages = [...sourceImages];

      // Compress primary imageUrl if Base64 > 50 KB
      if (
        typeof nextImageUrl === 'string' &&
        nextImageUrl.startsWith('data:image/') &&
        getDataUrlByteSize(nextImageUrl) > HEAVY_PHOTO_THRESHOLD_BYTES
      ) {
        const beforeBytes = getDataUrlByteSize(nextImageUrl);
        try {
          const result = await compressImageDataUrl(nextImageUrl, PRODUCT_PHOTO_COMPRESS_OPTIONS);
          if (result.byteSize < beforeBytes) {
            // If images[0] matched the original imageUrl, reuse the compressed string so we don't re-encode twice
            if (nextImages[0] === nextImageUrl) {
              nextImages[0] = result.dataUrl;
            }
            nextImageUrl = result.dataUrl;
            totalSavedBytes += beforeBytes - result.byteSize;
            compressedPhotos += 1;
            productChanged = true;
          }
        } catch (err) {
          console.warn(`[BulkCompress] Skipped primary image for ${product.id}:`, err);
        }
      }

      // Compress every gallery image in `images` array if Base64 > 50 KB
      for (let imgIdx = 0; imgIdx < nextImages.length; imgIdx++) {
        const img = nextImages[imgIdx];
        if (
          typeof img === 'string' &&
          img.startsWith('data:image/') &&
          getDataUrlByteSize(img) > HEAVY_PHOTO_THRESHOLD_BYTES
        ) {
          const beforeBytes = getDataUrlByteSize(img);
          try {
            const result = await compressImageDataUrl(img, PRODUCT_PHOTO_COMPRESS_OPTIONS);
            if (result.byteSize < beforeBytes) {
              nextImages[imgIdx] = result.dataUrl;
              if (imgIdx === 0 && (!nextImageUrl || nextImageUrl === img)) {
                nextImageUrl = result.dataUrl;
              }
              totalSavedBytes += beforeBytes - result.byteSize;
              compressedPhotos += 1;
              productChanged = true;
            }
          } catch (err) {
            console.warn(`[BulkCompress] Skipped gallery image #${imgIdx} for ${product.id}:`, err);
          }
        }
      }

      if (productChanged) {
        try {
          const synced = await onCompressProductPhotos(product.id, {
            imageUrl: nextImageUrl || nextImages[0] || product.imageUrl,
            images: nextImages.length > 0 ? nextImages : [nextImageUrl || product.imageUrl],
          });
          compressedProducts += 1;
          if (synced) syncedToFirestore += 1;
        } catch (err) {
          console.warn(`[BulkCompress] Failed updating product ${product.id}:`, err);
        }
      }
    }

    const totalSavedKb = Math.round(totalSavedBytes / 1024);
    const summaryText =
      compressedPhotos > 0
        ? `Compressed ${compressedPhotos} heavy photo(s) across ${compressedProducts} product(s) and saved ${totalSavedKb.toLocaleString('en-IN')} KB (${
            syncedToFirestore > 0
              ? `${syncedToFirestore} updated in Firestore`
              : 'saved locally — sign in as Admin to push to Firestore'
          }).`
        : `Scanned all ${snapshotProducts.length} products — all Base64 product photos are already optimized under 50 KB!`;

    setBulkSummary(summaryText);
    setBulkCompressing(false);
    setBulkProgress(null);
    onNotify?.(
      compressedPhotos > 0
        ? `Optimized ${compressedPhotos} Product Photo(s)!`
        : 'All Product Photos Already Optimized',
      summaryText
    );
  };

  const getRowValues = (product: SparePart): RowDraft =>
    rowDrafts[product.id] ?? {
      price: product.price,
      mrp: product.mrp,
      stock: product.stock,
    };

  const patchRowDraft = (product: SparePart, patch: Partial<RowDraft>) => {
    setRowDrafts((prev) => {
      const current = prev[product.id] ?? {
        price: product.price,
        mrp: product.mrp,
        stock: product.stock,
      };
      return {
        ...prev,
        [product.id]: { ...current, ...patch },
      };
    });
  };

  const isRowDirty = (product: SparePart): boolean => {
    const draft = rowDrafts[product.id];
    if (!draft) return false;
    return (
      Number(draft.price) !== Number(product.price) ||
      Number(draft.mrp) !== Number(product.mrp) ||
      Number(draft.stock) !== Number(product.stock)
    );
  };

  const handleSaveRow = (product: SparePart) => {
    const draft = getRowValues(product);
    const cleanPrice = Math.max(0, Number(draft.price) || 0);
    const cleanMrp = Math.max(cleanPrice, Number(draft.mrp) || cleanPrice);
    const cleanStock = Math.max(0, Math.floor(Number(draft.stock) || 0));

    setRowSaveStates((prev) => ({ ...prev, [product.id]: 'saving' }));

    const t1 = window.setTimeout(() => {
      onQuickSaveProduct(
        product.id,
        { price: cleanPrice, mrp: cleanMrp, stock: cleanStock },
        product.name
      );
      setRowDrafts((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      setRowSaveStates((prev) => ({ ...prev, [product.id]: 'saved' }));

      const t2 = window.setTimeout(() => {
        setRowSaveStates((prev) => ({ ...prev, [product.id]: 'idle' }));
      }, 2400);
      timersRef.current.push(t2);
    }, 200);
    timersRef.current.push(t1);
  };

  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-[#141822] p-4 rounded-xl border border-slate-800">
        <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-2.5 min-w-0">
          <div className="relative flex-1 sm:max-w-xs min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Search spare parts or OEM code..."
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={adminCategory}
            onChange={(e) => setAdminCategory(e.target.value)}
            className="w-full sm:w-auto bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
          >
            <option value="All">All Categories ({products.length})</option>
            {categories.map((cat) => {
              const count = products.filter(
                (p) => p.category.trim().toLowerCase() === cat.trim().toLowerCase()
              ).length;
              return (
                <option key={cat} value={cat}>
                  {cat} ({count})
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => {
              const listToExport =
                adminCategory === 'All'
                  ? products
                  : products.filter(
                      (p) => p.category.trim().toLowerCase() === adminCategory.trim().toLowerCase()
                    );
              const titleSuffix =
                adminCategory === 'All'
                  ? 'All_Parts'
                  : adminCategory.replace(/[^a-zA-Z0-9]/g, '_');
              exportPartsToExcel(listToExport, {
                fileName: `Sahaj_Capital_Automobile_${titleSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
                sheetName: adminCategory === 'All' ? 'Spare Parts' : adminCategory,
              });
            }}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all active:scale-95 whitespace-nowrap"
            title="पार्ट्स की Excel Sheet (.xlsx) डाउनलोड करें"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
            <span>
              Excel Sheet ({adminCategory === 'All' ? products.length : filteredProducts.length})
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenStorageInfo}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-sky-500 text-sky-400 hover:text-sky-300 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            title="डेटा कहाँ सेव होता है? (Storage Info)"
          >
            <Database className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden md:inline">Storage Info</span>
            <span className="md:hidden">Storage</span>
          </button>

          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-amber-500 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            title="कैटेगरी जोड़ें या नाम बदलें (Manage Categories)"
          >
            <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
            <span>Categories ({categories.length})</span>
          </button>

          <button
            type="button"
            disabled={bulkCompressing || bulkClearingHeavy || products.length === 0}
            onClick={() => void handleCompressAllExistingPhotos()}
            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 whitespace-nowrap transition-all cursor-pointer"
            title="Compress all existing Firestore Base64 product photos (> 50 KB) into compact ≤600px WebP without losing any product details"
          >
            {bulkCompressing && bulkProgress ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  Compressing {bulkProgress.current}/{bulkProgress.total}...
                </span>
              </>
            ) : (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>
                  Compress All Existing Photos
                  {heavyProductsCount > 0 ? ` (${heavyProductsCount})` : ''}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={bulkClearingHeavy || bulkCompressing || products.length === 0}
            onClick={() => setShowClearHeavyConfirm(true)}
            className="px-3.5 py-2 bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-orange-600/20 whitespace-nowrap transition-all cursor-pointer"
            title="Replace Base64 or heavy image URLs on all Firestore products with lightweight /assets/aistudio/fallback_engine_piston.webp without deleting any products"
          >
            {bulkClearingHeavy && clearHeavyProgress ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>
                  Cleaning {clearHeavyProgress.current} of {clearHeavyProgress.total} products...
                </span>
              </>
            ) : (
              <>
                <ImageOff className="w-4 h-4" />
                <span>Clear All Heavy Product Images</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAddPartModal}
            className="flex-1 sm:flex-initial px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add New Spare Part</span>
          </button>
        </div>
      </div>

      {/* Live "Clear All Heavy Product Images" Progress / Completion Alert Banner */}
      {(clearHeavyProgress || clearHeavyAlert) && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-start justify-between gap-2 ${
            clearHeavyProgress
              ? 'bg-orange-950/40 border-orange-500/60 text-orange-200'
              : 'bg-emerald-950/50 border-emerald-500/60 text-emerald-200'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {clearHeavyProgress ? (
              <Loader2 className="w-4 h-4 text-orange-400 animate-spin shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="font-extrabold">
                {clearHeavyProgress
                  ? `Cleaning ${clearHeavyProgress.current} of ${clearHeavyProgress.total} products...`
                  : clearHeavyAlert?.title}
              </p>
              <p className="text-[11px] opacity-90 mt-0.5">
                {clearHeavyProgress
                  ? `${clearHeavyProgress.cleanedCount} cleaned so far (${clearHeavyProgress.syncedCount} synced to Firestore). Product names, prices, SKUs, and stock are untouched.`
                  : clearHeavyAlert?.message}
              </p>
            </div>
          </div>
          {!clearHeavyProgress && clearHeavyAlert && (
            <button
              type="button"
              onClick={() => setClearHeavyAlert(null)}
              className="text-[11px] font-bold text-emerald-300 hover:text-white underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Live Bulk Photo Compression Progress / Summary Banner */}
      {(bulkProgress || bulkSummary) && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            bulkProgress
              ? 'bg-amber-950/40 border-amber-500/50 text-amber-200'
              : 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {bulkProgress ? (
              <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span className="font-semibold">
              {bulkProgress
                ? `Compressing ${bulkProgress.current}/${bulkProgress.total}... (${bulkProgress.compressedPhotos} photo(s) optimized · ${bulkProgress.savedKb} KB saved so far)`
                : bulkSummary}
            </span>
          </div>
          {!bulkProgress && bulkSummary && (
            <button
              type="button"
              onClick={() => setBulkSummary(null)}
              className="text-[11px] font-bold text-emerald-300 hover:text-white underline shrink-0"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Dedicated ₹1 Test Product (Free Shipping) Toggle Banner */}
      <div
        className={`p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          activeTestProduct
            ? 'bg-violet-950/40 border-violet-500/60'
            : 'bg-[#141822] border-slate-800'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              activeTestProduct
                ? 'bg-violet-500/20 text-violet-300 border-violet-500/40'
                : 'bg-slate-900 text-violet-400 border-slate-700'
            }`}
          >
            <FlaskConical className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-white">
                ₹1 Live Payment Test Product (Free Shipping)
              </span>
              {activeTestProduct ? (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase">
                  ACTIVE · ₹1 · ₹0 SHIPPING
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold uppercase">
                  OFF
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {activeTestProduct
                ? `Live on storefront as "${activeTestProduct.name}" (${activeTestProduct.partNumber}). Automatically bypasses minimum order & sets delivery charge to ₹0 so you can test Razorpay, EmailJS, and SMS webhook for ₹1.`
                : 'Create a ₹1 test item with ₹0 free shipping to test real Razorpay checkout, Order Successful screen, EmailJS, and SMS webhook without affecting real catalog items.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTestProduct}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-sm ${
              activeTestProduct
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                : 'bg-violet-600 hover:bg-violet-500 text-white shadow-violet-600/25'
            }`}
          >
            {activeTestProduct ? (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete ₹1 Test Product</span>
              </>
            ) : (
              <>
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Create ₹1 Test Product (Free Shipping)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline Edit Hint */}
      <div className="px-3.5 py-2 bg-slate-900/80 border border-slate-800 rounded-xl text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          Quick Inline Edit: Change <strong className="text-slate-200">Price, MRP, or Stock</strong> right inside any row and click its <strong className="text-emerald-400">Save</strong> button to sync instantly without leaving this page.
        </span>
        <span className="text-slate-500 tabular-nums">Showing {filteredProducts.length} part(s)</span>
      </div>

      {/* Active Delete Bar for Selected Spare Parts */}
      {selectedProductIds.length > 0 && (
        <div className="bg-gradient-to-r from-rose-950/90 via-slate-900 to-rose-950/90 border-2 border-rose-500/80 p-3.5 sm:p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xs border border-rose-500/30">
              {selectedProductIds.length}
            </div>
            <div>
              <span className="text-white font-bold text-xs sm:text-sm block">
                {selectedProductIds.length} Spare Part(s) Selected (चुने हुए पार्ट)
              </span>
              <span className="text-[11px] text-rose-300">
                Active Delete Bar: इन चुने हुए पार्ट्स को एक साथ हटाने के लिए डिलीट बटन दबाएं
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedProductIds([])}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
            >
              Deselect All
            </button>
            <button
              type="button"
              onClick={onOpenBulkDeleteConfirm}
              className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-lg text-xs flex items-center gap-1.5 shadow-md shadow-rose-600/30 transition-all"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Selected ({selectedProductIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Products Table */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={
                      selectedProductIds.length === filteredProducts.length &&
                      filteredProducts.length > 0
                    }
                    onChange={onSelectAllProducts}
                    className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                    title="Select / Deselect All Parts"
                  />
                </th>
                <th className="py-3 px-4">Part / Photos</th>
                <th className="py-3 px-4">Category &amp; OEM</th>
                <th className="py-3 px-4">Selling Price / MRP (₹)</th>
                <th className="py-3 px-4">Warehouse Stock</th>
                <th className="py-3 px-4">Compatible Bikes</th>
                <th className="py-3 px-4 text-right">Save &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredProducts.map((product) => {
                const isSelected = selectedProductIds.includes(product.id);
                const draft = getRowValues(product);
                const dirty = isRowDirty(product);
                const saveState = rowSaveStates[product.id] ?? 'idle';

                return (
                  <tr
                    key={product.id}
                    className={`hover:bg-slate-900/40 transition-colors ${
                      dirty ? 'bg-amber-500/5' : isSelected ? 'bg-amber-500/5' : ''
                    }`}
                  >
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectProduct(product.id)}
                        className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenQuickPhotoModal(product)}
                          className="relative w-12 h-12 rounded-lg bg-white p-1 border border-slate-700 hover:border-red-500 shrink-0 overflow-hidden flex items-center justify-center group transition-colors"
                          title="Click to paste or change Image Address (URL)"
                        >
                          <img
                            src={normalizeImageUrl(product.imageUrl) || DEFAULT_PART_IMAGE}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            onError={handleImageErrorFallback}
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                          />
                          {product.images && product.images.length > 1 && (
                            <span className="absolute bottom-0 right-0 bg-red-600 text-[8px] text-white px-1 rounded-tl font-bold">
                              {product.images.length}P
                            </span>
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-white truncate max-w-[200px] sm:max-w-xs">
                              {product.name}
                            </p>
                            {product.isTestProduct && (
                              <span className="px-1.5 py-0.5 rounded bg-violet-600/30 border border-violet-400/50 text-violet-200 text-[9px] font-black uppercase whitespace-nowrap">
                                TEST ₹1 · FREE SHIP
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400">{product.brand}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-sky-400 font-medium">{product.category}</span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {product.partNumber}
                      </span>
                    </td>

                    {/* Inline Editable Price & MRP */}
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                      <div className="flex flex-col gap-1.5">
                        <label className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-400 w-9">Price ₹</span>
                          <input
                            type="number"
                            min={0}
                            value={draft.price}
                            onChange={(e) =>
                              patchRowDraft(product, { price: Math.max(0, Number(e.target.value) || 0) })
                            }
                            aria-label={`Selling price for ${product.name}`}
                            className="w-20 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded px-2 py-1 text-xs font-bold text-white font-mono focus:outline-none"
                          />
                        </label>
                        <label className="flex items-center gap-1.5">
                          <span className="text-[10px] text-slate-500 w-9">MRP ₹</span>
                          <input
                            type="number"
                            min={0}
                            value={draft.mrp}
                            onChange={(e) =>
                              patchRowDraft(product, { mrp: Math.max(0, Number(e.target.value) || 0) })
                            }
                            aria-label={`MRP for ${product.name}`}
                            className="w-20 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded px-2 py-0.5 text-[11px] text-slate-300 font-mono focus:outline-none"
                          />
                        </label>
                      </div>
                    </td>

                    {/* Inline Editable Stock */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            patchRowDraft(product, { stock: Math.max(0, draft.stock - 1) })
                          }
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center cursor-pointer"
                          title="Decrease stock"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={draft.stock}
                          onChange={(e) =>
                            patchRowDraft(product, {
                              stock: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                            })
                          }
                          aria-label={`Stock quantity for ${product.name}`}
                          className={`w-14 text-center font-mono font-bold px-1.5 py-1 rounded text-xs tabular-nums border focus:outline-none focus:border-amber-500 ${
                            draft.stock <= 5
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-slate-900 text-slate-100 border-slate-700'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => patchRowDraft(product, { stock: draft.stock + 1 })}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center cursor-pointer"
                          title="Increase stock"
                        >
                          +
                        </button>
                      </div>
                      {draft.stock <= 5 && (
                        <span className="text-[10px] text-amber-400 flex items-center gap-1 mt-1">
                          <AlertTriangle className="w-3 h-3" /> Low stock alert
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 max-w-xs">
                      {(() => {
                        const effectiveBikes = getEffectiveCompatibleBikes(product);
                        return (
                          <div className="flex flex-wrap gap-1">
                            {product.isUniversal && (
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1.5 py-0.5 rounded font-bold">
                                ✓ Universal
                              </span>
                            )}
                            {effectiveBikes.slice(0, 2).map((b) => (
                              <span
                                key={b}
                                className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded"
                              >
                                {b}
                              </span>
                            ))}
                            {effectiveBikes.length > 2 && (
                              <span className="text-[10px] text-slate-500">
                                +{effectiveBikes.length - 2} more
                              </span>
                            )}
                            {!product.isUniversal && effectiveBikes.length === 0 && (
                              <span className="text-[10px] text-slate-500 italic">Not tagged</span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <AdminSaveButton
                          state={saveState}
                          onClick={() => handleSaveRow(product)}
                          dirty={dirty}
                          compact
                          label="Save"
                          savedLabel="Saved!"
                        />
                        <button
                          type="button"
                          onClick={() => onOpenQuickPhotoModal(product)}
                          className="px-2.5 py-1.5 bg-red-600/15 hover:bg-red-600 text-red-300 hover:text-white rounded-lg border border-red-500/40 flex items-center gap-1 text-[11px] font-bold transition-colors"
                          title="Paste Image Address (फोटो का Image Address डालें)"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditModal(product)}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 flex items-center gap-1 text-[11px] font-semibold transition-colors"
                          title="Edit Full Part Details (पार्ट एडिट करें)"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePartRequest(product)}
                          className="px-2.5 py-1.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800/80 flex items-center gap-1 text-[11px] font-bold transition-colors shadow-sm"
                          title="Delete Part (पार्ट हटाएं)"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {/* In-App Confirmation Dialog for "Clear All Heavy Product Images" */}
      {showClearHeavyConfirm && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-heavy-images-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141822] border border-orange-500/40 p-5 text-white space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400 shrink-0">
                  <ImageOff className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="clear-heavy-images-title" className="text-sm font-extrabold text-white">
                    Clear All Heavy Product Images?
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Fixes mobile Chrome &quot;Aw, Snap!&quot; Out-of-Memory crashes immediately
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClearHeavyConfirm(false)}
                aria-label="Close confirmation dialog"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 text-xs text-slate-300 space-y-2 leading-relaxed">
              <p>
                This will scan all <strong className="text-white">{products.length}</strong> products in Firestore and replace Base64 or heavy image URLs with the lightweight local fallback image (<code className="text-amber-300 text-[11px]">{LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE}</code>).
              </p>
              <p className="text-emerald-300 font-semibold">
                Safe Guarantee: Zero products, categories, or orders will be deleted. All product names, prices, MRPs, SKUs, compatibility, and stock quantities remain 100% intact.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowClearHeavyConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleClearAllHeavyProductImages()}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <ImageOff className="w-3.5 h-3.5" />
                <span>Yes, Clear Heavy Images</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
