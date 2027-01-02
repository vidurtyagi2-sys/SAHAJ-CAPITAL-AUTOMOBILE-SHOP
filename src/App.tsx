import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { HomeBannerSlider } from './components/HomeBannerSlider';
import { BikeBrandMarquee } from './components/BikeBrandMarquee';
import { HeroSection } from './components/HeroSection';
import { CatalogSection } from './components/CatalogSection';
import { OemBrandsMarquee } from './components/OemBrandsMarquee';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';

const AboutUsSection = lazy(() =>
  import('./components/AboutUsSection').then((m) => ({ default: m.AboutUsSection }))
);
const WhyChooseUsSection = lazy(() =>
  import('./components/WhyChooseUsSection').then((m) => ({ default: m.WhyChooseUsSection }))
);
const OurTeamSection = lazy(() =>
  import('./components/OurTeamSection').then((m) => ({ default: m.OurTeamSection }))
);
const BlogSection = lazy(() =>
  import('./components/BlogSection').then((m) => ({ default: m.BlogSection }))
);
const ReturnsExchangesSection = lazy(() =>
  import('./components/ReturnsExchangesSection').then((m) => ({ default: m.ReturnsExchangesSection }))
);
const CheckoutModal = lazy(() =>
  import('./components/CheckoutModal').then((m) => ({ default: m.CheckoutModal }))
);
import type { CheckoutConfirmPayload } from './components/CheckoutModal';
import { CheckoutSuccessView } from './components/checkout/CheckoutSuccessView';
const TrackOrderModal = lazy(() =>
  import('./components/TrackOrderModal').then((m) => ({ default: m.TrackOrderModal }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const AdminLoginModal = lazy(() =>
  import('./components/AdminLoginModal').then((m) => ({ default: m.AdminLoginModal }))
);
const InvoiceModal = lazy(() =>
  import('./components/InvoiceModal').then((m) => ({ default: m.InvoiceModal }))
);
const CustomerAuthModal = lazy(() =>
  import('./components/CustomerAuthModal').then((m) => ({ default: m.CustomerAuthModal }))
);
const CustomerPortalModal = lazy(() =>
  import('./components/CustomerPortalModal').then((m) => ({ default: m.CustomerPortalModal }))
);
const PoliciesModal = lazy(() =>
  import('./components/PoliciesModal').then((m) => ({ default: m.PoliciesModal }))
);
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { LiveVisitorsProvider } from './context/LiveVisitorsContext';
import { SparePart, Order, BlogPost } from './types';
import { ALL_POLICIES, PolicyTab } from './data/policiesData';
import {
  ShoppingBag,
  ArrowUp,
  ArrowLeft,
  Clock,
  Wrench,
  X as CloseIcon,
  RefreshCw,
  AlertCircle,
  MessageCircle,
} from 'lucide-react';
import { resolvePublicAssetUrl } from './utils/imageUrl';
import { calculateGstBreakdown } from './utils/gstCalculator';
import {
  buildBlogPath,
  buildCategoryPath,
  buildProductJsonLd,
  buildProductPath,
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_TITLE,
  findCategoryBySlug,
  findProductBySlug,
  parseStoreRoute,
  policyTabToPath,
  pushCleanPath,
  updateDocumentSeo,
} from './utils/seoRoutes';
import {
  buildOrderFromLastPaidSnapshot,
  buildRecoveredOrderLookup,
  clearActiveOrderId,
  clearLastPaidOrderFromSession,
  clearPaymentSuccessUrlParams,
  clearPendingRazorpayCheckout,
  disableBeforeUnloadOnMobile,
  extractOrderConfirmedFromUrl,
  extractPaymentFailedFromUrl,
  extractPaymentSuccessFromUrl,
  extractRazorpayPaymentIdFromUrl,
  forceCleanupRazorpayOverlay,
  getActiveOrderId,
  getActiveOrderSnapshot,
  getCompletedOrderIdForPayment,
  getPendingOrderSummary,
  loadLastPaidOrderFromSession,
  loadPendingRazorpayCheckout,
  saveLastPaidOrderToSession,
  setPaymentSuccessUrlParams,
  setRazorpayCheckoutPaused,
  snapshotFromConfirmedOrder,
  stripRazorpayParamsFromUrl,
} from './utils/pendingRazorpayOrder';
import { API_BASE } from './utils/apiBase';
import { markOrderEmailSent, sendOrderConfirmationEmail } from './utils/orderEmail';
import { triggerOrderSmsWebhook } from './utils/orderWebhook';

function getInitialPaymentSuccessOrder(): Order | null {
  if (typeof window === 'undefined') return null;
  if (extractOrderConfirmedFromUrl()?.orderId || extractPaymentFailedFromUrl()) {
    return null;
  }
  const sessionSnap = loadLastPaidOrderFromSession();
  if (sessionSnap) {
    return buildOrderFromLastPaidSnapshot(sessionSnap);
  }
  const urlSuccess = extractPaymentSuccessFromUrl();
  if (urlSuccess.isSuccess) {
    const orderId = urlSuccess.orderId || 'CONFIRMED-ORDER';
    const activeSnap = getActiveOrderSnapshot();
    if (activeSnap && (!urlSuccess.orderId || activeSnap.id === urlSuccess.orderId)) {
      return {
        ...activeSnap,
        status: 'Confirmed',
        orderStatus: 'confirmed',
        paymentStatus: activeSnap.paymentMethod === 'Partial COD' ? 'Partial Paid' : 'Paid',
      };
    }
    const summary = getPendingOrderSummary();
    const matchesSummary = summary && (!urlSuccess.orderId || summary.orderId === urlSuccess.orderId);
    const parsedTs = matchesSummary ? Date.parse(summary.date) : NaN;
    return buildOrderFromLastPaidSnapshot({
      orderId,
      paymentId: extractRazorpayPaymentIdFromUrl() || '',
      amount: matchesSummary ? summary.total : 0,
      total: matchesSummary ? summary.total : 0,
      customerName: matchesSummary ? summary.customerName : 'Valued Customer',
      items: [],
      timestamp: Number.isFinite(parsedTs) ? parsedTs : Date.now(),
    });
  }
  return null;
}

type PaymentConfirmStatus = 'idle' | 'confirming' | 'no_payment' | 'unknown';

const PAYMENT_CONFIRM_POLL_INTERVAL_MS = 6000;
const PAYMENT_CONFIRM_MAX_DURATION_MS = 120_000;
const ACTIVE_RAZORPAY_POLL_MAX_DURATION_MS = 600_000;
const RECOVERY_MIN_BURST_GAP_MS = 1200;
const RZP_ORDER_ID_REGEX = /^order_[a-zA-Z0-9]{6,40}$/;

function getInitialPendingConfirmState(): {
  status: PaymentConfirmStatus;
  rzpOrderId: string | null;
  storeOrderId: string | null;
} {
  if (typeof window === 'undefined') {
    return { status: 'idle', rzpOrderId: null, storeOrderId: null };
  }
  if (getInitialPaymentSuccessOrder() || extractOrderConfirmedFromUrl()?.orderId) {
    return { status: 'idle', rzpOrderId: null, storeOrderId: null };
  }
  const pending = loadPendingRazorpayCheckout();
  const rzpOrderId = (pending?.razorpayOrderId || pending?.order_id || '').trim();
  if (pending && RZP_ORDER_ID_REGEX.test(rzpOrderId)) {
    return {
      status: 'confirming',
      rzpOrderId,
      storeOrderId: (pending.pendingOrderId || pending.orderId || getActiveOrderId() || '').trim() || null,
    };
  }
  return { status: 'idle', rzpOrderId: null, storeOrderId: null };
}

export type StorePageView = 'home' | 'about' | 'why-us' | 'team' | 'returns' | 'blog';

const DEDICATED_PAGE_TABS: Array<{ id: Exclude<StorePageView, 'home'>; label: string }> = [
  { id: 'about', label: 'About Us' },
  { id: 'why-us', label: 'Why Choose Us' },
  { id: 'team', label: 'Our Team' },
  { id: 'returns', label: 'Returns & Exchanges' },
  { id: 'blog', label: 'Blog' },
];

function StorefrontApp() {
  const {
    adminMode,
    setAdminMode,
    products,
    categories,
    selectedCategory,
    setSelectedCategory,
    cart,
    clearCart,
    orders,
    confirmDraftOrderPayment,
    fetchOrderById,
    settings,
    currentUser,
    firebaseState,
    staffSession,
  } = useStore();

  const [activePage, setActivePage] = useState<StorePageView>('home');
  const [selectedProduct, setSelectedProduct] = useState<SparePart | null>(null);
  const [activeBlogSlug, setActiveBlogSlug] = useState<string | null>(null);
  const [activeBlogPost, setActiveBlogPost] = useState<BlogPost | null>(null);
  const [pendingRouteProductSlug, setPendingRouteProductSlug] = useState<string | null>(null);
  const [pendingRouteCategorySlug, setPendingRouteCategorySlug] = useState<string | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [recoveredOrder, setRecoveredOrder] = useState<Order | null>(() =>
    getInitialPaymentSuccessOrder()
  );
  // Standalone confirmation slip renders directly without mounting CheckoutModal or Razorpay
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [isRazorpayActive, setIsRazorpayActive] = useState(false);
  const [resumedDraftOrder, setResumedDraftOrder] = useState<Order | null>(null);
  const [activeRecoveryBannerOrder, setActiveRecoveryBannerOrder] = useState<Order | null>(null);
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const confirmDraftOrderPaymentRef = useRef(confirmDraftOrderPayment);
  confirmDraftOrderPaymentRef.current = confirmDraftOrderPayment;
  const fetchOrderByIdRef = useRef(fetchOrderById);
  fetchOrderByIdRef.current = fetchOrderById;
  const clearCartRef = useRef(clearCart);
  clearCartRef.current = clearCart;
  const isRazorpayActiveRef = useRef(isRazorpayActive);
  isRazorpayActiveRef.current = isRazorpayActive;
  const isCheckoutOpenRef = useRef(isCheckoutOpen);
  isCheckoutOpenRef.current = isCheckoutOpen;
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isCustomerAuthOpen, setIsCustomerAuthOpen] = useState(false);
  const [isCustomerPortalOpen, setIsCustomerPortalOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [policiesModalTab, setPoliciesModalTab] = useState<PolicyTab | null>(null);
  const [paymentFailedNotice, setPaymentFailedNotice] = useState<string | null>(null);
  const initialConfirmStateRef = useRef(getInitialPendingConfirmState());
  const [paymentConfirmStatus, setPaymentConfirmStatus] = useState<PaymentConfirmStatus>(
    () => initialConfirmStateRef.current.status
  );
  const [paymentConfirmRzpOrderId, setPaymentConfirmRzpOrderId] = useState<string | null>(
    () => initialConfirmStateRef.current.rzpOrderId
  );
  const [paymentConfirmStoreOrderId, setPaymentConfirmStoreOrderId] = useState<string | null>(
    () => initialConfirmStateRef.current.storeOrderId
  );
  const [paymentConfirmAttemptToken, setPaymentConfirmAttemptToken] = useState(0);
  const paymentConfirmStatusRef = useRef<PaymentConfirmStatus>(paymentConfirmStatus);
  paymentConfirmStatusRef.current = paymentConfirmStatus;
  const pollTimerRef = useRef<number | null>(null);
  const pollStartedAtRef = useRef<number | null>(null);
  const lastRecoveryCheckAtRef = useRef<number>(0);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const isApplyingPopStateRef = useRef(false);
  const inFlightRecoveryOrderIdRef = useRef<string | null>(null);
  const inFlightConfirmedOrderIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const recoveredOrderRef = useRef<Order | null>(recoveredOrder);
  recoveredOrderRef.current = recoveredOrder;

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const hasUrlPaymentSuccess = extractPaymentSuccessFromUrl().isSuccess;
  // Strictly stop & unmount ALL sliding photos, running logos, marquees, Navbar, catalog & footer
  // on BOTH mobile and laptop from Checkout open -> Pay Now -> Razorpay -> Order ID generation ->
  // Confirmation Slip, until the user explicitly clicks Back to Home (or cancels checkout).
  const isCheckoutMediaPaused =
    isCheckoutOpen ||
    isRazorpayActive ||
    Boolean(recoveredOrder) ||
    hasUrlPaymentSuccess ||
    paymentConfirmStatus !== 'idle';
  const isCheckoutIsolated = isCheckoutMediaPaused;
  const isConfirmationScreenActive = Boolean(recoveredOrder);

  const openCheckoutIsolated = () => {
    setRazorpayCheckoutPaused(true);
    setIsCheckoutOpen(true);
  };

  useEffect(() => {
    const updateViewport = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  // Pause heavy storefront animations, marquees, banner slides, videos & live visitor listeners whenever checkout/Razorpay is open
  useEffect(() => {
    setRazorpayCheckoutPaused(isCheckoutMediaPaused);
  }, [isCheckoutMediaPaused]);

  // Immediately close all extra modals when Razorpay payment popup opens to minimize mobile browser memory usage
  useEffect(() => {
    if (!isRazorpayActive) return;
    setIsCartOpen(false);
    setSelectedProduct(null);
    setIsTrackOrderOpen(false);
    setIsCustomerAuthOpen(false);
    setIsCustomerPortalOpen(false);
    setPoliciesModalTab(null);
    setInvoiceOrder(null);
    setIsAdminLoginOpen(false);
  }, [isRazorpayActive]);

  const isEditableOrAllowedTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('input, textarea, select, [contenteditable="true"], .allow-text-select')
    );
  };

  const handleStorefrontContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isEditableOrAllowedTarget(e.target)) return;
    e.preventDefault();
  };

  const handleStorefrontDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.tagName === 'IMG' || !isEditableOrAllowedTarget(target)) {
      e.preventDefault();
    }
  };

  const handleStorefrontCopy = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (isEditableOrAllowedTarget(e.target)) return;
    e.preventDefault();
  };

  // Disable window.onbeforeunload automatically on mobile viewports (< 768px)
  useEffect(() => {
    disableBeforeUnloadOnMobile();
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Clean up legacy Razorpay redirect query params ONLY AFTER recoveredOrder has been committed to React state
  useEffect(() => {
    if (recoveredOrder) {
      if (extractOrderConfirmedFromUrl() || extractRazorpayPaymentIdFromUrl()) {
        stripRazorpayParamsFromUrl();
      }
    }
  }, [recoveredOrder]);

  useEffect(() => {
    if (paymentFailedNotice && extractPaymentFailedFromUrl()) {
      stripRazorpayParamsFromUrl();
    }
  }, [paymentFailedNotice]);

  // Step C: Mobile Tab Reload Recovery & Post-Redirect Payment Reconciliation
  useEffect(() => {
    let cancelled = false;

    const checkReturnedPayment = async (isInitialLoad: boolean) => {
      if (isInitialLoad) {
        disableBeforeUnloadOnMobile();
      }

      const urlConfirmedOrder = extractOrderConfirmedFromUrl();
      const urlPaymentFailed = extractPaymentFailedFromUrl();
      const urlPaymentId = extractRazorpayPaymentIdFromUrl();
      const pending = loadPendingRazorpayCheckout();
      const activeOrderId = getActiveOrderId();

      // If ?orderSuccess=<orderId> (or legacy ?payment_success=1) or sahaj_last_paid_order is active
      // (and we are not arriving from a fresh ?order_confirmed= / ?payment_failed= redirect),
      // immediately mount standalone ultra-lightweight CheckoutSuccessView (never CheckoutModal)
      // and hydrate full order details only if we have a minimal placeholder.
      const urlPaymentSuccess = extractPaymentSuccessFromUrl();
      const sessionLastPaid = loadLastPaidOrderFromSession();
      if (!urlConfirmedOrder?.orderId && !urlPaymentFailed && (urlPaymentSuccess.isSuccess || sessionLastPaid)) {
        const targetId = sessionLastPaid?.orderId || urlPaymentSuccess.orderId;
        if (!recoveredOrderRef.current) {
          const restored = sessionLastPaid
            ? buildOrderFromLastPaidSnapshot(sessionLastPaid)
            : getInitialPaymentSuccessOrder();
          if (restored && isMountedRef.current) {
            setRecoveredOrder(restored);
            setIsCheckoutOpen(false);
            setIsRazorpayActive(false);
          }
        }
        if (targetId && (!sessionLastPaid || sessionLastPaid.amount === 0)) {
          const existingLocal = buildRecoveredOrderLookup(ordersRef.current, undefined, targetId);
          if (existingLocal && isMountedRef.current) {
            saveLastPaidOrderToSession(snapshotFromConfirmedOrder(existingLocal));
            setRecoveredOrder(existingLocal);
          } else {
            try {
              const fromDb = await fetchOrderByIdRef.current(targetId);
              if (fromDb && isMountedRef.current) {
                saveLastPaidOrderToSession(snapshotFromConfirmedOrder(fromDb));
                setRecoveredOrder(fromDb);
              }
            } catch {
              // Keep displaying current standalone CheckoutSuccessView slip cleanly
            }
          }
        }
        return;
      }

      // Never interfere with an already-open Payment Confirmation Slip
      if (recoveredOrderRef.current && !urlConfirmedOrder?.orderId && !urlPaymentFailed) {
        return;
      }

      // 0. Razorpay Mobile Hosted Redirect Callback Return (`?order_confirmed=<order_id>&payment_id=<razorpay_payment_id>`)
      if (urlConfirmedOrder?.orderId) {
        const confirmedId = urlConfirmedOrder.orderId;
        if (inFlightConfirmedOrderIdRef.current === confirmedId) {
          return;
        }
        inFlightConfirmedOrderIdRef.current = confirmedId;
        const returnedPaymentId = urlConfirmedOrder.paymentId || '';
        try {

        let serverOrder: Order | null = null;
        let serverNotifications: {
          smsSent?: boolean;
          emailSent?: boolean;
          customerEmailSent?: boolean;
          ownerEmailSent?: boolean;
        } = {};

        // 0a. Fetch authoritative confirmed order receipt from backend `GET /api/orders/:orderId`
        try {
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = controller ? window.setTimeout(() => controller.abort(), 8000) : null;
          try {
            const queryStr = returnedPaymentId
              ? `?payment_id=${encodeURIComponent(returnedPaymentId)}`
              : '';
            const apiRes = await fetch(
              `${API_BASE}/api/orders/${encodeURIComponent(confirmedId)}${queryStr}`,
              {
                method: 'GET',
                headers: { Accept: 'application/json' },
                ...(controller ? { signal: controller.signal } : {}),
              }
            );
            if (apiRes.ok) {
              const apiData = (await apiRes.json().catch(() => ({}))) as {
                found?: boolean;
                order?: Order;
                notifications?: {
                  smsSent?: boolean;
                  emailSent?: boolean;
                  customerEmailSent?: boolean;
                  ownerEmailSent?: boolean;
                };
              };
              if (apiData?.found && apiData.order) {
                serverOrder = apiData.order;
                serverNotifications = apiData.notifications || {};
              }
            }
          } finally {
            if (timer !== null) window.clearTimeout(timer);
          }
        } catch (orderFetchErr) {
          console.warn('[OrderConfirmed] GET /api/orders/:orderId fallback to local/Firestore:', orderFetchErr);
        }

        const existingLocal = buildRecoveredOrderLookup(
          ordersRef.current,
          returnedPaymentId,
          confirmedId
        );
        let fetchedFromDb: Order | null = serverOrder || existingLocal;
        if (!fetchedFromDb) {
          try {
            fetchedFromDb =
              (await fetchOrderByIdRef.current(confirmedId)) ||
              (await fetchOrderByIdRef.current(`${confirmedId}-RZP`)) ||
              getActiveOrderSnapshot();
          } catch (dbFetchErr) {
            console.warn('[OrderConfirmed] Firestore order lookup fallback:', dbFetchErr);
            fetchedFromDb = getActiveOrderSnapshot();
          }
        }

        let finalConfirmedOrder: Order | null = fetchedFromDb;

        if (
          serverNotifications.emailSent ||
          serverNotifications.customerEmailSent ||
          serverNotifications.ownerEmailSent
        ) {
          markOrderEmailSent(confirmedId, {
            customerSent: serverNotifications.customerEmailSent,
            ownerSent: serverNotifications.ownerEmailSent,
          });
        }

        // Sync into local order history and (if signed-in) update the user's Firestore draft order cleanly
        if (pending && pending.cart.length > 0) {
          const alreadyConfirmedLocally = Boolean(
            existingLocal &&
              (existingLocal.status === 'Confirmed' ||
                existingLocal.paymentStatus === 'Paid' ||
                existingLocal.paymentStatus === 'Partial Paid') &&
              existingLocal.items.length >= pending.cart.length &&
              existingLocal.items[0]?.id !== 'rzp-callback-item' &&
              existingLocal.items[0]?.id !== 'rzp-webhook-item'
          );

          const hasAuthoritativeServerOrder = Boolean(
            serverOrder &&
              (serverOrder.status === 'Confirmed' ||
                serverOrder.paymentStatus === 'paid' ||
                serverOrder.paymentStatus === 'Paid' ||
                serverOrder.paymentStatus === 'Partial Paid') &&
              serverOrder.items.length > 0 &&
              serverOrder.items[0]?.id !== 'rzp-callback-item' &&
              serverOrder.items[0]?.id !== 'rzp-webhook-item'
          );

          if (!alreadyConfirmedLocally && !hasAuthoritativeServerOrder) {
            const resolvedPid =
              returnedPaymentId ||
              finalConfirmedOrder?.razorpayPaymentId ||
              finalConfirmedOrder?.razorpay_payment_id ||
              `RZP-${confirmedId}`;
            const isPartial = pending.paymentMethod === 'Partial COD';
            try {
              const { order: savedOrder } = await confirmDraftOrderPaymentRef.current({
                orderId: confirmedId,
                razorpayPaymentId: resolvedPid,
                customer: pending.customer,
                paymentMethod: pending.paymentMethod,
                shippingFeeOverride: pending.shippingFee,
                discountOverride: pending.discount,
                cartOverride: pending.cart,
                transactionRef: isPartial ? `RZP-ADV: ${resolvedPid}` : `RZP: ${resolvedPid}`,
              });
              finalConfirmedOrder = savedOrder;
            } catch (confirmErr) {
              console.warn('[OrderConfirmed] Local/Firestore draft confirmation fallback:', confirmErr);
            }
          }
        }

        // Guaranteed immediate receipt even if localStorage was cleared and backend/Firestore are still syncing
        if (!finalConfirmedOrder) {
          const nowIso = new Date().toISOString();
          const fallbackSubtotal = pending?.subtotal || 0;
          const fallbackDiscount = pending?.discount || 0;
          const fallbackShipping = pending?.shippingFee || 0;
          const fallbackTotal = pending?.grandTotal || 0;
          const fallbackGst = calculateGstBreakdown({
            subtotal: fallbackSubtotal,
            discount: fallbackDiscount,
            shippingFee: fallbackShipping,
            total: fallbackTotal,
            state: pending?.customer?.state,
            gstMode: 'inclusive',
            gstPercent: 18,
          });
          finalConfirmedOrder = {
            id: confirmedId,
            invoiceNumber: `INV-${confirmedId.replace(/^#/, '')}`,
            date: nowIso,
            customer: pending?.customer || {
              fullName: 'Valued Customer',
              phone: '',
              email: '',
              street: '',
              city: '',
              state: '',
              pincode: '',
            },
            items: pending?.cart
              ? pending.cart.map((item) => ({
                  id: item.part.id,
                  name: item.part.name,
                  partNumber: item.part.partNumber,
                  price: item.part.price,
                  quantity: item.quantity,
                  imageUrl: item.part.imageUrl,
                }))
              : [],
            subtotal: fallbackSubtotal,
            discount: fallbackDiscount,
            shippingFee: fallbackShipping,
            total: fallbackTotal,
            gstMode: 'inclusive',
            gstPercent: 18,
            gstAmount: fallbackGst.gstAmount,
            paymentMethod: pending?.paymentMethod || 'Online (Razorpay)',
            paymentStatus: pending?.paymentMethod === 'Partial COD' ? 'Partial Paid' : 'Paid',
            status: 'Confirmed',
            orderStatus: 'confirmed',
            razorpayPaymentId: returnedPaymentId || undefined,
            razorpay_payment_id: returnedPaymentId || undefined,
            transactionRef: returnedPaymentId ? `RZP: ${returnedPaymentId}` : undefined,
            paidAt: nowIso,
            statusHistory: [
              {
                status: 'confirmed',
                title: 'Order Confirmed',
                timestamp: nowIso,
                description: 'Payment verified and confirmed via Razorpay.',
                done: true,
              },
            ],
          };
        }

        // Render backend is the single source of truth for EmailJS & SMS.
        // Only fall back to browser-side EmailJS if backend explicitly failed/timed out without sending.
        void (async () => {
          let notifyRes = null;
          if (!serverNotifications.smsSent || !serverNotifications.emailSent) {
            notifyRes = await triggerOrderSmsWebhook(finalConfirmedOrder);
          }
          const emailHandledByServer = Boolean(
            serverNotifications.emailSent ||
              notifyRes?.emailSent ||
              notifyRes?.emailSkippedDuplicate
          );
          if (!emailHandledByServer) {
            void sendOrderConfirmationEmail(finalConfirmedOrder, {
              skipCustomer: Boolean(
                serverNotifications.customerEmailSent || notifyRes?.customerEmailSent
              ),
              skipOwner: Boolean(
                serverNotifications.ownerEmailSent || notifyRes?.ownerEmailSent
              ),
            });
          }
        })();

        clearActiveOrderId();
        clearPendingRazorpayCheckout();
        clearCartRef.current();
        saveLastPaidOrderToSession(snapshotFromConfirmedOrder(finalConfirmedOrder));
        setPaymentSuccessUrlParams(finalConfirmedOrder.id);

        if (isMountedRef.current) {
          setPaymentFailedNotice(null);
          setActiveRecoveryBannerOrder(null);
          setPaymentConfirmStatus('idle');
          setPaymentConfirmRzpOrderId(null);
          setPaymentConfirmStoreOrderId(null);
          setIsRazorpayActive(false);
          setRecoveredOrder(finalConfirmedOrder);
          setIsCheckoutOpen(false);
        }
        } finally {
          if (inFlightConfirmedOrderIdRef.current === confirmedId) {
            inFlightConfirmedOrderIdRef.current = null;
          }
        }
        return;
      }

      const pendingRzpOrderId = (pending?.razorpayOrderId || pending?.order_id || '').trim();
      const hasValidPendingRzpOrderId = Boolean(
        pending && RZP_ORDER_ID_REGEX.test(pendingRzpOrderId)
      );

      if (urlPaymentFailed && !hasValidPendingRzpOrderId) {
        if (isMountedRef.current) {
          setIsRazorpayActive(false);
          setPaymentFailedNotice(
            urlPaymentFailed === 'verification_failed'
              ? 'Payment verification could not be completed. If money was deducted, contact WhatsApp support with your UPI reference.'
              : 'Payment was cancelled or did not complete. Your cart items are still saved — tap Checkout anytime to retry.'
          );
        }
        return;
      }

      const capturedPaymentId =
        urlPaymentId ||
        (pending?.status === 'payment_captured' ? pending.razorpayPaymentId || '' : '');

      // 1. If Razorpay returned a payment ID via URL redirect or captured state, immediately confirm & open success screen
      if (capturedPaymentId) {
        const completedId = getCompletedOrderIdForPayment(capturedPaymentId);
        const alreadySaved = buildRecoveredOrderLookup(
          ordersRef.current,
          capturedPaymentId,
          completedId || activeOrderId || pending?.savedOrderId || pending?.pendingOrderId || pending?.orderId
        );

        if (alreadySaved) {
          clearActiveOrderId();
          clearPendingRazorpayCheckout();
          clearCartRef.current();
          saveLastPaidOrderToSession(snapshotFromConfirmedOrder(alreadySaved));
          setPaymentSuccessUrlParams(alreadySaved.id);
          if (isMountedRef.current) {
            setActiveRecoveryBannerOrder(null);
            setPaymentConfirmStatus('idle');
            setPaymentConfirmRzpOrderId(null);
            setPaymentConfirmStoreOrderId(null);
            setIsRazorpayActive(false);
            setRecoveredOrder(alreadySaved);
            setIsCheckoutOpen(false);
          }
          return;
        }

        if (pending && pending.cart.length > 0) {
          const isPartial = pending.paymentMethod === 'Partial COD';
          try {
            const { order: savedOrder } = await confirmDraftOrderPaymentRef.current({
              orderId: activeOrderId || pending.pendingOrderId || pending.orderId,
              razorpayPaymentId: capturedPaymentId,
              customer: pending.customer,
              paymentMethod: pending.paymentMethod,
              shippingFeeOverride: pending.shippingFee,
              discountOverride: pending.discount,
              cartOverride: pending.cart,
              transactionRef: isPartial ? `RZP-ADV: ${capturedPaymentId}` : `RZP: ${capturedPaymentId}`,
            });
            clearActiveOrderId();
            clearPendingRazorpayCheckout();
            clearCartRef.current();
            saveLastPaidOrderToSession(snapshotFromConfirmedOrder(savedOrder));
            setPaymentSuccessUrlParams(savedOrder.id);
            if (isMountedRef.current) {
              setActiveRecoveryBannerOrder(null);
              setPaymentConfirmStatus('idle');
              setPaymentConfirmRzpOrderId(null);
              setPaymentConfirmStoreOrderId(null);
              setIsRazorpayActive(false);
              setRecoveredOrder(savedOrder);
              setIsCheckoutOpen(false);
            }
          } catch (confirmErr) {
            console.warn('[CapturedPaymentRecovery] Confirmation error:', confirmErr);
          }
          return;
        }
      }

      // 1.5. Automatic Mobile & Active-Popup Recovery Polling via Backend Razorpay Orders API:
      // Runs immediately from rzp.open() AND on page load/return, even if a crashed Razorpay iframe
      // is still sitting on top of our page. Never depends on Razorpay handler or redirect callback.
      if (pending && hasValidPendingRzpOrderId) {
        const displayStoreOrderId =
          (activeOrderId || pending.pendingOrderId || pending.orderId || '').trim() || null;
        const isPopupCurrentlyOpen = Boolean(isRazorpayActiveRef.current);

        // Only switch the screen to "Confirming your payment" when the Razorpay popup is NOT actively open.
        // While status is pending inside an active Razorpay popup, keep checkout open uninterrupted.
        if (!isPopupCurrentlyOpen && isMountedRef.current) {
          setActiveRecoveryBannerOrder(null);
          setPaymentFailedNotice(null);
          setPaymentConfirmRzpOrderId(pendingRzpOrderId);
          setPaymentConfirmStoreOrderId(displayStoreOrderId);
          if (paymentConfirmStatusRef.current === 'idle') {
            setPaymentConfirmStatus('confirming');
          }
        } else if (isMountedRef.current) {
          setPaymentConfirmRzpOrderId(pendingRzpOrderId);
          setPaymentConfirmStoreOrderId(displayStoreOrderId);
        }

        if (urlPaymentFailed && !isPopupCurrentlyOpen && isMountedRef.current) {
          stripRazorpayParamsFromUrl();
        }

        if (pollStartedAtRef.current === null) {
          pollStartedAtRef.current = Date.now();
        }

        const scheduleNextPoll = () => {
          if (cancelled || !isMountedRef.current) return;
          if (pollTimerRef.current !== null) {
            window.clearTimeout(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          const stillOpen = Boolean(isRazorpayActiveRef.current);
          const startedAt = pollStartedAtRef.current ?? Date.now();
          const elapsed = Date.now() - startedAt;
          const maxDuration = stillOpen
            ? ACTIVE_RAZORPAY_POLL_MAX_DURATION_MS
            : PAYMENT_CONFIRM_MAX_DURATION_MS;
          if (elapsed >= maxDuration) {
            if (!stillOpen) {
              setPaymentConfirmStatus('unknown');
            }
            return;
          }
          if (!stillOpen) {
            setPaymentConfirmStatus('confirming');
          }
          pollTimerRef.current = window.setTimeout(() => {
            pollTimerRef.current = null;
            void checkReturnedPayment(false);
          }, PAYMENT_CONFIRM_POLL_INTERVAL_MS);
        };

        if (inFlightRecoveryOrderIdRef.current === pendingRzpOrderId) {
          return;
        }
        const nowMs = Date.now();
        if (!isInitialLoad && nowMs - lastRecoveryCheckAtRef.current < RECOVERY_MIN_BURST_GAP_MS) {
          scheduleNextPoll();
          return;
        }
        lastRecoveryCheckAtRef.current = nowMs;
        inFlightRecoveryOrderIdRef.current = pendingRzpOrderId;

        try {
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const reqTimer = controller ? window.setTimeout(() => controller.abort(), 12_000) : null;
          let recoverRes: Response;
          try {
            recoverRes = await fetch(`${API_BASE}/api/razorpay/recover-order`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                order_id: pendingRzpOrderId,
                pendingOrder: pending,
              }),
              ...(controller ? { signal: controller.signal } : {}),
            });
          } finally {
            if (reqTimer !== null) window.clearTimeout(reqTimer);
          }

          if (recoverRes.ok) {
            const recoverData = (await recoverRes.json().catch(() => ({}))) as {
              recovered?: boolean;
              captured?: boolean;
              pending?: boolean;
              status?: string;
              paymentId?: string;
              orderId?: string;
              order?: Order;
            };

            if (recoverData?.recovered && recoverData.paymentId) {
              if (pollTimerRef.current !== null) {
                window.clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              pollStartedAtRef.current = null;

              const recoveredPaymentId = recoverData.paymentId.trim();
              const resolvedOrderId = (
                recoverData.orderId ||
                activeOrderId ||
                pending.pendingOrderId ||
                pending.orderId ||
                ''
              ).trim();

              // Skip duplicate processing if the success screen is already showing this order/payment
              if (
                recoveredOrderRef.current &&
                (recoveredOrderRef.current.id === resolvedOrderId ||
                  recoveredOrderRef.current.razorpayPaymentId === recoveredPaymentId ||
                  recoveredOrderRef.current.razorpay_payment_id === recoveredPaymentId)
              ) {
                forceCleanupRazorpayOverlay();
                return;
              }

              // Prefer the server-saved order directly so we never trigger duplicate Firestore writes,
              // duplicate stock deductions, or duplicate emails/SMS. Only fall back to client confirm
              // when the server confirmed capture without returning the order record.
              let finalSavedOrder: Order | null = recoverData.order || null;
              if (!finalSavedOrder && pending.cart.length > 0) {
                const isPartial = pending.paymentMethod === 'Partial COD';
                try {
                  const { order: savedOrder } = await confirmDraftOrderPaymentRef.current({
                    orderId: resolvedOrderId,
                    razorpayPaymentId: recoveredPaymentId,
                    customer: pending.customer,
                    paymentMethod: pending.paymentMethod,
                    shippingFeeOverride: pending.shippingFee,
                    discountOverride: pending.discount,
                    cartOverride: pending.cart,
                    transactionRef: isPartial
                      ? `RZP-ADV: ${recoveredPaymentId}`
                      : `RZP: ${recoveredPaymentId}`,
                  });
                  finalSavedOrder = savedOrder;
                } catch (confirmErr) {
                  console.warn('[CheckoutRecovery] Local/Firestore confirmation fallback failed:', confirmErr);
                }
              }

              if (finalSavedOrder) {
                forceCleanupRazorpayOverlay();
                clearActiveOrderId();
                clearPendingRazorpayCheckout();
                clearCartRef.current();
                saveLastPaidOrderToSession(snapshotFromConfirmedOrder(finalSavedOrder));
                setPaymentSuccessUrlParams(finalSavedOrder.id);

                if (isMountedRef.current) {
                  setActiveRecoveryBannerOrder(null);
                  setPaymentFailedNotice(null);
                  setPaymentConfirmStatus('idle');
                  setPaymentConfirmRzpOrderId(null);
                  setPaymentConfirmStoreOrderId(null);
                  setIsRazorpayActive(false);
                  setIsCheckoutOpen(false);
                  setRecoveredOrder(finalSavedOrder);
                }
                return;
              }
            }

            // ONLY stop polling and show Retry when Razorpay explicitly confirms NO successful AND NO pending payment
            // AND the Razorpay popup is no longer actively open (otherwise the customer may still be opening Paytm/entering UPI PIN).
            if (
              !isRazorpayActiveRef.current &&
              recoverData?.captured === false &&
              recoverData?.pending === false &&
              (recoverData?.status === 'failed' || recoverData?.status === 'no_payment')
            ) {
              if (pollTimerRef.current !== null) {
                window.clearTimeout(pollTimerRef.current);
                pollTimerRef.current = null;
              }
              pollStartedAtRef.current = null;
              if (isMountedRef.current) {
                setPaymentConfirmStatus('no_payment');
              }
              return;
            }
          }

          // Status is still pending, unknown, active popup, or temporary server/network error -> keep polling
          scheduleNextPoll();
          return;
        } catch (recoverErr) {
          console.warn('[CheckoutRecovery] Could not reach /api/razorpay/recover-order:', recoverErr);
          scheduleNextPoll();
          return;
        } finally {
          if (inFlightRecoveryOrderIdRef.current === pendingRzpOrderId) {
            inFlightRecoveryOrderIdRef.current = null;
          }
        }
      }

      // 2. Step C: On mobile tab reload, if `sca_active_order_id` is still stored (without a Razorpay order ID)
      // and checkout is not open, fetch that order from Firestore so customer can resume or view status smoothly.
      if (activeOrderId && !isRazorpayActiveRef.current && !isCheckoutOpenRef.current) {
        const fetched = (await fetchOrderByIdRef.current(activeOrderId)) || getActiveOrderSnapshot();
        if (!isMountedRef.current) return;

        if (fetched) {
          const isAlreadyPaid =
            fetched.status === 'Confirmed' ||
            fetched.paymentStatus === 'paid' ||
            fetched.paymentStatus === 'Paid' ||
            fetched.paymentStatus === 'Partial Paid' ||
            Boolean((fetched.razorpayPaymentId || fetched.razorpay_payment_id || '').trim());

          if (isAlreadyPaid) {
            clearActiveOrderId();
            clearPendingRazorpayCheckout();
            clearCartRef.current();
            saveLastPaidOrderToSession(snapshotFromConfirmedOrder(fetched));
            setPaymentSuccessUrlParams(fetched.id);
            setActiveRecoveryBannerOrder(null);
            setPaymentConfirmStatus('idle');
            setRecoveredOrder(fetched);
            setIsCheckoutOpen(false);
            return;
          }

          // Still Pending Payment (no Razorpay order created yet) -> show clean recovery banner
          setActiveRecoveryBannerOrder(fetched);
          return;
        }

        // Only clean up stale key when there is NO pending Razorpay order waiting for verification
        if (isInitialLoad && !hasValidPendingRzpOrderId) {
          clearActiveOrderId();
          clearPendingRazorpayCheckout();
        }
      }
    };

    if (paymentConfirmAttemptToken > 0) {
      pollStartedAtRef.current = Date.now();
    }
    void checkReturnedPayment(true);

    const handleReturnCheck = () => {
      if (paymentConfirmStatusRef.current === 'no_payment') return;
      void checkReturnedPayment(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (paymentConfirmStatusRef.current === 'no_payment') return;
        void checkReturnedPayment(false);
      }
    };

    window.addEventListener('focus', handleReturnCheck);
    window.addEventListener('pageshow', handleReturnCheck);
    window.addEventListener('hashchange', handleReturnCheck);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      window.removeEventListener('focus', handleReturnCheck);
      window.removeEventListener('pageshow', handleReturnCheck);
      window.removeEventListener('hashchange', handleReturnCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firebaseState.authReady, paymentConfirmAttemptToken]);

  // Sync initial URL pathname & browser Back/Forward (popstate) with storefront views
  useEffect(() => {
    const applyCurrentPath = () => {
      isApplyingPopStateRef.current = true;

      // Keep the payment success screen visible across browser Back/Forward until the user explicitly closes it
      const paidSnap = loadLastPaidOrderFromSession();
      const urlPaid = extractPaymentSuccessFromUrl();
      if (recoveredOrderRef.current || paidSnap || urlPaid.isSuccess) {
        const restored =
          recoveredOrderRef.current ||
          (paidSnap ? buildOrderFromLastPaidSnapshot(paidSnap) : getInitialPaymentSuccessOrder());
        if (restored) {
          forceCleanupRazorpayOverlay();
          setIsCheckoutOpen(false);
          setIsRazorpayActive(false);
          setPaymentConfirmStatus('idle');
          setRecoveredOrder(restored);
          setPaymentSuccessUrlParams(restored.id);
          setTimeout(() => {
            isApplyingPopStateRef.current = false;
          }, 0);
          return;
        }
      }

      const route = parseStoreRoute(window.location.pathname);

      setSelectedProduct(null);
      setPoliciesModalTab(null);
      setIsTrackOrderOpen(false);
      setActiveBlogSlug(null);
      setActiveBlogPost(null);
      setPendingRouteProductSlug(null);
      setPendingRouteCategorySlug(null);

      switch (route.type) {
        case 'home':
          setActivePage('home');
          break;
        case 'shop':
          setActivePage('home');
          setTimeout(() => {
            document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
          }, 120);
          break;
        case 'page':
          setActivePage(route.page);
          break;
        case 'blog-post':
          setActivePage('blog');
          setActiveBlogSlug(route.slug);
          break;
        case 'track-order':
          setActivePage('home');
          setIsTrackOrderOpen(true);
          break;
        case 'policy':
          setActivePage('home');
          setPoliciesModalTab(route.tab);
          break;
        case 'category':
          setActivePage('home');
          setPendingRouteCategorySlug(route.slug);
          break;
        case 'product':
          setActivePage('home');
          setPendingRouteProductSlug(route.slug);
          break;
      }

      setTimeout(() => {
        isApplyingPopStateRef.current = false;
      }, 0);
    };

    applyCurrentPath();
    window.addEventListener('popstate', applyCurrentPath);
    return () => window.removeEventListener('popstate', applyCurrentPath);
  }, []);

  // Resolve deep-linked /category/:slug once categories load from Firestore or local catalog
  useEffect(() => {
    if (!pendingRouteCategorySlug || categories.length === 0) return;
    const matched = findCategoryBySlug(categories, pendingRouteCategorySlug);
    if (matched) {
      setSelectedCategory(matched);
      setPendingRouteCategorySlug(null);
      setTimeout(() => {
        document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 120);
    }
  }, [pendingRouteCategorySlug, categories, setSelectedCategory]);

  // Resolve deep-linked /product/:slug once products load from Firestore or local catalog
  useEffect(() => {
    if (!pendingRouteProductSlug || products.length === 0) return;
    const matched = findProductBySlug(products, pendingRouteProductSlug);
    if (matched) {
      setSelectedProduct(matched);
      setPendingRouteProductSlug(null);
    }
  }, [pendingRouteProductSlug, products]);

  // Keep clean category URL synced when user picks a category chip on Home
  const prevCategoryRef = useRef<string>(selectedCategory);
  useEffect(() => {
    if (prevCategoryRef.current === selectedCategory) return;
    prevCategoryRef.current = selectedCategory;
    if (isApplyingPopStateRef.current || adminMode || isCheckoutMediaPaused) return;
    if (activePage !== 'home' || selectedProduct || policiesModalTab || isTrackOrderOpen) return;
    if (selectedCategory && selectedCategory !== 'All') {
      pushCleanPath(buildCategoryPath(selectedCategory));
    } else if (window.location.pathname.startsWith('/category/')) {
      pushCleanPath('/shop');
    }
  }, [selectedCategory, activePage, selectedProduct, policiesModalTab, isTrackOrderOpen, adminMode, isCheckoutMediaPaused]);

  // Keep document title, meta description, canonical URL, OpenGraph, and JSON-LD synced with active view
  useEffect(() => {
    if (adminMode) return;

    if (selectedProduct) {
      const prodPath = buildProductPath(selectedProduct);
      updateDocumentSeo({
        title: `${selectedProduct.name} (${selectedProduct.partNumber}) | SAHAJ CAPITAL AUTOMOBILE`,
        description:
          (selectedProduct.description || '').slice(0, 155) ||
          `Buy genuine ${selectedProduct.name} (${selectedProduct.brand}) online at ₹${selectedProduct.price} with Pan-India shipping from SAHAJ CAPITAL AUTOMOBILE.`,
        path: prodPath,
        ogType: 'product',
        image: selectedProduct.imageUrl || selectedProduct.images?.[0],
        jsonLd: buildProductJsonLd(selectedProduct),
      });
      return;
    }

    if (policiesModalTab) {
      const policy = ALL_POLICIES[policiesModalTab];
      updateDocumentSeo({
        title: `${policy.shortLabel} | SAHAJ CAPITAL AUTOMOBILE`,
        description: policy.introduction.slice(0, 158),
        path: policyTabToPath(policiesModalTab),
      });
      return;
    }

    if (isTrackOrderOpen) {
      updateDocumentSeo({
        title: 'Track Your Spare Parts Order | SAHAJ CAPITAL AUTOMOBILE',
        description:
          'Track your genuine bike and scooter spare parts shipment live using your Order ID or AWB tracking number on SAHAJ CAPITAL AUTOMOBILE.',
        path: '/track-order',
      });
      return;
    }

    if (activePage === 'blog' && activeBlogPost) {
      updateDocumentSeo({
        title: `${activeBlogPost.title} | SAHAJ CAPITAL AUTOMOBILE Blog`,
        description: activeBlogPost.excerpt.slice(0, 158),
        path: buildBlogPath(activeBlogPost),
        ogType: 'article',
        image: activeBlogPost.coverImageUrl || undefined,
      });
      return;
    }

    if (activePage !== 'home') {
      const pageMeta: Record<Exclude<StorePageView, 'home'>, { title: string; description: string; path: string }> = {
        about: {
          title: 'About Us | SAHAJ CAPITAL AUTOMOBILE Ghaziabad',
          description:
            'Learn about SAHAJ CAPITAL AUTOMOBILE — GST-verified genuine OEM & OES two-wheeler spare parts supplier in Ghaziabad delivering Pan-India.',
          path: '/about',
        },
        'why-us': {
          title: 'Why Choose Us | 100% Genuine OEM Spare Parts',
          description:
            'Why riders and workshops trust SAHAJ CAPITAL AUTOMOBILE: authentic OEM/OES parts, 7-day fitment guarantee, pre-dispatch verification & fast shipping.',
          path: '/why-us',
        },
        team: {
          title: 'Our Team | SAHAJ CAPITAL AUTOMOBILE',
          description:
            'Meet the automotive specialists and fitment verification team behind SAHAJ CAPITAL AUTOMOBILE in Ghaziabad, Uttar Pradesh.',
          path: '/team',
        },
        returns: {
          title: '7-Day Returns & Exchanges | SAHAJ CAPITAL AUTOMOBILE',
          description:
            'Easy 7-day fitment returns, replacements, and transparent refund support for genuine two-wheeler spare parts at SAHAJ CAPITAL AUTOMOBILE.',
          path: '/returns',
        },
        blog: {
          title: 'Auto Care & Bike Maintenance Blog | SAHAJ CAPITAL AUTOMOBILE',
          description:
            'Practical Indian two-wheeler maintenance guides, BS6 care tips, oil grade comparisons, and genuine vs fake OEM spare parts checklists.',
          path: '/blog',
        },
      };
      const meta = pageMeta[activePage];
      updateDocumentSeo(meta);
      return;
    }

    if (selectedCategory && selectedCategory !== 'All') {
      updateDocumentSeo({
        title: `${selectedCategory} Spare Parts Online | SAHAJ CAPITAL AUTOMOBILE`,
        description: `Shop 100% genuine OEM/OES ${selectedCategory} spare parts for Hero, Honda, Bajaj, TVS, Royal Enfield & Yamaha with fast Pan-India shipping.`,
        path: buildCategoryPath(selectedCategory),
      });
      return;
    }

    const currentCleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
    updateDocumentSeo({
      title:
        currentCleanPath === '/shop'
          ? 'Shop Genuine Bike & Scooter Spare Parts | SAHAJ CAPITAL AUTOMOBILE'
          : DEFAULT_SEO_TITLE,
      description: DEFAULT_SEO_DESCRIPTION,
      path: currentCleanPath === '/shop' ? '/shop' : '/',
    });
  }, [
    adminMode,
    selectedProduct,
    policiesModalTab,
    isTrackOrderOpen,
    activePage,
    activeBlogPost,
    selectedCategory,
  ]);

  const handleNavigatePage = (page: StorePageView, sectionId?: string) => {
    if (adminMode) setAdminMode(false);
    setActivePage(page);
    setActiveBlogSlug(null);
    setActiveBlogPost(null);
    if (!isCheckoutMediaPaused) {
      if (page === 'home') {
        pushCleanPath(sectionId === 'catalog-section' ? '/shop' : '/');
      } else {
        pushCleanPath(`/${page}`);
      }
    }
    if (sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const canAccessAdminPanel = Boolean(firebaseState.isAdmin || staffSession);
  const visitorPage = adminMode && canAccessAdminPanel ? 'admin' : activePage;

  const handleCloseConfirmationSlip = () => {
    forceCleanupRazorpayOverlay();
    clearLastPaidOrderFromSession();
    clearPaymentSuccessUrlParams();
    setIsCheckoutOpen(false);
    setRecoveredOrder(null);
    setResumedDraftOrder(null);
    setIsRazorpayActive(false);
    setRazorpayCheckoutPaused(false);
    setInvoiceOrder(null);
    setActivePage('home');
    pushCleanPath('/');
    window.scrollTo({ top: 0 });
  };

  return (
    <LiveVisitorsProvider activePage={visitorPage} paused={isCheckoutMediaPaused}>
      {adminMode && canAccessAdminPanel ? (
        <>
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#0b0e14] text-slate-200 flex items-center justify-center p-6">
                <div className="flex items-center gap-3 text-sm font-semibold">
                  <span className="w-5 h-5 rounded-full border-2 border-slate-600 border-t-amber-400 animate-spin" />
                  <span>Loading Admin Panel...</span>
                </div>
              </div>
            }
          >
            <AdminPanel
              onClose={() => setAdminMode(false)}
              onViewInvoice={(order) => setInvoiceOrder(order)}
            />
          </Suspense>
          {invoiceOrder && (
            <Suspense fallback={null}>
              <InvoiceModal
                order={invoiceOrder}
                settings={settings}
                onClose={() => setInvoiceOrder(null)}
              />
            </Suspense>
          )}
        </>
      ) : isConfirmationScreenActive && recoveredOrder ? (
        // Ultra-lightweight standalone confirmation shell: zero Navbar, catalog, CheckoutModal, Razorpay, blur, or confetti in RAM.
        <div className="min-h-[100dvh] w-full bg-slate-100 text-slate-900 flex items-start sm:items-center justify-center p-0 sm:p-4 font-sans">
          <div className="w-full max-w-xl bg-white sm:border border-slate-200 sm:rounded-2xl">
            <CheckoutSuccessView
              order={recoveredOrder}
              settings={settings}
              onClose={handleCloseConfirmationSlip}
              onOpenCustomerPortal={() => {
                handleCloseConfirmationSlip();
                setIsCustomerPortalOpen(true);
              }}
              onViewInvoice={(order) => setInvoiceOrder(order)}
            />
          </div>
          {invoiceOrder && (
            <Suspense fallback={null}>
              <InvoiceModal
                order={invoiceOrder}
                settings={settings}
                onClose={() => setInvoiceOrder(null)}
              />
            </Suspense>
          )}
        </div>
      ) : (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#fafbfc] text-slate-900 flex flex-col font-sans storefront-protected"
      onContextMenu={handleStorefrontContextMenu}
      onDragStart={handleStorefrontDragStart}
      onCopy={handleStorefrontCopy}
    >
      {/* Top Navbar (Completely unmounted during Checkout / Pay Now / Razorpay / Confirmation Slip so zero announcement marquee or sticky blur stays in RAM) */}
      {!isCheckoutIsolated && (
        <Navbar
          activePage={activePage}
          onNavigatePage={handleNavigatePage}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenTrackOrder={() => {
            if (currentUser) {
              setIsCustomerPortalOpen(true);
            } else {
              setIsTrackOrderOpen(true);
              pushCleanPath('/track-order');
            }
          }}
          onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
          onOpenCustomerAuth={() => setIsCustomerAuthOpen(true)}
          paused={isCheckoutMediaPaused}
        />
      )}

      {/* Mobile Redirect Payment Cancelled/Failed Notice */}
      {paymentFailedNotice && !isCheckoutOpen && paymentConfirmStatus === 'idle' && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-semibold text-red-900">{paymentFailedNotice}</p>
            <div className="flex items-center gap-2 shrink-0">
              {totalCartCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentFailedNotice(null);
                    openCheckoutIsolated();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  Retry Checkout
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss payment notice"
                onClick={() => setPaymentFailedNotice(null)}
                className="p-1.5 rounded-lg text-red-700 hover:bg-red-200/70 transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step C: Mobile Tab Reload Recovery Banner for Pending Payment Draft Orders */}
      {activeRecoveryBannerOrder && !isCheckoutOpen && paymentConfirmStatus === 'idle' && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <div className="min-w-0 text-xs sm:text-sm text-amber-950">
                <span className="font-extrabold">Unfinished Order Detected:</span>{' '}
                <span className="font-mono font-bold">{activeRecoveryBannerOrder.id}</span>
                <span className="text-amber-800">
                  {' '}
                  (
                  {activeRecoveryBannerOrder.paymentMethod === 'Partial COD'
                    ? '₹150 Token Advance'
                    : `₹${activeRecoveryBannerOrder.total.toLocaleString('en-IN')}`}
                  ) — Resume checkout or check order status anytime.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const draft = activeRecoveryBannerOrder;
                  setActiveRecoveryBannerOrder(null);
                  setResumedDraftOrder(draft);
                  openCheckoutIsolated();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Resume Payment
              </button>
              <a
                href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(
                  `Namaste Sahaj Capital Automobile, please check status for Order ID: ${activeRecoveryBannerOrder.id}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 text-xs font-bold transition-colors"
              >
                WhatsApp Support
              </a>
              <button
                type="button"
                aria-label="Dismiss order recovery notice"
                onClick={() => {
                  clearActiveOrderId();
                  clearPendingRazorpayCheckout();
                  setActiveRecoveryBannerOrder(null);
                }}
                className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-200/70 transition-colors cursor-pointer"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content: Completely unmount heavy HeroSection, HomeBannerSlider, CatalogSection, BikeBrandMarquee, OemBrandsMarquee, BlogSection & Footer whenever CheckoutModal, Razorpay, CheckoutSuccessView, or ?payment_success=1 is active */}
      <main className="flex-1">
        {isCheckoutIsolated ? (
          isRazorpayActive ? (
            <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 py-16 text-center bg-white">
              <div className="w-12 h-12 rounded-full border-4 border-red-200 border-t-red-600 animate-spin mb-4" />
              <h2 className="text-base font-extrabold text-slate-900">
                Payment in Progress
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 max-w-xs leading-relaxed">
                Please complete your payment in Razorpay or your UPI app. Your payment confirmation slip and Order ID will appear immediately once complete.
              </p>
            </div>
          ) : paymentConfirmStatus === 'confirming' ? (
            <div className="min-h-[75vh] flex flex-col items-center justify-center px-6 py-16 text-center bg-white">
              <div className="w-14 h-14 rounded-full border-4 border-amber-200 border-t-red-600 animate-spin mb-5" />
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 max-w-md">
                Confirming your payment, please do not pay again
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 max-w-md leading-relaxed">
                We are checking your real payment status with Razorpay automatically. Please keep this page open — your Order ID and receipt will appear as soon as it confirms.
              </p>
              {(paymentConfirmStoreOrderId || paymentConfirmRzpOrderId) && (
                <div className="mt-5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                  {paymentConfirmStoreOrderId && (
                    <p>
                      Order Ref:{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {paymentConfirmStoreOrderId}
                      </span>
                    </p>
                  )}
                  {paymentConfirmRzpOrderId && (
                    <p>
                      Razorpay Order:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {paymentConfirmRzpOrderId}
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : paymentConfirmStatus === 'unknown' ? (
            <div className="min-h-[75vh] flex flex-col items-center justify-center px-6 py-16 text-center bg-white">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-5">
                <Clock className="w-7 h-7" />
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 max-w-md">
                We could not confirm your payment yet — please do not pay again
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 max-w-md leading-relaxed">
                Your bank or UPI app may still be processing the payment. Please tap Check again or contact support with your reference below before making another payment.
              </p>
              {(paymentConfirmStoreOrderId || paymentConfirmRzpOrderId) && (
                <div className="mt-5 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                  {paymentConfirmStoreOrderId && (
                    <p>
                      Order Ref:{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {paymentConfirmStoreOrderId}
                      </span>
                    </p>
                  )}
                  {paymentConfirmRzpOrderId && (
                    <p>
                      Razorpay Order:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {paymentConfirmRzpOrderId}
                      </span>
                    </p>
                  )}
                </div>
              )}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    pollStartedAtRef.current = Date.now();
                    setPaymentConfirmStatus('confirming');
                    setPaymentConfirmAttemptToken((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Check again</span>
                </button>
                <a
                  href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(
                    `Namaste Sahaj Capital Automobile, please check my payment status.\nOrder Ref: ${paymentConfirmStoreOrderId || 'N/A'}\nRazorpay Order: ${paymentConfirmRzpOrderId || 'N/A'}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-sm font-bold transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Support</span>
                </a>
              </div>
              <p className="mt-4 text-xs text-slate-500">
                Support phone:{' '}
                <a href={`tel:${settings.phone}`} className="font-semibold text-slate-700 underline">
                  {settings.phone}
                </a>
              </p>
            </div>
          ) : paymentConfirmStatus === 'no_payment' ? (
            <div className="min-h-[75vh] flex flex-col items-center justify-center px-6 py-16 text-center bg-white">
              <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mb-5">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 max-w-md">
                Payment was not completed
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 max-w-md leading-relaxed">
                Razorpay confirmed there is no successful or pending payment for this attempt. Your cart items are still saved.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    clearPendingRazorpayCheckout();
                    clearActiveOrderId();
                    setPaymentConfirmStatus('idle');
                    setPaymentConfirmRzpOrderId(null);
                    setPaymentConfirmStoreOrderId(null);
                    openCheckoutIsolated();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  Retry Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pollStartedAtRef.current = Date.now();
                    setPaymentConfirmStatus('confirming');
                    setPaymentConfirmAttemptToken((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Check again</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPendingRazorpayCheckout();
                    clearActiveOrderId();
                    setPaymentConfirmStatus('idle');
                    setPaymentConfirmRzpOrderId(null);
                    setPaymentConfirmStoreOrderId(null);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-bold transition-colors cursor-pointer"
                >
                  Back to Home
                </button>
              </div>
              <a
                href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(
                  `Namaste Sahaj Capital Automobile, I need help with my payment.\nOrder Ref: ${paymentConfirmStoreOrderId || 'N/A'}\nRazorpay Order: ${paymentConfirmRzpOrderId || 'N/A'}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="mt-4 text-xs font-semibold text-slate-600 underline hover:text-slate-900"
              >
                Money deducted? Contact WhatsApp Support
              </a>
            </div>
          ) : (
            <div className="min-h-[60vh] bg-slate-50" aria-hidden="true" />
          )
        ) : activePage === 'home' ? (
          <>
            <HomeBannerSlider paused={isCheckoutMediaPaused} />
            <BikeBrandMarquee paused={isCheckoutMediaPaused} />
            <section
              aria-label="Book Bike Service"
              className="bg-slate-50 border-b border-slate-200/90"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-start gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Wrench className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-tight uppercase">
                    Book Bike Service at Home @ <span className="text-red-600">₹299</span>{' '}
                    <span className="text-slate-600 font-bold">Ghaziabad, Noida</span>
                  </p>
                </div>
                <a
                  href="https://service-booking.sahajcapitalautomobile.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 active:bg-red-800 text-white text-[11px] sm:text-xs font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                >
                  Book Now
                </a>
              </div>
            </section>
            <HeroSection paused={isCheckoutMediaPaused} />
            <CatalogSection
              onSelectProduct={(p) => {
                setSelectedProduct(p);
                pushCleanPath(buildProductPath(p));
              }}
            />
            <OemBrandsMarquee paused={isCheckoutMediaPaused} />
          </>
        ) : (
          <div className="min-h-[70vh] flex flex-col">
            {/* Dedicated Page Top Bar: Back to Shop + Quick Switcher */}
            <div className="bg-white border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleNavigatePage('home')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-red-600 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Shop</span>
                </button>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full">
                  {DEDICATED_PAGE_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleNavigatePage(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        activePage === tab.id
                          ? 'bg-white text-red-600 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <Suspense
              fallback={
                <div className="py-16 flex items-center justify-center text-slate-500 text-sm font-medium">
                  <span className="w-5 h-5 rounded-full border-2 border-slate-300 border-t-red-600 animate-spin mr-2.5" />
                  Loading...
                </div>
              }
            >
              {activePage === 'about' && (
                <AboutUsSection
                  onBrowseParts={() => handleNavigatePage('home', 'catalog-section')}
                />
              )}
              {activePage === 'why-us' && <WhyChooseUsSection />}
              {activePage === 'team' && <OurTeamSection />}
              {activePage === 'returns' && <ReturnsExchangesSection />}
              {activePage === 'blog' && (
                <BlogSection
                  initialBlogSlug={activeBlogSlug}
                  onActiveBlogChange={(post) => {
                    setActiveBlogPost(post);
                    if (!isApplyingPopStateRef.current && !isCheckoutMediaPaused) {
                      pushCleanPath(post ? buildBlogPath(post) : '/blog');
                    }
                  }}
                  onShopRelatedParts={() => handleNavigatePage('home', 'catalog-section')}
                />
              )}
            </Suspense>
          </div>
        )}
      </main>

      {/* Footer & CourierPartnersMarquee (Completely unmounted during Checkout / Razorpay / Payment Success Slip) */}
      {!isCheckoutIsolated && (
        <Footer
          onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
          onOpenPolicies={(tab) => {
            setPoliciesModalTab(tab);
            pushCleanPath(policyTabToPath(tab));
          }}
          onNavigatePage={handleNavigatePage}
          paused={isCheckoutMediaPaused}
        />
      )}

      {/* Official Shipping & Return/Refund Policies Modal */}
      {Boolean(policiesModalTab) && (
        <Suspense fallback={null}>
          <PoliciesModal
            isOpen={!!policiesModalTab}
            initialTab={policiesModalTab || 'shipping'}
            onTabChange={(tab) => {
              setPoliciesModalTab(tab);
              pushCleanPath(policyTabToPath(tab));
            }}
            onClose={() => {
              setPoliciesModalTab(null);
              pushCleanPath(activePage === 'home' ? '/' : `/${activePage}`);
            }}
          />
        </Suspense>
      )}

      {/* Product Detail Modal with 4-Photo Gallery */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => {
          setSelectedProduct(null);
          if (selectedCategory && selectedCategory !== 'All') {
            pushCleanPath(buildCategoryPath(selectedCategory));
          } else {
            pushCleanPath('/');
          }
        }}
        onOpenCheckoutWithItem={() => {
          setSelectedProduct(null);
          openCheckoutIsolated();
        }}
      />

      {/* Slide-over Shopping Cart */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          openCheckoutIsolated();
        }}
      />

      {/* Multi-step Checkout & Online UPI / COD Modal (immediately unmounted when confirmation slip shows) */}
      {isCheckoutOpen && !recoveredOrder && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="bg-white text-slate-800 rounded-xl px-5 py-3.5 flex items-center gap-2.5 text-sm font-semibold">
                <span className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-red-600 animate-spin" />
                <span>Loading Checkout...</span>
              </div>
            </div>
          }
        >
          <CheckoutModal
            isOpen={isCheckoutOpen}
            onClose={() => {
              setIsCheckoutOpen(false);
              setResumedDraftOrder(null);
              setIsRazorpayActive(false);
            }}
            onOrderSuccess={(confirmedOrd, confirmPayload?: CheckoutConfirmPayload) => {
              // Persist lightweight slip immediately & set ?orderSuccess=<orderId>
              saveLastPaidOrderToSession(snapshotFromConfirmedOrder(confirmedOrd));
              setPaymentSuccessUrlParams(confirmedOrd.id);
              // Immediately unmount CheckoutModal + Razorpay and show standalone confirmation slip
              setIsCheckoutOpen(false);
              setIsRazorpayActive(false);
              setResumedDraftOrder(null);
              setActiveRecoveryBannerOrder(null);
              setRecoveredOrder(confirmedOrd);
              // Safely clear cart immediately on success
              clearCartRef.current();
              // Persist confirmed order to Firestore + dispatch server notifications cleanly in background
              if (confirmPayload) {
                void confirmDraftOrderPaymentRef.current(confirmPayload).then(({ order: finalizedOrder }) => {
                  saveLastPaidOrderToSession(snapshotFromConfirmedOrder(finalizedOrder));
                  setPaymentSuccessUrlParams(finalizedOrder.id);
                  if (isMountedRef.current) {
                    setRecoveredOrder(finalizedOrder);
                  }
                }).catch((err) => {
                  console.warn('[OrderSuccess] Background confirmation sync warning:', err);
                });
              }
            }}
            onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
            onOpenCustomerAuth={() => setIsCustomerAuthOpen(true)}
            recoveredOrder={null}
            onClearRecoveredOrder={() => {
              clearLastPaidOrderFromSession();
              clearPaymentSuccessUrlParams();
              setRecoveredOrder(null);
            }}
            resumedDraftOrder={resumedDraftOrder}
            onClearResumedDraftOrder={() => setResumedDraftOrder(null)}
            onRazorpayActiveChange={setIsRazorpayActive}
            onRazorpayOpened={(rzpOrderId, storeOrderId) => {
              // Start parent-page polling immediately upon rzp.open() without closing checkout
              pollStartedAtRef.current = Date.now();
              lastRecoveryCheckAtRef.current = 0;
              setPaymentConfirmRzpOrderId(rzpOrderId);
              setPaymentConfirmStoreOrderId(storeOrderId || null);
              setPaymentConfirmAttemptToken((t) => t + 1);
            }}
            onRazorpayDismissed={(rzpOrderId, storeOrderId) => {
              // User pressed Back or dismissed the (possibly crashed) Razorpay frame:
              // never show cancelled/retry early — transition to confirming and poll server immediately.
              forceCleanupRazorpayOverlay();
              setIsRazorpayActive(false);
              setIsCheckoutOpen(false);
              pollStartedAtRef.current = Date.now();
              lastRecoveryCheckAtRef.current = 0;
              setPaymentConfirmRzpOrderId(rzpOrderId);
              setPaymentConfirmStoreOrderId(storeOrderId || null);
              setPaymentConfirmStatus('confirming');
              setPaymentConfirmAttemptToken((t) => t + 1);
            }}
            onViewInvoice={(order) => setInvoiceOrder(order)}
          />
        </Suspense>
      )}

      {/* Track Shipment Modal */}
      {isTrackOrderOpen && (
        <Suspense fallback={null}>
          <TrackOrderModal
            isOpen={isTrackOrderOpen}
            onClose={() => {
              setIsTrackOrderOpen(false);
              pushCleanPath(activePage === 'home' ? '/' : `/${activePage}`);
            }}
          />
        </Suspense>
      )}

      {/* Customer Login / Register Modal */}
      {isCustomerAuthOpen && (
        <Suspense fallback={null}>
          <CustomerAuthModal
            isOpen={isCustomerAuthOpen}
            onClose={() => setIsCustomerAuthOpen(false)}
            onSuccess={() => {
              if (cart.length > 0) {
                openCheckoutIsolated();
              } else {
                setIsCustomerPortalOpen(true);
              }
            }}
          />
        </Suspense>
      )}

      {/* Customer Account & Live Order Status Tracking Portal */}
      {isCustomerPortalOpen && (
        <Suspense fallback={null}>
          <CustomerPortalModal
            isOpen={isCustomerPortalOpen}
            onClose={() => setIsCustomerPortalOpen(false)}
            onViewInvoice={(order) => setInvoiceOrder(order)}
          />
        </Suspense>
      )}

      {/* Admin Login Dialog */}
      {isAdminLoginOpen && (
        <Suspense fallback={null}>
          <AdminLoginModal
            isOpen={isAdminLoginOpen}
            onClose={() => setIsAdminLoginOpen(false)}
            onSuccess={() => setAdminMode(true)}
          />
        </Suspense>
      )}

      {/* Tax Invoice Modal */}
      {invoiceOrder && (
        <Suspense fallback={null}>
          <InvoiceModal
            order={invoiceOrder}
            settings={settings}
            onClose={() => setInvoiceOrder(null)}
          />
        </Suspense>
      )}

      {/* Floating Scroll-to-Top & Action Buttons (Unmounted while Checkout / Razorpay / Success Slip is active) */}
      {!isCheckoutIsolated && (
        <>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll to top"
            title="Back to Top"
            className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black hover:bg-neutral-800 text-white border border-white/15 flex items-center justify-center shadow-xl shadow-black/30 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <ArrowUp className="w-5 h-5 stroke-[2.5]" />
          </button>

          {/* Floating Action Buttons: WhatsApp & Quick Cart */}
          <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-30 flex flex-col items-end gap-2.5 sm:gap-3">
            {/* WhatsApp Fast Inquire */}
            <a
              href={`https://wa.me/${settings.whatsapp}?text=Namaste%20Sahaj%20Capital%20Automobile,%20mujhe%20bike%20spare%20parts%20chahiye`}
              target="_blank"
              rel="noreferrer"
              aria-label="Chat on WhatsApp"
              className="w-13 h-13 flex items-center justify-center hover:scale-110 active:scale-95 transition-transform drop-shadow-lg"
              title="WhatsApp Support"
            >
              <img
                src={resolvePublicAssetUrl('assets/aistudio/whatsapp_bd62bb68.webp')}
                alt="WhatsApp Support"
                loading="lazy"
                decoding="async"
                draggable={false}
                className="w-12 h-12 object-contain"
              />
            </a>

            {/* Floating Cart Trigger on Mobile */}
            {totalCartCount > 0 && (
              <button
                onClick={() => setIsCartOpen(true)}
                aria-label="Open Cart"
                className="md:hidden flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-full font-bold shadow-2xl shadow-red-950/40"
              >
                <ShoppingBag className="w-4 h-4 text-white" />
                <span className="text-xs">Cart ({totalCartCount})</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
      )}
    </LiveVisitorsProvider>
  );
}

export default function App() {
  return (
    <FirebaseErrorBoundary>
      <StoreProvider>
        <StorefrontApp />
      </StoreProvider>
    </FirebaseErrorBoundary>
  );
}
