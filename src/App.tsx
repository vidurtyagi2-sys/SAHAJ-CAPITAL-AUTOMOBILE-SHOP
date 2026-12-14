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
import { ShoppingBag, ArrowUp, ArrowLeft } from 'lucide-react';
import { resolvePublicAssetUrl } from './utils/imageUrl';
import { PendingPaymentRecoveryModal } from './components/PendingPaymentRecoveryModal';
import {
  PendingRazorpayCheckout,
  buildRecoveredOrderLookup,
  clearPendingRazorpayCheckout,
  extractRazorpayPaymentIdFromUrl,
  getCompletedOrderIdForPayment,
  loadPendingRazorpayCheckout,
  stripRazorpayParamsFromUrl,
  unlockMobileScrollAfterRazorpay,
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
    orders,
    placeOrder,
    addToCart,
    settings,
    currentUser,
    firebaseState,
  } = useStore();

  const [activePage, setActivePage] = useState<StorePageView>('home');
  const [selectedProduct, setSelectedProduct] = useState<SparePart | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [recoveredOrder, setRecoveredOrder] = useState<Order | null>(null);
  const [pendingRecovery, setPendingRecovery] = useState<PendingRazorpayCheckout | null>(null);
  const recoveryCheckedRef = useRef(false);
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isCustomerAuthOpen, setIsCustomerAuthOpen] = useState(false);
  const [isCustomerPortalOpen, setIsCustomerPortalOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [policiesModalTab, setPoliciesModalTab] = useState<PolicyTab | null>(null);

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // App-load recovery check for mobile UPI (Paytm/PhonePe/GPay) redirects or mid-checkout browser reloads
  useEffect(() => {
    if (recoveryCheckedRef.current) return;
    recoveryCheckedRef.current = true;

    unlockMobileScrollAfterRazorpay();

    const urlPaymentId = extractRazorpayPaymentIdFromUrl();
    const pending = loadPendingRazorpayCheckout();

    if (urlPaymentId) {
      stripRazorpayParamsFromUrl();
    }

    const capturedPaymentId = urlPaymentId || pending?.razorpayPaymentId || '';

    if (capturedPaymentId) {
      const completedId = getCompletedOrderIdForPayment(capturedPaymentId);
      const alreadySaved = buildRecoveredOrderLookup(
        orders,
        capturedPaymentId,
        completedId || pending?.savedOrderId
      );

      if (alreadySaved) {
        clearPendingRazorpayCheckout();
        setRecoveredOrder(alreadySaved);
        setIsCheckoutOpen(true);
        return;
      }

      if (pending && pending.cart.length > 0) {
        const isPartial = pending.paymentMethod === 'Partial COD';
        const savedOrder = placeOrder(
          pending.customer,
          pending.paymentMethod,
          isPartial ? `RZP-ADV: ${capturedPaymentId}` : `RZP: ${capturedPaymentId}`,
          pending.shippingFee,
          pending.discount,
          capturedPaymentId,
          pending.cart
        );
        clearPendingRazorpayCheckout();
        setRecoveredOrder(savedOrder);
        setIsCheckoutOpen(true);
        return;
      }
    }

    // If the mobile browser reloaded while the customer was in Paytm/UPI before returning a payment ID
    if (pending && pending.status === 'awaiting_payment' && pending.cart.length > 0) {
      setPendingRecovery(pending);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmRecoveredPayment = (referenceId: string) => {
    if (!pendingRecovery) return;
    const isPartial = pendingRecovery.paymentMethod === 'Partial COD';
    const savedOrder = placeOrder(
      pendingRecovery.customer,
      pendingRecovery.paymentMethod,
      isPartial ? `RZP-ADV: ${referenceId}` : `RZP: ${referenceId}`,
      pendingRecovery.shippingFee,
      pendingRecovery.discount,
      referenceId,
      pendingRecovery.cart
    );
    clearPendingRazorpayCheckout();
    setPendingRecovery(null);
    setRecoveredOrder(savedOrder);
    setIsCheckoutOpen(true);
  };

  const handleRetryRecoveredCheckout = () => {
    if (pendingRecovery && cart.length === 0 && pendingRecovery.cart.length > 0) {
      pendingRecovery.cart.forEach((item) => addToCart(item.part, item.quantity));
    }
    clearPendingRazorpayCheckout();
    setPendingRecovery(null);
    setRecoveredOrder(null);
    setIsCheckoutOpen(true);
  };

  const handleDismissRecovery = () => {
    clearPendingRazorpayCheckout();
    setPendingRecovery(null);
  };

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
    <LiveVisitorsProvider activePage={visitorPage}>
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
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#fafbfc] text-slate-900 flex flex-col font-sans">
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

      {/* Main Content: Clean Storefront Home OR Dedicated Page View */}
      <main className="flex-1">
        {activePage === 'home' ? (
          <>
            <HomeBannerSlider />
            <BikeBrandMarquee />
            <HeroSection />
            <CatalogSection onSelectProduct={(p) => setSelectedProduct(p)} />
            <OemBrandsMarquee />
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
        }}
        onOrderSuccess={() => {
          // keep open on success screen
        }}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        onOpenCustomerAuth={() => setIsCustomerAuthOpen(true)}
        recoveredOrder={recoveredOrder}
        onClearRecoveredOrder={() => setRecoveredOrder(null)}
      />

      {/* Mobile UPI / Razorpay Reload Recovery Prompt */}
      <PendingPaymentRecoveryModal
        pending={pendingRecovery}
        onConfirmPaid={handleConfirmRecoveredPayment}
        onRetryCheckout={handleRetryRecoveredCheckout}
        onDismiss={handleDismissRecovery}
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
