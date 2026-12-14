import { CartItem, Order, ShippingAddress } from '../types';

const PENDING_RAZORPAY_KEY = 'sahaj_pending_razorpay_checkout_v1';
const COMPLETED_PAYMENT_MAP_KEY = 'sahaj_completed_rzp_orders_v1';
const MAX_PENDING_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface PendingRazorpayCheckout {
  attemptId: string;
  pendingOrderId: string;
  orderId: string;
  timestamp: number;
  createdAt: number;
  customer: ShippingAddress;
  cart: CartItem[];
  paymentMethod: 'Online (Razorpay)' | 'Partial COD';
  shippingFee: number;
  discount: number;
  subtotal: number;
  grandTotal: number;
  payableNow: number;
  status: 'awaiting_payment' | 'payment_captured' | 'completed';
  razorpayPaymentId?: string;
  savedOrderId?: string;
}

// Primary in-memory store so Incognito / storage-restricted browsers never lose checkout state across UPI/Card/NetBanking redirects
let inMemoryPendingCheckout: PendingRazorpayCheckout | null = null;
const inMemoryCompletedPayments = new Map<string, string>();

/**
 * Explicitly clears window.onbeforeunload without registering any beforeunload listener,
 * ensuring UPI app switches, Card 3DS OTP pages, and Net Banking redirects never trigger
 * a browser "Leave site?" warning or break bfcache.
 */
export function clearBeforeUnloadHandlers(): void {
  try {
    if (typeof window !== 'undefined' && window.onbeforeunload !== null) {
      window.onbeforeunload = null;
    }
  } catch {
    // ignore
  }
}

function safeWriteStorage(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Incognito / strict storage fallback: in-memory state remains authoritative
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    // Incognito / strict storage fallback: in-memory state remains authoritative
  }
}

function safeReadStorage(key: string): string | null {
  try {
    const fromSession = sessionStorage.getItem(key);
    if (fromSession) return fromSession;
  } catch {
    // ignore
  }
  try {
    const fromLocal = localStorage.getItem(key);
    if (fromLocal) return fromLocal;
  } catch {
    // ignore
  }
  return null;
}

function safeRemoveStorage(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function generateCheckoutOrderId(): string {
  return `SCA-ORD-${Math.floor(100000 + Math.random() * 900000)}`;
}

export function savePendingRazorpayCheckout(
  data: Omit<
    PendingRazorpayCheckout,
    'attemptId' | 'pendingOrderId' | 'orderId' | 'timestamp' | 'createdAt' | 'status'
  > & {
    pendingOrderId?: string;
    orderId?: string;
  }
): PendingRazorpayCheckout {
  const resolvedOrderId =
    (data.pendingOrderId || data.orderId || '').trim() || generateCheckoutOrderId();
  const now = Date.now();
  const record: PendingRazorpayCheckout = {
    ...data,
    pendingOrderId: resolvedOrderId,
    orderId: resolvedOrderId,
    attemptId: `ATT-${now}-${Math.floor(1000 + Math.random() * 9000)}`,
    timestamp: now,
    createdAt: now,
    status: 'awaiting_payment',
  };
  inMemoryPendingCheckout = record;
  safeWriteStorage(PENDING_RAZORPAY_KEY, JSON.stringify(record));
  return record;
}

export function loadPendingRazorpayCheckout(): PendingRazorpayCheckout | null {
  if (inMemoryPendingCheckout) {
    const ts = Number(inMemoryPendingCheckout.timestamp || inMemoryPendingCheckout.createdAt) || 0;
    if (Date.now() - ts <= MAX_PENDING_AGE_MS) {
      return inMemoryPendingCheckout;
    }
    inMemoryPendingCheckout = null;
  }

  try {
    const raw = safeReadStorage(PENDING_RAZORPAY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRazorpayCheckout;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cart) || !parsed.customer) {
      safeRemoveStorage(PENDING_RAZORPAY_KEY);
      return null;
    }
    const ts = Number(parsed.timestamp || parsed.createdAt) || 0;
    if (Date.now() - ts > MAX_PENDING_AGE_MS) {
      safeRemoveStorage(PENDING_RAZORPAY_KEY);
      return null;
    }
    const resolvedOrderId = (parsed.pendingOrderId || parsed.orderId || '').trim() || generateCheckoutOrderId();
    const normalized: PendingRazorpayCheckout = {
      ...parsed,
      pendingOrderId: resolvedOrderId,
      orderId: resolvedOrderId,
      timestamp: ts || Date.now(),
      createdAt: ts || Date.now(),
    };
    inMemoryPendingCheckout = normalized;
    return normalized;
  } catch {
    return null;
  }
}

export function markPendingRazorpayCaptured(
  razorpayPaymentId: string,
  savedOrderId?: string
): PendingRazorpayCheckout | null {
  const existing = loadPendingRazorpayCheckout();
  if (!existing) return null;
  const updated: PendingRazorpayCheckout = {
    ...existing,
    status: savedOrderId ? 'completed' : 'payment_captured',
    razorpayPaymentId: razorpayPaymentId.trim(),
    ...(savedOrderId ? { savedOrderId } : {}),
  };
  inMemoryPendingCheckout = updated;
  safeWriteStorage(PENDING_RAZORPAY_KEY, JSON.stringify(updated));
  return updated;
}

export function clearPendingRazorpayCheckout(): void {
  inMemoryPendingCheckout = null;
  safeRemoveStorage(PENDING_RAZORPAY_KEY);
}

export function recordCompletedRazorpayPayment(paymentId: string, orderId: string): void {
  const cleanPid = paymentId.trim();
  if (!cleanPid || !orderId) return;
  inMemoryCompletedPayments.set(cleanPid, orderId);
  try {
    const raw = safeReadStorage(COMPLETED_PAYMENT_MAP_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[cleanPid] = orderId;
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys.slice(0, keys.length - 40).forEach((k) => delete map[k]);
    }
    safeWriteStorage(COMPLETED_PAYMENT_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors in Incognito
  }
}

export function getCompletedOrderIdForPayment(paymentId: string): string | null {
  const cleanPid = paymentId.trim();
  if (!cleanPid) return null;
  const memHit = inMemoryCompletedPayments.get(cleanPid);
  if (memHit) return memHit;
  try {
    const raw = safeReadStorage(COMPLETED_PAYMENT_MAP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[cleanPid] === 'string' ? map[cleanPid] : null;
  } catch {
    return null;
  }
}

/**
 * Extracts a Razorpay payment ID if the browser returned via redirect with
 * query parameters or hash parameters (e.g. ?razorpay_payment_id=pay_xxx).
 */
export function extractRazorpayPaymentIdFromUrl(): string | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch =
      searchParams.get('razorpay_payment_id') ||
      searchParams.get('rzp_payment_id') ||
      searchParams.get('payment_id');
    if (fromSearch && fromSearch.trim().length >= 4) {
      return fromSearch.trim();
    }

    if (
      window.location.hash &&
      (window.location.hash.includes('razorpay_payment_id=') ||
        window.location.hash.includes('rzp_payment_id='))
    ) {
      const hashPart = window.location.hash.split('?')[1] || window.location.hash.slice(1);
      const hashParams = new URLSearchParams(hashPart);
      const fromHash =
        hashParams.get('razorpay_payment_id') || hashParams.get('rzp_payment_id');
      if (fromHash && fromHash.trim().length >= 4) {
        return fromHash.trim();
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Removes Razorpay redirect query parameters cleanly without reloading the page.
 */
export function stripRazorpayParamsFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    [
      'razorpay_payment_id',
      'razorpay_order_id',
      'razorpay_signature',
      'rzp_payment_id',
      'payment_id',
    ].forEach((param) => {
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        changed = true;
      }
    });
    if (changed) {
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore
  }
}

/**
 * Restores document scrolling & removes any lingering Razorpay overlay locks on mobile.
 */
export function unlockMobileScrollAfterRazorpay(): void {
  try {
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.documentElement.style.overflow = '';
  } catch {
    // ignore
  }
}

/**
 * Toggles lightweight checkout mode while Razorpay / UPI / Card 3DS / Net Banking is active:
 * - Clears window.onbeforeunload so redirects never show a "Leave site?" prompt
 * - Pauses heavy CSS marquees and ambient animations to minimize Chrome RAM
 * - Cleanly restores mobile scrolling once payment closes
 */
export function setRazorpayCheckoutPaused(paused: boolean): void {
  try {
    document.body.classList.toggle('rzp-checkout-active', paused);
    if (paused) {
      clearBeforeUnloadHandlers();
      document.querySelectorAll('video').forEach((video) => {
        try {
          video.pause();
        } catch {
          // ignore
        }
      });
    } else {
      unlockMobileScrollAfterRazorpay();
    }
  } catch {
    // ignore
  }
}

export function buildRecoveredOrderLookup(
  orders: Order[],
  paymentId?: string,
  savedOrderId?: string
): Order | null {
  if (savedOrderId) {
    const byId = orders.find((o) => o.id === savedOrderId);
    if (byId) return byId;
  }
  if (paymentId) {
    const clean = paymentId.trim();
    const byPid = orders.find((o) => (o.razorpayPaymentId || '').trim() === clean);
    if (byPid) return byPid;
  }
  return null;
}
