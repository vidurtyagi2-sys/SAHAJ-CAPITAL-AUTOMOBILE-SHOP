import React, { useState, useRef, useEffect, useMemo } from 'react';
import { SparePart } from '../../types';
import { exportPartsToExcel } from '../../utils/excelExport';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../firebase';
import { apiUrl } from '../../utils/apiBase';
import { RECOVERED_PRODUCT_IMAGES } from '../../utils/storeHelpers';
import recoveredPartsManifestJson from '../../data/recoveredPartsManifest.json';
import { compressImageDataUrl } from '../../utils/photoCompress';
import {
  normalizeImageUrl,
  handleImageErrorFallback,
  DEFAULT_PART_IMAGE,
  auditProductImageHealth,
  ProductImageAuditResult,
  validateStrictWebpProductImageUrl,
  getStrictWebpProductImages,
} from '../../utils/imageUrl';
import { getEffectiveCompatibleBikes } from '../../utils/bikeCompatibility';
import { getExecutiveTableDlpProps } from '../../utils/rbac';
import { AdminSaveButton, SaveVisualState } from './AdminSaveButton';
import type { ChangeRequestTarget } from './AdminChangeRequestModal';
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
  Download,
  Upload,
  Loader2,
  CheckCircle2,
  X,
  ArrowUp,
  ArrowDown,
  Star,
  ListOrdered,
  RotateCcw,
  Save,
  Package,
  ImageOff,
  ScanSearch,
  ShieldCheck,
  Wand2,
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
  onConvertProductPhotosToWebp?: (
    id: string,
    updates: Partial<SparePart>
  ) => Promise<boolean>;
  isFirebaseAdmin?: boolean;
  onRestoreProductsBackup: (
    items: Partial<SparePart>[],
    onProgress?: (done: number, total: number) => void
  ) => Promise<{
    success: boolean;
    restoredCount: number;
    updatedCount: number;
    createdCount: number;
    skippedCount: number;
    failedCount: number;
    error?: string;
  }>;
  categoryPriorityOrder?: string[];
  homePriorityCategories?: string[];
  onSaveCategoryDisplayOrder?: (
    priorityOrder: string[],
    homePriorityCategories: string[]
  ) => Promise<boolean>;
  onNotify?: (message: string, subText?: string) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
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
  onConvertProductPhotosToWebp,
  isFirebaseAdmin = false,
  onRestoreProductsBackup,
  categoryPriorityOrder = [],
  homePriorityCategories = [],
  onSaveCategoryDisplayOrder,
  onNotify,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
}) => {
  const [activeSubView, setActiveSubView] = useState<'products' | 'category-priority' | 'image-audit'>('products');
  const effectiveSubView = isExecutive ? 'products' : activeSubView;
  const dlpProps = getExecutiveTableDlpProps(isExecutive);
  const [auditFilter, setAuditFilter] = useState<
    'flagged' | 'critical-base64' | 'non-webp' | 'missing-broken' | 'all'
  >('flagged');
  const [auditLastScannedAt, setAuditLastScannedAt] = useState<string | null>(null);
  const [bulkConvertingWebp, setBulkConvertingWebp] = useState(false);
  const [convertingSingleId, setConvertingSingleId] = useState<string | null>(null);
  const [bulkConvertProgress, setBulkConvertProgress] = useState<{
    done: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [bulkConvertSummary, setBulkConvertSummary] = useState<{
    converted: number;
    skipped: number;
    failed: { id: string; name: string; reason: string }[];
  } | null>(null);
  const [rowDrafts, setRowDrafts] = useState<Record<string, RowDraft>>({});
  const [rowSaveStates, setRowSaveStates] = useState<Record<string, SaveVisualState>>({});
  const timersRef = useRef<number[]>([]);
  const restoreFileInputRef = useRef<HTMLInputElement | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [restoreFeedback, setRestoreFeedback] = useState<{
    type: 'success' | 'error';
    title: string;
    detail: string;
  } | null>(null);

  // Category Priority & Home Page Display Order state
  const mergedInitialCategories = useMemo(() => {
    const result: string[] = [];
    const seen = new Set<string>();
    const addUnique = (raw: string) => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      result.push(cleaned);
    };
    categoryPriorityOrder.forEach(addUnique);
    categories.forEach(addUnique);
    products.forEach((p) => {
      if (p.category) addUnique(p.category);
    });
    return result;
  }, [categoryPriorityOrder, categories, products]);

  const [orderedCategories, setOrderedCategories] = useState<string[]>(mergedInitialCategories);
  const [homeFirstCategories, setHomeFirstCategories] = useState<string[]>(homePriorityCategories);
  const [savingPriority, setSavingPriority] = useState(false);
  const [priorityDirty, setPriorityDirty] = useState(false);
  const [prioritySaveStatus, setPrioritySaveStatus] = useState<'idle' | 'saved' | 'local-only'>('idle');

  useEffect(() => {
    if (!priorityDirty) {
      setOrderedCategories(mergedInitialCategories);
    }
  }, [mergedInitialCategories, priorityDirty]);

  useEffect(() => {
    if (!priorityDirty) {
      setHomeFirstCategories(homePriorityCategories);
    }
  }, [homePriorityCategories, priorityDirty]);

  const categoryProductCounts = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      const key = (p.category || '').trim().toLowerCase();
      if (!key) return;
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [products]);

  const homeFirstKeySet = useMemo(
    () => new Set(homeFirstCategories.map((c) => c.trim().toLowerCase())),
    [homeFirstCategories]
  );

  const effectivePreviewOrder = useMemo(() => {
    const pinned = orderedCategories.filter((c) => homeFirstKeySet.has(c.trim().toLowerCase()));
    const rest = orderedCategories.filter((c) => !homeFirstKeySet.has(c.trim().toLowerCase()));
    return [...pinned, ...rest];
  }, [orderedCategories, homeFirstKeySet]);

  const moveCategory = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedCategories.length) return;
    setOrderedCategories((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setPriorityDirty(true);
    setPrioritySaveStatus('idle');
  };

  const setCategoryPriorityNumber = (index: number, rawRank: number) => {
    if (!Number.isFinite(rawRank)) return;
    const clampedIndex = Math.max(0, Math.min(orderedCategories.length - 1, Math.floor(rawRank) - 1));
    if (clampedIndex === index) return;
    setOrderedCategories((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(clampedIndex, 0, moved);
      return next;
    });
    setPriorityDirty(true);
    setPrioritySaveStatus('idle');
  };

  const toggleHomeFirstCategory = (categoryName: string) => {
    const key = categoryName.trim().toLowerCase();
    setHomeFirstCategories((prev) => {
      const exists = prev.some((c) => c.trim().toLowerCase() === key);
      if (exists) {
        return prev.filter((c) => c.trim().toLowerCase() !== key);
      }
      return [...prev, categoryName];
    });
    setPriorityDirty(true);
    setPrioritySaveStatus('idle');
  };

  const handleSaveCategoryPriority = async () => {
    if (!onSaveCategoryDisplayOrder || savingPriority) return;
    setSavingPriority(true);
    setPrioritySaveStatus('idle');
    try {
      const orderedHomeFirst = orderedCategories.filter((c) =>
        homeFirstKeySet.has(c.trim().toLowerCase())
      );
      const synced = await onSaveCategoryDisplayOrder(orderedCategories, orderedHomeFirst);
      setPriorityDirty(false);
      setPrioritySaveStatus(synced ? 'saved' : 'local-only');
      onNotify?.(
        synced
          ? 'Category Display Order Saved to Firestore!'
          : 'Category Display Order Saved Locally',
        orderedHomeFirst.length > 0
          ? `${orderedHomeFirst.length} priority category(s) will appear first on Home Page & Page 1.`
          : 'Default catalog listing now follows your 1, 2, 3... category order.'
      );
      const t = window.setTimeout(() => setPrioritySaveStatus('idle'), 3500);
      timersRef.current.push(t);
    } finally {
      setSavingPriority(false);
    }
  };

  const handleResetCategoryPriority = () => {
    setOrderedCategories(categories);
    setHomeFirstCategories([]);
    setPriorityDirty(true);
    setPrioritySaveStatus('idle');
  };

  const [showHeavyBrokenOnly, setShowHeavyBrokenOnly] = useState(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});
  const [applyingCategoryWebp, setApplyingCategoryWebp] = useState(false);
  const prevProductImageSigRef = useRef<Map<string, string>>(new Map());

  // Automatically clear runtime broken flags whenever a product's imageUrl or images array changes
  useEffect(() => {
    const nextSigMap = new Map<string, string>();
    const changedIds: string[] = [];

    for (let i = 0; i < products.length; i += 1) {
      const p = products[i];
      const sig = `${p.imageUrl || ''}|${Array.isArray(p.images) ? p.images.join(',') : ''}`;
      nextSigMap.set(p.id, sig);
      const prevSig = prevProductImageSigRef.current.get(p.id);
      if (prevSig !== undefined && prevSig !== sig) {
        changedIds.push(p.id);
      }
    }

    prevProductImageSigRef.current = nextSigMap;
    if (changedIds.length > 0) {
      setBrokenImageIds((prev) => {
        let modified = false;
        const copy = { ...prev };
        for (const id of changedIds) {
          if (copy[id]) {
            delete copy[id];
            modified = true;
          }
        }
        return modified ? copy : prev;
      });
    }
  }, [products]);

  const markProductImageBroken = (productId: string) => {
    setBrokenImageIds((prev) => (prev[productId] ? prev : { ...prev, [productId]: true }));
  };

  const clearProductImageBroken = (productId: string) => {
    setBrokenImageIds((prev) => {
      if (!prev[productId]) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const getProductImageAudit = (product: SparePart): ProductImageAuditResult =>
    auditProductImageHealth(product, Boolean(brokenImageIds[product.id]));

  const allProductsAudit = useMemo(() => {
    const priorityRank: Record<ProductImageAuditResult['status'], number> = {
      'critical-base64': 0,
      broken: 1,
      missing: 2,
      'non-webp': 3,
      'ok-webp': 4,
    };

    return products
      .map((product) => ({
        product,
        audit: auditProductImageHealth(product, Boolean(brokenImageIds[product.id])),
      }))
      .sort((a, b) => priorityRank[a.audit.status] - priorityRank[b.audit.status]);
  }, [products, brokenImageIds]);

  const auditSummary = useMemo(() => {
    let criticalBase64 = 0;
    let nonWebp = 0;
    let missingBroken = 0;
    let healthyWebp = 0;

    for (let i = 0; i < allProductsAudit.length; i += 1) {
      const st = allProductsAudit[i].audit.status;
      if (st === 'critical-base64') criticalBase64 += 1;
      else if (st === 'non-webp') nonWebp += 1;
      else if (st === 'missing' || st === 'broken') missingBroken += 1;
      else healthyWebp += 1;
    }

    return {
      total: allProductsAudit.length,
      criticalBase64,
      nonWebp,
      missingBroken,
      healthyWebp,
      flagged: criticalBase64 + nonWebp + missingBroken,
    };
  }, [allProductsAudit]);

  const filteredAuditRows = useMemo(() => {
    return allProductsAudit.filter(({ audit }) => {
      if (auditFilter === 'all') return true;
      if (auditFilter === 'flagged') return audit.flagged;
      if (auditFilter === 'critical-base64') return audit.status === 'critical-base64';
      if (auditFilter === 'non-webp') return audit.status === 'non-webp';
      return audit.status === 'missing' || audit.status === 'broken';
    });
  }, [allProductsAudit, auditFilter]);

  const handleRunImageScanner = () => {
    setActiveSubView('image-audit');
    setAuditFilter('flagged');
    setAuditLastScannedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    onNotify?.(
      `Scanned ${auditSummary.total} Firestore Product(s)`,
      auditSummary.flagged > 0
        ? `Found ${auditSummary.flagged} heavy/non-WebP/broken image(s): ${auditSummary.criticalBase64} Base64, ${auditSummary.nonWebp} Non-WebP, ${auditSummary.missingBroken} Missing/Broken.`
        : 'All products are already using lightweight .webp images!'
    );
  };

  const convertibleAuditCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < allProductsAudit.length; i += 1) {
      const { product, audit } = allProductsAudit[i];
      if (
        audit.status === 'critical-base64' ||
        audit.status === 'non-webp' ||
        audit.status === 'broken' ||
        (audit.status === 'missing' && Boolean(RECOVERED_PRODUCT_IMAGES[product.id]))
      ) {
        count += 1;
      }
    }
    return count;
  }, [allProductsAudit]);

  const prebakedManifestLookup = useMemo(() => {
    const rawMap = recoveredPartsManifestJson as Record<string, string>;
    const normalizedMap = new Map<string, string>();
    for (const [k, v] of Object.entries(rawMap)) {
      if (!v) continue;
      normalizedMap.set(k.trim(), v);
      normalizedMap.set(k.trim().toLowerCase(), v);
      const norm = normalizeImageUrl(k);
      if (norm) {
        normalizedMap.set(norm, v);
        normalizedMap.set(norm.toLowerCase(), v);
      }
    }
    return normalizedMap;
  }, []);

  const findPrebakedManifestUrl = (rawUrl: string): string | null => {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return null;
    const direct =
      prebakedManifestLookup.get(trimmed) ||
      prebakedManifestLookup.get(trimmed.toLowerCase());
    if (direct) return direct;
    const norm = normalizeImageUrl(trimmed);
    if (norm) {
      const byNorm =
        prebakedManifestLookup.get(norm) || prebakedManifestLookup.get(norm.toLowerCase());
      if (byNorm) return byNorm;
    }
    return null;
  };

  const getCategoryDefaultWebpUrl = (category: string, name?: string): string => {
    const text = `${category || ''} ${name || ''}`.toLowerCase();
    if (/(brake|disc|rotor|pad|shoe|caliper)/i.test(text)) {
      return '/assets/aistudio/fallback_disc_brake_rotor.webp';
    }
    if (/(chain|sprocket|transmission|clutch|gear|belt|drive)/i.test(text)) {
      return '/assets/aistudio/fallback_drive_chain.webp';
    }
    if (/(oil|lubricant|coolant|filter|grease)/i.test(text)) {
      return '/assets/aistudio/engine-oil-lubricants_e5255147.webp';
    }
    if (/(electric|light|lamp|headlight|horn|battery|bulb|led|switch|cdi|wiring|indicator|spark)/i.test(text)) {
      return '/assets/aistudio/electrical-lighting-parts_8598b064.webp';
    }
    if (/(engine|piston|cylinder|valve|gasket|crank|bore|carburetor)/i.test(text)) {
      return '/assets/aistudio/genuine-engine-parts_8f6841a7.webp';
    }
    if (/(cable|lever|throttle|mirror|handle)/i.test(text)) {
      return '/assets/aistudio/banner_control_cables.webp';
    }
    return '/assets/aistudio/hero_motorcycle_workshop.webp';
  };

  const tryBrowserCanvasUploadWebp = async (
    sourceUrl: string,
    partName: string,
    idToken: string
  ): Promise<string | null> => {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = window.setTimeout(() => reject(new Error('Image load timeout')), 6500);
        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const maxDim = 800;
            const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
            const w = Math.max(1, Math.round((img.naturalWidth || 400) * scale));
            const h = Math.max(1, Math.round((img.naturalHeight || 400) * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas unavailable'));
              return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/webp', 0.75));
          } catch (canvasErr) {
            reject(canvasErr);
          }
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('Image load failed'));
        };
        img.src = sourceUrl;
      });

      const compressed = await compressImageDataUrl(dataUrl, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.74,
        maxDataUrlLength: 195000,
      });

      const resp = await fetch(apiUrl('/api/admin/upload-webp'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          fileName: partName,
          imageDataUrl: compressed.dataUrl,
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as { url?: string };
      return resp.ok && payload.url ? payload.url : null;
    } catch {
      return null;
    }
  };

  const convertSingleImageEntryToWebp = async (
    rawEntry: string,
    partName: string,
    idToken: string
  ): Promise<{ url?: string; error?: string }> => {
    const trimmed = (rawEntry || '').trim();
    if (!trimmed) return { error: 'Empty URL' };

    const strictCheck = validateStrictWebpProductImageUrl(trimmed);
    if (strictCheck.valid && strictCheck.normalizedUrl) {
      return { url: strictCheck.normalizedUrl };
    }

    const prebakedUrl = findPrebakedManifestUrl(trimmed);
    if (prebakedUrl) {
      return { url: prebakedUrl };
    }

    if (/^data:image\//i.test(trimmed)) {
      try {
        const resp = await fetch(apiUrl('/api/admin/convert-image-to-webp'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            base64DataUrl: trimmed,
            fileName: partName,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as { url?: string; error?: string };
        if (resp.ok && data.url) {
          return { url: data.url };
        }
      } catch {
        // Fallback to browser canvas compression -> /api/admin/upload-webp
      }

      try {
        const compressed = await compressImageDataUrl(trimmed, {
          maxWidth: 800,
          maxHeight: 800,
          quality: 0.72,
          maxDataUrlLength: 195000,
        });
        const resp = await fetch(apiUrl('/api/admin/upload-webp'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            fileName: partName,
            imageDataUrl: compressed.dataUrl,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as { url?: string; error?: string };
        if (resp.ok && data.url) {
          return { url: data.url };
        }
        return { error: data.error || `Base64 upload failed (HTTP ${resp.status})` };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Base64 conversion failed' };
      }
    }

    const normalized = normalizeImageUrl(trimmed);
    if (!normalized || !/^https?:\/\//i.test(normalized)) {
      return { error: 'Unsupported or empty image URL' };
    }

    try {
      const resp = await fetch(apiUrl('/api/admin/convert-image-to-webp'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          sourceUrl: normalized,
          fileName: partName,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { url?: string; error?: string };
      if (resp.ok && data.url) {
        return { url: data.url };
      }

      // Secondary browser-canvas fallback if upstream host blocks server User-Agent
      if (resp.status !== 401) {
        const browserUrl = await tryBrowserCanvasUploadWebp(normalized, partName, idToken);
        if (browserUrl) {
          return { url: browserUrl };
        }
      }

      return { error: data.error || `HTTP ${resp.status}` };
    } catch (err) {
      const browserUrl = await tryBrowserCanvasUploadWebp(normalized, partName, idToken);
      if (browserUrl) {
        return { url: browserUrl };
      }
      return { error: err instanceof Error ? err.message : 'Network error' };
    }
  };

  const convertSingleProductToWebp = async (
    product: SparePart,
    audit: ProductImageAuditResult,
    idToken: string
  ): Promise<{ ok: boolean; skipped?: boolean; reason?: string }> => {
    let rawSources: string[] = [];

    if (audit.status === 'critical-base64') {
      try {
        const snap = await getDoc(doc(db, 'products', product.id));
        if (snap.exists()) {
          const d = snap.data() as Record<string, unknown>;
          const rawPrimary =
            typeof d.imageUrl === 'string' && d.imageUrl.trim()
              ? d.imageUrl
              : typeof d.image === 'string'
                ? d.image
                : '';
          const rawGallery = Array.isArray(d.images)
            ? d.images.filter((v): v is string => typeof v === 'string')
            : [];
          rawSources = [rawPrimary, ...rawGallery];
        }
      } catch {
        // Fallback to whatever exists on product if read fails
      }
    }

    const recovered = RECOVERED_PRODUCT_IMAGES[product.id];
    const hasUsableRecovered = Boolean(
      recovered && recovered.imageUrl && !recovered.imageUrl.includes('fallback_engine_piston.webp')
    );

    if (rawSources.length === 0 && audit.status === 'missing') {
      if (hasUsableRecovered && recovered) {
        rawSources = [recovered.imageUrl, ...(recovered.images || [])];
      } else {
        return { ok: false, skipped: true, reason: 'No source image URL available' };
      }
    }

    if (rawSources.length === 0) {
      rawSources = [
        product.imageUrl || '',
        ...(Array.isArray(product.images) ? product.images : []),
      ];
    }

    const uniqueRawSources = Array.from(
      new Set(
        rawSources
          .map((s) => (typeof s === 'string' ? s.trim() : ''))
          .filter((s) => s && !s.includes('fallback_engine_piston.webp'))
      )
    );

    if (uniqueRawSources.length === 0) {
      return { ok: false, skipped: true, reason: 'No valid source image to convert' };
    }

    const convertedUrls: string[] = [];
    let lastError = 'Could not convert image URL';

    for (const src of uniqueRawSources) {
      const res = await convertSingleImageEntryToWebp(
        src,
        product.name || product.partNumber || 'part',
        idToken
      );
      if (res.url) {
        convertedUrls.push(res.url);
      } else if (res.error) {
        lastError = res.error;
      }
    }

    // If live source failed (e.g. expired external link), try recovered static backup for this product ID
    if (convertedUrls.length === 0 && hasUsableRecovered && recovered) {
      const fallbackCandidates = [recovered.imageUrl, ...(recovered.images || [])].filter(
        (u) => u && !u.includes('fallback_engine_piston.webp')
      );
      for (const recSrc of fallbackCandidates) {
        const res = await convertSingleImageEntryToWebp(
          recSrc,
          product.name || product.partNumber || 'part',
          idToken
        );
        if (res.url) {
          convertedUrls.push(res.url);
        }
      }
    }

    const strictWebpUrls = getStrictWebpProductImages(convertedUrls[0], convertedUrls);
    if (strictWebpUrls.length === 0) {
      return { ok: false, reason: lastError };
    }

    if (!onConvertProductPhotosToWebp) {
      return { ok: false, reason: 'Firestore sync handler unavailable' };
    }

    const synced = await onConvertProductPhotosToWebp(product.id, {
      imageUrl: strictWebpUrls[0],
      images: strictWebpUrls,
    });

    if (!synced) {
      return { ok: false, reason: 'Failed writing updated .webp URL to Firestore' };
    }

    clearProductImageBroken(product.id);
    return { ok: true };
  };

  const handleApplyCategoryWebpToProduct = async (product: SparePart) => {
    if (bulkConvertingWebp || convertingSingleId || applyingCategoryWebp) return;
    if (!isFirebaseAdmin || !auth.currentUser) {
      onNotify?.(
        'Admin Google Sign-In Required',
        'Please sign in with your Admin Google Account at the top before updating Firestore product photos.'
      );
      return;
    }
    if (!onConvertProductPhotosToWebp) return;

    setConvertingSingleId(product.id);
    try {
      const categoryWebp = getCategoryDefaultWebpUrl(product.category, product.name);
      const ok = await onConvertProductPhotosToWebp(product.id, {
        imageUrl: categoryWebp,
        images: [categoryWebp],
      });
      if (ok) {
        clearProductImageBroken(product.id);
        onNotify?.(
          `Updated "${product.name}" to WebP!`,
          `Assigned verified category photo (${categoryWebp}) & synced to Firestore.`
        );
      } else {
        onNotify?.(
          `Could not update "${product.name}"`,
          'Firestore rejected the update. Please check Admin login & try again.'
        );
      }
    } finally {
      setConvertingSingleId(null);
    }
  };

  const handleApplyCategoryWebpToMissingBroken = async () => {
    if (bulkConvertingWebp || convertingSingleId || applyingCategoryWebp) return;
    if (!isFirebaseAdmin || !auth.currentUser) {
      onNotify?.(
        'Admin Google Sign-In Required',
        'Please sign in with your Admin Google Account at the top before updating Firestore product photos.'
      );
      return;
    }
    if (!onConvertProductPhotosToWebp) return;

    const targets = allProductsAudit.filter(
      ({ audit }) => audit.status === 'missing' || audit.status === 'broken'
    );
    if (targets.length === 0) return;

    setApplyingCategoryWebp(true);
    setBulkConvertSummary(null);
    setBulkConvertProgress({ done: 0, total: targets.length, currentName: targets[0].product.name });

    let updated = 0;
    const failed: { id: string; name: string; reason: string }[] = [];

    try {
      for (let i = 0; i < targets.length; i += 1) {
        const { product } = targets[i];
        setBulkConvertProgress({
          done: i,
          total: targets.length,
          currentName: product.name,
        });
        const categoryWebp = getCategoryDefaultWebpUrl(product.category, product.name);
        try {
          const ok = await onConvertProductPhotosToWebp(product.id, {
            imageUrl: categoryWebp,
            images: [categoryWebp],
          });
          if (ok) {
            clearProductImageBroken(product.id);
            updated += 1;
          } else {
            failed.push({ id: product.id, name: product.name, reason: 'Firestore write rejected' });
          }
        } catch (err) {
          failed.push({
            id: product.id,
            name: product.name,
            reason: err instanceof Error ? err.message : 'Update error',
          });
        }
      }

      setBulkConvertSummary({ converted: updated, skipped: 0, failed });
      setAuditLastScannedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      onNotify?.(
        `Applied Category .webp to ${updated} Part(s)!`,
        failed.length === 0
          ? 'All Missing/Broken image statuses are now cleared to OK - WebP in Firestore.'
          : `${updated} updated, ${failed.length} could not be written to Firestore.`
      );
    } finally {
      setApplyingCategoryWebp(false);
      setBulkConvertProgress(null);
    }
  };

  const handleConvertOneProduct = async (product: SparePart, audit: ProductImageAuditResult) => {
    if (bulkConvertingWebp || convertingSingleId || applyingCategoryWebp) return;
    if (!isFirebaseAdmin || !auth.currentUser) {
      onNotify?.(
        'Admin Google Sign-In Required',
        'Please sign in with your Admin Google Account at the top before converting Firestore product photos.'
      );
      return;
    }

    setConvertingSingleId(product.id);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await convertSingleProductToWebp(product, audit, idToken);
      if (res.ok) {
        onNotify?.(
          `Converted "${product.name}" to WebP!`,
          'Saved lightweight <=150 KB .webp photo directly to Firestore.'
        );
      } else {
        onNotify?.(
          `Could not auto-convert "${product.name}"`,
          res.reason || 'Source image returned 404 or failed — use "Category .webp" or "Edit / Replace Photo".'
        );
      }
    } catch (err) {
      onNotify?.(
        `Could not auto-convert "${product.name}"`,
        err instanceof Error ? err.message : 'Unexpected conversion error.'
      );
    } finally {
      setConvertingSingleId(null);
    }
  };

  const handleConvertAllNonWebpToWebp = async () => {
    if (bulkConvertingWebp || convertingSingleId || applyingCategoryWebp) return;
    if (!isFirebaseAdmin || !auth.currentUser) {
      onNotify?.(
        'Admin Google Sign-In Required',
        'Please sign in with your Admin Google Account at the top before converting Firestore product photos.'
      );
      return;
    }

    const targets = allProductsAudit.filter(
      ({ product, audit }) =>
        audit.status === 'critical-base64' ||
        audit.status === 'non-webp' ||
        audit.status === 'broken' ||
        (audit.status === 'missing' && Boolean(RECOVERED_PRODUCT_IMAGES[product.id]))
    );

    if (targets.length === 0) {
      onNotify?.(
        'All Convertible Products Already WebP!',
        'No Non-WebP or Base64 product photos remain to auto-convert.'
      );
      return;
    }

    setActiveSubView('image-audit');
    setBulkConvertingWebp(true);
    setBulkConvertSummary(null);
    setBulkConvertProgress({ done: 0, total: targets.length, currentName: targets[0].product.name });

    let converted = 0;
    let skipped = 0;
    const failed: { id: string; name: string; reason: string }[] = [];

    try {
      const idToken = await auth.currentUser.getIdToken();
      for (let i = 0; i < targets.length; i += 1) {
        const { product, audit } = targets[i];
        setBulkConvertProgress({
          done: i,
          total: targets.length,
          currentName: product.name,
        });
        try {
          const result = await convertSingleProductToWebp(product, audit, idToken);
          if (result.ok) {
            converted += 1;
          } else if (result.skipped) {
            skipped += 1;
          } else {
            failed.push({
              id: product.id,
              name: product.name,
              reason: result.reason || 'Source URL unreachable',
            });
          }
        } catch (itemErr) {
          failed.push({
            id: product.id,
            name: product.name,
            reason: itemErr instanceof Error ? itemErr.message : 'Unexpected conversion error',
          });
        }
      }

      setBulkConvertSummary({ converted, skipped, failed });
      setAuditLastScannedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      onNotify?.(
        `WebP Conversion Complete: ${converted} Updated!`,
        failed.length > 0
          ? `${converted} product(s) converted to WebP in Firestore. ${failed.length} expired/404 link(s) can be fixed with "Category .webp" or "Edit / Replace Photo".`
          : `All ${converted} convertible product(s) are now saved as lightweight .webp in Firestore!`
      );
    } finally {
      setBulkConvertingWebp(false);
      setBulkConvertProgress(null);
    }
  };

  const flaggedHeavyBrokenCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < filteredProducts.length; i += 1) {
      if (getProductImageAudit(filteredProducts[i]).flagged) {
        count += 1;
      }
    }
    return count;
  }, [filteredProducts, brokenImageIds]);

  const displayedProducts = useMemo(() => {
    if (!showHeavyBrokenOnly) return filteredProducts;
    return filteredProducts.filter((p) => getProductImageAudit(p).flagged);
  }, [filteredProducts, showHeavyBrokenOnly, brokenImageIds]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const handleDownloadProductsBackup = () => {
    try {
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `sahaj-products-backup-${dateStamp}.json`;
      const cleanExport = products.map(({ hasHeavyBase64Image: _h, heavyBase64SizeKb: _kb, ...rest }) => rest);
      const jsonContent = JSON.stringify(cleanExport, null, 2);
      const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      onNotify?.(
        `Backup downloaded: ${fileName}`,
        `Exported all ${products.length} product(s) safely as formatted JSON.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate backup file.';
      setRestoreFeedback({
        type: 'error',
        title: 'Backup Download Failed',
        detail: msg,
      });
    }
  };

  const handleRestoreFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || restoringBackup) return;

    setRestoreFeedback(null);

    let parsed: unknown;
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch {
      const detail = `"${file.name}" is not a valid JSON file. Please select an exported sahaj-products-backup JSON file.`;
      setRestoreFeedback({
        type: 'error',
        title: 'Invalid Backup File',
        detail,
      });
      onNotify?.('Invalid JSON backup file', detail);
      return;
    }

    const rawItems: unknown = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { products?: unknown }).products)
        ? (parsed as { products: unknown[] }).products
        : null;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      const detail = 'No products array found inside the selected JSON file.';
      setRestoreFeedback({
        type: 'error',
        title: 'Empty or Unsupported Backup',
        detail,
      });
      onNotify?.('No products found in JSON', detail);
      return;
    }

    setRestoringBackup(true);
    setRestoreProgress({ done: 0, total: rawItems.length });

    try {
      const result = await onRestoreProductsBackup(
        rawItems as Partial<SparePart>[],
        (done, total) => setRestoreProgress({ done, total })
      );

      if (!result.success && result.restoredCount === 0) {
        const detail = result.error || 'Could not restore products to Firestore.';
        setRestoreFeedback({
          type: 'error',
          title: 'Restore Failed',
          detail,
        });
        onNotify?.('Product restore failed', detail);
      } else {
        const summaryParts = [
          `${result.updatedCount} updated`,
          `${result.createdCount} created`,
        ];
        if (result.skippedCount > 0) summaryParts.push(`${result.skippedCount} skipped`);
        if (result.failedCount > 0) summaryParts.push(`${result.failedCount} failed`);
        const detail = `Saved ${result.restoredCount} product(s) to Firestore (${summaryParts.join(', ')}) without deleting any existing products.`;
        setRestoreFeedback({
          type: 'success',
          title: `Restored from ${file.name}`,
          detail,
        });
        onNotify?.(`Restored ${result.restoredCount} product(s) to Firestore`, detail);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Unexpected error while restoring backup.';
      setRestoreFeedback({
        type: 'error',
        title: 'Restore Error',
        detail,
      });
      onNotify?.('Restore error', detail);
    } finally {
      setRestoringBackup(false);
      setRestoreProgress(null);
    }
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
              placeholder="Search spare parts or OEM code"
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
          {!isExecutive && (
            <>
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
                onClick={handleDownloadProductsBackup}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-cyan-500 text-cyan-300 hover:text-cyan-200 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                title="Download full products catalog as formatted JSON backup"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>Download Products Backup (JSON)</span>
              </button>

              <input
                ref={restoreFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFileSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => restoreFileInputRef.current?.click()}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed border border-slate-700 hover:border-emerald-500 text-emerald-300 hover:text-emerald-200 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                title="Restore and merge products from a JSON backup file into Firestore"
              >
                {restoringBackup ? (
                  <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>
                  {restoringBackup && restoreProgress
                    ? `Restoring ${restoreProgress.done}/${restoreProgress.total}...`
                    : 'Restore Products (JSON)'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRunImageScanner}
                className={`px-3 py-2 border font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  effectiveSubView === 'image-audit'
                    ? 'bg-rose-600 border-rose-500 text-white shadow-md shadow-rose-600/20'
                    : 'bg-slate-900 hover:bg-slate-800 border-rose-500/45 hover:border-rose-400 text-rose-300 hover:text-rose-200'
                }`}
                title="Scan all Firestore products for heavy Base64, non-WebP URLs, or missing/broken photos"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>Scan Heavy / Non-WebP Images</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                    effectiveSubView === 'image-audit'
                      ? 'bg-white/20 text-white'
                      : auditSummary.flagged > 0
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {auditSummary.flagged}
                </span>
              </button>
            </>
          )}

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

      {/* Backup Restore Progress / Result Banner */}
      {(restoringBackup || restoreFeedback) && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
            restoringBackup
              ? 'bg-sky-950/40 border-sky-500/50 text-sky-200'
              : restoreFeedback?.type === 'success'
                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                : 'bg-rose-950/40 border-rose-500/50 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {restoringBackup ? (
              <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
            ) : restoreFeedback?.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold">
                {restoringBackup
                  ? `Restoring products to Firestore (${restoreProgress?.done ?? 0} of ${restoreProgress?.total ?? 0})...`
                  : restoreFeedback?.title}
              </p>
              <p className="text-[11px] opacity-90">
                {restoringBackup
                  ? 'Safely merging each product into Firestore while keeping existing unrelated fields intact.'
                  : restoreFeedback?.detail}
              </p>
            </div>
          </div>
          {!restoringBackup && restoreFeedback && (
            <button
              type="button"
              onClick={() => setRestoreFeedback(null)}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors shrink-0"
              aria-label="Dismiss restore message"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Products Sub-Navigation: Super Admin only */}
      {!isExecutive && (
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#141822] p-2 rounded-xl border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSubView('products')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
              effectiveSubView === 'products'
                ? 'bg-red-600 text-white shadow-sm'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/80'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Spare Parts List ({filteredProducts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubView('category-priority')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
              effectiveSubView === 'category-priority'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-900 text-amber-300 hover:bg-slate-800 hover:text-amber-200 border border-amber-500/30'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5" />
            <span>Category Display Order / Home Page Priority</span>
            {homeFirstCategories.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                  effectiveSubView === 'category-priority'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {homeFirstCategories.length} Page 1
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleRunImageScanner}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
              effectiveSubView === 'image-audit'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-slate-900 text-rose-300 hover:bg-slate-800 hover:text-rose-200 border border-rose-500/35'
            }`}
            title="Audit all Firestore products for heavy Base64 strings, non-WebP URLs (.jpg/.png/.avif/imgto.link), and missing/broken images"
          >
            <ScanSearch className="w-3.5 h-3.5" />
            <span>Image Health Scanner</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${
                effectiveSubView === 'image-audit'
                  ? 'bg-white/20 text-white'
                  : auditSummary.flagged > 0
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {auditSummary.flagged} Flagged
            </span>
          </button>
        </div>

        {priorityDirty && (
          <span className="text-[11px] font-semibold text-amber-400 px-2">
            Unsaved category priority changes
          </span>
        )}
      </div>
      )}

      {effectiveSubView === 'image-audit' ? (
        <div className="bg-[#141822] rounded-xl border border-slate-800 overflow-hidden shadow-lg">
          {/* Scanner Report Header */}
          <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2 flex-wrap">
                <ScanSearch className="w-4 h-4 text-rose-400" />
                <span>Heavy / Non-WebP Image Audit Report ({auditSummary.total} Firestore Products)</span>
                {auditLastScannedAt && (
                  <span className="text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded">
                    Scanned {auditLastScannedAt}
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Flags products containing heavy Base64 data, slow non-WebP extensions (<code>.png</code>, <code>.jpg</code>, <code>.jpeg</code>, <code>.avif</code>), slow third-party hosts (<code>imgto.link</code>, <code>encrypted-tbn</code>), or missing/broken photos. Use <strong className="text-white">Edit / Replace Photo</strong> to fix items safely without altering healthy products.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {convertibleAuditCount > 0 && (
                <button
                  type="button"
                  disabled={bulkConvertingWebp || applyingCategoryWebp || Boolean(convertingSingleId)}
                  onClick={() => void handleConvertAllNonWebpToWebp()}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-colors cursor-pointer"
                >
                  {bulkConvertingWebp ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {bulkConvertingWebp && bulkConvertProgress
                      ? `Converting ${bulkConvertProgress.done}/${bulkConvertProgress.total}...`
                      : `Convert All Non-WebP / Base64 to WebP (${convertibleAuditCount})`}
                  </span>
                </button>
              )}
              {auditSummary.missingBroken > 0 && (
                <button
                  type="button"
                  disabled={bulkConvertingWebp || applyingCategoryWebp || Boolean(convertingSingleId)}
                  onClick={() => void handleApplyCategoryWebpToMissingBroken()}
                  className="px-3 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  title="Assign clean local category .webp image to all Missing / Broken / unreachable URL products"
                >
                  {applyingCategoryWebp ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {applyingCategoryWebp && bulkConvertProgress
                      ? `Applying ${bulkConvertProgress.done}/${bulkConvertProgress.total}...`
                      : `Apply Category .webp to Missing/Broken (${auditSummary.missingBroken})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={bulkConvertingWebp || applyingCategoryWebp}
                onClick={handleRunImageScanner}
                className="px-3 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>Re-Scan All</span>
              </button>
              <button
                type="button"
                disabled={bulkConvertingWebp || applyingCategoryWebp}
                onClick={() => setActiveSubView('products')}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition-colors"
              >
                Back to Spare Parts List
              </button>
            </div>
          </div>

          {!isFirebaseAdmin && (
            <div className="px-4 sm:px-5 py-3 bg-rose-950/50 border-b border-rose-500/50 flex items-center gap-2.5 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>
                <strong className="text-white">Admin Google Login Required:</strong> Please click <strong className="text-amber-300">Sign In with Google</strong> in the Firebase Cloud bar above so converted <code>.webp</code> photos can save directly to Firestore and clear Image Status.
              </span>
            </div>
          )}

          {/* Bulk Conversion Progress / Completion Banner */}
          {((bulkConvertingWebp || applyingCategoryWebp) && bulkConvertProgress) && (
            <div className="px-4 sm:px-5 py-3 bg-emerald-950/40 border-b border-emerald-500/40 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-200">
                <span className="flex items-center gap-2 truncate">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {applyingCategoryWebp ? 'Applying category .webp & syncing to Firestore' : 'Converting & syncing to Firestore'} ({bulkConvertProgress.done + 1} of{' '}
                    {bulkConvertProgress.total}): {bulkConvertProgress.currentName}
                  </span>
                </span>
                <span className="font-mono tabular-nums shrink-0">
                  {Math.round(((bulkConvertProgress.done + 1) / Math.max(1, bulkConvertProgress.total)) * 100)}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(((bulkConvertProgress.done + 1) / Math.max(1, bulkConvertProgress.total)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {bulkConvertSummary && !bulkConvertingWebp && (
            <div
              className={`px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${
                bulkConvertSummary.failed.length > 0
                  ? 'bg-amber-950/35 border-amber-500/40 text-amber-100'
                  : 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              }`}
            >
              <div className="space-y-0.5">
                <p className="font-bold">
                  Converted {bulkConvertSummary.converted} product(s) to lightweight WebP in Firestore
                  {bulkConvertSummary.skipped > 0 ? ` · ${bulkConvertSummary.skipped} skipped` : ''}
                  {bulkConvertSummary.failed.length > 0
                    ? ` · ${bulkConvertSummary.failed.length} expired/unreachable URL(s) need Edit / Replace Photo`
                    : '.'}
                </p>
                {bulkConvertSummary.failed.length > 0 && (
                  <p className="text-[11px] text-amber-200/85">
                    Unreachable items: {bulkConvertSummary.failed.slice(0, 4).map((f) => f.name).join(', ')}
                    {bulkConvertSummary.failed.length > 4
                      ? ` +${bulkConvertSummary.failed.length - 4} more`
                      : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setBulkConvertSummary(null)}
                className="p-1 rounded hover:bg-white/10"
                aria-label="Dismiss conversion summary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Clickable Summary Filter Pills */}
          <div className="p-3.5 sm:px-5 bg-slate-900/70 border-b border-slate-800 grid grid-cols-2 sm:grid-cols-5 gap-2">
            <button
              type="button"
              onClick={() => setAuditFilter('flagged')}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                auditFilter === 'flagged'
                  ? 'bg-rose-600/20 border-rose-500 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-rose-300 block">All Flagged</span>
              <span className="text-lg font-black tabular-nums">{auditSummary.flagged}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('critical-base64')}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                auditFilter === 'critical-base64'
                  ? 'bg-red-600/25 border-red-500 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-red-300 block">CRITICAL - Base64</span>
              <span className="text-lg font-black tabular-nums">{auditSummary.criticalBase64}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('non-webp')}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                auditFilter === 'non-webp'
                  ? 'bg-amber-600/20 border-amber-500 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-amber-300 block">NON-WEBP</span>
              <span className="text-lg font-black tabular-nums">{auditSummary.nonWebp}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('missing-broken')}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                auditFilter === 'missing-broken'
                  ? 'bg-orange-600/20 border-orange-500 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-orange-300 block">MISSING / BROKEN</span>
              <span className="text-lg font-black tabular-nums">{auditSummary.missingBroken}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuditFilter('all')}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                auditFilter === 'all'
                  ? 'bg-emerald-600/20 border-emerald-500 text-white'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-emerald-300 block">OK - WebP / All</span>
              <span className="text-lg font-black tabular-nums">
                {auditSummary.healthyWebp} <span className="text-xs font-semibold text-slate-400">/ {auditSummary.total}</span>
              </span>
            </button>
          </div>

          {/* Audit Table */}
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Image Status</th>
                  <th className="py-3 px-4">Diagnostic Detail &amp; Current Source</th>
                  <th className="py-3 px-4 text-right">Quick Fix</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredAuditRows.map(({ product, audit }) => {
                  const thumbUrl = normalizeImageUrl(product.imageUrl) || DEFAULT_PART_IMAGE;
                  const badgeClass =
                    audit.status === 'critical-base64'
                      ? 'bg-red-600/25 border-red-500/70 text-red-200'
                      : audit.status === 'non-webp'
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                        : audit.status === 'ok-webp'
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                          : 'bg-rose-500/20 border-rose-500/60 text-rose-200';

                  return (
                    <tr key={product.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-lg bg-white p-1 border border-slate-700 shrink-0 overflow-hidden flex items-center justify-center">
                            <img
                              src={thumbUrl}
                              alt={product.name}
                              width={44}
                              height={44}
                              loading="lazy"
                              decoding="async"
                              onLoad={() => {
                                if (thumbUrl !== DEFAULT_PART_IMAGE) {
                                  clearProductImageBroken(product.id);
                                }
                              }}
                              onError={(e) => {
                                if (thumbUrl !== DEFAULT_PART_IMAGE) {
                                  markProductImageBroken(product.id);
                                }
                                handleImageErrorFallback(e);
                              }}
                              className="w-full h-full object-contain"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate max-w-[220px] sm:max-w-xs">
                              {product.name}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              {product.partNumber} · <span className="text-sky-400">{product.category}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase border ${badgeClass}`}
                        >
                          {audit.status === 'ok-webp' ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          <span>{audit.badge}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 max-w-md">
                        <p className="text-xs font-semibold text-slate-200">{audit.detail}</p>
                        {product.imageUrl && (
                          <p className="text-[10px] font-mono text-slate-500 truncate mt-0.5 max-w-[320px]">
                            {product.imageUrl.startsWith('data:')
                              ? `[Base64 data URL stripped in runtime (~${audit.sizeKb ?? 45} KB)]`
                              : product.imageUrl}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {(audit.status === 'critical-base64' ||
                            audit.status === 'non-webp' ||
                            audit.status === 'broken') && (
                            <button
                              type="button"
                              disabled={bulkConvertingWebp || applyingCategoryWebp || Boolean(convertingSingleId)}
                              onClick={() => void handleConvertOneProduct(product, audit)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shadow-sm transition-colors cursor-pointer"
                              title="Download/convert existing photo to <=150 KB WebP and save to Firestore"
                            >
                              {convertingSingleId === product.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Wand2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {convertingSingleId === product.id ? 'Converting...' : 'Auto-WebP'}
                              </span>
                            </button>
                          )}
                          {(audit.status === 'missing' || audit.status === 'broken') && (
                            <button
                              type="button"
                              disabled={bulkConvertingWebp || applyingCategoryWebp || Boolean(convertingSingleId)}
                              onClick={() => void handleApplyCategoryWebpToProduct(product)}
                              className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shadow-sm transition-colors cursor-pointer"
                              title="Use verified local category .webp image and clear Image Status"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Category .webp</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenQuickPhotoModal(product)}
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Edit / Replace Photo</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredAuditRows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-10 px-4 text-center text-xs text-emerald-300">
                      <div className="inline-flex items-center gap-2 font-bold">
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {auditFilter === 'flagged'
                            ? 'All scanned products pass strict .webp image checks! Zero heavy Base64 or non-WebP URLs found.'
                            : 'No products match this audit filter.'}
                        </span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : effectiveSubView === 'category-priority' ? (
        <div className="bg-[#141822] rounded-xl border border-slate-800 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-amber-400" />
                <span>Category Display Order / Home Page Priority</span>
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Set priority numbers (<strong className="text-slate-200">1, 2, 3...</strong>) or use Up/Down arrows to control which categories appear first on the storefront <strong className="text-slate-200">Home Page &amp; Page 1</strong>. Toggle <strong className="text-amber-300">Show on Home Page / Page 1 First</strong> to pin top-selling categories at the very top of All Products.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetCategoryPriority}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Order</span>
              </button>

              <button
                type="button"
                disabled={savingPriority || !onSaveCategoryDisplayOrder}
                onClick={handleSaveCategoryPriority}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-colors"
              >
                {savingPriority ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : prioritySaveStatus === 'saved' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>
                  {savingPriority
                    ? 'Saving Order...'
                    : prioritySaveStatus === 'saved'
                      ? 'Saved to Firestore!'
                      : prioritySaveStatus === 'local-only'
                        ? 'Saved Locally!'
                        : 'Save Priority Order'}
                </span>
              </button>
            </div>
          </div>

          {/* Live Customer Page 1 Order Preview */}
          <div className="px-4 sm:px-5 py-3 bg-slate-900/70 border-b border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              Live Storefront Page 1 Sequence Preview
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {effectivePreviewOrder.map((cat, idx) => {
                const isPinned = homeFirstKeySet.has(cat.trim().toLowerCase());
                return (
                  <span
                    key={cat}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      isPinned
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    <span className="opacity-70">{idx + 1}.</span>
                    <span>{cat}</span>
                    {isPinned && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Reorderable Category Rows */}
          <div className="divide-y divide-slate-800/80">
            {orderedCategories.map((cat, idx) => {
              const partCount = categoryProductCounts.get(cat.trim().toLowerCase()) || 0;
              const isHomeFirst = homeFirstKeySet.has(cat.trim().toLowerCase());
              return (
                <div
                  key={cat}
                  className={`p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    isHomeFirst ? 'bg-amber-950/15' : 'hover:bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Priority Number Input */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <label
                        htmlFor={`cat-priority-${idx}`}
                        className="text-[10px] font-bold uppercase text-slate-500"
                      >
                        #
                      </label>
                      <input
                        id={`cat-priority-${idx}`}
                        type="number"
                        min={1}
                        max={orderedCategories.length}
                        value={idx + 1}
                        onChange={(e) => setCategoryPriorityNumber(idx, Number(e.target.value))}
                        className="w-14 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg px-2 py-1.5 text-center text-xs font-extrabold text-white tabular-nums focus:outline-none"
                        title="Enter priority number (1 = highest priority)"
                      />
                    </div>

                    {/* Up / Down Reorder Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCategory(idx, -1)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed border border-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Move category up"
                        aria-label={`Move ${cat} up`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedCategories.length - 1}
                        onClick={() => moveCategory(idx, 1)}
                        className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed border border-slate-700 text-slate-300 hover:text-white transition-colors"
                        title="Move category down"
                        aria-label={`Move ${cat} down`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Category Info */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {cat}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 tabular-nums">
                          {partCount} {partCount === 1 ? 'part' : 'parts'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {isHomeFirst
                          ? 'Pinned to Home Page & Page 1 First ahead of standard categories.'
                          : `Appears in Priority #${idx + 1} sequence after pinned Home Page categories.`}
                      </p>
                    </div>
                  </div>

                  {/* Show on Home Page / Page 1 First Toggle */}
                  <div className="flex items-center justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleHomeFirstCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                        isHomeFirst
                          ? 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950 shadow-sm'
                          : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          isHomeFirst ? 'fill-slate-950 text-slate-950' : 'text-amber-400'
                        }`}
                      />
                      <span>
                        {isHomeFirst
                          ? 'Home Page / Page 1 First: ON'
                          : 'Show on Home Page / Page 1 First'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}

            {orderedCategories.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                No categories found yet. Add categories using the Categories button above.
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Heavy / Broken Images Active Filter Banner */}
      {!isExecutive && showHeavyBrokenOnly && (
        <div className="p-3.5 rounded-xl border border-rose-500/50 bg-rose-950/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <ImageOff className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-rose-200">
                Heavy / Broken Images Checker Active ({displayedProducts.length} flagged)
              </p>
              <p className="text-[11px] text-rose-200/80">
                Showing products with large Base64 images (&gt;40 KB), missing/fallback images, or URLs that failed to load. Click <strong className="text-white">Photo</strong> on any row to paste a fast image URL — existing products are untouched.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowHeavyBrokenOnly(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition-colors"
          >
            Show All Parts ({filteredProducts.length})
          </button>
        </div>
      )}

      {/* Inline Edit Hint */}
      <div className="px-3.5 py-2 bg-slate-900/80 border border-slate-800 rounded-xl text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          {isExecutive ? (
            'View-only catalog mode — you can add new spare parts or use Request Change / Request Delete on existing items.'
          ) : (
            <>
              Quick Inline Edit: Change <strong className="text-slate-200">Price, MRP, or Stock</strong> right inside any row and click its <strong className="text-emerald-400">Save</strong> button to sync instantly without leaving this page.
            </>
          )}
        </span>
        <span className="text-slate-500 tabular-nums">
          Showing {displayedProducts.length} part(s)
          {!isExecutive && showHeavyBrokenOnly ? ` of ${filteredProducts.length}` : ''}
        </span>
      </div>

      {/* Active Delete Bar for Selected Spare Parts (Super Admin only) */}
      {!isExecutive && selectedProductIds.length > 0 && (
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
        <div
          className={`overflow-x-auto w-full ${dlpProps.className}`}
          onCopy={dlpProps.onCopy}
          onCut={dlpProps.onCut}
          onContextMenu={dlpProps.onContextMenu}
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
              <tr>
                {!isExecutive && (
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
                )}
                <th className="py-3 px-4">Part / Photos</th>
                <th className="py-3 px-4">Category &amp; OEM</th>
                <th className="py-3 px-4">Selling Price / MRP (₹)</th>
                <th className="py-3 px-4">Warehouse Stock</th>
                <th className="py-3 px-4">Compatible Bikes</th>
                <th className="py-3 px-4 text-right">
                  {isExecutive ? 'Actions' : 'Save & Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {displayedProducts.map((product) => {
                const isSelected = selectedProductIds.includes(product.id);
                const draft = getRowValues(product);
                const dirty = isRowDirty(product);
                const saveState = rowSaveStates[product.id] ?? 'idle';
                const imageAudit = getProductImageAudit(product);
                const imageIssue = imageAudit.flagged ? imageAudit : null;
                const normalizedAdminThumb = normalizeImageUrl(product.imageUrl) || DEFAULT_PART_IMAGE;

                return (
                  <tr
                    key={product.id}
                    className={`hover:bg-slate-900/40 transition-colors ${
                      dirty ? 'bg-amber-500/5' : isSelected ? 'bg-amber-500/5' : ''
                    }`}
                  >
                    {!isExecutive && (
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelectProduct(product.id)}
                          className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {isExecutive ? (
                          <div className="relative w-12 h-12 rounded-lg bg-white p-1 border border-slate-700 shrink-0 overflow-hidden flex items-center justify-center">
                            <img
                              src={normalizedAdminThumb}
                              alt={product.name}
                              width={48}
                              height={48}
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
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenQuickPhotoModal(product)}
                            className={`relative w-12 h-12 rounded-lg bg-white p-1 border shrink-0 overflow-hidden flex items-center justify-center group transition-colors ${
                              imageIssue
                                ? 'border-rose-500 ring-1 ring-rose-500/40'
                                : 'border-slate-700 hover:border-red-500'
                            }`}
                            title="Click to paste or change .webp Image Address (URL)"
                          >
                            <img
                              src={normalizedAdminThumb}
                              alt={product.name}
                              width={48}
                              height={48}
                              loading="lazy"
                              decoding="async"
                              onLoad={() => {
                                if (normalizedAdminThumb !== DEFAULT_PART_IMAGE) {
                                  clearProductImageBroken(product.id);
                                }
                              }}
                              onError={(e) => {
                                if (normalizedAdminThumb !== DEFAULT_PART_IMAGE) {
                                  markProductImageBroken(product.id);
                                }
                                handleImageErrorFallback(e);
                              }}
                              className="w-full h-full object-contain"
                              referrerPolicy="no-referrer"
                            />
                            {product.images && product.images.length > 1 && (
                              <span className="absolute bottom-0 right-0 bg-red-600 text-[8px] text-white px-1 rounded-tl font-bold">
                                {product.images.length}P
                              </span>
                            )}
                          </button>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-white truncate max-w-[200px] sm:max-w-xs">
                              {product.name}
                            </p>
                            {!isExecutive && imageIssue && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase whitespace-nowrap border ${
                                  imageIssue.status === 'critical-base64'
                                    ? 'bg-red-600/25 border-red-500/60 text-red-200'
                                    : imageIssue.status === 'non-webp'
                                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                      : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                                }`}
                                title={imageIssue.detail}
                              >
                                {imageIssue.badge}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-slate-400">{product.brand}</span>
                          {isSuperAdmin && product.createdBy && (
                            <span className="block text-[10px] text-slate-500">
                              By: {product.createdBy}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-sky-400 font-medium">{product.category}</span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {product.partNumber}
                      </span>
                    </td>

                    {/* Price & MRP */}
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                      {isExecutive ? (
                        <div className="space-y-0.5">
                          <span className="block font-bold text-white text-xs font-mono">
                            ₹{product.price.toLocaleString('en-IN')}
                          </span>
                          <span className="block text-[11px] text-slate-400 font-mono">
                            MRP ₹{product.mrp.toLocaleString('en-IN')}
                          </span>
                        </div>
                      ) : (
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
                      )}
                    </td>

                    {/* Warehouse Stock */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isExecutive ? (
                        <span
                          className={`inline-block font-mono font-bold px-2.5 py-1 rounded text-xs tabular-nums border ${
                            product.stock <= 5
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                              : 'bg-slate-900 text-slate-100 border-slate-700'
                          }`}
                        >
                          {product.stock} in stock
                        </span>
                      ) : (
                        <>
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
                        </>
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
                        {isExecutive ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestChangeOrDelete?.({
                                  itemType: 'product',
                                  actionType: 'edit',
                                  itemId: product.id,
                                  itemName: `${product.name} (${product.partNumber})`,
                                })
                              }
                              className="px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white rounded-lg border border-sky-800 flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                              <span>Request Change</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRequestChangeOrDelete?.({
                                  itemType: 'product',
                                  actionType: 'delete',
                                  itemId: product.id,
                                  itemName: `${product.name} (${product.partNumber})`,
                                })
                              }
                              className="px-2.5 py-1.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800/80 flex items-center gap-1 text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                              <span>Request Delete</span>
                            </button>
                          </>
                        ) : (
                          <>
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
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {displayedProducts.length === 0 && (
                <tr>
                  <td colSpan={isExecutive ? 6 : 7} className="py-10 px-4 text-center text-xs text-slate-400">
                    {showHeavyBrokenOnly
                      ? 'No flagged product images found in this view.'
                      : 'No products found'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
