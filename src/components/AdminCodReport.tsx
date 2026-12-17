import React, { useState, useMemo } from 'react';
import { Order } from '../types';
import {
  Banknote,
  CheckCircle2,
  Clock,
  Truck,
  FileSpreadsheet,
  Search,
  Printer,
  Copy,
  Check,
  Tag,
  PackageCheck,
  Trash2,
  Edit3,
} from 'lucide-react';
import { exportCodReportToExcel } from '../utils/excelExport';
import { maskPhone, getExecutiveTableDlpProps } from '../utils/rbac';
import type { ChangeRequestTarget } from './admin/AdminChangeRequestModal';

interface AdminCodReportProps {
  orders: Order[];
  onTogglePaymentStatus: (orderId: string, nextStatus: Order['paymentStatus']) => void;
  onGenerateLabel: (order: Order) => void;
  onTrackOrder: (order: Order) => void;
  onViewInvoice: (order: Order) => void;
  onDeleteOrderRequest?: (order: Order) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
}

function getCodBreakdown(order: Order) {
  const isPartialCod = order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const advancePaid = isPartialCod ? order.advancePaid ?? 150 : 0;
  const codBalanceDue = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - 150)
    : order.total;
  const refundDueIfAny = isPartialCod
    ? order.refundDueIfAny ?? Math.max(0, 150 - order.total)
    : 0;
  const isFullySettled = order.paymentStatus?.toLowerCase() === 'paid';
  return { isPartialCod, advancePaid, codBalanceDue, refundDueIfAny, isFullySettled };
}

export const AdminCodReport: React.FC<AdminCodReportProps> = ({
  orders,
  onTogglePaymentStatus,
  onGenerateLabel,
  onTrackOrder,
  onViewInvoice,
  onDeleteOrderRequest,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
}) => {
  const [codFilter, setCodFilter] = useState<'all' | 'pending' | 'collected' | 'shipped' | 'delivered'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const dlpProps = getExecutiveTableDlpProps(isExecutive);

  const codOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.paymentMethod === 'Partial COD' ||
          o.paymentMode === 'Partial COD' ||
          o.paymentMethod === 'cod'
      ),
    [orders]
  );

  const stats = useMemo(() => {
    const totalCount = codOrders.length;
    let totalAdvanceCollected = 0;
    let collectedAmount = 0;
    let pendingAmount = 0;
    let collectedCount = 0;
    let pendingCount = 0;

    for (const o of codOrders) {
      const { advancePaid, codBalanceDue, isFullySettled } = getCodBreakdown(o);
      totalAdvanceCollected += advancePaid;
      if (isFullySettled) {
        collectedCount += 1;
        collectedAmount += o.total;
      } else if (o.orderStatus !== 'cancelled') {
        pendingCount += 1;
        collectedAmount += advancePaid;
        pendingAmount += codBalanceDue;
      }
    }

    const totalAmount = codOrders.reduce((sum, o) => sum + o.total, 0);

    return {
      totalCount,
      totalAmount,
      totalAdvanceCollected,
      collectedCount,
      collectedAmount,
      pendingCount,
      pendingAmount,
    };
  }, [codOrders]);

  const filteredCodOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return codOrders.filter((order) => {
      const isSettled = order.paymentStatus?.toLowerCase() === 'paid';
      if (codFilter === 'pending' && isSettled) return false;
      if (codFilter === 'collected' && !isSettled) return false;
      if (codFilter === 'shipped' && order.orderStatus !== 'shipped') return false;
      if (codFilter === 'delivered' && order.orderStatus !== 'delivered') return false;

      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        order.customer.fullName.toLowerCase().includes(q) ||
        order.customer.phone.toLowerCase().includes(q) ||
        (order.trackingNumber || '').toLowerCase().includes(q) ||
        order.customer.pincode.includes(q)
      );
    });
  }, [codOrders, codFilter, searchQuery]);

  const handleCopyAwb = (orderId: string, awb: string) => {
    navigator.clipboard?.writeText(awb);
    setCopiedId(orderId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-[#141822] p-4 sm:p-5 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Banknote className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              Partial COD &amp; Remittance Report (₹150 Token Advance + COD Balance)
            </h3>
            <p className="text-xs text-slate-400">
              Track ₹150 token advances paid online, remaining COD collectible balances, and excess refunds due
            </p>
          </div>
        </div>

        {!isExecutive && (
          <button
            type="button"
            onClick={() => exportCodReportToExcel(orders)}
            disabled={codOrders.length === 0}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export COD Report (.xlsx)</span>
          </button>
        )}
      </div>

      {/* 4 KPI Summary Cards (Super Admin only — revenue analytics restricted for Executives) */}
      {!isExecutive && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Partial/COD Orders</span>
            <PackageCheck className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-black text-white tabular-nums">{stats.totalCount}</p>
          <p className="text-[11px] text-slate-500">
            Gross Order Value: ₹{stats.totalAmount.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Token Advances Paid</span>
            <Banknote className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-amber-400 tabular-nums">
            ₹{stats.totalAdvanceCollected.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500">₹150 Razorpay token advances</p>
        </div>

        <div className="bg-[#141822] border border-emerald-900/60 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>Total Collected So Far</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-400 tabular-nums">
            ₹{stats.collectedAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-emerald-500/80">{stats.collectedCount} orders fully settled</p>
        </div>

        <div className="bg-[#141822] border border-rose-900/60 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-rose-300">
            <span>Balance Due on Delivery</span>
            <Clock className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-black text-rose-400 tabular-nums">
            ₹{stats.pendingAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-rose-400/80">{stats.pendingCount} orders awaiting COD balance</p>
        </div>
      </div>
      )}

      {/* Filters & Search Bar */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All COD (${stats.totalCount})` },
            { id: 'pending', label: `Balance Pending (${stats.pendingCount})` },
            { id: 'collected', label: `Fully Settled (${stats.collectedCount})` },
            { id: 'shipped', label: 'Dispatched' },
            { id: 'delivered', label: 'Delivered' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCodFilter(tab.id as typeof codFilter)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                codFilter === tab.id
                  ? 'bg-red-600 text-white shadow'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Order ID, Phone, AWB"
            className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
          />
        </div>
      </div>

      {/* COD Orders Table */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden">
        {filteredCodOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Banknote className="w-10 h-10 mx-auto text-slate-600" />
            <p className="text-sm font-bold text-white">No COD orders yet</p>
          </div>
        ) : (
          <div
            className={`overflow-x-auto ${dlpProps.className}`}
            onCopy={dlpProps.onCopy}
            onCut={dlpProps.onCut}
            onContextMenu={dlpProps.onContextMenu}
          >
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Order ID &amp; Date</th>
                  <th className="py-3 px-4">Customer &amp; Location</th>
                  <th className="py-3 px-4">AWB / Courier</th>
                  <th className="py-3 px-4">Order Status</th>
                  <th className="py-3 px-4 text-right">Total / Advance / COD Due</th>
                  <th className="py-3 px-4">Settlement</th>
                  <th className="py-3 px-4 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredCodOrders.map((order) => {
                  const { isPartialCod, advancePaid, codBalanceDue, refundDueIfAny, isFullySettled } =
                    getCodBreakdown(order);
                  return (
                    <tr key={order.id} className="hover:bg-slate-900/40 transition">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-amber-400 block">{order.id}</span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(order.date).toLocaleDateString('en-IN')}
                        </span>
                        {isPartialCod && (
                          <span className="mt-0.5 inline-block px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[9px] font-bold">
                            PARTIAL COD
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-white block">{order.customer.fullName}</span>
                        <span className="text-[11px] text-slate-400 block">
                          {isExecutive ? maskPhone(order.customer.phone) : order.customer.phone} ·{' '}
                          {order.customer.city} ({order.customer.pincode})
                        </span>
                        {isSuperAdmin && order.createdBy && (
                          <span className="text-[10px] text-slate-500 block">By: {order.createdBy}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {order.trackingNumber ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-sky-300">{order.trackingNumber}</span>
                              {!isExecutive && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyAwb(order.id, order.trackingNumber!)}
                                  className="text-slate-400 hover:text-white"
                                  title="Copy AWB"
                                >
                                  {copiedId === order.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 block">
                              {order.courierName || 'Fship Courier'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500 italic">Not Dispatched</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-bold uppercase text-[10px]">
                          {order.orderStatus === 'shipped' ? 'Dispatched' : order.orderStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <span className="font-bold text-white block">
                          Total: ₹{order.total.toLocaleString('en-IN')}
                        </span>
                        {isPartialCod && (
                          <span className="text-[10px] text-emerald-400 font-bold block">
                            Adv Paid: ₹{advancePaid}
                          </span>
                        )}
                        {refundDueIfAny > 0 ? (
                          <span className="text-[10px] text-sky-300 font-bold block">
                            Due: ₹0 | Refund: ₹{refundDueIfAny}
                          </span>
                        ) : (
                          <span className="text-xs font-black text-amber-400 block">
                            COD Due: ₹{codBalanceDue.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isExecutive ? (
                          <span
                            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border inline-block ${
                              isFullySettled
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            }`}
                          >
                            {isFullySettled ? 'Fully Settled' : 'Balance Pending'}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onTogglePaymentStatus(
                                order.id,
                                isFullySettled ? (isPartialCod ? 'Partial Paid' : 'pending') : 'Paid'
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition ${
                              isFullySettled
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                            }`}
                            title="Click to toggle COD Balance Settled / Pending"
                          >
                            {isFullySettled ? '✓ Fully Settled' : 'Mark Balance Paid'}
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {order.trackingNumber && (
                            <button
                              type="button"
                              onClick={() => onTrackOrder(order)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700"
                              title="Track Order"
                            >
                              <Truck className="w-3.5 h-3.5" />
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
                                    itemName: `COD Order #${order.id} (${order.customer.fullName})`,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-sky-950/80 hover:bg-sky-900 text-sky-300 border border-sky-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Request Change</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onRequestChangeOrDelete?.({
                                    itemType: 'order',
                                    actionType: 'delete',
                                    itemId: order.id,
                                    itemName: `COD Order #${order.id} (${order.customer.fullName})`,
                                  })
                                }
                                className="px-2 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Request Delete</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onGenerateLabel(order)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700"
                                title="Generate & Print Shipping Label"
                              >
                                <Tag className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onViewInvoice(order)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                                title="Print Tax Invoice"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {onDeleteOrderRequest && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteOrderRequest(order)}
                                  className="p-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white border border-rose-800"
                                  title="Delete Order (UI & Firestore)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
