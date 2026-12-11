import React, { useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { HomeBannerSlider } from './components/HomeBannerSlider';
import { BikeBrandMarquee } from './components/BikeBrandMarquee';
import { HeroSection } from './components/HeroSection';
import { CatalogSection } from './components/CatalogSection';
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
import { SparePart, Order } from './types';
import { ShoppingBag, ArrowUp } from 'lucide-react';
import { resolvePublicAssetUrl } from './utils/imageUrl';

function StorefrontApp() {
  const { adminMode, setAdminMode, cart, settings, currentUser, firebaseState } = useStore();

  const [selectedProduct, setSelectedProduct] = useState<SparePart | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isTrackOrderOpen, setIsTrackOrderOpen] = useState(false);
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [isCustomerAuthOpen, setIsCustomerAuthOpen] = useState(false);
  const [isCustomerPortalOpen, setIsCustomerPortalOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [policiesModalTab, setPoliciesModalTab] = useState<'shipping' | 'returns' | null>(null);

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (adminMode && firebaseState.isAdmin) {
    return (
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
    );
  }
  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-900 flex flex-col font-sans">
      {/* Top Navbar (Clean top bar without Admin button) */}
      <Navbar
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

      {/* Main Content */}
      <main className="flex-1">
        <HomeBannerSlider />
        <BikeBrandMarquee />
        <HeroSection />
        <CatalogSection onSelectProduct={(p) => setSelectedProduct(p)} />
        <OemBrandsMarquee />
      </main>

      {/* Footer (Admin Panel placed at the very bottom & direct policies) */}
      <Footer
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        onOpenPolicies={(tab) => setPoliciesModalTab(tab)}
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
        onOpenCheckoutWithItem={(part, qty) => {
          setSelectedProduct(null);
          if (!currentUser) {
            setIsCustomerAuthOpen(true);
          } else {
            setIsCheckoutOpen(true);
          }
        }}
      />

      {/* Slide-over Shopping Cart */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onProceedToCheckout={() => {
          if (!currentUser) {
            setIsCustomerAuthOpen(true);
          } else {
            setIsCheckoutOpen(true);
          }
        }}
      />

      {/* Multi-step Checkout & Online UPI / COD Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        onOrderSuccess={(order) => {
          // keep open on success screen
        }}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        onOpenCustomerAuth={() => setIsCustomerAuthOpen(true)}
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
        className="fixed bottom-6 left-6 z-30 w-12 h-12 rounded-full bg-black hover:bg-neutral-800 text-white border border-white/15 flex items-center justify-center shadow-xl shadow-black/30 hover:scale-105 active:scale-95 transition-all cursor-pointer"
      >
        <ArrowUp className="w-5 h-5 stroke-[2.5]" />
      </button>

      {/* Floating Action Buttons: WhatsApp & Quick Cart */}
      <div className="fixed bottom-6 right-6 z-30 flex flex-col items-end gap-3">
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
            src={resolvePublicAssetUrl('/assets/aistudio/whatsapp_bd62bb68.png')}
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
