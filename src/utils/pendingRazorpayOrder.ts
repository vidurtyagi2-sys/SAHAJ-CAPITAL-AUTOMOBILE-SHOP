import { CartItem, GstMode, Order, ShippingAddress } from '../types';
import { calculateGstBreakdown } from './gstCalculator';
import {
  SCA_ACTIVE_ORDER_ID_KEY,
  SCA_ACTIVE_ORDER_SNAPSHOT_KEY,
  safeDualGet,
  safeDualRemove,
  safeDualSet,
  safeSessionGet,
  safeSessionRemove,
  stripLargeBase64ForStorage,
} from './safeStorage';

export const PENDING_RAZORPAY_ORDER_KEY = 'pending_razorpay_order';
export const SAHAJ_LAST_PAID_ORDER_KEY = 'sahaj_last_paid_order';
export const SCA_PENDING_ORDER_SUMMARY_KEY = 'sca_pending_order_summary';
const LEGACY_PENDING_RAZORPAY_KEY = 'sahaj_pending_razorpay_checkout_v1';
const COMPLETED_PAYMENT_MAP_KEY = 'sahaj_completed_rzp_orders_v1';
const MAX_PENDING_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_LAST_PAID_AGE_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface LastPaidOrderItem {
  id: string;
  name: string;
  partNumber?: string;
  price: number;
  quantity: number;
}

export interface LastPaidOrderSnapshot {
  orderId: string;
  paymentId: string;
  amount: number;
  total?: number;
  subtotal?: number;
  discount?: number;
  shippingFee?: number;
  paymentMethod?: Order['paymentMethod'];
  paymentMode?: Order['paymentMode'];
  paymentStatus?: Order['paymentStatus'];
  advancePaid?: number;
  codBalanceDue?: number;
  refundDueIfAny?: number;
  invoiceNumber?: string;
  gstMode?: GstMode;
  gstPercent?: number;
  gstAmount?: number;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerStreet?: string;
  customerCity?: string;
  customerState?: string;
  customerPincode?: string;
  items: LastPaidOrderItem[];
  timestamp: number;
}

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

export interface PendingOrderSummary {
  orderId: string;
  total: number;
  date: string;
  customerName: string;
}

export function saveActiveOrderId(orderDocId: string, orderSnapshot?: Order): void {
  const clean = orderDocId.trim();
  if (!clean) return;
  inMemoryActiveOrderId = clean;
  safeDualSet(SCA_ACTIVE_ORDER_ID_KEY, clean);
  if (orderSnapshot) {
    inMemoryActiveOrderSnapshot = orderSnapshot;
    const summary: PendingOrderSummary = {
      orderId: clean,
      total: Math.max(0, Number(orderSnapshot.total) || 0),
      date: orderSnapshot.date || new Date().toISOString(),
      customerName: (orderSnapshot.customer?.fullName || 'Valued Customer').trim().slice(0, 120),
    };
    try {
      safeDualSet(SCA_PENDING_ORDER_SUMMARY_KEY, JSON.stringify(summary));
      safeDualSet(
        SCA_ACTIVE_ORDER_SNAPSHOT_KEY,
        JSON.stringify(stripLargeBase64ForStorage(orderSnapshot))
      );
    } catch {
      // ignore serialization issues
    }
  }
}

export function getPendingOrderSummary(): PendingOrderSummary | null {
  try {
    const raw = safeDualGet(SCA_PENDING_ORDER_SUMMARY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingOrderSummary>;
    if (!parsed || typeof parsed.orderId !== 'string' || !parsed.orderId.trim()) return null;
    return {
      orderId: parsed.orderId.trim(),
      total: Math.max(0, Number(parsed.total) || 0),
      date: typeof parsed.date === 'string' && parsed.date ? parsed.date : new Date().toISOString(),
      customerName:
        typeof parsed.customerName === 'string' && parsed.customerName.trim()
          ? parsed.customerName.trim()
          : 'Valued Customer',
    };
  } catch {
    return null;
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
  safeDualRemove(SCA_PENDING_ORDER_SUMMARY_KEY);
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
    document.body.style.top = '';
    document.body.style.width = '';
    document.body.style.height = '';
    document.body.style.touchAction = '';
    document.documentElement.style.overflow = '';
    document.documentElement.style.height = '';
  } catch {
    // ignore
  }
}

/**
 * Forcefully removes any lingering/crashed Razorpay overlay, iframe, or backdrop
 * from the DOM and restores mobile scrolling so the success screen is immediately usable.
 */
export function forceCleanupRazorpayOverlay(): void {
  try {
    if (typeof document !== 'undefined') {
      document
        .querySelectorAll(
          '.razorpay-container, iframe.razorpay-checkout-frame, .razorpay-backdrop, [class*="razorpay-backdrop"]'
        )
        .forEach((el) => {
          try {
            el.remove();
          } catch {
            // ignore DOM removal errors
          }
        });
      document.body.classList.remove('rzp-checkout-active');
    }
  } catch {
    // ignore
  }
  unlockMobileScrollAfterRazorpay();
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

// ============================================================================
// Guaranteed Payment Success Slip Persistence (`sahaj_last_paid_order` + URL)
// ============================================================================

let inMemoryLastPaidOrder: LastPaidOrderSnapshot | null = null;

export function saveLastPaidOrderToSession(snapshot: LastPaidOrderSnapshot): void {
  const cleanOrderId = String(snapshot.orderId || '').trim();
  if (!cleanOrderId) return;

  const lightweight: LastPaidOrderSnapshot = {
    orderId: cleanOrderId,
    paymentId: String(snapshot.paymentId || '').trim(),
    amount: Math.max(0, Number(snapshot.amount) || 0),
    total: typeof snapshot.total === 'number' ? Math.max(0, snapshot.total) : undefined,
    subtotal: typeof snapshot.subtotal === 'number' ? Math.max(0, snapshot.subtotal) : undefined,
    discount: typeof snapshot.discount === 'number' ? Math.max(0, snapshot.discount) : undefined,
    shippingFee:
      typeof snapshot.shippingFee === 'number' ? Math.max(0, snapshot.shippingFee) : undefined,
    paymentMethod: snapshot.paymentMethod,
    paymentMode: snapshot.paymentMode,
    paymentStatus: snapshot.paymentStatus,
    advancePaid:
      typeof snapshot.advancePaid === 'number' ? Math.max(0, snapshot.advancePaid) : undefined,
    codBalanceDue:
      typeof snapshot.codBalanceDue === 'number' ? Math.max(0, snapshot.codBalanceDue) : undefined,
    refundDueIfAny:
      typeof snapshot.refundDueIfAny === 'number' ? Math.max(0, snapshot.refundDueIfAny) : undefined,
    invoiceNumber: snapshot.invoiceNumber ? String(snapshot.invoiceNumber).trim().slice(0, 64) : undefined,
    gstMode: snapshot.gstMode,
    gstPercent: typeof snapshot.gstPercent === 'number' ? snapshot.gstPercent : undefined,
    gstAmount: typeof snapshot.gstAmount === 'number' ? snapshot.gstAmount : undefined,
    customerName: String(snapshot.customerName || 'Valued Customer').trim().slice(0, 120),
    customerPhone: snapshot.customerPhone ? String(snapshot.customerPhone).trim().slice(0, 30) : undefined,
    customerEmail: snapshot.customerEmail ? String(snapshot.customerEmail).trim().slice(0, 120) : undefined,
    customerStreet: snapshot.customerStreet ? String(snapshot.customerStreet).trim().slice(0, 240) : undefined,
    customerCity: snapshot.customerCity ? String(snapshot.customerCity).trim().slice(0, 80) : undefined,
    customerState: snapshot.customerState ? String(snapshot.customerState).trim().slice(0, 80) : undefined,
    customerPincode: snapshot.customerPincode ? String(snapshot.customerPincode).trim().slice(0, 12) : undefined,
    items: Array.isArray(snapshot.items)
      ? snapshot.items.slice(0, 50).map((item) => ({
          id: String(item.id || ''),
          name: String(item.name || '').slice(0, 180),
          ...(item.partNumber ? { partNumber: String(item.partNumber).slice(0, 60) } : {}),
          price: Math.max(0, Number(item.price) || 0),
          quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
        }))
      : [],
    timestamp: Number(snapshot.timestamp) || Date.now(),
  };

  inMemoryLastPaidOrder = lightweight;
  try {
    safeDualSet(
      SAHAJ_LAST_PAID_ORDER_KEY,
      JSON.stringify(stripLargeBase64ForStorage(lightweight))
    );
  } catch {
    // in-memory fallback remains intact
  }
}

export function loadLastPaidOrderFromSession(): LastPaidOrderSnapshot | null {
  if (inMemoryLastPaidOrder) {
    if (Date.now() - inMemoryLastPaidOrder.timestamp <= MAX_LAST_PAID_AGE_MS) {
      return inMemoryLastPaidOrder;
    }
    inMemoryLastPaidOrder = null;
  }

  try {
    const raw = safeDualGet(SAHAJ_LAST_PAID_ORDER_KEY) || safeSessionGet(SAHAJ_LAST_PAID_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastPaidOrderSnapshot>;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.orderId !== 'string' || !parsed.orderId.trim()) {
      safeDualRemove(SAHAJ_LAST_PAID_ORDER_KEY);
      return null;
    }
    const ts = Number(parsed.timestamp) || Date.now();
    if (Date.now() - ts > MAX_LAST_PAID_AGE_MS) {
      safeDualRemove(SAHAJ_LAST_PAID_ORDER_KEY);
      return null;
    }
    const normalized: LastPaidOrderSnapshot = {
      orderId: parsed.orderId.trim(),
      paymentId: typeof parsed.paymentId === 'string' ? parsed.paymentId.trim() : '',
      amount: Math.max(0, Number(parsed.amount) || 0),
      total: typeof parsed.total === 'number' ? parsed.total : undefined,
      subtotal: typeof parsed.subtotal === 'number' ? parsed.subtotal : undefined,
      discount: typeof parsed.discount === 'number' ? parsed.discount : undefined,
      shippingFee: typeof parsed.shippingFee === 'number' ? parsed.shippingFee : undefined,
      paymentMethod: parsed.paymentMethod,
      paymentMode: parsed.paymentMode,
      paymentStatus: parsed.paymentStatus,
      advancePaid: typeof parsed.advancePaid === 'number' ? parsed.advancePaid : undefined,
      codBalanceDue: typeof parsed.codBalanceDue === 'number' ? parsed.codBalanceDue : undefined,
      refundDueIfAny: typeof parsed.refundDueIfAny === 'number' ? parsed.refundDueIfAny : undefined,
      invoiceNumber: typeof parsed.invoiceNumber === 'string' ? parsed.invoiceNumber : undefined,
      gstMode: parsed.gstMode,
      gstPercent: typeof parsed.gstPercent === 'number' ? parsed.gstPercent : undefined,
      gstAmount: typeof parsed.gstAmount === 'number' ? parsed.gstAmount : undefined,
      customerName:
        typeof parsed.customerName === 'string' && parsed.customerName.trim()
          ? parsed.customerName.trim()
          : 'Valued Customer',
      customerPhone: typeof parsed.customerPhone === 'string' ? parsed.customerPhone : undefined,
      customerEmail: typeof parsed.customerEmail === 'string' ? parsed.customerEmail : undefined,
      customerStreet: typeof parsed.customerStreet === 'string' ? parsed.customerStreet : undefined,
      customerCity: typeof parsed.customerCity === 'string' ? parsed.customerCity : undefined,
      customerState: typeof parsed.customerState === 'string' ? parsed.customerState : undefined,
      customerPincode: typeof parsed.customerPincode === 'string' ? parsed.customerPincode : undefined,
      items: Array.isArray(parsed.items) ? parsed.items : [],
      timestamp: ts,
    };
    inMemoryLastPaidOrder = normalized;
    return normalized;
  } catch {
    return null;
  }
}

export function clearLastPaidOrderFromSession(): void {
  inMemoryLastPaidOrder = null;
  safeDualRemove(SAHAJ_LAST_PAID_ORDER_KEY);
  safeSessionRemove(SAHAJ_LAST_PAID_ORDER_KEY);
}

export function setPaymentSuccessUrlParams(orderId: string): void {
  try {
    if (typeof window === 'undefined') return;
    const cleanOrderId = orderId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!cleanOrderId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('orderSuccess', cleanOrderId);
    url.searchParams.delete('payment_success');
    url.searchParams.delete('orderId');
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
  } catch {
    // ignore history errors
  }
}

export function clearPaymentSuccessUrlParams(): void {
  try {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    let changed = false;
    ['orderSuccess', 'payment_success', 'orderId'].forEach((param) => {
      if (url.searchParams.has(param)) {
        url.searchParams.delete(param);
        changed = true;
      }
    });
    if (changed) {
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore history errors
  }
}

export function extractPaymentSuccessFromUrl(): { isSuccess: boolean; orderId?: string } {
  try {
    if (typeof window === 'undefined') return { isSuccess: false };
    const params = new URLSearchParams(window.location.search);
    const rawOrderSuccess = (params.get('orderSuccess') || '').trim();
    if (rawOrderSuccess && /^[a-zA-Z0-9_-]{3,64}$/.test(rawOrderSuccess)) {
      return { isSuccess: true, orderId: rawOrderSuccess };
    }
    const isSuccess = params.get('payment_success') === '1';
    const rawOrderId = (params.get('orderId') || '').trim();
    const safeOrderId =
      rawOrderId && /^[a-zA-Z0-9_-]{3,64}$/.test(rawOrderId) ? rawOrderId : undefined;
    return { isSuccess, orderId: safeOrderId };
  } catch {
    return { isSuccess: false };
  }
}

export function buildOrderFromLastPaidSnapshot(snap: LastPaidOrderSnapshot): Order {
  const isPartialCod = snap.paymentMethod === 'Partial COD' || snap.paymentMode === 'Partial COD';
  const total = typeof snap.total === 'number' ? snap.total : snap.amount;
  const subtotal = typeof snap.subtotal === 'number' ? snap.subtotal : total;
  const discount = typeof snap.discount === 'number' ? snap.discount : 0;
  const shippingFee = typeof snap.shippingFee === 'number' ? snap.shippingFee : 0;
  const advancePaid =
    typeof snap.advancePaid === 'number' ? snap.advancePaid : isPartialCod ? snap.amount || 150 : total;
  const codBalanceDue =
    typeof snap.codBalanceDue === 'number'
      ? snap.codBalanceDue
      : isPartialCod
        ? Math.max(0, total - advancePaid)
        : 0;
  const refundDueIfAny =
    typeof snap.refundDueIfAny === 'number'
      ? snap.refundDueIfAny
      : isPartialCod
        ? Math.max(0, advancePaid - total)
        : 0;
  const isoDate = new Date(snap.timestamp || Date.now()).toISOString();

  const gstBreakdown = calculateGstBreakdown({
    subtotal,
    discount,
    shippingFee,
    total,
    state: snap.customerState,
    gstMode: snap.gstMode || 'inclusive',
    gstPercent: snap.gstPercent ?? 18,
  });

  return {
    id: snap.orderId,
    invoiceNumber: (snap.invoiceNumber || '').trim() || `INV-${snap.orderId.replace(/^#/, '')}`,
    date: isoDate,
    customer: {
      fullName: snap.customerName || 'Valued Customer',
      phone: snap.customerPhone || '',
      email: snap.customerEmail || '',
      street: snap.customerStreet || '',
      city: snap.customerCity || '',
      state: snap.customerState || '',
      pincode: snap.customerPincode || '',
    },
    items: (snap.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      partNumber: item.partNumber || '',
      price: item.price,
      quantity: item.quantity,
      imageUrl: '',
    })),
    subtotal,
    discount,
    shippingFee,
    total,
    gstMode: gstBreakdown.gstMode,
    gstPercent: gstBreakdown.gstPercent,
    gstAmount: typeof snap.gstAmount === 'number' ? snap.gstAmount : gstBreakdown.gstAmount,
    paymentMethod: snap.paymentMethod || (isPartialCod ? 'Partial COD' : 'Online (Razorpay)'),
    paymentMode: snap.paymentMode || (isPartialCod ? 'Partial COD' : 'Full Prepaid'),
    paymentStatus: snap.paymentStatus || (isPartialCod ? 'Partial Paid' : 'Paid'),
    advancePaid,
    codBalanceDue,
    refundDueIfAny,
    orderStatus: 'confirmed',
    status: 'Confirmed',
    razorpayPaymentId: snap.paymentId || undefined,
    razorpay_payment_id: snap.paymentId || undefined,
    transactionRef: snap.paymentId
      ? isPartialCod
        ? `RZP-ADV: ${snap.paymentId}`
        : `RZP: ${snap.paymentId}`
      : undefined,
    paidAt: isoDate,
    statusHistory: [
      {
        status: 'confirmed',
        title: isPartialCod ? 'Partial COD Confirmed (₹150 Token Paid)' : 'Payment Confirmed',
        timestamp: isoDate,
        description: snap.paymentId
          ? `Payment verified via Razorpay · Payment ID: ${snap.paymentId}`
          : 'Payment verified and confirmed via Razorpay.',
        done: true,
      },
    ],
  };
}

export function snapshotFromConfirmedOrder(order: Order): LastPaidOrderSnapshot {
  const isPartialCod = order.paymentMethod === 'Partial COD' || order.paymentMode === 'Partial COD';
  const amountPaid = isPartialCod ? order.advancePaid ?? 150 : order.total;
  const gstBreakdown = calculateGstBreakdown({
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    total: order.total,
    state: order.customer?.state,
    gstMode: order.gstMode || 'inclusive',
    gstPercent: order.gstPercent ?? 18,
  });
  return {
    orderId: order.id,
    paymentId: (order.razorpayPaymentId || order.razorpay_payment_id || '').trim(),
    amount: amountPaid,
    total: order.total,
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    paymentMethod: order.paymentMethod,
    paymentMode: order.paymentMode,
    paymentStatus: order.paymentStatus,
    advancePaid: order.advancePaid,
    codBalanceDue: order.codBalanceDue,
    refundDueIfAny: order.refundDueIfAny,
    invoiceNumber: order.invoiceNumber?.trim() || `INV-${order.id.replace(/^#/, '')}`,
    gstMode: order.gstMode || gstBreakdown.gstMode,
    gstPercent: order.gstPercent ?? gstBreakdown.gstPercent,
    gstAmount: typeof order.gstAmount === 'number' ? order.gstAmount : gstBreakdown.gstAmount,
    customerName: order.customer?.fullName || 'Valued Customer',
    customerPhone: order.customer?.phone,
    customerEmail: order.customer?.email,
    customerStreet: order.customer?.street,
    customerCity: order.customer?.city,
    customerState: order.customer?.state,
    customerPincode: order.customer?.pincode,
    items: (order.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      partNumber: item.partNumber,
      price: item.price,
      quantity: item.quantity,
    })),
    timestamp: Date.now(),
  };
}
