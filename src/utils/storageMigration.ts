/**
 * One-time versioned browser storage cleanup & cache-size hygiene for
 * SAHAJ CAPITAL AUTOMOBILE.
 *
 * When CURRENT_STORAGE_VERSION changes, removes ONLY old website caches
 * (stale catalog IndexedDB cache, legacy heavy keys, old settings/categories/
 * unknown legacy sahaj_/sca_ cache keys, and any orphaned service worker /
 * Cache Storage buckets) ONCE on initial page load.
 *
 * Strictly preserves:
 *  - Shopping cart (`sahaj_moto_cart`)
 *  - Login / Auth / Sessions (`sahaj_current_customer`, `sahaj_staff_session`, `sahaj_admin_mode`, `firebase:*`)
 *  - Pending Razorpay order & active payment confirmation state
 *  - Admin shipping session key (`sahaj_fship_admin_signature_v1`)
 *  - Deleted order tombstones (capped to last 300 entries to stay tiny)
 *
 * Never reloads the page and never interferes with an active checkout or payment return URL.
 */

export const STORAGE_VERSION_KEY = 'sahaj_storage_version';
export const CURRENT_STORAGE_VERSION = '2027.01.01.1';

const CATALOG_IDB_NAME = 'sahaj_moto_catalog_idb';
const MAX_TOMBSTONES = 300;
const MAX_COMPLETED_PAYMENT_ENTRIES = 30;
const MAX_OLD_CACHE_KEY_CHARS = 40_000;

/** Keys that MUST NEVER be cleared during storage version migration */
const PROTECTED_KEYS = new Set<string>([
  STORAGE_VERSION_KEY,
  // Cart
  'sahaj_moto_cart',
  // Login & session state
  'sahaj_current_customer',
  'sahaj_staff_session',
  'sahaj_admin_mode',
  'sahaj_fship_admin_signature_v1',
  'sahaj_live_visitor_sid_v1',
  // Pending Razorpay order & payment confirmation slip recovery
  'pending_razorpay_order',
  'sahaj_pending_razorpay_checkout_v1',
  'sca_active_order_id',
  'sca_active_order_snapshot_v1',
  'sca_pending_order_summary',
  'sahaj_last_paid_order',
  'sahaj_completed_rzp_orders_v1',
  // Deleted-booking suppression (capped separately)
  'sahaj_deleted_orders_tombstones',
]);

/** Explicitly known legacy heavy / old website cache keys safe to purge on version bump */
const KNOWN_CACHE_AND_LEGACY_KEYS = new Set<string>([
  'sahaj_moto_products',
  'sahaj_pending_local_products_v1',
  'sahaj_moto_orders',
  'sahaj_moto_settings',
  'sahaj_moto_categories',
  'sahaj_customer_accounts',
  'sahaj_selected_bike',
  'sahaj_include_universal',
  'sahaj_moto_pincode',
  'sahaj_moto_wishlist',
  'sahaj_pending_local_categories_v1',
  'sahaj_pending_local_orders_v1',
]);

/** Keys allowed to be cleaned in sessionStorage (never touches login, auth, or payment keys) */
const SESSION_BLOCKED_KEYS = [
  'sahaj_moto_products',
  'sahaj_pending_local_products_v1',
  'sahaj_moto_orders',
];

let hasRunMigrationThisLoad = false;

function isPaymentReturnUrlActive(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    const combined = `${search}&${hash}`;
    return /(?:order_confirmed|orderSuccess|payment_success|payment_failed|razorpay_payment_id|rzp_payment_id)=/i.test(
      combined
    );
  } catch {
    return false;
  }
}

function isWebsitePrefixedKey(key: string): boolean {
  return key.startsWith('sahaj_') || key.startsWith('sca_');
}

function isFirebaseKey(key: string): boolean {
  return key.startsWith('firebase:');
}

function capTombstonesInLocalStorage(ls: Storage): void {
  try {
    const raw = ls.getItem('sahaj_deleted_orders_tombstones');
    if (!raw) return;
    const parsed = JSON.parse(raw) as { ids?: unknown; paymentIds?: unknown };
    const ids = Array.isArray(parsed?.ids)
      ? parsed.ids.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(-MAX_TOMBSTONES)
      : [];
    const paymentIds = Array.isArray(parsed?.paymentIds)
      ? parsed.paymentIds
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(-MAX_TOMBSTONES)
      : [];
    const nextStr = JSON.stringify({ ids, paymentIds });
    if (nextStr.length < raw.length) {
      ls.setItem('sahaj_deleted_orders_tombstones', nextStr);
    }
  } catch {
    try {
      ls.removeItem('sahaj_deleted_orders_tombstones');
    } catch {
      // ignore
    }
  }
}

function capCompletedPaymentsMap(ls: Storage): void {
  try {
    const raw = ls.getItem('sahaj_completed_rzp_orders_v1');
    if (!raw) return;
    const map = JSON.parse(raw) as Record<string, string>;
    if (!map || typeof map !== 'object') {
      ls.removeItem('sahaj_completed_rzp_orders_v1');
      return;
    }
    const keys = Object.keys(map);
    if (keys.length > MAX_COMPLETED_PAYMENT_ENTRIES) {
      keys.slice(0, keys.length - MAX_COMPLETED_PAYMENT_ENTRIES).forEach((k) => delete map[k]);
      ls.setItem('sahaj_completed_rzp_orders_v1', JSON.stringify(map));
    }
  } catch {
    // ignore corrupt map without touching active pending order
  }
}

function deleteWebsiteCatalogIndexedDb(): void {
  try {
    if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') return;
    // Only delete the app's own product cache DB — never touch Firebase Auth/Firestore DBs
    const req = window.indexedDB.deleteDatabase(CATALOG_IDB_NAME);
    req.onerror = () => {};
    req.onblocked = () => {};
  } catch {
    // ignore IndexedDB errors in restricted browsers
  }
}

function cleanupOrphanedServiceWorkersAndCaches(): void {
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          registrations.forEach((reg) => {
            void reg.unregister().catch(() => {});
          });
        })
        .catch(() => {});
    }
  } catch {
    // ignore
  }

  try {
    if (typeof window !== 'undefined' && 'caches' in window && window.caches) {
      void window.caches
        .keys()
        .then((names) => {
          names.forEach((name) => {
            void window.caches.delete(name).catch(() => {});
          });
        })
        .catch(() => {});
    }
  } catch {
    // ignore
  }
}

/**
 * Runs once per page load before React mounts.
 * If stored version !== CURRENT_STORAGE_VERSION, clears ONLY old website caches
 * while preserving cart, login, and pending Razorpay order state. Never reloads.
 */
export function runStorageVersionMigrationOnce(): void {
  if (hasRunMigrationThisLoad || typeof window === 'undefined') return;
  hasRunMigrationThisLoad = true;

  const isPaymentUrl = isPaymentReturnUrlActive();

  let ls: Storage | null = null;
  try {
    ls = window.localStorage || null;
  } catch {
    ls = null;
  }

  let ss: Storage | null = null;
  try {
    ss = window.sessionStorage || null;
  } catch {
    ss = null;
  }

  // Always drop blocked heavy keys in sessionStorage without touching auth/login/payment
  if (ss) {
    for (const key of SESSION_BLOCKED_KEYS) {
      try {
        ss.removeItem(key);
      } catch {
        // ignore
      }
    }
  }

  if (!ls) return;

  let storedVersion: string | null = null;
  try {
    storedVersion = ls.getItem(STORAGE_VERSION_KEY);
  } catch {
    return;
  }

  if (storedVersion === CURRENT_STORAGE_VERSION) {
    return;
  }

  try {
    // Snapshot all keys first so removing during iteration never skips entries
    const allKeys: string[] = [];
    for (let i = 0; i < ls.length; i += 1) {
      const k = ls.key(i);
      if (k !== null) allKeys.push(k);
    }

    for (const key of allKeys) {
      if (PROTECTED_KEYS.has(key) || isFirebaseKey(key)) {
        continue;
      }

      if (KNOWN_CACHE_AND_LEGACY_KEYS.has(key)) {
        try {
          ls.removeItem(key);
        } catch {
          // ignore
        }
        continue;
      }

      // Clean unknown stale website-prefixed keys from older deploys
      if (isWebsitePrefixedKey(key)) {
        try {
          ls.removeItem(key);
        } catch {
          // ignore
        }
        continue;
      }

      // Safety trim: remove oversized non-protected entries left by old versions (e.g. Base64 dumps)
      try {
        const val = ls.getItem(key);
        if (val && val.length > MAX_OLD_CACHE_KEY_CHARS && /data:image\//i.test(val)) {
          ls.removeItem(key);
        }
      } catch {
        // ignore
      }
    }

    capTombstonesInLocalStorage(ls);
    capCompletedPaymentsMap(ls);

    // Avoid touching IndexedDB / SW / Cache API while actively returning from Razorpay redirect
    if (!isPaymentUrl) {
      deleteWebsiteCatalogIndexedDb();
      cleanupOrphanedServiceWorkersAndCaches();
    }

    ls.setItem(STORAGE_VERSION_KEY, CURRENT_STORAGE_VERSION);
  } catch {
    // Never crash startup or reload the page on restricted/incognito browsers
  }
}
