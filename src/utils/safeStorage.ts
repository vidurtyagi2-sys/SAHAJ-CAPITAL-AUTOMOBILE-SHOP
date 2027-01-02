/**
 * Crash-proof browser storage helper for SAHAJ CAPITAL AUTOMOBILE.
 * Wraps every localStorage and sessionStorage read/write/remove inside try/catch
 * with an automatic in-memory JS Map fallback so Incognito / Private browsing
 * modes (Safari ITP, Chrome Incognito, Android WebView) never throw SecurityError
 * or QuotaExceededError.
 *
 * Strictly prevents product arrays, image URLs, and Base64 strings from ever
 * being written to localStorage or sessionStorage so mobile Chrome never runs
 * out of RAM or storage quota ("Aw, Snap!").
 */

import type { CartItem } from '../types';

const memoryLocalStore = new Map<string, string>();
const memorySessionStore = new Map<string, string>();

// Hard safety cap (~120 KB) for protected checkout/cart entries so mobile RAM & quota stay lean
const MAX_LOCAL_STORAGE_VALUE_CHARS = 120_000;
// Tighter cap (~40 KB) for non-essential cache keys (settings, categories, wishlist, tombstones, etc.)
const MAX_CACHE_STORAGE_VALUE_CHARS = 40_000;
// Soft total localStorage budget (~400 KB): cache writes skip gracefully before risking quota crashes
const MAX_TOTAL_LOCAL_STORAGE_CHARS = 400_000;

const CACHE_STORAGE_KEYS = new Set<string>([
  'sahaj_moto_settings',
  'sahaj_moto_categories',
  'sahaj_customer_accounts',
  'sahaj_moto_wishlist',
  'sahaj_deleted_orders_tombstones',
  'sahaj_pending_local_categories_v1',
  'sahaj_pending_local_orders_v1',
  'sahaj_selected_bike',
  'sahaj_include_universal',
  'sahaj_moto_pincode',
]);

function estimateLocalStorageChars(storage: Storage, excludeKey: string): number {
  let total = 0;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || k === excludeKey) continue;
      const v = storage.getItem(k);
      total += k.length + (v ? v.length : 0);
    }
  } catch {
    return 0;
  }
  return total;
}

// Keys that must NEVER be persisted into browser localStorage / sessionStorage
const BLOCKED_PERSISTENT_STORAGE_KEYS = new Set<string>([
  'sahaj_moto_products',
  'sahaj_pending_local_products_v1',
  'sahaj_moto_orders',
]);

// Object keys whose values hold image URLs or Base64 data and must never be serialized to storage
const IMAGE_STORAGE_KEYS = new Set<string>([
  'imageUrl',
  'images',
  'image',
  'logoUrl',
  'signatoryStampUrl',
  'photoUrl',
  'coverImageUrl',
]);

export const SCA_ACTIVE_ORDER_ID_KEY = 'sca_active_order_id';
export const SCA_ACTIVE_ORDER_SNAPSHOT_KEY = 'sca_active_order_snapshot_v1';

// Keys that must NEVER be persisted into browser localStorage (session-scoped only)
const LEGACY_LOCAL_SESSION_KEYS = [
  'sahaj_current_customer',
  'sahaj_staff_session',
  'sahaj_admin_mode',
];

/**
 * Purges any legacy product array, heavy Base64 entries, or cross-tab session keys left
 * in browser localStorage from previous visits so tabs maintain independent sessions.
 */
export function purgeLegacyHeavyBrowserStorage(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      BLOCKED_PERSISTENT_STORAGE_KEYS.forEach((key) => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      });
      LEGACY_LOCAL_SESSION_KEYS.forEach((key) => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      });
    }
    if (typeof window !== 'undefined' && window.sessionStorage) {
      BLOCKED_PERSISTENT_STORAGE_KEYS.forEach((key) => {
        try {
          window.sessionStorage.removeItem(key);
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // ignore storage access errors
  }
}

/**
 * Recursively strips ALL Base64 `data:` strings and image URL fields before
 * serializing any payload to localStorage or sessionStorage.
 * Keeps all order/cart/customer metadata (IDs, names, prices, quantities) intact.
 */
export function stripLargeBase64ForStorage<T>(value: T): T {
  if (typeof value === 'string') {
    if (/^data:/i.test(value.trim())) {
      return '' as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripLargeBase64ForStorage(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (IMAGE_STORAGE_KEYS.has(k)) {
        out[k] = Array.isArray(v) ? [] : '';
      } else {
        out[k] = stripLargeBase64ForStorage(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Compacts cart items for localStorage persistence: stores ONLY essential lightweight
 * fields (id, name, partNumber, category, brand, price, mrp, stock, quantity, flags)
 * with zero image URLs, zero Base64 strings, and zero heavy specs/descriptions.
 */
export function sanitizeCartForStorage(cart: CartItem[]): CartItem[] {
  if (!Array.isArray(cart)) return [];
  return cart.map((item) => ({
    quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
    part: {
      id: String(item.part?.id || ''),
      name: String(item.part?.name || ''),
      partNumber: String(item.part?.partNumber || ''),
      category: String(item.part?.category || 'Brakes'),
      brand: String(item.part?.brand || ''),
      compatibleBikes: [],
      isUniversal: Boolean(item.part?.isUniversal),
      isTestProduct: Boolean(item.part?.isTestProduct),
      price: Number(item.part?.price) || 0,
      mrp: Number(item.part?.mrp) || 0,
      stock: Number(item.part?.stock) || 0,
      imageUrl: '',
      images: [],
      description: '',
      specs: {},
      isGenuineOem: Boolean(item.part?.isGenuineOem),
      rating: Number(item.part?.rating) || 5,
      reviewCount: Number(item.part?.reviewCount) || 1,
      createdAt: String(item.part?.createdAt || ''),
    },
  }));
}

export function safeLocalGet(key: string): string | null {
  if (BLOCKED_PERSISTENT_STORAGE_KEYS.has(key)) {
    return null;
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryLocalStore.set(key, value);
        return value;
      }
    }
  } catch {
    // Incognito / storage blocked -> fallback to in-memory Map
  }
  return memoryLocalStore.has(key) ? (memoryLocalStore.get(key) ?? null) : null;
}

export function safeLocalSet(key: string, value: string): void {
  if (BLOCKED_PERSISTENT_STORAGE_KEYS.has(key)) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
    return;
  }

  memoryLocalStore.set(key, value);
  const isCacheKey = CACHE_STORAGE_KEYS.has(key);
  const maxAllowedChars = isCacheKey ? MAX_CACHE_STORAGE_VALUE_CHARS : MAX_LOCAL_STORAGE_VALUE_CHARS;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (value.length > maxAllowedChars || /data:image\//i.test(value)) {
        // Never persist large blobs or Base64 image strings in localStorage
        window.localStorage.removeItem(key);
        return;
      }
      if (isCacheKey) {
        const existingOtherChars = estimateLocalStorageChars(window.localStorage, key);
        if (existingOtherChars + key.length + value.length > MAX_TOTAL_LOCAL_STORAGE_CHARS) {
          // Skip non-essential cache write so cart, login, and pending Razorpay order keep quota headroom
          return;
        }
      }
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Incognito / QuotaExceededError -> purge legacy product keys if present & retry once
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        purgeLegacyHeavyBrowserStorage();
        if (value.length <= maxAllowedChars && !/data:image\//i.test(value)) {
          window.localStorage.setItem(key, value);
        }
      }
    } catch {
      // In-memory fallback remains authoritative
    }
  }
}

export function safeLocalRemove(key: string): void {
  memoryLocalStore.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function safeSessionGet(key: string): string | null {
  if (BLOCKED_PERSISTENT_STORAGE_KEYS.has(key)) {
    return null;
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const value = window.sessionStorage.getItem(key);
      if (value !== null) {
        memorySessionStore.set(key, value);
        return value;
      }
    }
  } catch {
    // Incognito / storage blocked -> fallback to in-memory Map
  }
  return memorySessionStore.has(key) ? (memorySessionStore.get(key) ?? null) : null;
}

export function safeSessionSet(key: string, value: string): void {
  if (BLOCKED_PERSISTENT_STORAGE_KEYS.has(key)) {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.removeItem(key);
      }
    } catch {
      // ignore
    }
    return;
  }

  memorySessionStore.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (value.length > MAX_LOCAL_STORAGE_VALUE_CHARS || /data:image\//i.test(value)) {
        window.sessionStorage.removeItem(key);
        return;
      }
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Incognito / QuotaExceededError -> in-memory fallback remains authoritative
  }
}

export function safeSessionRemove(key: string): void {
  memorySessionStore.delete(key);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Dual-writes to memory + sessionStorage + localStorage so checkout state survives
 * same-tab redirects (Card 3DS OTP / Net Banking), UPI app switches, and Incognito mode.
 */
export function safeDualSet(key: string, value: string): void {
  safeSessionSet(key, value);
  safeLocalSet(key, value);
}

export function safeDualGet(key: string): string | null {
  return safeSessionGet(key) ?? safeLocalGet(key);
}

export function safeDualRemove(key: string): void {
  safeSessionRemove(key);
  safeLocalRemove(key);
}

export function safeReadLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = safeLocalGet(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore parse failures
  }
  return fallback;
}

export function safeWriteLocalJson(key: string, value: unknown): void {
  try {
    safeLocalSet(key, JSON.stringify(stripLargeBase64ForStorage(value)));
  } catch {
    // ignore serialization failures
  }
}

export function safeReadSessionJson<T>(key: string, fallback: T): T {
  try {
    const raw = safeSessionGet(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore parse failures
  }
  return fallback;
}

export function safeWriteSessionJson(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      safeSessionRemove(key);
      return;
    }
    safeSessionSet(key, JSON.stringify(stripLargeBase64ForStorage(value)));
  } catch {
    // ignore serialization failures
  }
}
