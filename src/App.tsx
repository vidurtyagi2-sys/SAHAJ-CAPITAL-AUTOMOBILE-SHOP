import React, { useState, useEffect, useRef } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { HomeBannerSlider } from './components/HomeBannerSlider';
import { BikeBrandMarquee } from './components/BikeBrandMarquee';
import { HeroSection } from './components/HeroSection';
import { CatalogSection } from './components/CatalogSection';
import { AboutUsSection } from './components/AboutUsSection';
import { WhyChooseUsSection } from './components/WhyChooseUsSection';
import { OurTeamSection } from './components/OurTeamSection';
import { BlogSection } from './components/BlogSection';
import { ReturnsExchangesSection } from './components/ReturnsExchangesSection';
import { OemBrandsMarquee } from './components/OemBrandsMarquee';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { TrackOrderModal } from './components/TrackOrderModal';
import { AdminPanel } from './components/AdminPanel';
import { AdminLoginModal } from './components/AdminLoginModal';
import { InvoiceModal } from './components/InvoiceModal';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { CustomerPortalModal } from './components/CustomerPortalModal';
import { Footer } from './components/Footer';
import { PoliciesModal } from './components/PoliciesModal';
import { FirebaseErrorBoundary } from './components/FirebaseErrorBoundary';
import { LiveVisitorsProvider } from './context/LiveVisitorsContext';
import { SparePart, Order } from './types';
import { PolicyTab } from './data/policiesData';
import { ShoppingBag, ArrowUp, ArrowLeft, Clock, X as CloseIcon } from 'lucide-react';
import { resolvePublicAssetUrl } from './utils/imageUrl';
import {
  buildRecoveredOrderLookup,
  clearActiveOrderId,
  clearPendingRazorpayCheckout,
  disableBeforeUnloadOnMobile,
  extractRazorpayPaymentIdFromUrl,
  getActiveOrderId,
  getActiveOrderSnapshot,
  getCompletedOrderIdForPayment,
  loadPendingRazorpayCheckout,
  setRazorpayCheckoutPaused,
  stripRazorpayParamsFromUrl,
} from './utils/pendingRazorpayOrder';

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
    cart,
    clearCart,
    orders,
    confirmDraftOrderPayment,
    fetchOrderById,
    settings,
    currentUser,
    firebaseState,
  } = useStore();

  const [activePage, setActivePage] = useState<StorePageView>('home');
  const [selectedProduct, setSelectedProduct] = useState<SparePart | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isRazorpayActive, setIsRazorpayActive] = useState(false);
  const [recoveredOrder, setRecoveredOrder] = useState<Order | null>(null);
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

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const isCheckoutMediaPaused = isCheckoutOpen || isRazorpayActive;

  // Pause heavy storefront animations, marquees, banner slides, videos & live visitor listeners whenever checkout/Razorpay is open
  useEffect(() => {
    setRazorpayCheckoutPaused(isCheckoutMediaPaused);
  }, [isCheckoutMediaPaused]);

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

  // Step C: Mobile Tab Reload Recovery & Post-Redirect Payment Reconciliation
  useEffect(() => {
    let cancelled = false;

    const checkReturnedPayment = async (isInitialLoad: boolean) => {
      if (isInitialLoad) {
        disableBeforeUnloadOnMobile();
        setRazorpayCheckoutPaused(false);
      }

      const urlPaymentId = extractRazorpayPaymentIdFromUrl();
      const pending = loadPendingRazorpayCheckout();
      const activeOrderId = getActiveOrderId();

      if (urlPaymentId) {
        stripRazorpayParamsFromUrl();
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
          if (!cancelled) {
            setActiveRecoveryBannerOrder(null);
            setIsRazorpayActive(false);
            setRazorpayCheckoutPaused(false);
            setRecoveredOrder(alreadySaved);
            setIsCheckoutOpen(true);
          }
          return;
        }

        if (pending && pending.cart.length > 0) {
          const isPartial = pending.paymentMethod === 'Partial COD';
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
          if (!cancelled) {
            setActiveRecoveryBannerOrder(null);
            setIsRazorpayActive(false);
            setRazorpayCheckoutPaused(false);
            setRecoveredOrder(savedOrder);
            setIsCheckoutOpen(true);
          }
          return;
        }
      }

      // 2. Step C: On mobile tab reload, if `sca_active_order_id` is still stored and checkout is not open,
      // fetch that order from Firestore (with graceful fallback to local snapshot) so customer can resume or view status smoothly.
      if (activeOrderId && !isRazorpayActiveRef.current && !isCheckoutOpenRef.current) {
        const fetched = (await fetchOrderByIdRef.current(activeOrderId)) || getActiveOrderSnapshot();
        if (cancelled) return;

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
            setActiveRecoveryBannerOrder(null);
            setRecoveredOrder(fetched);
            setIsCheckoutOpen(true);
            return;
          }

          // Still Pending Payment -> show clean, dismissible recovery banner (no UTR popup)
          setActiveRecoveryBannerOrder(fetched);
          return;
        }

        // If no matching order exists anywhere, clean up stale key
        if (isInitialLoad) {
          clearActiveOrderId();
          clearPendingRazorpayCheckout();
        }
      }
    };

    void checkReturnedPayment(true);

    const handleReturnCheck = () => {
      void checkReturnedPayment(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkReturnedPayment(false);
      }
    };

    window.addEventListener('focus', handleReturnCheck);
    window.addEventListener('pageshow', handleReturnCheck);
    window.addEventListener('hashchange', handleReturnCheck);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleReturnCheck);
      window.removeEventListener('pageshow', handleReturnCheck);
      window.removeEventListener('hashchange', handleReturnCheck);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firebaseState.authReady]);

  const handleNavigatePage = (page: StorePageView, sectionId?: string) => {
    if (adminMode) setAdminMode(false);
    setActivePage(page);
    if (sectionId) {
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const visitorPage = adminMode && firebaseState.isAdmin ? 'admin' : activePage;

  return (
    <LiveVisitorsProvider activePage={visitorPage} paused={isCheckoutMediaPaused}>
      {adminMode && firebaseState.isAdmin ? (
        <>
          <AdminPanel
            onClose={() => setAdminMode(false)}
            onViewInvoice={(order) => setInvoiceOrder(order)}
          />
          <InvoiceModal
            order={invoiceOrder}
            settings={settings}
            onClose={() => setInvoiceOrder(null)}
          />
        </>
      ) : (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#fafbfc] text-slate-900 flex flex-col font-sans storefront-protected"
      onContextMenu={handleStorefrontContextMenu}
      onDragStart={handleStorefrontDragStart}
      onCopy={handleStorefrontCopy}
    >
      {/* Top Navbar (Clean top bar with 3-dot menu beside logo) */}
      <Navbar
        activePage={activePage}
        onNavigatePage={handleNavigatePage}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenTrackOrder={() => {
          if (currentUser) {
            setIsCustomerPortalOpen(true);
          } else {
            setIsTrackOrderOpen(true);
          }
        }}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        onOpenCustomerAuth={() => setIsCustomerAuthOpen(true)}
      />

      {/* Step C: Mobile Tab Reload Recovery Banner for Pending Payment Draft Orders */}
      {activeRecoveryBannerOrder && !isCheckoutOpen && (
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
                  setIsCheckoutOpen(true);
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

      {/* Main Content: Clean Storefront Home OR Dedicated Page View */}
      <main className="flex-1">
        {activePage === 'home' ? (
          <>
            <HomeBannerSlider paused={isCheckoutMediaPaused} />
            <BikeBrandMarquee paused={isCheckoutMediaPaused} />
            <HeroSection />
            <CatalogSection onSelectProduct={(p) => setSelectedProduct(p)} />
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
                onShopRelatedParts={() => handleNavigatePage('home', 'catalog-section')}
              />
            )}
          </div>
        )}
      </main>

      {/* Footer (Admin Panel placed at the very bottom & direct policies) */}
      <Footer
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        onOpenPolicies={(tab) => setPoliciesModalTab(tab)}
        onNavigatePage={handleNavigatePage}
        paused={isCheckoutMediaPaused}
      />

      {/* Official Shipping & Return/Refund Policies Modal */}
      <PoliciesModal
        isOpen={!!policiesModalTab}
        initialTab={policiesModalTab || 'shipping'}
        onClose={() => setPoliciesModalTab(null)}
      />

      {/* Product Detail Modal with 4-Photo Gallery */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onOpenCheckoutWithItem={() => {
          setSelectedProduct(null);
          setIsCheckoutOpen(true);
        }}
      />

      {/* Slide-over Shopping Cart */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          setIsCheckoutOpen(true);
        }}
      />

      {/* Multi-step Checkout & Online UPI / COD Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => {
          setIsCheckoutOpen(false);
          setRecoveredOrder(null);
          setResumedDraftOrder(null);
          setIsRazorpayActive(false);
        }}
        onOrderSuccess={() => {
          setActiveRecoveryBannerOrder(null);
        }}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        onOpenCustomerAuth={() => setIsCustomerAuthOpen(true)}
        recoveredOrder={recoveredOrder}
        onClearRecoveredOrder={() => setRecoveredOrder(null)}
        resumedDraftOrder={resumedDraftOrder}
        onClearResumedDraftOrder={() => setResumedDraftOrder(null)}
        onRazorpayActiveChange={setIsRazorpayActive}
      />

      {/* Track Shipment Modal */}
      <TrackOrderModal
        isOpen={isTrackOrderOpen}
        onClose={() => setIsTrackOrderOpen(false)}
      />

      {/* Customer Login / Register Modal */}
      <CustomerAuthModal
        isOpen={isCustomerAuthOpen}
        onClose={() => setIsCustomerAuthOpen(false)}
        onSuccess={() => {
          if (cart.length > 0) {
            setIsCheckoutOpen(true);
          } else {
            setIsCustomerPortalOpen(true);
          }
        }}
      />

      {/* Customer Account & Live Order Status Tracking Portal */}
      <CustomerPortalModal
        isOpen={isCustomerPortalOpen}
        onClose={() => setIsCustomerPortalOpen(false)}
        onViewInvoice={(order) => setInvoiceOrder(order)}
      />

      {/* Admin Login Dialog */}
      <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onSuccess={() => setAdminMode(true)}
      />

      {/* Tax Invoice Modal */}
      <InvoiceModal
        order={invoiceOrder}
        settings={settings}
        onClose={() => setInvoiceOrder(null)}
      />

      {/* Floating Scroll-to-Top Arrow Button (Left Side, Black Round) */}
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
            src={resolvePublicAssetUrl('assets/aistudio/whatsapp_bd62bb68.png')}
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
