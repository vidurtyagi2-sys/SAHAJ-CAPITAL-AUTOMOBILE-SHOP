import { SparePart } from '../types';
import {
  FALLBACK_PRODUCT_IMAGE,
  getBase64ImageSizeKb,
  isHeavyBase64Image,
} from './imageUrl';

const IDB_NAME = 'sahaj_moto_catalog_idb';
const IDB_VERSION = 1;
const IDB_STORE_NAME = 'catalog_cache';
const PRODUCTS_CACHE_KEY = 'products_v1';

/** 15-minute TTL to protect Firebase Spark free-tier read quotas across reloads */
export const PRODUCT_CATALOG_CACHE_TTL_MS = 15 * 60 * 1000;
/** Hard limits so IndexedDB catalog cache stays fast and light on low-RAM phones */
const MAX_IDB_CACHED_PRODUCTS = 1200;
const MAX_IDB_CACHE_CHARS = 2_000_000;

export interface CachedCatalogRecord {
  key: string;
  products: SparePart[];
  cloudCount: number;
  cachedAt: number;
}

function isIndexedDbSupported(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

function openCatalogDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Strips any inline Base64 data:image URIs (>40 KB) from cached copies only,
 * keeping all regular image URLs and compact thumbnails completely intact.
 */
function sanitizeProductForIdbCache(part: SparePart): SparePart {
  let flaggedHeavy = Boolean(part.hasHeavyBase64Image);
  let maxHeavyKb = part.heavyBase64SizeKb || 0;

  const cleanUrl = (url: unknown): string => {
    if (typeof url !== 'string') return '';
    if (isHeavyBase64Image(url)) {
      flaggedHeavy = true;
      maxHeavyKb = Math.max(maxHeavyKb, getBase64ImageSizeKb(url));
      return FALLBACK_PRODUCT_IMAGE;
    }
    return url;
  };

  const nextImageUrl = cleanUrl(part.imageUrl) || FALLBACK_PRODUCT_IMAGE;
  const nextImages = Array.isArray(part.images)
    ? part.images.map(cleanUrl).filter(Boolean)
    : undefined;

  const compactDesc =
    typeof part.description === 'string' && part.description.length > 300
      ? part.description.slice(0, 300)
      : part.description || '';
  const trimmedImages = nextImages ? nextImages.slice(0, 4) : undefined;

  if (
    nextImageUrl === part.imageUrl &&
    compactDesc === (part.description || '') &&
    (!trimmedImages ||
      (trimmedImages.length === (part.images?.length || 0) &&
        trimmedImages.every((img, idx) => img === part.images?.[idx]))) &&
    flaggedHeavy === Boolean(part.hasHeavyBase64Image)
  ) {
    return part;
  }

  return {
    ...part,
    description: compactDesc,
    imageUrl: nextImageUrl,
    ...(trimmedImages ? { images: trimmedImages.length > 0 ? trimmedImages : [FALLBACK_PRODUCT_IMAGE] } : {}),
    ...(flaggedHeavy ? { hasHeavyBase64Image: true, heavyBase64SizeKb: maxHeavyKb } : {}),
  };
}

/**
 * Reads cached products from IndexedDB. Returns null when missing, corrupted, or older than TTL.
 */
export async function readCachedProductsFromIDB(
  ttlMs: number = PRODUCT_CATALOG_CACHE_TTL_MS
): Promise<{ products: SparePart[]; cloudCount: number; cachedAt: number; isFresh: boolean } | null> {
  const db = await openCatalogDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(PRODUCTS_CACHE_KEY);

      req.onsuccess = () => {
        const record = req.result as CachedCatalogRecord | undefined;
        db.close();
        if (
          !record ||
          !Array.isArray(record.products) ||
          record.products.length === 0 ||
          record.products.length > MAX_IDB_CACHED_PRODUCTS
        ) {
          void clearCachedProductsFromIDB();
          resolve(null);
          return;
        }
        const ageMs = Date.now() - Number(record.cachedAt || 0);
        const isFresh = ageMs >= 0 && ageMs < ttlMs;
        resolve({
          products: record.products,
          cloudCount: typeof record.cloudCount === 'number' ? record.cloudCount : record.products.length,
          cachedAt: record.cachedAt,
          isFresh,
        });
      };

      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(null);
    }
  });
}

/**
 * Saves the lightweight product catalog into IndexedDB with a timestamp for 15-minute TTL caching.
 */
export async function writeCachedProductsToIDB(
  products: SparePart[],
  cloudCount?: number
): Promise<boolean> {
  if (!Array.isArray(products) || products.length === 0) return false;
  if (products.length > MAX_IDB_CACHED_PRODUCTS) {
    // Avoid bloating mobile browser storage with very large catalogs
    await clearCachedProductsFromIDB();
    return false;
  }

  const sanitizedProducts = products.map(sanitizeProductForIdbCache);
  const record: CachedCatalogRecord = {
    key: PRODUCTS_CACHE_KEY,
    products: sanitizedProducts,
    cloudCount: typeof cloudCount === 'number' ? cloudCount : products.length,
    cachedAt: Date.now(),
  };

  try {
    if (JSON.stringify(record).length > MAX_IDB_CACHE_CHARS) {
      await clearCachedProductsFromIDB();
      return false;
    }
  } catch {
    return false;
  }

  const db = await openCatalogDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(false);
    }
  });
}

/**
 * Clears the IndexedDB catalog cache (e.g., on manual reset).
 */
export async function clearCachedProductsFromIDB(): Promise<void> {
  const db = await openCatalogDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      tx.objectStore(IDB_STORE_NAME).delete(PRODUCTS_CACHE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}
