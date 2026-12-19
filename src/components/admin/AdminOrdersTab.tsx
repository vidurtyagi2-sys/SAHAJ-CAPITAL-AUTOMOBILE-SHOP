import React, { useState, useRef, useEffect } from 'react';
import { Order } from '../../types';
import { exportOrdersToExcel } from '../../utils/excelExport';
import { maskPhone, getExecutiveTableDlpProps } from '../../utils/rbac';
import { AdminSaveButton, SaveVisualState } from './AdminSaveButton';
import type { ChangeRequestTarget } from './AdminChangeRequestModal';
import {
  Truck,
  Banknote,
  FileSpreadsheet,
  Clock,
  CheckCircle2,
  PackageCheck,
  Search,
  ShoppingCart,
  Edit3,
  Trash2,
  Printer,
  Tag,
  MapPin,
  Check,
  Copy,
  RefreshCw,
} from 'lucide-react';

interface OrderQuickDraft {
  orderStatus: Order['orderStatus'];
  paymentStatus: Order['paymentStatus'];
  courierName: string;
  trackingNumber: string;
}

interface AdminOrdersTabProps {
  orders: Order[];
  filteredPipelineOrders: Order[];
  orderPipelineFilter: 'all' | 'new' | 'confirmed' | 'shipped';
  setOrderPipelineFilter: (filter: 'all' | 'new' | 'confirmed' | 'shipped') => void;
  orderSearchQuery: string;
  setOrderSearchQuery: (q: string) => void;
  newOrdersCount: number;
  confirmedReadyCount: number;
  shippedOrdersCount: number;
  codOrdersCount: number;
  copiedAwbOrderId: string | null;
  onOpenCodReport: () => void;
  onUpdatePaymentStatus: (orderId: string, status: Order['paymentStatus']) => void;
  onUpdateOrderStatus: (orderId: string, status: Order['orderStatus']) => void;
  onQuickSaveOrder: (
    orderId: string,
    updates: Pick<Order, 'orderStatus' | 'paymentStatus' | 'courierName' | 'trackingNumber'>
  ) => void;
  onOpenShippingPrompt: (orderId: string, existingTracking?: string) => void;
  onOpenEditOrder: (order: Order) => void;
  onDeleteOrderRequest: (order: Order) => void;
  onViewInvoice: (order: Order) => void;
  onQuickConfirmOrder: (order: Order) => void;
  onOpenLabelModal: (order: Order) => void;
  onOpenTrackingModal: (order: Order) => void;
  onCopyOrderAwb: (orderId: string, awb: string) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
  onSyncRazorpayOrders?: () => void;
  syncingRazorpayOrders?: boolean;
}

const COURIER_PRESETS = [
  'Delhivery',
  'Blue Dart',
  'XpressBees',
  'DTDC',
  'Ekart Logistics',
  'Ecom Express',
  'Shadowfax',
  'India Post',
  'FShip Express',
];

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  orders,
  filteredPipelineOrders,
  orderPipelineFilter,
  setOrderPipelineFilter,
  orderSearchQuery,
  setOrderSearchQuery,
  newOrdersCount,
  confirmedReadyCount,
  shippedOrdersCount,
  codOrdersCount,
  copiedAwbOrderId,
  onOpenCodReport,
  onUpdatePaymentStatus,
  onQuickSaveOrder,
  onOpenShippingPrompt,
  onOpenEditOrder,
  onDeleteOrderRequest,
  onViewInvoice,
  onQuickConfirmOrder,
  onOpenLabelModal,
  onOpenTrackingModal,
  onCopyOrderAwb,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
  onSyncRazorpayOrders,
  syncingRazorpayOrders = false,
}) => {
  const [orderDrafts, setOrderDrafts] = useState<Record<string, OrderQuickDraft>>({});
  const [orderSaveStates, setOrderSaveStates] = useState<Record<string, SaveVisualState>>({});
  const timersRef = useRef<number[]>([]);
  const dlpProps = getExecutiveTableDlpProps(isExecutive);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const getOrderDraft = (order: Order): OrderQuickDraft =>
    orderDrafts[order.id] ?? {
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      courierName: order.courierName || '',
      trackingNumber: order.trackingNumber || '',
    };

  const patchOrderDraft = (order: Order, patch: Partial<OrderQuickDraft>) => {
    setOrderDrafts((prev) => {
      const current = prev[order.id] ?? {
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        courierName: order.courierName || '',
        trackingNumber: order.trackingNumber || '',
      };
      return {
        ...prev,
        [order.id]: { ...current, ...patch },
      };
    });
  };

  const isOrderDirty = (order: Order): boolean => {
    const draft = orderDrafts[order.id];
    if (!draft) return false;
    return (
      draft.orderStatus !== order.orderStatus ||
      draft.paymentStatus !== order.paymentStatus ||
      draft.courierName.trim() !== (order.courierName || '').trim() ||
      draft.trackingNumber.trim() !== (order.trackingNumber || '').trim()
    );
  };

  const handleSaveOrderRow = (order: Order) => {
    const draft = getOrderDraft(order);
    setOrderSaveStates((prev) => ({ ...prev, [order.id]: 'saving' }));

    const t1 = window.setTimeout(() => {
      onQuickSaveOrder(order.id, {
        orderStatus: draft.orderStatus,
        paymentStatus: draft.paymentStatus,
        courierName: draft.courierName.trim() || undefined,
        trackingNumber: draft.trackingNumber.trim().toUpperCase() || undefined,
      });

      setOrderDrafts((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setOrderSaveStates((prev) => ({ ...prev, [order.id]: 'saved' }));

      const t2 = window.setTimeout(() => {
        setOrderSaveStates((prev) => ({ ...prev, [order.id]: 'idle' }));
      }, 2400);
      timersRef.current.push(t2);
    }, 200);
    timersRef.current.push(t1);
  };

  return (
    <div className="space-y-4">
      <datalist id="admin-courier-presets">
        {COURIER_PRESETS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Workflow Summary Header */}
      <div className="bg-[#141822] p-4 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Truck className="w-4 h-4 text-red-500 shrink-0" />
            <span>Orders &amp; FShip / Delhivery Dispatch Console ({orders.length})</span>
          </h3>
          <p className="text-xs text-slate-400">
            {isExecutive
              ? 'View order status, shipping destination, and items. Use Request Change or Request Delete for modifications.'
              : 'Update Status, Courier Partner & AWB Tracking directly on any order card and click Save Changes without exiting.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isExecutive && isSuperAdmin && onSyncRazorpayOrders && (
            <button
              type="button"
              onClick={onSyncRazorpayOrders}
              disabled={syncingRazorpayOrders}
              className="px-3.5 py-2 bg-sky-600/20 hover:bg-sky-600/30 disabled:opacity-60 text-sky-300 font-bold text-xs rounded-xl border border-sky-500/30 flex items-center gap-1.5 transition"
              title="Razorpay से छूटे हुए या हाल के Paid ऑर्डर्स को तुरंत Admin Panel में सिंक करें"
            >
              <RefreshCw className={`w-4 h-4 ${syncingRazorpayOrders ? 'animate-spin' : ''}`} />
              <span>{syncingRazorpayOrders ? 'Syncing Razorpay...' : 'Sync Razorpay Orders'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCodReport}
            className="px-3.5 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-xs rounded-xl border border-amber-500/30 flex items-center gap-1.5 transition"
          >
            <Banknote className="w-4 h-4" />
            <span>COD Report ({codOrdersCount})</span>
          </button>
          {!isExecutive && (
            <button
              type="button"
              onClick={() => exportOrdersToExcel(orders)}
              disabled={orders.length === 0}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all active:scale-95"
              title="सभी ऑर्डर्स की Excel Sheet (.xlsx) डाउनलोड करें"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
              <span>Export Orders (.xlsx)</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Stage Pipeline Filter Cards + Search */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setOrderPipelineFilter('new')}
          className={`p-3.5 rounded-xl border text-left transition ${
            orderPipelineFilter === 'new'
              ? 'bg-red-600/20 border-red-500 shadow-md'
              : 'bg-[#141822] border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>1. New Orders (नए ऑर्डर)</span>
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          </div>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{newOrdersCount}</p>
          <p className="text-[10px] text-amber-400 font-semibold mt-0.5">Confirm Order बाकी</p>
        </button>

        <button
          type="button"
          onClick={() => setOrderPipelineFilter('confirmed')}
          className={`p-3.5 rounded-xl border text-left transition ${
            orderPipelineFilter === 'confirmed'
              ? 'bg-red-600/20 border-red-500 shadow-md'
              : 'bg-[#141822] border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>2. Confirmed (शिपमेंट तैयार)</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          </div>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{confirmedReadyCount}</p>
          <p className="text-[10px] text-emerald-400 font-semibold mt-0.5">Create Shipment करें</p>
        </button>

        <button
          type="button"
          onClick={() => setOrderPipelineFilter('shipped')}
          className={`p-3.5 rounded-xl border text-left transition ${
            orderPipelineFilter === 'shipped'
              ? 'bg-red-600/20 border-red-500 shadow-md'
              : 'bg-[#141822] border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>3. Shipped / AWB Ready</span>
            <Truck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          </div>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{shippedOrdersCount}</p>
          <p className="text-[10px] text-sky-400 font-semibold mt-0.5">Label Print &amp; Live Track</p>
        </button>

        <button
          type="button"
          onClick={() => setOrderPipelineFilter('all')}
          className={`p-3.5 rounded-xl border text-left transition ${
            orderPipelineFilter === 'all'
              ? 'bg-red-600/20 border-red-500 shadow-md'
              : 'bg-[#141822] border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
            <span>All Orders (सभी ऑर्डर)</span>
            <PackageCheck className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          </div>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{orders.length}</p>
          <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Online + COD Orders</p>
        </button>
      </div>

      {/* Order Search Bar */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative w-full sm:flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={orderSearchQuery}
            onChange={(e) => setOrderSearchQuery(e.target.value)}
            placeholder="Search orders"
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
          />
        </div>
        <span className="text-xs text-slate-400 font-semibold shrink-0">
          Showing <strong className="text-white">{filteredPipelineOrders.length}</strong> orders
        </span>
      </div>

      <div
        className={`space-y-4 ${dlpProps.className}`}
        onCopy={dlpProps.onCopy}
        onCut={dlpProps.onCut}
        onContextMenu={dlpProps.onContextMenu}
      >
        {filteredPipelineOrders.length === 0 ? (
          <div className="p-8 text-center text-slate-400 bg-[#141822] rounded-xl border border-slate-800">
            <ShoppingCart className="w-10 h-10 mx-auto text-slate-600 mb-2" />
            <p className="text-sm font-bold text-white">
              {orders.length === 0 ? 'No orders yet' : 'No orders found'}
            </p>
          </div>
        ) : (
          filteredPipelineOrders.map((order) => {
            const draft = getOrderDraft(order);
            const dirty = isOrderDirty(order);
            const saveState = orderSaveStates[order.id] ?? 'idle';

            return (
              <div
                key={order.id}
                className={`bg-[#141822] border rounded-xl p-4 sm:p-5 space-y-4 shadow-md transition-colors ${
                  dirty ? 'border-amber-500/60' : 'border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-amber-400 text-sm">{order.id}</span>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="text-xs text-slate-400">
                        {new Date(order.date).toLocaleString('en-IN')}
                      </span>
                      {order.orderStatus === 'pending' && (
                        <span className="px-2 py-0.5 rounded bg-red-600/20 border border-red-500/40 text-red-300 text-[10px] font-black uppercase">
                          NEW ORDER
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-white mt-0.5 break-words">
                      {order.customer.fullName} ({isExecutive ? maskPhone(order.customer.phone) : order.customer.phone})
                    </p>
                    {isSuperAdmin && order.createdBy && (
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Created by: <span className="text-slate-200 font-semibold">{order.createdBy}</span>
                      </p>
                    )}
                  </div>

                  {/* Status Badges & Edit/Delete or Request Change/Delete */}
                  <div className="flex flex-wrap items-center gap-2">
                    {isExecutive ? (
                      <span
                        className={`text-xs px-2.5 py-1 rounded font-bold uppercase max-w-full truncate ${
                          order.paymentStatus?.toLowerCase() === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {order.paymentStatus} ({order.paymentMethod})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePaymentStatus(
                            order.id,
                            order.paymentStatus?.toLowerCase() === 'paid' ? 'pending' : 'paid'
                          )
                        }
                        className={`text-xs px-2.5 py-1 rounded font-bold uppercase transition-colors max-w-full truncate ${
                          order.paymentStatus?.toLowerCase() === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                        title={
                          order.razorpayPaymentId
                            ? `Razorpay ID: ${order.razorpayPaymentId} · Click to toggle Paid/Pending`
                            : 'Click to toggle Paid/Pending'
                        }
                      >
                        {order.paymentStatus} ({order.paymentMethod})
                        {order.razorpayPaymentId ? ` · ${order.razorpayPaymentId}` : ''}
                      </button>
                    )}

                    {isExecutive ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestChangeOrDelete?.({
                              itemType: 'order',
                              actionType: 'edit',
                              itemId: order.id,
                              itemName: `Order #${order.id} (${order.customer.fullName})`,
                            })
                          }
                          className="px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white rounded-lg border border-sky-800 flex items-center gap-1 font-semibold text-xs transition-colors shadow-sm cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                          <span>Request Change</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestChangeOrDelete?.({
                              itemType: 'order',
                              actionType: 'delete',
                              itemId: order.id,
                              itemName: `Order #${order.id} (${order.customer.fullName})`,
                            })
                          }
                          className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800 flex items-center gap-1 font-semibold text-xs transition-colors shadow-sm cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Request Delete</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenEditOrder(order)}
                          className="px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white rounded-lg border border-sky-800 flex items-center gap-1 font-semibold text-xs transition-colors shadow-sm"
                          title="Edit Complete Order Details (पूरा आर्डर एडिट करें)"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                          <span>Full Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteOrderRequest(order)}
                          className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800 flex items-center gap-1 font-semibold text-xs transition-colors shadow-sm"
                          title="Delete Order (आर्डर हटाएं)"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Delete</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewInvoice(order)}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 transition-colors"
                          title="Print Tax Invoice"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* DIRECT INLINE SAVE BAR: Hidden for Executives */}
                {!isExecutive && (
                <div className="p-3 bg-slate-950/85 border border-slate-800 rounded-xl space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Quick Update Status &amp; AWB Tracking (Direct Save)
                    </span>
                    {dirty && (
                      <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 rounded">
                        Unsaved changes
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                        Order Status
                      </label>
                      <select
                        value={draft.orderStatus}
                        onChange={(e) =>
                          patchOrderDraft(order, {
                            orderStatus: e.target.value as Order['orderStatus'],
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 text-xs font-semibold text-white rounded-lg px-2.5 py-2 focus:outline-none focus:border-amber-500"
                      >
                        <option value="pending">New / Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="packed">Packed</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                        Payment Status
                      </label>
                      <select
                        value={draft.paymentStatus}
                        onChange={(e) =>
                          patchOrderDraft(order, {
                            paymentStatus: e.target.value as Order['paymentStatus'],
                          })
                        }
                        className="w-full bg-slate-900 border border-slate-700 text-xs font-semibold text-white rounded-lg px-2.5 py-2 focus:outline-none focus:border-amber-500"
                      >
                        <option value="Paid">Paid</option>
                        <option value="Partial Paid">Partial Paid</option>
                        <option value="pending">Pending</option>
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                        Courier Partner
                      </label>
                      <input
                        type="text"
                        list="admin-courier-presets"
                        value={draft.courierName}
                        onChange={(e) => patchOrderDraft(order, { courierName: e.target.value })}
                        placeholder="Courier Name"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                        AWB Tracking Number
                      </label>
                      <input
                        type="text"
                        value={draft.trackingNumber}
                        onChange={(e) =>
                          patchOrderDraft(order, { trackingNumber: e.target.value.toUpperCase() })
                        }
                        placeholder="AWB Number"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-amber-300 uppercase focus:outline-none focus:border-amber-500"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <AdminSaveButton
                        state={saveState}
                        onClick={() => handleSaveOrderRow(order)}
                        dirty={dirty}
                        label="Save Changes"
                        savedLabel="Saved!"
                        className="w-full py-2"
                      />
                    </div>
                  </div>
                </div>
                )}

                {/* 1-CLICK SHIPPING WORKFLOW ACTION BAR */}
                <div className="flex flex-wrap items-center gap-2 bg-slate-950/70 border border-slate-800/90 rounded-xl p-2.5">
                  {!isExecutive && order.orderStatus === 'pending' && (
                    <button
                      type="button"
                      onClick={() => onQuickConfirmOrder(order)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm Order (ऑर्डर कन्फर्म करें)</span>
                    </button>
                  )}

                  {!isExecutive && order.orderStatus !== 'cancelled' && order.orderStatus !== 'delivered' && (
                    <button
                      type="button"
                      onClick={() => onOpenShippingPrompt(order.id, order.trackingNumber)}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>
                        {order.trackingNumber
                          ? 'Update AWB / Copy for Fship'
                          : 'Dispatch / Copy for Fship'}
                      </span>
                    </button>
                  )}

                  {!isExecutive && (
                    <button
                      type="button"
                      onClick={() => onOpenLabelModal(order)}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>Generate Label (लेबल प्रिंट)</span>
                    </button>
                  )}

                  {isExecutive && (
                    <span className="px-2.5 py-1 rounded bg-slate-800 text-slate-200 font-bold uppercase text-[10px]">
                      Status: {order.orderStatus}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onOpenTrackingModal(order)}
                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Track Order (लाइव ट्रैक)</span>
                  </button>

                  {order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD' ? (
                    <button
                      type="button"
                      onClick={onOpenCodReport}
                      className="sm:ml-auto px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold text-[11px] rounded-lg border border-amber-500/40 flex items-center gap-1 transition"
                    >
                      <Banknote className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        PARTIAL COD · Adv ₹{order.advancePaid ?? 150} · Bal ₹
                        {(order.codBalanceDue ?? Math.max(0, order.total - 150)).toLocaleString('en-IN')}
                      </span>
                    </button>
                  ) : order.paymentMethod === 'cod' ? (
                    <button
                      type="button"
                      onClick={onOpenCodReport}
                      className="sm:ml-auto px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold text-[11px] rounded-lg border border-amber-500/30 flex items-center gap-1 transition"
                    >
                      <Banknote className="w-3.5 h-3.5 shrink-0" />
                      <span>COD (0% Off): ₹{order.total.toLocaleString('en-IN')}</span>
                    </button>
                  ) : (
                    <span className="sm:ml-auto px-2.5 py-1.5 bg-emerald-950/80 text-emerald-300 font-bold text-[11px] rounded-lg border border-emerald-500/30 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>
                        PREPAID
                        {order.discount > 0 ? ` · -₹${order.discount.toLocaleString('en-IN')} OFF` : ''}: ₹
                        {order.total.toLocaleString('en-IN')}
                      </span>
                    </span>
                  )}
                </div>

                {/* Order Details & Items */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 bg-slate-900/60 rounded-lg border border-slate-800/80">
                    <span className="text-slate-400 font-semibold block mb-1">Shipping Destination:</span>
                    <p className="text-white break-words">{order.customer.street}</p>
                    <p className="text-slate-300">
                      {order.customer.city}, {order.customer.state} - {order.customer.pincode}
                    </p>
                    {order.customer.bikeModel && (
                      <p className="text-amber-400 mt-1">Bike: {order.customer.bikeModel}</p>
                    )}
                  </div>

                  <div className="md:col-span-2 p-3 bg-slate-900/60 rounded-lg border border-slate-800/80 min-w-0">
                    <span className="text-slate-400 font-semibold block mb-1">Parts in Shipment:</span>
                    <div className="space-y-1.5">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between gap-2 text-slate-300">
                          <span className="truncate min-w-0">
                            {item.name}{' '}
                            <span className="font-mono text-slate-500">({item.partNumber})</span>
                          </span>
                          <span className="tabular-nums font-bold text-white shrink-0">
                            {item.quantity}x = ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="pt-2 mt-2 border-t border-slate-800 space-y-1">
                      <div className="flex justify-between font-bold text-sm text-white">
                        <span>Order Total:</span>
                        <span className="text-amber-400 tabular-nums">
                          ₹{order.total.toLocaleString('en-IN')}
                        </span>
                      </div>
                      {(order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD') &&
                        (() => {
                          const adv = order.advancePaid ?? 150;
                          const bal = order.codBalanceDue ?? Math.max(0, order.total - 150);
                          const refDue = order.refundDueIfAny ?? Math.max(0, 150 - order.total);
                          return (
                            <div className="text-[11px] flex flex-wrap justify-between gap-2 pt-1 border-t border-slate-800/80">
                              <span className="text-emerald-400 font-bold">
                                Token Advance Paid: ₹{adv.toLocaleString('en-IN')}
                              </span>
                              {refDue > 0 ? (
                                <span className="text-emerald-300 font-bold">
                                  Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹
                                  {refDue.toLocaleString('en-IN')}
                                </span>
                              ) : (
                                <span className="text-amber-300 font-black">
                                  Balance Due on Delivery: ₹{bal.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                    </div>
                  </div>
                </div>

                {/* Step 5: AWB Number Highlight Strip */}
                {order.trackingNumber && (
                  <div className="p-2.5 bg-sky-950/40 border border-sky-500/30 rounded-lg text-xs flex flex-wrap items-center justify-between gap-2 text-sky-300">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Truck className="w-4 h-4 shrink-0" />
                      <span className="break-all">
                        Courier:{' '}
                        <strong className="text-white">{order.courierName || 'FShip / Delhivery'}</strong> ·
                        AWB Number:{' '}
                        <strong className="font-mono text-amber-300 tracking-wide">
                          {order.trackingNumber}
                        </strong>
                      </span>
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {!isExecutive && (
                        <button
                          type="button"
                          onClick={() => onCopyOrderAwb(order.id, order.trackingNumber!)}
                          className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-sky-500/40 text-sky-200 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          {copiedAwbOrderId === order.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>AWB Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy AWB</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenTrackingModal(order)}
                        className="px-2 py-1 rounded bg-sky-600/30 hover:bg-sky-600/50 border border-sky-500/40 text-white text-[11px] font-bold"
                      >
                        Live Track →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
