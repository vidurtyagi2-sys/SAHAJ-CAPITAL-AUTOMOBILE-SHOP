import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useStore } from '../context/StoreContext';
import { SparePart, Order, WalkInSale } from '../types';
import { AdminFirebaseBar } from './AdminFirebaseBar';
import { buildActiveCustomerDirectory } from '../utils/customerDirectory';
import type { PartFormPayload } from './admin/AdminPartFormModal';
import { AdminTopBar, AdminTabBar, AdminTabKey } from './admin/AdminHeaderNav';
import type { ChangeRequestTarget } from './admin/AdminChangeRequestModal';
import { AdminToast, AdminToastData } from './admin/AdminToast';
import type { DelhiveryStatus, DelhiveryServiceabilityResult } from '../utils/delhiveryApi';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
import { matchesProductSearch } from '../utils/bikeCompatibility';

const ShippingLabelModal = lazy(() =>
  import('./ShippingLabelModal').then((m) => ({ default: m.ShippingLabelModal }))
);
const AdminCodReport = lazy(() =>
  import('./AdminCodReport').then((m) => ({ default: m.AdminCodReport }))
);
const AdminTrackOrderModal = lazy(() =>
  import('./AdminTrackOrderModal').then((m) => ({ default: m.AdminTrackOrderModal }))
);
const AdminProductsTab = lazy(() =>
  import('./admin/AdminProductsTab').then((m) => ({ default: m.AdminProductsTab }))
);
const AdminOrdersTab = lazy(() =>
  import('./admin/AdminOrdersTab').then((m) => ({ default: m.AdminOrdersTab }))
);
const AdminWalkInSalesTab = lazy(() =>
  import('./admin/AdminWalkInSalesTab').then((m) => ({ default: m.AdminWalkInSalesTab }))
);
const AdminCustomersTab = lazy(() =>
  import('./admin/AdminCustomersTab').then((m) => ({ default: m.AdminCustomersTab }))
);
const AdminDashboardTab = lazy(() =>
  import('./admin/AdminDashboardTab').then((m) => ({ default: m.AdminDashboardTab }))
);
const AdminSettingsTab = lazy(() =>
  import('./admin/AdminSettingsTab').then((m) => ({ default: m.AdminSettingsTab }))
);
const AdminTeamTab = lazy(() =>
  import('./admin/AdminTeamTab').then((m) => ({ default: m.AdminTeamTab }))
);
const AdminBlogTab = lazy(() =>
  import('./admin/AdminBlogTab').then((m) => ({ default: m.AdminBlogTab }))
);
const AdminReturnsTab = lazy(() =>
  import('./admin/AdminReturnsTab').then((m) => ({ default: m.AdminReturnsTab }))
);
const AdminPartFormModal = lazy(() =>
  import('./admin/AdminPartFormModal').then((m) => ({ default: m.AdminPartFormModal }))
);
const AdminDispatchModal = lazy(() =>
  import('./admin/AdminDispatchModal').then((m) => ({ default: m.AdminDispatchModal }))
);
const AdminCategoryManagerModal = lazy(() =>
  import('./admin/AdminCategoryManagerModal').then((m) => ({
    default: m.AdminCategoryManagerModal,
  }))
);
const AdminStorageInfoModal = lazy(() =>
  import('./admin/AdminStorageInfoModal').then((m) => ({ default: m.AdminStorageInfoModal }))
);
const AdminEditOrderModal = lazy(() =>
  import('./admin/AdminEditOrderModal').then((m) => ({ default: m.AdminEditOrderModal }))
);
const AdminConfirmDeleteModals = lazy(() =>
  import('./admin/AdminConfirmDeleteModals').then((m) => ({
    default: m.AdminConfirmDeleteModals,
  }))
);
const AdminQuickPhotoModal = lazy(() =>
  import('./admin/AdminQuickPhotoModal').then((m) => ({ default: m.AdminQuickPhotoModal }))
);
const AdminStaffTab = lazy(() =>
  import('./admin/AdminStaffTab').then((m) => ({ default: m.AdminStaffTab }))
);
const AdminApprovalsTab = lazy(() =>
  import('./admin/AdminApprovalsTab').then((m) => ({ default: m.AdminApprovalsTab }))
);
const AdminRecycleBinTab = lazy(() =>
  import('./admin/AdminRecycleBinTab').then((m) => ({ default: m.AdminRecycleBinTab }))
);
const AdminChangeRequestModal = lazy(() =>
  import('./admin/AdminChangeRequestModal').then((m) => ({
    default: m.AdminChangeRequestModal,
  }))
);

const AdminTabLoadingFallback = () => (
  <div className="flex items-center justify-center py-16 text-slate-400 text-sm">
    <span className="inline-block h-4 w-4 mr-2 rounded-full border-2 border-slate-500 border-t-amber-400 animate-spin" />
    Loading section...
  </div>
);

interface AdminPanelProps {
  onClose: () => void;
  onViewInvoice: (order: Order) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ onClose, onViewInvoice }) => {
  const {
    products,
    orders,
    deletedOrders,
    ordersCloudReady,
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
    updateProductAndSync,
    restoreProductsFromBackup,
    deleteProduct,
    bulkDeleteProducts,
    updateStock,
    updateOrderStatus,
    updatePaymentStatus,
    editOrder,
    deleteOrder,
    restoreOrder,
    permanentlyDeleteOrder,
    emptyRecycleBin,
    updateSettings,
    saveCategoryDisplayOrder,
    fshipApiSignature,
    updateFshipApiSignature,
    teamMembers,
    addTeamMember,
    updateTeamMember,
    deleteTeamMember,
    reorderTeamMember,
    blogs,
    addBlogPost,
    updateBlogPost,
    deleteBlogPost,
    walkInSales,
    addWalkInSale,
    updateWalkInSale,
    deleteWalkInSale,
    addCustomerDirectoryEntry,
    updateCustomerDirectoryEntry,
    deleteCustomerDirectoryEntry,
    returnRequests,
    submitReturnRequest,
    updateReturnRequest,
    deleteReturnRequest,
    resetToDefaults,
    isSuperAdmin,
    isExecutive,
    staffSession,
    pendingApprovalsCount,
    logoutStaffExecutive,
    syncRazorpayOrders,
  } = useStore();

  const [activeTab, setActiveTab] = useState<AdminTabKey>('orders');
  const [changeRequestTarget, setChangeRequestTarget] = useState<ChangeRequestTarget | null>(null);

  const safeActiveTab: AdminTabKey = (() => {
    const restrictedForExec: AdminTabKey[] = [
      'dashboard',
      'settings',
      'team',
      'blog',
      'team_staff',
      'approvals',
      'recycle_bin',
    ];
    if (isExecutive && restrictedForExec.includes(activeTab)) {
      return 'orders';
    }
    if (
      !isSuperAdmin &&
      (activeTab === 'team_staff' || activeTab === 'approvals' || activeTab === 'recycle_bin')
    ) {
      return 'orders';
    }
    return activeTab;
  })();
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
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [syncingRazorpayOrders, setSyncingRazorpayOrders] = useState(false);
  const hasAutoSyncedRazorpayRef = useRef(false);

  // Static-host safe local estimator status (no direct browser Fship/Delhivery API calls)
  const delhiveryStatus: DelhiveryStatus = {
    configured: false,
    env: 'production',
    pickupLocation: 'Sahaj Capital Automobile (Crossings Republik, 201016)',
  };
  const [testPincode, setTestPincode] = useState('201016');
  const [testPincodeResult, setTestPincodeResult] = useState<DelhiveryServiceabilityResult | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (message: string, subText?: string, partName?: string, durationMs = 6000) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setExcelToast({ message, subText, partName });
    toastTimerRef.current = setTimeout(() => {
      setExcelToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const handleSyncRazorpayOrders = async (silent = false) => {
    if (isExecutive || !isSuperAdmin || syncingRazorpayOrders) return;
    setSyncingRazorpayOrders(true);
    try {
      const res = await syncRazorpayOrders(35);
      if (res.success) {
        if (!silent || res.syncedCount > 0) {
          showToast(
            res.syncedCount > 0
              ? `Synced ${res.syncedCount} Razorpay order(s) to Admin Panel!`
              : `All ${res.matchedOrders} recent Razorpay orders are already up to date.`,
            res.syncedCount > 0
              ? 'Firestore database & Executive workspace updated (no duplicate SMS/email sent).'
              : 'No missing paid orders found in Razorpay.',
            undefined,
            5500
          );
        }
      } else if (!silent) {
        showToast(
          'Razorpay Sync Notice',
          res.error || 'Could not sync Razorpay orders right now.',
          undefined,
          5500
        );
      }
    } finally {
      setSyncingRazorpayOrders(false);
    }
  };

  useEffect(() => {
    if (
      !isSuperAdmin ||
      isExecutive ||
      !firebaseState.user ||
      !ordersCloudReady ||
      hasAutoSyncedRazorpayRef.current
    ) {
      return;
    }
    hasAutoSyncedRazorpayRef.current = true;
    void handleSyncRazorpayOrders(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, isExecutive, firebaseState.user, ordersCloudReady]);

  // Derived metrics & filtered views
  const totalRevenue = orders.reduce((sum, o) => {
    if (o.paymentStatus?.toLowerCase() === 'paid') return sum + o.total;
    if (o.paymentStatus === 'Partial Paid') return sum + (o.advancePaid ?? 150);
    return sum;
  }, 0);
  const newOrdersCount = orders.filter((o) => o.orderStatus === 'pending').length;
  const confirmedReadyCount = orders.filter(
    (o) => o.orderStatus === 'confirmed' || o.orderStatus === 'packed'
  ).length;
  const shippedOrdersCount = orders.filter(
    (o) => o.orderStatus === 'shipped' || o.orderStatus === 'delivered'
  ).length;
  const codOrdersCount = orders.filter(
    (o) =>
      o.paymentMethod === 'Partial COD' ||
      o.paymentMode === 'Partial COD' ||
      o.paymentMethod === 'cod'
  ).length;
  const pendingOrdersCount = newOrdersCount + confirmedReadyCount;
  const lowStockCount = products.filter((p) => p.stock <= 5).length;
  const activeCustomersCount = buildActiveCustomerDirectory(customerAccounts, orders).length;
  const pendingReturnsCount = returnRequests.filter((r) => r.status === 'review').length;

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
    if (isExecutive) return;
    updateOrderStatus(order.id, 'confirmed');
    showToast(
      `Order Confirmed: ${order.id}`,
      `${order.customer.fullName} का ऑर्डर कन्फर्म हो गया — अब Create Shipment से AWB बनाएं`,
      undefined,
      4000
    );
  };

  const handleCopyOrderAwb = (orderId: string, awb: string) => {
    if (isExecutive) return;
    navigator.clipboard?.writeText(awb);
    setCopiedAwbOrderId(orderId);
    setTimeout(() => setCopiedAwbOrderId(null), 2000);
  };

  const handleSavePart = (
    payload: PartFormPayload,
    editingPartId: string | null
  ): SparePart | void => {
    let savedPart: SparePart | undefined;
    if (editingPartId && !isExecutive) {
      updateProduct(editingPartId, payload);
    } else {
      savedPart = addProduct(payload);
    }
    showToast(
      `Saved successfully! पार्ट "${payload.name}" सेव हो गया`,
      'डेटा सुरक्षित सेव हो गया है।',
      payload.name
    );
    return savedPart;
  };

  const handleQuickSaveProduct = (
    partId: string,
    updates: Partial<SparePart>,
    partName: string
  ) => {
    if (isExecutive) return;
    updateProduct(partId, updates);
    showToast(
      `Saved successfully! "${partName}" updated`,
      `Price ₹${updates.price?.toLocaleString('en-IN') ?? '—'} · Stock ${updates.stock ?? '—'} units synced to Store & Firestore.`,
      partName,
      4000
    );
  };

  const handleQuickSaveOrder = (
    orderId: string,
    updates: Pick<Order, 'orderStatus' | 'paymentStatus' | 'courierName' | 'trackingNumber'>
  ) => {
    if (isExecutive) return;
    editOrder(orderId, updates);
    showToast(
      `Saved successfully! Order ${orderId} updated`,
      `Status: ${updates.orderStatus.toUpperCase()} · Payment: ${updates.paymentStatus}${
        updates.trackingNumber ? ` · AWB: ${updates.trackingNumber}` : ''
      }`,
      undefined,
      4500
    );
  };

  const handleSaveQuickPhotos = (partId: string, partName: string, cleanedImages: string[]) => {
    if (isExecutive) return;
    updateProduct(partId, { imageUrl: cleanedImages[0], images: cleanedImages });
    showToast(
      `Saved successfully! "${partName}" photos updated`,
      `${cleanedImages.length} photo URL(s) saved & live on storefront.`,
      partName
    );
  };

  const handleTestDelhiveryPincode = () => {
    const clean = testPincode.trim();
    const est = estimateDeliveryByPincode(clean, []);
    if (!est.valid) {
      setTestPincodeResult({
        serviceable: false,
        pincode: clean,
        error: est.error || 'Please enter a valid 6-digit Indian pincode.',
      });
      return;
    }
    setTestPincodeResult({
      serviceable: true,
      pincode: est.pincode,
      city: est.state,
      prepaid: true,
      cod: true,
      pickup: true,
      message: `${est.zoneLabel} · Est. ${est.estimatedDays} · Shipping ₹${est.approxMinCharge}–₹${est.maxDeliveryCharge} (from PIN 201016)`,
    });
  };

  const dispatchTargetOrder = shippingPrompt
    ? orders.find((o) => o.id === shippingPrompt.orderId) || null
    : null;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0b0d13] text-slate-100 flex flex-col">
      <AdminTopBar
        storeName={settings.storeName}
        isSuperAdmin={isSuperAdmin}
        isExecutive={isExecutive}
        staffSession={staffSession}
        onClose={onClose}
        onLogoutStaff={() => {
          void logoutStaffExecutive();
        }}
      />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
        <AdminTabBar
          activeTab={safeActiveTab}
          onSelectTab={setActiveTab}
          productsCount={products.length}
          ordersCount={orders.length}
          deletedOrdersCount={deletedOrders.length}
          returnsCount={returnRequests.length}
          pendingReturnsCount={pendingReturnsCount}
          walkInSalesCount={walkInSales.length}
          pendingOrdersCount={pendingOrdersCount}
          codOrdersCount={codOrdersCount}
          customersCount={activeCustomersCount}
          teamCount={teamMembers.length}
          blogsCount={blogs.length}
          pendingApprovalsCount={pendingApprovalsCount}
          isSuperAdmin={isSuperAdmin}
          isExecutive={isExecutive}
        />

        {isSuperAdmin && !isExecutive && (
          <AdminFirebaseBar
            firebaseState={firebaseState}
            onSignInGoogle={signInFirebaseWithGoogle}
            onSignOut={signOutFirebase}
            onSyncAllToFirebase={syncLocalDataToFirebase}
          />
        )}

        <Suspense fallback={<AdminTabLoadingFallback />}>
        {safeActiveTab === 'products' && (
          <AdminProductsTab
            products={products}
            filteredProducts={filteredProducts}
            categories={categories}
            adminSearch={adminSearch}
            setAdminSearch={setAdminSearch}
            adminCategory={adminCategory}
            setAdminCategory={setAdminCategory}
            selectedProductIds={isExecutive ? [] : selectedProductIds}
            setSelectedProductIds={setSelectedProductIds}
            onSelectAllProducts={() => {
              if (isExecutive) return;
              setSelectedProductIds(
                selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0
                  ? []
                  : filteredProducts.map((p) => p.id)
              );
            }}
            onToggleSelectProduct={(id) => {
              if (isExecutive) return;
              setSelectedProductIds((prev) =>
                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
              );
            }}
            onOpenBulkDeleteConfirm={() => {
              if (!isExecutive) setShowBulkDeleteConfirm(true);
            }}
            onOpenStorageInfo={() => {
              if (!isExecutive) setShowStorageInfoModal(true);
            }}
            onOpenCategoryManager={() => {
              if (!isExecutive) setShowCategoryManagerModal(true);
            }}
            onOpenAddPartModal={() => {
              setEditingPart(null);
              setShowAddModal(true);
            }}
            onOpenQuickPhotoModal={(part) => {
              if (!isExecutive) setQuickPhotoPart(part);
            }}
            onOpenEditModal={(part) => {
              if (isExecutive) return;
              setEditingPart(part);
              setShowAddModal(true);
            }}
            onDeletePartRequest={(part) => {
              if (!isExecutive) setPartToDelete(part);
            }}
            onUpdateStock={updateStock}
            onQuickSaveProduct={handleQuickSaveProduct}
            onConvertProductPhotosToWebp={updateProductAndSync}
            isFirebaseAdmin={isSuperAdmin && !isExecutive}
            onRestoreProductsBackup={restoreProductsFromBackup}
            categoryPriorityOrder={settings.categoryPriorityOrder || []}
            homePriorityCategories={settings.homePriorityCategories || []}
            onSaveCategoryDisplayOrder={saveCategoryDisplayOrder}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 6000)}
            isExecutive={isExecutive}
            isSuperAdmin={isSuperAdmin}
            onRequestChangeOrDelete={setChangeRequestTarget}
          />
        )}

        {safeActiveTab === 'orders' && (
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
            onUpdatePaymentStatus={(id, status) => {
              if (!isExecutive) updatePaymentStatus(id, status);
            }}
            onUpdateOrderStatus={(id, status) => {
              if (!isExecutive) updateOrderStatus(id, status);
            }}
            onQuickSaveOrder={handleQuickSaveOrder}
            onOpenShippingPrompt={(orderId, existingTracking) => {
              if (!isExecutive) {
                setShippingPrompt({ orderId, initialTracking: existingTracking || '' });
              }
            }}
            onOpenEditOrder={(order) => {
              if (!isExecutive) setEditingOrder(order);
            }}
            onDeleteOrderRequest={(order) => {
              if (!isExecutive) setOrderToDelete(order);
            }}
            onViewInvoice={(order) => {
              if (!isExecutive) onViewInvoice(order);
            }}
            onQuickConfirmOrder={handleQuickConfirmOrder}
            onOpenLabelModal={(order) => {
              if (!isExecutive) setLabelOrder(order);
            }}
            onOpenTrackingModal={setTrackingOrder}
            onCopyOrderAwb={handleCopyOrderAwb}
            isExecutive={isExecutive}
            isSuperAdmin={isSuperAdmin}
            onRequestChangeOrDelete={setChangeRequestTarget}
            onSyncRazorpayOrders={() => {
              void handleSyncRazorpayOrders(false);
            }}
            syncingRazorpayOrders={syncingRazorpayOrders}
          />
        )}

        {safeActiveTab === 'returns' && (
          <AdminReturnsTab
            returnRequests={returnRequests}
            onAddReturnRequest={submitReturnRequest}
            onUpdateReturnRequest={updateReturnRequest}
            onDeleteReturnRequest={deleteReturnRequest}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
            isExecutive={isExecutive}
            isSuperAdmin={isSuperAdmin}
            onRequestChangeOrDelete={setChangeRequestTarget}
          />
        )}

        {safeActiveTab === 'cod_report' && (
          <AdminCodReport
            orders={orders}
            onTogglePaymentStatus={(id, status) => {
              if (!isExecutive) updatePaymentStatus(id, status);
            }}
            onGenerateLabel={(order) => {
              if (!isExecutive) setLabelOrder(order);
            }}
            onTrackOrder={setTrackingOrder}
            onViewInvoice={(order) => {
              if (!isExecutive) onViewInvoice(order);
            }}
            onDeleteOrderRequest={(order) => {
              if (!isExecutive) setOrderToDelete(order);
            }}
            isExecutive={isExecutive}
            isSuperAdmin={isSuperAdmin}
            onRequestChangeOrDelete={setChangeRequestTarget}
          />
        )}

        {safeActiveTab === 'customers' && (
          <AdminCustomersTab
            customerAccounts={customerAccounts}
            orders={orders}
            onAddCustomer={addCustomerDirectoryEntry}
            onUpdateCustomer={updateCustomerDirectoryEntry}
            onDeleteCustomer={deleteCustomerDirectoryEntry}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
            isExecutive={isExecutive}
            isSuperAdmin={isSuperAdmin}
            onRequestChangeOrDelete={setChangeRequestTarget}
          />
        )}

        {safeActiveTab === 'team' && isSuperAdmin && !isExecutive && (
          <AdminTeamTab
            teamMembers={teamMembers}
            onAddMember={addTeamMember}
            onUpdateMember={updateTeamMember}
            onDeleteMember={deleteTeamMember}
            onReorderMember={reorderTeamMember}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {safeActiveTab === 'blog' && isSuperAdmin && !isExecutive && (
          <AdminBlogTab
            blogs={blogs}
            onAddBlog={addBlogPost}
            onUpdateBlog={updateBlogPost}
            onDeleteBlog={deleteBlogPost}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {safeActiveTab === 'team_staff' && isSuperAdmin && !isExecutive && <AdminStaffTab />}

        {safeActiveTab === 'approvals' && isSuperAdmin && !isExecutive && (
          <AdminApprovalsTab
            onApproveEditAction={(req) => {
              if (req.itemType === 'product') {
                setActiveTab('products');
                const found = products.find((p) => p.id === req.itemId);
                if (found) {
                  setEditingPart(found);
                  setShowAddModal(true);
                }
              } else if (req.itemType === 'order') {
                setActiveTab('orders');
                const found = orders.find((o) => o.id === req.itemId);
                if (found) {
                  setEditingOrder(found);
                }
              } else if (req.itemType === 'walkin_sale') {
                setActiveTab('walkin_sales');
              } else if (req.itemType === 'customer') {
                setActiveTab('customers');
              } else if (req.itemType === 'return') {
                setActiveTab('returns');
              } else if (req.itemType === 'team') {
                setActiveTab('team');
              } else if (req.itemType === 'blog') {
                setActiveTab('blog');
              }
            }}
          />
        )}

        {activeTab === 'team' && (
          <AdminTeamTab
            teamMembers={teamMembers}
            onAddMember={addTeamMember}
            onUpdateMember={updateTeamMember}
            onDeleteMember={deleteTeamMember}
            onReorderMember={reorderTeamMember}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {activeTab === 'blog' && (
          <AdminBlogTab
            blogs={blogs}
            onAddBlog={addBlogPost}
            onUpdateBlog={updateBlogPost}
            onDeleteBlog={deleteBlogPost}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {safeActiveTab === 'walkin_sales' && (
          <AdminWalkInSalesTab
            walkInSales={walkInSales}
            orders={orders}
            products={products}
            onAddSale={addWalkInSale}
            onUpdateSale={updateWalkInSale}
            onDeleteSale={deleteWalkInSale}
            isExecutive={isExecutive}
            isSuperAdmin={isSuperAdmin}
            onRequestChangeOrDelete={setChangeRequestTarget}
            onPrintInvoice={(sale: WalkInSale) => {
              if (isExecutive) return;
              const billingType =
                sale.billingType ||
                (sale.paymentMethod === 'COD'
                  ? 'COD'
                  : sale.paymentStatus === 'Partial Paid'
                    ? 'Partial COD'
                    : 'Prepaid');
              const mappedPaymentMode: Order['paymentMode'] =
                billingType === 'Partial COD'
                  ? 'Partial COD'
                  : billingType === 'COD'
                    ? 'COD'
                    : 'Full Prepaid';
              const mappedPaymentMethod: Order['paymentMethod'] =
                billingType === 'Partial COD'
                  ? 'Partial COD'
                  : sale.paymentMethod === 'UPI'
                    ? 'upi'
                    : sale.paymentMethod === 'Card'
                      ? 'card'
                      : sale.paymentMethod === 'NetBanking'
                        ? 'netbanking'
                        : 'cod';
              const mappedPaymentStatus: Order['paymentStatus'] =
                sale.paymentStatus === 'Paid'
                  ? 'Paid'
                  : sale.paymentStatus === 'Partial Paid'
                    ? 'Partial Paid'
                    : 'pending';

              const walkInOrder: Order = {
                id: sale.id,
                invoiceNumber: sale.invoiceNumber || `INV-${sale.id}`,
                date: sale.date,
                customer: {
                  fullName: sale.customerName,
                  phone: sale.phone || 'Counter Customer',
                  email: sale.email || '',
                  street:
                    sale.address || 'Walk-In Counter Purchase — Sahaj Capital Automobile Shop',
                  city: sale.city || 'Ghaziabad',
                  state: sale.state || 'Uttar Pradesh',
                  pincode: sale.pincode || '201016',
                  bikeModel: sale.bikeModel,
                },
                customerGstin: sale.customerGstin,
                items: sale.items.map((item) => ({
                  id: item.id,
                  name: item.name,
                  partNumber: item.partNumber,
                  hsnCode: item.hsnCode,
                  price: item.price,
                  quantity: item.quantity,
                  imageUrl: '',
                })),
                subtotal: sale.subtotal,
                discount: sale.discount,
                shippingFee: sale.shippingFee ?? 0,
                gstMode: sale.gstMode ?? 'none',
                gstPercent: sale.gstPercent ?? 0,
                gstAmount: sale.gstAmount ?? 0,
                total: sale.total,
                paymentMethod: mappedPaymentMethod,
                paymentMode: mappedPaymentMode,
                paymentStatus: mappedPaymentStatus,
                advancePaid:
                  typeof sale.advancePaid === 'number'
                    ? sale.advancePaid
                    : mappedPaymentStatus === 'Paid'
                      ? sale.total
                      : 0,
                codBalanceDue:
                  typeof sale.balanceDue === 'number'
                    ? sale.balanceDue
                    : mappedPaymentStatus === 'Paid'
                      ? 0
                      : sale.total,
                courierName: sale.courierName || 'Shop Counter Pickup',
                trackingNumber: sale.trackingNumber,
                transactionRef: sale.transactionRef,
                orderStatus: 'delivered',
                isWalkInBill: true,
                notes: sale.notes,
              };
              onViewInvoice(walkInOrder);
            }}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {safeActiveTab === 'dashboard' && isSuperAdmin && !isExecutive && (
          <AdminDashboardTab
            orders={orders}
            walkInSales={walkInSales}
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
            onOpenWalkInSales={() => setActiveTab('walkin_sales')}
            onOpenEditOrder={setEditingOrder}
            onDeleteOrderRequest={setOrderToDelete}
            onViewInvoice={onViewInvoice}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {safeActiveTab === 'recycle_bin' && isSuperAdmin && !isExecutive && (
          <AdminRecycleBinTab
            deletedOrders={deletedOrders}
            onRestoreOrder={restoreOrder}
            onPermanentlyDeleteOrder={permanentlyDeleteOrder}
            onEmptyRecycleBin={emptyRecycleBin}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {safeActiveTab === 'settings' && isSuperAdmin && !isExecutive && (
          <AdminSettingsTab
            settings={settings}
            updateSettings={updateSettings}
            fshipApiSignature={fshipApiSignature}
            updateFshipApiSignature={updateFshipApiSignature}
            resetToDefaults={resetToDefaults}
            delhiveryStatus={delhiveryStatus}
            delhiveryStatusLoading={false}
            refreshDelhiveryConnection={() => undefined}
            testPincode={testPincode}
            setTestPincode={setTestPincode}
            testPincodeLoading={false}
            testPincodeResult={testPincodeResult}
            onTestDelhiveryPincode={handleTestDelhiveryPincode}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}
        </Suspense>
      </div>

      {/* MODULAR ADMIN MODALS */}
      <Suspense fallback={null}>
      {showAddModal && (
        <AdminPartFormModal
          key={!isExecutive && editingPart ? editingPart.id : 'new-part'}
          editingPart={isExecutive ? null : editingPart}
          isExecutive={isExecutive}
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

      {!isExecutive && dispatchTargetOrder && shippingPrompt && (
        <AdminDispatchModal
          key={dispatchTargetOrder.id}
          order={dispatchTargetOrder}
          settings={settings}
          initialTrackingNumber={shippingPrompt.initialTracking}
          onConfirmManualDispatch={(orderId, courierPartner, trackingNumber) => {
            updateOrderStatus(orderId, 'shipped', courierPartner, trackingNumber);
            showToast(
              `Saved successfully! Dispatched ${orderId}`,
              `Courier: ${courierPartner} · AWB: ${trackingNumber} — Live tracking is now visible to customer.`,
              undefined,
              5000
            );
          }}
          onOpenLabelModal={(ord) => {
            setShippingPrompt(null);
            setLabelOrder(ord);
          }}
          onClose={() => setShippingPrompt(null)}
        />
      )}

      {!isExecutive && showCategoryManagerModal && (
        <AdminCategoryManagerModal
          categories={categories}
          products={products}
          addCategory={addCategory}
          editCategory={editCategory}
          deleteCategory={deleteCategory}
          onClose={() => setShowCategoryManagerModal(false)}
        />
      )}

      {!isExecutive && showStorageInfoModal && (
        <AdminStorageInfoModal
          products={products}
          categories={categories}
          orders={orders}
          onClose={() => setShowStorageInfoModal(false)}
        />
      )}

      {!isExecutive && editingOrder && (
        <AdminEditOrderModal
          key={editingOrder.id}
          order={editingOrder}
          onSave={(orderId, updates) => {
            editOrder(orderId, updates);
            showToast(
              `Saved successfully! आर्डर #${orderId} अपडेट हो गया`,
              'सभी बदलाव सुरक्षित सेव हो चुके हैं।'
            );
          }}
          onClose={() => setEditingOrder(null)}
        />
      )}

      {!isExecutive && (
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
              'Admin UI, Storefront और Firestore दोनों से स्थायी रूप से हटा दिया गया है।'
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
              'कैटलॉग और Firestore दोनों से पूरी तरह अपडेट हो चुका है।'
            );
          }}
          orderToDelete={orderToDelete}
          onCancelDeleteOrder={() => setOrderToDelete(null)}
          onConfirmDeleteOrder={async () => {
            if (!orderToDelete) return;
            const deletedId = orderToDelete.id;
            setOrderToDelete(null);
            const res = await deleteOrder(deletedId);
            if (res.ok) {
              showToast(
                `✓ Order #${deletedId} moved to Recycle Bin`,
                'Saved in Firestore. You can restore it or delete it forever from the Recycle Bin tab.'
              );
            } else {
              showToast(
                `Could not delete Order #${deletedId}`,
                res.error || 'Firestore rejected the delete request. Order was kept active.',
                undefined,
                8000
              );
            }
          }}
        />
      )}

      {!isExecutive && quickPhotoPart && (
        <AdminQuickPhotoModal
          key={quickPhotoPart.id}
          part={quickPhotoPart}
          onSave={handleSaveQuickPhotos}
          onClose={() => setQuickPhotoPart(null)}
        />
      )}

      {!isExecutive && labelOrder && (
        <ShippingLabelModal
          order={labelOrder}
          settings={settings}
          onClose={() => setLabelOrder(null)}
        />
      )}

      {trackingOrder && (
        <AdminTrackOrderModal order={trackingOrder} onClose={() => setTrackingOrder(null)} />
      )}

      <AdminChangeRequestModal
        target={changeRequestTarget}
        onClose={() => setChangeRequestTarget(null)}
      />
      </Suspense>

      {excelToast && (
        <AdminToast toast={excelToast} products={products} onDismiss={() => setExcelToast(null)} />
      )}
    </div>
  );
};
