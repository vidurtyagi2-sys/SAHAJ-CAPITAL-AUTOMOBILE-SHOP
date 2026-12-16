/**
 * Crash-proof browser storage helper for SAHAJ CAPITAL AUTOMOBILE.
 * Wraps every localStorage and sessionStorage read/write/remove inside try/catch
 * with an automatic in-memory JS Map fallback so Incognito / Private browsing
 * modes (Safari ITP, Chrome Incognito, Android WebView) never throw SecurityError
 * or QuotaExceededError.
 *
 * Also prevents huge Base64 product image blobs from being cached in localStorage
 * so mobile Chrome never runs out of RAM or storage quota ("Aw, Snap!").
 */

const memoryLocalStore = new Map<string, string>();
const memorySessionStore = new Map<string, string>();

// Hard safety cap (~450 KB) for any single localStorage entry so mobile RAM & quota stay lean
const MAX_LOCAL_STORAGE_VALUE_CHARS = 450_000;

export const SCA_ACTIVE_ORDER_ID_KEY = 'sca_active_order_id';
export const SCA_ACTIVE_ORDER_SNAPSHOT_KEY = 'sca_active_order_snapshot_v1';
export const LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE = '/assets/aistudio/fallback_engine_piston.webp';

// Keys that contain product / catalog / cart / order objects and must NEVER persist Base64 `data:image/` strings
const NO_BASE64_STORAGE_KEYS = new Set([
  'sahaj_moto_products',
  'sahaj_pending_local_products_v1',
  'sahaj_moto_cart',
  'sahaj_moto_orders',
  'sahaj_pending_local_orders_v1',
]);

/**
 * Recursively strips ALL Base64 `data:image/...` strings before serializing
 * to localStorage/sessionStorage (default maxDataUrlChars = 0). Keeps normal HTTPS URLs,
 * `/assets/...` paths, and all product/order/cart metadata completely intact.
 */
export function stripLargeBase64ForStorage<T>(value: T, maxDataUrlChars = 0): T {
  if (typeof value === 'string') {
    if (value.trim().startsWith('data:image/') && value.length > maxDataUrlChars) {
      return LIGHTWEIGHT_FALLBACK_PRODUCT_IMAGE as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripLargeBase64ForStorage(item, maxDataUrlChars)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = stripLargeBase64ForStorage(v, maxDataUrlChars);
    }
    return out as T;
  }
  return value;
}

function sanitizeSerializedStoragePayload(key: string, rawValue: string): string {
  if (!rawValue || !rawValue.includes('data:image/')) return rawValue;
  if (!NO_BASE64_STORAGE_KEYS.has(key) && !key.includes('product')) return rawValue;
  try {
    const parsed = JSON.parse(rawValue);
    return JSON.stringify(stripLargeBase64ForStorage(parsed, 0));
  } catch {
    return rawValue;
  }
}

export function safeLocalGet(key: string): string | null {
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
  const safeValue = sanitizeSerializedStoragePayload(key, value);
  memoryLocalStore.set(key, safeValue);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (safeValue.length > MAX_LOCAL_STORAGE_VALUE_CHARS) {
        // Avoid bloating mobile Chrome localStorage & RAM with huge payloads
        window.localStorage.removeItem(key);
        return;
      }
      window.localStorage.setItem(key, safeValue);
    }
  } catch {
    // Incognito / QuotaExceededError -> clear stale heavy catalog cache if present & retry once
    try {
      if (typeof window !== 'undefined' && window.localStorage && key !== 'sahaj_moto_products') {
        window.localStorage.removeItem('sahaj_moto_products');
        if (safeValue.length <= MAX_LOCAL_STORAGE_VALUE_CHARS) {
          window.localStorage.setItem(key, safeValue);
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
  const safeValue = sanitizeSerializedStoragePayload(key, value);
  memorySessionStore.set(key, safeValue);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (safeValue.length > MAX_LOCAL_STORAGE_VALUE_CHARS) {
        window.sessionStorage.removeItem(key);
        return;
      }
      window.sessionStorage.setItem(key, safeValue);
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
