import { CartItem, Order, ShippingAddress } from '../types';
import {
  SCA_ACTIVE_ORDER_ID_KEY,
  SCA_ACTIVE_ORDER_SNAPSHOT_KEY,
  safeDualGet,
  safeDualRemove,
  safeDualSet,
  stripLargeBase64ForStorage,
} from './safeStorage';

export const PENDING_RAZORPAY_ORDER_KEY = 'pending_razorpay_order';
const LEGACY_PENDING_RAZORPAY_KEY = 'sahaj_pending_razorpay_checkout_v1';
const COMPLETED_PAYMENT_MAP_KEY = 'sahaj_completed_rzp_orders_v1';
const MAX_PENDING_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface PendingRazorpayCheckout {
  attemptId: string;
  pendingOrderId: string;
  orderId: string;
  razorpayOrderId?: string;
  order_id?: string;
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
let inMemoryActiveOrderId: string | null = null;
let inMemoryActiveOrderSnapshot: Order | null = null;
const inMemoryCompletedPayments = new Map<string, string>();

/**
 * Explicitly clears window.onbeforeunload without registering any beforeunload listener,
 * ensuring UPI app switches, Card 3DS OTP pages, and Net Banking redirects never trigger
 * a browser "Leave site?" warning or freeze mobile Chrome/Safari.
 */
export function clearBeforeUnloadHandlers(): void {
  try {
    if (typeof window !== 'undefined') {
      window.onbeforeunload = null;
    }
  } catch {
    // ignore
  }
}

/**
 * Automatically disables window.onbeforeunload on mobile viewports (< 768px)
 * so switching to GPay / PhonePe / Paytm never triggers a browser prompt.
 */
export function disableBeforeUnloadOnMobile(): void {
  try {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      window.onbeforeunload = null;
    }
  } catch {
    // ignore
  }
}

export function generateCheckoutOrderId(): string {
  return `SCA-ORD-${Math.floor(100000 + Math.random() * 900000)}`;
}

// ============================================================================
// Active Order ID Tracking (`sca_active_order_id`) for Mobile Tab Reload Recovery
// ============================================================================

export function saveActiveOrderId(orderDocId: string, orderSnapshot?: Order): void {
  const clean = orderDocId.trim();
  if (!clean) return;
  inMemoryActiveOrderId = clean;
  safeDualSet(SCA_ACTIVE_ORDER_ID_KEY, clean);
  if (orderSnapshot) {
    inMemoryActiveOrderSnapshot = orderSnapshot;
    try {
      safeDualSet(
        SCA_ACTIVE_ORDER_SNAPSHOT_KEY,
        JSON.stringify(stripLargeBase64ForStorage(orderSnapshot))
      );
    } catch {
      // ignore serialization issues
    }
  }
}

export function getActiveOrderId(): string | null {
  if (inMemoryActiveOrderId) return inMemoryActiveOrderId;
  const fromStorage = safeDualGet(SCA_ACTIVE_ORDER_ID_KEY);
  if (fromStorage && fromStorage.trim()) {
    inMemoryActiveOrderId = fromStorage.trim();
    return inMemoryActiveOrderId;
  }
  return null;
}

export function getActiveOrderSnapshot(): Order | null {
  if (inMemoryActiveOrderSnapshot) return inMemoryActiveOrderSnapshot;
  try {
    const raw = safeDualGet(SCA_ACTIVE_ORDER_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Order;
    if (parsed && typeof parsed === 'object' && parsed.id) {
      inMemoryActiveOrderSnapshot = parsed;
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearActiveOrderId(): void {
  inMemoryActiveOrderId = null;
  inMemoryActiveOrderSnapshot = null;
  safeDualRemove(SCA_ACTIVE_ORDER_ID_KEY);
  safeDualRemove(SCA_ACTIVE_ORDER_SNAPSHOT_KEY);
}

// ============================================================================
// Pending Razorpay Checkout Payload Persistence
// ============================================================================

export function savePendingRazorpayCheckout(
  data: Omit<
    PendingRazorpayCheckout,
    'attemptId' | 'pendingOrderId' | 'orderId' | 'timestamp' | 'createdAt' | 'status'
  > & {
    pendingOrderId?: string;
    orderId?: string;
    razorpayOrderId?: string;
    order_id?: string;
  }
): PendingRazorpayCheckout {
  const resolvedOrderId =
    (data.pendingOrderId || data.orderId || '').trim() || generateCheckoutOrderId();
  const resolvedRazorpayOrderId = (data.razorpayOrderId || data.order_id || '').trim() || undefined;
  const now = Date.now();
  const record: PendingRazorpayCheckout = {
    ...data,
    pendingOrderId: resolvedOrderId,
    orderId: resolvedOrderId,
    ...(resolvedRazorpayOrderId
      ? { razorpayOrderId: resolvedRazorpayOrderId, order_id: resolvedRazorpayOrderId }
      : {}),
    attemptId: `ATT-${now}-${Math.floor(1000 + Math.random() * 9000)}`,
    timestamp: now,
    createdAt: now,
    status: 'awaiting_payment',
  };
  inMemoryPendingCheckout = record;
  safeDualSet(PENDING_RAZORPAY_ORDER_KEY, JSON.stringify(stripLargeBase64ForStorage(record)));
  safeDualRemove(LEGACY_PENDING_RAZORPAY_KEY);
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
    const raw =
      safeDualGet(PENDING_RAZORPAY_ORDER_KEY) || safeDualGet(LEGACY_PENDING_RAZORPAY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRazorpayCheckout;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cart) || !parsed.customer) {
      safeDualRemove(PENDING_RAZORPAY_ORDER_KEY);
      safeDualRemove(LEGACY_PENDING_RAZORPAY_KEY);
      return null;
    }
    const ts = Number(parsed.timestamp || parsed.createdAt) || 0;
    if (Date.now() - ts > MAX_PENDING_AGE_MS) {
      safeDualRemove(PENDING_RAZORPAY_ORDER_KEY);
      safeDualRemove(LEGACY_PENDING_RAZORPAY_KEY);
      return null;
    }
    const resolvedOrderId = (parsed.pendingOrderId || parsed.orderId || '').trim() || generateCheckoutOrderId();
    const resolvedRazorpayOrderId = (parsed.razorpayOrderId || parsed.order_id || '').trim() || undefined;
    const normalized: PendingRazorpayCheckout = {
      ...parsed,
      pendingOrderId: resolvedOrderId,
      orderId: resolvedOrderId,
      ...(resolvedRazorpayOrderId
        ? { razorpayOrderId: resolvedRazorpayOrderId, order_id: resolvedRazorpayOrderId }
        : {}),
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
  safeDualSet(PENDING_RAZORPAY_ORDER_KEY, JSON.stringify(stripLargeBase64ForStorage(updated)));
  return updated;
}

export function clearPendingRazorpayCheckout(): void {
  inMemoryPendingCheckout = null;
  safeDualRemove(PENDING_RAZORPAY_ORDER_KEY);
  safeDualRemove(LEGACY_PENDING_RAZORPAY_KEY);
}

export function recordCompletedRazorpayPayment(paymentId: string, orderId: string): void {
  const cleanPid = paymentId.trim();
  if (!cleanPid || !orderId) return;
  inMemoryCompletedPayments.set(cleanPid, orderId);
  try {
    const raw = safeDualGet(COMPLETED_PAYMENT_MAP_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[cleanPid] = orderId;
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys.slice(0, keys.length - 40).forEach((k) => delete map[k]);
    }
    safeDualSet(COMPLETED_PAYMENT_MAP_KEY, JSON.stringify(map));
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
    const raw = safeDualGet(COMPLETED_PAYMENT_MAP_KEY);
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
 * Extracts `?order_confirmed=<order_id>` (and optional `payment_id`) after a
 * Razorpay hosted redirect callback lands back on the storefront.
 */
export function extractOrderConfirmedFromUrl(): { orderId: string; paymentId?: string } | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const rawOrderId = (searchParams.get('order_confirmed') || '').trim();
    if (!rawOrderId || !/^[a-zA-Z0-9_-]{3,64}$/.test(rawOrderId)) {
      return null;
    }
    const rawPaymentId = (
      searchParams.get('payment_id') ||
      searchParams.get('razorpay_payment_id') ||
      ''
    ).trim();
    return {
      orderId: rawOrderId,
      ...(rawPaymentId && /^[a-zA-Z0-9_]{4,64}$/.test(rawPaymentId)
        ? { paymentId: rawPaymentId }
        : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Extracts `?payment_failed=...` when Razorpay mobile redirect checkout fails or is cancelled.
 */
export function extractPaymentFailedFromUrl(): string | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const raw = (searchParams.get('payment_failed') || '').trim();
    return raw ? raw.slice(0, 40) : null;
  } catch {
    return null;
  }
}

/**
 * Removes Razorpay redirect & confirmation query parameters cleanly without reloading the page.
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
      'order_confirmed',
      'payment_failed',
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
 * Toggles lightweight checkout mode while Checkout / Razorpay / UPI / Card 3DS / Net Banking is active:
 * - Clears window.onbeforeunload so redirects never show a "Leave site?" prompt
 * - Pauses heavy CSS marquees, videos, and ambient animations to minimize mobile Chrome RAM
 * - Cleanly restores mobile scrolling once checkout closes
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
    const byPid = orders.find(
      (o) =>
        (o.razorpayPaymentId || '').trim() === clean ||
        (o.razorpay_payment_id || '').trim() === clean
    );
    if (byPid) return byPid;
  }
  return null;
}
