/**
 * Crash-proof browser storage helper for SAHAJ CAPITAL AUTOMOBILE.
 * Wraps every localStorage and sessionStorage read/write/remove inside try/catch
 * with an automatic in-memory JS Map fallback so Incognito / Private browsing
 * modes (Safari ITP, Chrome Incognito, Android WebView) never throw SecurityError
 * or QuotaExceededError.
 */

const memoryLocalStore = new Map<string, string>();
const memorySessionStore = new Map<string, string>();

export const SCA_ACTIVE_ORDER_ID_KEY = 'sca_active_order_id';
export const SCA_ACTIVE_ORDER_SNAPSHOT_KEY = 'sca_active_order_snapshot_v1';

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
  memoryLocalStore.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Incognito / QuotaExceededError -> in-memory fallback remains authoritative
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
  memorySessionStore.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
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
    safeLocalSet(key, JSON.stringify(value));
  } catch {
    // ignore serialization failures
  }
}
