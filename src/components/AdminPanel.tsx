import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { SparePart, Order } from '../types';
import { ShippingLabelModal } from './ShippingLabelModal';
import { AdminCodReport } from './AdminCodReport';
import { AdminTrackOrderModal } from './AdminTrackOrderModal';
import { AdminFirebaseBar } from './AdminFirebaseBar';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminOrdersTab } from './admin/AdminOrdersTab';
import { AdminCustomersTab } from './admin/AdminCustomersTab';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { AdminPartFormModal, PartFormPayload } from './admin/AdminPartFormModal';
import { AdminDispatchModal } from './admin/AdminDispatchModal';
import { AdminCategoryManagerModal } from './admin/AdminCategoryManagerModal';
import { AdminStorageInfoModal } from './admin/AdminStorageInfoModal';
import { AdminEditOrderModal } from './admin/AdminEditOrderModal';
import { AdminConfirmDeleteModals } from './admin/AdminConfirmDeleteModals';
import { AdminQuickPhotoModal } from './admin/AdminQuickPhotoModal';
import { AdminTopBar, AdminTabBar, AdminTabKey } from './admin/AdminHeaderNav';
import { AdminToast, AdminToastData } from './admin/AdminToast';
import {
  getDelhiveryStatus,
  checkDelhiveryServiceability,
  getServerAdminAuthStatus,
  DelhiveryStatus,
  DelhiveryServiceabilityResult,
} from '../utils/delhiveryApi';
import { checkFshipPincodeServiceability } from '../utils/fshipApi';
import { matchesProductSearch } from '../utils/bikeCompatibility';

interface AdminPanelProps {
  onClose: () => void;
  onViewInvoice: (order: Order) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onClose, onViewInvoice }) => {
  const {
    products,
    orders,
    customerAccounts,
    settings,
    categories,
    firebaseState,
    signInFirebaseWithGoogle,
    signOutFirebase,
    syncLocalDataToFirebase,
    addCategory,
    editCategory,
    deleteCategory,
    addProduct,
    updateProduct,
    deleteProduct,
    bulkDeleteProducts,
    updateStock,
    updateOrderStatus,
    updatePaymentStatus,
    editOrder,
    deleteOrder,
    updateSettings,
    fshipApiSignature,
    updateFshipApiSignature,
    resetToDefaults,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTabKey>('orders');
  const [orderPipelineFilter, setOrderPipelineFilter] = useState<'all' | 'new' | 'confirmed' | 'shipped'>('all');
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [copiedAwbOrderId, setCopiedAwbOrderId] = useState<string | null>(null);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminCategory, setAdminCategory] = useState('All');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [dashboardFilter, setDashboardFilter] = useState<'all' | 'paid' | 'pending' | 'cod'>('all');
  const [dashboardSearch, setDashboardSearch] = useState('');

  // Modal target states
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPart, setEditingPart] = useState<SparePart | null>(null);
  const [partToDelete, setPartToDelete] = useState<SparePart | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [showCategoryManagerModal, setShowCategoryManagerModal] = useState(false);
  const [showStorageInfoModal, setShowStorageInfoModal] = useState(false);
  const [quickPhotoPart, setQuickPhotoPart] = useState<SparePart | null>(null);
  const [labelOrder, setLabelOrder] = useState<Order | null>(null);
  const [trackingOrder, setTrackingOrder] = useState<Order | null>(null);
  const [shippingPrompt, setShippingPrompt] = useState<{
    orderId: string;
    initialTracking: string;
  } | null>(null);
  const [excelToast, setExcelToast] = useState<AdminToastData | null>(null);

  // Delhivery & server admin session state
  const [delhiveryStatus, setDelhiveryStatus] = useState<DelhiveryStatus>({
    configured: false,
    env: 'production',
    pickupLocation: 'Sahaj Capital Automobile',
  });
  const [delhiveryStatusLoading, setDelhiveryStatusLoading] = useState(true);
  const [testPincode, setTestPincode] = useState('201016');
  const [testPincodeLoading, setTestPincodeLoading] = useState(false);
  const [testPincodeResult, setTestPincodeResult] = useState<DelhiveryServiceabilityResult | null>(null);
  const [serverAdminToken, setServerAdminToken] = useState<string | null>(null);
  const [serverAuthMode, setServerAuthMode] = useState<'env' | 'claimed' | 'needs_setup'>('needs_setup');

  const showToast = (message: string, subText?: string, partName?: string, durationMs = 6000) => {
    setExcelToast({ message, subText, partName });
    setTimeout(() => setExcelToast(null), durationMs);
  };

  const refreshDelhiveryConnection = async () => {
    setDelhiveryStatusLoading(true);
    try {
      const [statusRes, authRes] = await Promise.all([
        getDelhiveryStatus(),
        getServerAdminAuthStatus(),
      ]);
      setDelhiveryStatus(statusRes);
      setServerAuthMode(authRes.mode);
    } catch {
      // Keep safe defaults
    } finally {
      setDelhiveryStatusLoading(false);
    }
  };

  useEffect(() => {
    refreshDelhiveryConnection();
  }, []);

  // Derived metrics & filtered views
  const totalRevenue = orders.reduce(
    (sum, o) => (o.paymentStatus?.toLowerCase() === 'paid' ? sum + o.total : sum),
    0
  );
  const newOrdersCount = orders.filter((o) => o.orderStatus === 'pending').length;
  const confirmedReadyCount = orders.filter(
    (o) => o.orderStatus === 'confirmed' || o.orderStatus === 'packed'
  ).length;
  const shippedOrdersCount = orders.filter(
    (o) => o.orderStatus === 'shipped' || o.orderStatus === 'delivered'
  ).length;
  const codOrdersCount = orders.filter((o) => o.paymentMethod === 'cod').length;
  const pendingOrdersCount = newOrdersCount + confirmedReadyCount;
  const lowStockCount = products.filter((p) => p.stock <= 5).length;

  const filteredPipelineOrders = orders.filter((order) => {
    if (orderPipelineFilter === 'new' && order.orderStatus !== 'pending') return false;
    if (
      orderPipelineFilter === 'confirmed' &&
      order.orderStatus !== 'confirmed' &&
      order.orderStatus !== 'packed'
    ) {
      return false;
    }
    if (
      orderPipelineFilter === 'shipped' &&
      order.orderStatus !== 'shipped' &&
      order.orderStatus !== 'delivered'
    ) {
      return false;
    }

    const q = orderSearchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      order.id.toLowerCase().includes(q) ||
      order.customer.fullName.toLowerCase().includes(q) ||
      order.customer.phone.toLowerCase().includes(q) ||
      (order.trackingNumber || '').toLowerCase().includes(q) ||
      order.customer.pincode.includes(q)
    );
  });

  const filteredProducts = products.filter((p) => {
    const matchesSearch = !adminSearch.trim() || matchesProductSearch(p, adminSearch);
    return (
      matchesSearch &&
      (adminCategory === 'All' ||
        p.category.trim().toLowerCase() === adminCategory.trim().toLowerCase())
    );
  });

  const handleQuickConfirmOrder = (order: Order) => {
    updateOrderStatus(order.id, 'confirmed');
    showToast(
      `Order Confirmed: ${order.id}`,
      `${order.customer.fullName} का ऑर्डर कन्फर्म हो गया — अब Create Shipment से AWB बनाएं`,
      undefined,
      4000
    );
  };

  const handleCopyOrderAwb = (orderId: string, awb: string) => {
    navigator.clipboard?.writeText(awb);
    setCopiedAwbOrderId(orderId);
    setTimeout(() => setCopiedAwbOrderId(null), 2000);
  };

  const handleSavePart = (payload: PartFormPayload, editingPartId: string | null) => {
    if (editingPartId) updateProduct(editingPartId, payload);
    else addProduct(payload);
    setEditingPart(null);
    setShowAddModal(false);
    showToast(
      `✓ पार्ट "${payload.name}" सफलतापूर्वक सेव हो गया!`,
      'डेटा सुरक्षित सेव हो गया है। ज़रूरत होने पर आप ऊपर या नीचे से Excel Sheet डाउनलोड कर सकते हैं।',
      payload.name
    );
  };

  const handleSaveQuickPhotos = (partId: string, partName: string, cleanedImages: string[]) => {
    updateProduct(partId, { imageUrl: cleanedImages[0], images: cleanedImages });
    setQuickPhotoPart(null);
    showToast(
      `✓ "${partName}" की फोटो अपडेट हो गई और वेबसाइट पर दिख रही है!`,
      `${cleanedImages.length} photo URL(s) saved & live on storefront.`,
      partName
    );
  };

  const handleTestDelhiveryPincode = async () => {
    const clean = testPincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setTestPincodeResult({
        serviceable: false,
        pincode: clean,
        error: 'Please enter a valid 6-digit Indian pincode.',
      });
      return;
    }
    setTestPincodeLoading(true);
    setTestPincodeResult(null);
    try {
      const res = settings.fshipEnabled
        ? await checkFshipPincodeServiceability(clean, {
            env: settings.fshipEnv || 'staging',
            clientKey: fshipApiSignature,
            sourcePincode: settings.fshipSourcePincode || '201016',
          })
        : await checkDelhiveryServiceability(clean);
      setTestPincodeResult(res);
    } catch {
      setTestPincodeResult({
        serviceable: false,
        pincode: clean,
        error: 'Could not reach courier serviceability route.',
      });
    } finally {
      setTestPincodeLoading(false);
    }
  };

  const dispatchTargetOrder = shippingPrompt
    ? orders.find((o) => o.id === shippingPrompt.orderId) || null
    : null;

  return (
    <div className="min-h-screen bg-[#0b0d13] text-slate-100 flex flex-col">
      <AdminTopBar storeName={settings.storeName} onClose={onClose} />

      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <AdminTabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          productsCount={products.length}
          ordersCount={orders.length}
          pendingOrdersCount={pendingOrdersCount}
          codOrdersCount={codOrdersCount}
          customersCount={customerAccounts.length}
        />

        <AdminFirebaseBar
          firebaseState={firebaseState}
          onSignInGoogle={signInFirebaseWithGoogle}
          onSignOut={signOutFirebase}
          onSyncAllToFirebase={syncLocalDataToFirebase}
        />

        {activeTab === 'products' && (
          <AdminProductsTab
            products={products}
            filteredProducts={filteredProducts}
            categories={categories}
            adminSearch={adminSearch}
            setAdminSearch={setAdminSearch}
            adminCategory={adminCategory}
            setAdminCategory={setAdminCategory}
            selectedProductIds={selectedProductIds}
            setSelectedProductIds={setSelectedProductIds}
            onSelectAllProducts={() =>
              setSelectedProductIds(
                selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0
                  ? []
                  : filteredProducts.map((p) => p.id)
              )
            }
            onToggleSelectProduct={(id) =>
              setSelectedProductIds((prev) =>
                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
              )
            }
            onOpenBulkDeleteConfirm={() => setShowBulkDeleteConfirm(true)}
            onOpenStorageInfo={() => setShowStorageInfoModal(true)}
            onOpenCategoryManager={() => setShowCategoryManagerModal(true)}
            onOpenAddPartModal={() => {
              setEditingPart(null);
              setShowAddModal(true);
            }}
            onOpenQuickPhotoModal={setQuickPhotoPart}
            onOpenEditModal={(part) => {
              setEditingPart(part);
              setShowAddModal(true);
            }}
            onDeletePartRequest={setPartToDelete}
            onUpdateStock={updateStock}
          />
        )}

        {activeTab === 'orders' && (
          <AdminOrdersTab
            orders={orders}
            filteredPipelineOrders={filteredPipelineOrders}
            orderPipelineFilter={orderPipelineFilter}
            setOrderPipelineFilter={setOrderPipelineFilter}
            orderSearchQuery={orderSearchQuery}
            setOrderSearchQuery={setOrderSearchQuery}
            newOrdersCount={newOrdersCount}
            confirmedReadyCount={confirmedReadyCount}
            shippedOrdersCount={shippedOrdersCount}
            codOrdersCount={codOrdersCount}
            copiedAwbOrderId={copiedAwbOrderId}
            onOpenCodReport={() => setActiveTab('cod_report')}
            onUpdatePaymentStatus={updatePaymentStatus}
            onUpdateOrderStatus={updateOrderStatus}
            onOpenShippingPrompt={(orderId, existingTracking) =>
              setShippingPrompt({ orderId, initialTracking: existingTracking || '' })
            }
            onOpenEditOrder={setEditingOrder}
            onDeleteOrderRequest={setOrderToDelete}
            onViewInvoice={onViewInvoice}
            onQuickConfirmOrder={handleQuickConfirmOrder}
            onOpenLabelModal={setLabelOrder}
            onOpenTrackingModal={setTrackingOrder}
            onCopyOrderAwb={handleCopyOrderAwb}
          />
        )}

        {activeTab === 'cod_report' && (
          <AdminCodReport
            orders={orders}
            onTogglePaymentStatus={updatePaymentStatus}
            onGenerateLabel={setLabelOrder}
            onTrackOrder={setTrackingOrder}
            onViewInvoice={onViewInvoice}
          />
        )}

        {activeTab === 'customers' && (
          <AdminCustomersTab customerAccounts={customerAccounts} orders={orders} />
        )}

        {activeTab === 'dashboard' && (
          <AdminDashboardTab
            orders={orders}
            productsCount={products.length}
            totalRevenue={totalRevenue}
            totalOrdersCount={orders.length}
            pendingOrdersCount={pendingOrdersCount}
            lowStockCount={lowStockCount}
            dashboardFilter={dashboardFilter}
            setDashboardFilter={setDashboardFilter}
            dashboardSearch={dashboardSearch}
            setDashboardSearch={setDashboardSearch}
            onQuickAddPart={() => {
              setEditingPart(null);
              setShowAddModal(true);
            }}
            onManageOrders={() => setActiveTab('orders')}
            onOpenEditOrder={setEditingOrder}
            onDeleteOrderRequest={setOrderToDelete}
            onViewInvoice={onViewInvoice}
          />
        )}

        {activeTab === 'settings' && (
          <AdminSettingsTab
            settings={settings}
            updateSettings={updateSettings}
            fshipApiSignature={fshipApiSignature}
            updateFshipApiSignature={updateFshipApiSignature}
            resetToDefaults={resetToDefaults}
            delhiveryStatus={delhiveryStatus}
            delhiveryStatusLoading={delhiveryStatusLoading}
            refreshDelhiveryConnection={refreshDelhiveryConnection}
            testPincode={testPincode}
            setTestPincode={setTestPincode}
            testPincodeLoading={testPincodeLoading}
            testPincodeResult={testPincodeResult}
            onTestDelhiveryPincode={handleTestDelhiveryPincode}
          />
        )}
      </div>

      {/* MODULAR ADMIN MODALS */}
      {showAddModal && (
        <AdminPartFormModal
          key={editingPart ? editingPart.id : 'new-part'}
          editingPart={editingPart}
          categories={categories}
          products={products}
          addCategory={addCategory}
          editCategory={editCategory}
          deleteCategory={deleteCategory}
          onSave={handleSavePart}
          onValidationError={(msg, sub) => showToast(msg, sub, undefined, 4000)}
          onClose={() => {
            setShowAddModal(false);
            setEditingPart(null);
          }}
        />
      )}

      {dispatchTargetOrder && shippingPrompt && (
        <AdminDispatchModal
          key={dispatchTargetOrder.id}
          order={dispatchTargetOrder}
          settings={settings}
          fshipApiSignature={fshipApiSignature}
          initialTrackingNumber={shippingPrompt.initialTracking}
          delhiveryStatus={delhiveryStatus}
          serverAdminToken={serverAdminToken}
          serverAuthMode={serverAuthMode}
          onSetServerAdminToken={setServerAdminToken}
          onSetServerAuthMode={setServerAuthMode}
          onConfirmManualDispatch={(orderId, courierPartner, trackingNumber) => {
            updateOrderStatus(orderId, 'shipped', courierPartner, trackingNumber);
            setShippingPrompt(null);
          }}
          onFshipBooked={(orderId, courierName, waybill, fshipOrderId) => {
            updateOrderStatus(orderId, 'shipped', courierName, waybill);
            if (fshipOrderId) {
              editOrder(orderId, { fshipOrderId });
            }
            showToast(
              `Fship AWB Generated: ${waybill}`,
              `Order ${orderId} booked via ${courierName}. You can now register pickup.`,
              undefined,
              5000
            );
          }}
          onPickupRegistered={(orderId, waybill) => {
            editOrder(orderId, { pickupRegistered: true });
            showToast(
              `Fship Pickup Registered`,
              `Pickup scheduled for AWB ${waybill} (Order ${orderId})`,
              undefined,
              4500
            );
          }}
          onClose={() => setShippingPrompt(null)}
        />
      )}

      {showCategoryManagerModal && (
        <AdminCategoryManagerModal
          categories={categories}
          products={products}
          addCategory={addCategory}
          editCategory={editCategory}
          deleteCategory={deleteCategory}
          onClose={() => setShowCategoryManagerModal(false)}
        />
      )}

      {showStorageInfoModal && (
        <AdminStorageInfoModal
          products={products}
          categories={categories}
          orders={orders}
          onClose={() => setShowStorageInfoModal(false)}
        />
      )}

      {editingOrder && (
        <AdminEditOrderModal
          key={editingOrder.id}
          order={editingOrder}
          onSave={(orderId, updates) => {
            editOrder(orderId, updates);
            setEditingOrder(null);
            showToast(
              `✓ आर्डर #${orderId} सफलतापूर्वक अपडेट हो गया!`,
              'सभी बदलाव सुरक्षित सेव हो चुके हैं।'
            );
          }}
          onClose={() => setEditingOrder(null)}
        />
      )}

      <AdminConfirmDeleteModals
        products={products}
        partToDelete={partToDelete}
        onCancelDeletePart={() => setPartToDelete(null)}
        onConfirmDeletePart={() => {
          if (!partToDelete) return;
          const partName = partToDelete.name;
          deleteProduct(partToDelete.id);
          setSelectedProductIds((prev) => prev.filter((id) => id !== partToDelete.id));
          setPartToDelete(null);
          showToast(
            `✓ पार्ट "${partName}" सफलतापूर्वक हटा दिया गया!`,
            'कैटलॉग और लोकल स्टोरेज से हटा दिया गया है।'
          );
        }}
        showBulkDeleteConfirm={showBulkDeleteConfirm}
        selectedProductIds={selectedProductIds}
        onCancelBulkDelete={() => setShowBulkDeleteConfirm(false)}
        onConfirmBulkDelete={() => {
          if (selectedProductIds.length === 0) return;
          const count = selectedProductIds.length;
          bulkDeleteProducts(selectedProductIds);
          setSelectedProductIds([]);
          setShowBulkDeleteConfirm(false);
          showToast(
            `✓ ${count} स्पेयर पार्ट्स सफलतापूर्वक हटा दिए गए!`,
            'कैटलॉग पूरी तरह अपडेट हो चुका है।'
          );
        }}
        orderToDelete={orderToDelete}
        onCancelDeleteOrder={() => setOrderToDelete(null)}
        onConfirmDeleteOrder={() => {
          if (!orderToDelete) return;
          const deletedId = orderToDelete.id;
          deleteOrder(deletedId);
          setOrderToDelete(null);
          showToast(
            `✓ आर्डर #${deletedId} सफलतापूर्वक हटा दिया गया!`,
            'डेटाबेस और रिकॉर्ड से हटा दिया गया है।'
          );
        }}
      />

      {quickPhotoPart && (
        <AdminQuickPhotoModal
          key={quickPhotoPart.id}
          part={quickPhotoPart}
          onSave={handleSaveQuickPhotos}
          onClose={() => setQuickPhotoPart(null)}
        />
      )}

      {labelOrder && (
        <ShippingLabelModal
          order={labelOrder}
          settings={settings}
          adminToken={serverAdminToken}
          onClose={() => setLabelOrder(null)}
        />
      )}

      {trackingOrder && (
        <AdminTrackOrderModal order={trackingOrder} onClose={() => setTrackingOrder(null)} />
      )}

      {excelToast && (
        <AdminToast toast={excelToast} products={products} onDismiss={() => setExcelToast(null)} />
      )}
    </div>
  );
};
