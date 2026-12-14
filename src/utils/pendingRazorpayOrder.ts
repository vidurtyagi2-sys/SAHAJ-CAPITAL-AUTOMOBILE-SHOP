import { CartItem, Order, ShippingAddress } from '../types';

const PENDING_RAZORPAY_KEY = 'sahaj_pending_razorpay_checkout_v1';
const COMPLETED_PAYMENT_MAP_KEY = 'sahaj_completed_rzp_orders_v1';
const MAX_PENDING_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface PendingRazorpayCheckout {
  attemptId: string;
  orderId: string;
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

export function generateCheckoutOrderId(): string {
  return `SCA-ORD-${Math.floor(100000 + Math.random() * 900000)}`;
}

export function savePendingRazorpayCheckout(
  data: Omit<PendingRazorpayCheckout, 'attemptId' | 'createdAt' | 'status' | 'orderId'> & {
    orderId?: string;
  }
): PendingRazorpayCheckout {
  const orderId = (data.orderId || '').trim() || generateCheckoutOrderId();
  const record: PendingRazorpayCheckout = {
    ...data,
    orderId,
    attemptId: `ATT-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
    createdAt: Date.now(),
    status: 'awaiting_payment',
  };
  try {
    localStorage.setItem(PENDING_RAZORPAY_KEY, JSON.stringify(record));
  } catch (err) {
    console.warn('[CheckoutRecovery] Unable to persist pending Razorpay checkout:', err);
  }
  return record;
}

export function loadPendingRazorpayCheckout(): PendingRazorpayCheckout | null {
  try {
    const raw = localStorage.getItem(PENDING_RAZORPAY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRazorpayCheckout;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cart) || !parsed.customer) {
      localStorage.removeItem(PENDING_RAZORPAY_KEY);
      return null;
    }
    if (Date.now() - (Number(parsed.createdAt) || 0) > MAX_PENDING_AGE_MS) {
      localStorage.removeItem(PENDING_RAZORPAY_KEY);
      return null;
    }
    return parsed;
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
  try {
    localStorage.setItem(PENDING_RAZORPAY_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function clearPendingRazorpayCheckout(): void {
  try {
    localStorage.removeItem(PENDING_RAZORPAY_KEY);
  } catch {
    // ignore
  }
}

export function recordCompletedRazorpayPayment(paymentId: string, orderId: string): void {
  const cleanPid = paymentId.trim();
  if (!cleanPid || !orderId) return;
  try {
    const raw = localStorage.getItem(COMPLETED_PAYMENT_MAP_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[cleanPid] = orderId;
    // Keep last 40 completed payment mappings
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys.slice(0, keys.length - 40).forEach((k) => delete map[k]);
    }
    localStorage.setItem(COMPLETED_PAYMENT_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getCompletedOrderIdForPayment(paymentId: string): string | null {
  const cleanPid = paymentId.trim();
  if (!cleanPid) return null;
  try {
    const raw = localStorage.getItem(COMPLETED_PAYMENT_MAP_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[cleanPid] === 'string' ? map[cleanPid] : null;
  } catch {
    return null;
  }
}

/**
 * Extracts a Razorpay payment ID if the mobile browser redirected back with
 * query parameters or hash parameters (e.g. ?razorpay_payment_id=pay_xxx).
 */
export function extractRazorpayPaymentIdFromUrl(): string | null {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const fromSearch =
      searchParams.get('razorpay_payment_id') || searchParams.get('rzp_payment_id');
    if (fromSearch && fromSearch.trim().length >= 4) {
      return fromSearch.trim();
    }

    if (window.location.hash && window.location.hash.includes('razorpay_payment_id=')) {
      const hashPart = window.location.hash.split('?')[1] || window.location.hash.slice(1);
      const hashParams = new URLSearchParams(hashPart);
      const fromHash = hashParams.get('razorpay_payment_id');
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
    ['razorpay_payment_id', 'razorpay_order_id', 'razorpay_signature', 'rzp_payment_id'].forEach(
      (param) => {
        if (url.searchParams.has(param)) {
          url.searchParams.delete(param);
          changed = true;
        }
      }
    );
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
 * Toggles the lightweight checkout mode CSS class on document.body so heavy CSS marquees
 * and ambient animations pause while Razorpay / UPI app redirect is active.
 */
export function setRazorpayCheckoutPaused(paused: boolean): void {
  try {
    document.body.classList.toggle('rzp-checkout-active', paused);
    if (!paused) {
      unlockMobileScrollAfterRazorpay();
    }
  } catch {
    // ignore
  }
}

export function buildRecoveredOrderLookup(orders: Order[], paymentId?: string, savedOrderId?: string): Order | null {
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
