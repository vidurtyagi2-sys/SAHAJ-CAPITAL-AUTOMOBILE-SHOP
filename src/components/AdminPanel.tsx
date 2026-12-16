import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { SparePart, Order, WalkInSale } from '../types';
import { ShippingLabelModal } from './ShippingLabelModal';
import { AdminCodReport } from './AdminCodReport';
import { AdminTrackOrderModal } from './AdminTrackOrderModal';
import { AdminFirebaseBar } from './AdminFirebaseBar';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminOrdersTab } from './admin/AdminOrdersTab';
import { AdminWalkInSalesTab } from './admin/AdminWalkInSalesTab';
import {
  AdminCustomersTab,
  buildActiveCustomerDirectory,
} from './admin/AdminCustomersTab';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { AdminTeamTab } from './admin/AdminTeamTab';
import { AdminBlogTab } from './admin/AdminBlogTab';
import { AdminReturnsTab } from './admin/AdminReturnsTab';
import { AdminPartFormModal, PartFormPayload } from './admin/AdminPartFormModal';
import { AdminDispatchModal } from './admin/AdminDispatchModal';
import { AdminCategoryManagerModal } from './admin/AdminCategoryManagerModal';
import { AdminStorageInfoModal } from './admin/AdminStorageInfoModal';
import { AdminEditOrderModal } from './admin/AdminEditOrderModal';
import { AdminConfirmDeleteModals } from './admin/AdminConfirmDeleteModals';
import { AdminQuickPhotoModal } from './admin/AdminQuickPhotoModal';
import { AdminTopBar, AdminTabBar, AdminTabKey } from './admin/AdminHeaderNav';
import { AdminToast, AdminToastData } from './admin/AdminToast';
import type { DelhiveryStatus, DelhiveryServiceabilityResult } from '../utils/delhiveryApi';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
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
    restoreProductsFromBackup,
    deleteProduct,
    bulkDeleteProducts,
    updateStock,
    updateOrderStatus,
    updatePaymentStatus,
    editOrder,
    deleteOrder,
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

  // Static-host safe local estimator status (no direct browser Fship/Delhivery API calls)
  const delhiveryStatus: DelhiveryStatus = {
    configured: false,
    env: 'production',
    pickupLocation: 'Sahaj Capital Automobile (Crossings Republik, 201016)',
  };
  const [testPincode, setTestPincode] = useState('201016');
  const [testPincodeResult, setTestPincodeResult] = useState<DelhiveryServiceabilityResult | null>(null);

  const showToast = (message: string, subText?: string, partName?: string, durationMs = 6000) => {
    setExcelToast({ message, subText, partName });
    setTimeout(() => setExcelToast(null), durationMs);
  };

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

  const activeTestProduct = products.find((p) => Boolean(p.isTestProduct)) || null;

  const handleToggleTestProduct = () => {
    if (activeTestProduct) {
      setPartToDelete(activeTestProduct);
      return;
    }

    const created = addProduct({
      name: '₹1 Live Payment Test Item (Free Shipping)',
      partNumber: 'SCA-TEST-1INR',
      category: categories[0] || 'Brakes',
      brand: 'Sahaj Test Mode',
      compatibleBikes: [],
      isUniversal: true,
      isTestProduct: true,
      price: 1,
      mrp: 1,
      stock: 999,
      imageUrl: '',
      images: [],
      description:
        'Internal ₹1 live payment test product with ₹0 free shipping to test Razorpay checkout, Order Successful screen, EmailJS confirmation, and Make.com SMS webhook.',
      specs: {
        material: 'Live Checkout Test Item',
        warranty: 'Test Mode Only',
        origin: 'India',
        placement: 'Payment & Webhook Verification',
        boxContents: '₹1 Test Checkout (No Physical Dispatch)',
      },
      isGenuineOem: true,
    });

    showToast(
      `✓ Created ₹1 Test Product (${created.partNumber})`,
      'Live on storefront & synced to Firestore with ₹0 Free Shipping. Add it to cart to test real ₹1 Razorpay payment, EmailJS & SMS.',
      created.name,
      7000
    );
  };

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

  const handleSavePart = (
    payload: PartFormPayload,
    editingPartId: string | null
  ): SparePart | void => {
    let savedPart: SparePart | undefined;
    if (editingPartId) {
      updateProduct(editingPartId, payload);
    } else {
      savedPart = addProduct(payload);
    }
    showToast(
      `Saved successfully! पार्ट "${payload.name}" सेव हो गया`,
      'डेटा सुरक्षित सेव हो गया है। आप बदलाव जारी रख सकते हैं या Close दबाएं।',
      payload.name
    );
    return savedPart;
  };

  const handleQuickSaveProduct = (
    partId: string,
    updates: Partial<SparePart>,
    partName: string
  ) => {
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
      <AdminTopBar storeName={settings.storeName} onClose={onClose} />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
        <AdminTabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          productsCount={products.length}
          ordersCount={orders.length}
          returnsCount={returnRequests.length}
          pendingReturnsCount={pendingReturnsCount}
          walkInSalesCount={walkInSales.length}
          pendingOrdersCount={pendingOrdersCount}
          codOrdersCount={codOrdersCount}
          customersCount={activeCustomersCount}
          teamCount={teamMembers.length}
          blogsCount={blogs.length}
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
            onQuickSaveProduct={handleQuickSaveProduct}
            onRestoreProductsBackup={restoreProductsFromBackup}
            categoryPriorityOrder={settings.categoryPriorityOrder || []}
            homePriorityCategories={settings.homePriorityCategories || []}
            onSaveCategoryDisplayOrder={saveCategoryDisplayOrder}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 6000)}
            activeTestProduct={activeTestProduct}
            onToggleTestProduct={handleToggleTestProduct}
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
            onQuickSaveOrder={handleQuickSaveOrder}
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
            activeTestProduct={Boolean(activeTestProduct)}
            onToggleTestProduct={handleToggleTestProduct}
          />
        )}

        {activeTab === 'returns' && (
          <AdminReturnsTab
            returnRequests={returnRequests}
            onAddReturnRequest={submitReturnRequest}
            onUpdateReturnRequest={updateReturnRequest}
            onDeleteReturnRequest={deleteReturnRequest}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
          />
        )}

        {activeTab === 'cod_report' && (
          <AdminCodReport
            orders={orders}
            onTogglePaymentStatus={updatePaymentStatus}
            onGenerateLabel={setLabelOrder}
            onTrackOrder={setTrackingOrder}
            onViewInvoice={onViewInvoice}
            onDeleteOrderRequest={setOrderToDelete}
          />
        )}

        {activeTab === 'customers' && (
          <AdminCustomersTab
            customerAccounts={customerAccounts}
            orders={orders}
            onAddCustomer={addCustomerDirectoryEntry}
            onUpdateCustomer={updateCustomerDirectoryEntry}
            onDeleteCustomer={deleteCustomerDirectoryEntry}
            onNotify={(msg, sub) => showToast(msg, sub, undefined, 4500)}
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

        {activeTab === 'walkin_sales' && (
          <AdminWalkInSalesTab
            walkInSales={walkInSales}
            orders={orders}
            products={products}
            onAddSale={addWalkInSale}
            onUpdateSale={updateWalkInSale}
            onDeleteSale={deleteWalkInSale}
            onPrintInvoice={(sale: WalkInSale) => {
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

        {activeTab === 'dashboard' && (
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

        {activeTab === 'settings' && (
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
            showToast(
              `Saved successfully! आर्डर #${orderId} अपडेट हो गया`,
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
        onConfirmDeleteOrder={() => {
          if (!orderToDelete) return;
          const deletedId = orderToDelete.id;
          deleteOrder(deletedId);
          setOrderToDelete(null);
          showToast(
            `✓ आर्डर #${deletedId} सफलतापूर्वक हटा दिया गया!`,
            'Admin Panel और Firestore दोनों से स्थायी रूप से हटा दिया गया है।'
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
