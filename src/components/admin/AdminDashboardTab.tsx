import React from 'react';
import { Order, WalkInSale } from '../../types';
import {
  exportCombinedSalesToExcel,
  exportOrdersToExcel,
  exportWalkInSalesToExcel,
} from '../../utils/excelExport';
import { useLiveVisitors } from '../../context/LiveVisitorsContext';
import {
  FileSpreadsheet,
  LayoutDashboard,
  Search,
  Edit3,
  Trash2,
  Printer,
  Store,
  TrendingUp,
  Download,
} from 'lucide-react';

interface AdminDashboardTabProps {
  orders: Order[];
  walkInSales: WalkInSale[];
  productsCount: number;
  totalRevenue: number;
  totalOrdersCount: number;
  pendingOrdersCount: number;
  lowStockCount: number;
  dashboardFilter: 'all' | 'paid' | 'pending' | 'cod';
  setDashboardFilter: (filter: 'all' | 'paid' | 'pending' | 'cod') => void;
  dashboardSearch: string;
  setDashboardSearch: (q: string) => void;
  onQuickAddPart: () => void;
  onManageOrders: () => void;
  onOpenWalkInSales: () => void;
  onOpenEditOrder: (order: Order) => void;
  onDeleteOrderRequest: (order: Order) => void;
  onViewInvoice: (order: Order) => void;
  onNotify?: (msg: string, sub?: string) => void;
}

export const AdminDashboardTab: React.FC<AdminDashboardTabProps> = ({
  orders,
  walkInSales,
  productsCount,
  totalRevenue,
  totalOrdersCount,
  pendingOrdersCount,
  lowStockCount,
  dashboardFilter,
  setDashboardFilter,
  dashboardSearch,
  setDashboardSearch,
  onQuickAddPart,
  onManageOrders,
  onOpenWalkInSales,
  onOpenEditOrder,
  onDeleteOrderRequest,
  onViewInvoice,
  onNotify,
}) => {
  const { liveCount, activeRegions, isLiveConnected } = useLiveVisitors();

  const walkInPaidRevenue = walkInSales.reduce((sum, s) => {
    if (s.paymentStatus === 'Paid') return sum + s.total;
    if (s.paymentStatus === 'Partial Paid') {
      return sum + Math.min(s.total, Math.max(0, s.advancePaid ?? 0));
    }
    return sum;
  }, 0);
  const walkInPendingTotal = walkInSales.reduce((sum, s) => {
    if (s.paymentStatus === 'Paid') return sum;
    if (typeof s.balanceDue === 'number') return sum + Math.max(0, s.balanceDue);
    const paid =
      s.paymentStatus === 'Partial Paid'
        ? Math.min(s.total, Math.max(0, s.advancePaid ?? 0))
        : 0;
    return sum + Math.max(0, s.total - paid);
  }, 0);
  const combinedPaidRevenue = totalRevenue + walkInPaidRevenue;
  const websitePct =
    combinedPaidRevenue > 0
      ? Math.round((totalRevenue / combinedPaidRevenue) * 100)
      : 0;
  const walkInPct = combinedPaidRevenue > 0 ? 100 - websitePct : 0;

  return (
    <div className="space-y-6">
      {/* Combined Website + Walk-In Grand Total Overview */}
      <div className="p-5 sm:p-6 bg-gradient-to-r from-amber-500/15 via-[#141822] to-emerald-500/10 border border-amber-500/35 rounded-2xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              <span>Combined Total Sales (Website + Walk-In Shop)</span>
            </span>
            <p className="text-3xl sm:text-4xl font-extrabold text-white mt-1 tabular-nums">
              ₹{combinedPaidRevenue.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-slate-300 mt-1">
              Website Online ({totalOrdersCount} orders):{' '}
              <span className="font-bold text-sky-300 tabular-nums">
                ₹{totalRevenue.toLocaleString('en-IN')}
              </span>{' '}
              + Walk-In Shop ({walkInSales.length} bills):{' '}
              <span className="font-bold text-emerald-300 tabular-nums">
                ₹{walkInPaidRevenue.toLocaleString('en-IN')}
              </span>
              {walkInPendingTotal > 0 && (
                <span className="text-amber-300 font-semibold">
                  {' '}
                  (Udhaar Pending: ₹{walkInPendingTotal.toLocaleString('en-IN')})
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenWalkInSales}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <Store className="w-4 h-4" />
              <span>+ Add Walk-In Shop Sale</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await exportCombinedSalesToExcel(orders, walkInSales);
                if (ok) {
                  onNotify?.(
                    'Combined Sales Sheet Downloaded (.xlsx)',
                    'Summary + Walk-In Shop + Website Orders exported in 3 Excel tabs.'
                  );
                }
              }}
              disabled={orders.length === 0 && walkInSales.length === 0}
              className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download Combined Sheet (.xlsx)</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2.5 w-full bg-slate-800/90 rounded-full overflow-hidden flex">
            <div
              className="bg-sky-400 h-full transition-all"
              style={{ width: `${websitePct}%` }}
            />
            <div
              className="bg-emerald-400 h-full transition-all"
              style={{ width: `${walkInPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-sky-300">
              Website Online Share: {websitePct}% (₹{totalRevenue.toLocaleString('en-IN')})
            </span>
            <span className="text-emerald-300">
              Walk-In Shop Share: {walkInPct}% (₹{walkInPaidRevenue.toLocaleString('en-IN')})
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-5 bg-[#141822] border border-emerald-500/30 rounded-xl">
          <span className="text-xs text-emerald-400 font-semibold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" aria-hidden="true" />
            <span>Live Viewers (All India)</span>
          </span>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">
            {liveCount.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-slate-400 font-medium mt-2 block truncate" title={activeRegions.join(', ')}>
            {activeRegions.length > 0
              ? `Active: ${activeRegions.slice(0, 2).join(', ')}`
              : isLiveConnected
                ? 'Real-time Pan-India sync'
                : 'Connecting live sync...'}
          </span>
        </div>

        <div className="p-5 bg-[#141822] border border-sky-500/30 rounded-xl">
          <span className="text-xs text-sky-300 font-medium">Website Online Sales</span>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">
            ₹{totalRevenue.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-slate-400 font-medium mt-2 block">
            {totalOrdersCount} orders · {pendingOrdersCount} awaiting shipment
          </span>
        </div>

        <div
          onClick={onOpenWalkInSales}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpenWalkInSales();
          }}
          className="p-5 bg-[#141822] border border-emerald-500/30 hover:border-emerald-400/60 rounded-xl cursor-pointer transition-colors"
        >
          <span className="text-xs text-emerald-300 font-medium">Walk-In Shop Sales</span>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">
            ₹{walkInPaidRevenue.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-emerald-400 font-medium mt-2 block">
            {walkInSales.length} counter bills · Click to manage
          </span>
        </div>

        <div className="p-5 bg-[#141822] border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 font-medium">Catalog Active Parts</span>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">{productsCount}</p>
          <span className="text-[11px] text-slate-400 mt-2 block">
            Available across 7+ motorcycle brands
          </span>
        </div>

        <div className="p-5 bg-[#141822] border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 font-medium">Low Stock Alerts</span>
          <p className="text-2xl font-extrabold text-amber-400 mt-1 tabular-nums">{lowStockCount}</p>
          <span className="text-[11px] text-rose-400 mt-2 block">Restock recommended soon</span>
        </div>
      </div>

      {/* Quick Actions Card */}
      <div className="p-6 bg-[#141822] border border-slate-800 rounded-xl space-y-4">
        <h3 className="text-sm font-bold text-white">Owner Fast Actions &amp; Excel Downloads</h3>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenWalkInSales}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5"
          >
            <Store className="w-4 h-4" />
            <span>+ Add Walk-In Shop Sale</span>
          </button>
          <button
            type="button"
            onClick={onQuickAddPart}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs rounded-lg shadow-sm"
          >
            + Add New Spare Part (4 Photos)
          </button>
          <button
            type="button"
            onClick={onManageOrders}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-lg border border-slate-700"
          >
            Manage Pending Orders ({pendingOrdersCount})
          </button>
          <button
            type="button"
            onClick={async () => {
              const ok = await exportWalkInSalesToExcel(walkInSales);
              if (ok) {
                onNotify?.(
                  'Walk-In Shop Sheet Downloaded (.xlsx)',
                  `${walkInSales.length} shop counter record(s) exported.`
                );
              }
            }}
            disabled={walkInSales.length === 0}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Download Walk-In Sheet (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => exportOrdersToExcel(orders)}
            disabled={orders.length === 0}
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-emerald-300 font-bold text-xs rounded-lg border border-emerald-500/40 flex items-center gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Download Website Orders (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* SALES DASHBOARD & TRANSACTION ANALYTICS TABLE WITH SEPARATE EDIT & DELETE */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden shadow-lg space-y-4 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <LayoutDashboard className="w-4 h-4 text-amber-500" />
              <span>Sales Dashboard &amp; Analytics Records (बिक्री व आर्डर रिकॉर्ड्स)</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              यहाँ से आप हर एक बिक्री व आर्डर को अलग से एडिट (Edit) या हमेशा के लिए डिलीट (Delete) कर सकते हैं
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto min-w-0">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
              <input
                type="text"
                value={dashboardSearch}
                onChange={(e) => setDashboardSearch(e.target.value)}
                placeholder="Search orders"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs overflow-x-auto max-w-full">
              {(['all', 'paid', 'pending', 'cod'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDashboardFilter(tab)}
                  className={`px-2.5 py-1 rounded font-semibold capitalize text-[11px] whitespace-nowrap shrink-0 transition-colors ${
                    dashboardFilter === tab
                      ? 'bg-amber-500 text-black shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'all' ? 'All Sales' : tab.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table of Sales with Separate Edit and Delete Buttons */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-3">Sale ID / Date</th>
                <th className="py-3 px-3">Customer (ग्राहक)</th>
                <th className="py-3 px-3">Items Purchased</th>
                <th className="py-3 px-3">Amount (रुपये)</th>
                <th className="py-3 px-3">Payment</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Separate Actions (एडिट / डिलीट)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {(() => {
                const visibleDashboardOrders = orders
                  .filter((o) => {
                    if (dashboardFilter === 'paid') return o.paymentStatus?.toLowerCase() === 'paid';
                    if (dashboardFilter === 'pending')
                      return (
                        o.paymentStatus?.toLowerCase() === 'pending' ||
                        o.paymentStatus === 'Partial Paid'
                      );
                    if (dashboardFilter === 'cod')
                      return (
                        o.paymentMethod === 'Partial COD' ||
                        o.paymentMode === 'Partial COD' ||
                        o.paymentMethod === 'cod'
                      );
                    return true;
                  })
                  .filter((o) => {
                    if (!dashboardSearch.trim()) return true;
                    const q = dashboardSearch.toLowerCase();
                    return (
                      o.id.toLowerCase().includes(q) ||
                      o.customer.fullName.toLowerCase().includes(q) ||
                      o.customer.phone.includes(q)
                    );
                  });

                if (visibleDashboardOrders.length === 0) {
                  return (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        {orders.length === 0 ? 'No orders yet' : 'No matching orders found'}
                      </td>
                    </tr>
                  );
                }

                return visibleDashboardOrders.map((order) => {
                  const isPartialCod =
                    order.paymentMethod === 'Partial COD' || order.paymentMode === 'Partial COD';
                  const advancePaid = isPartialCod ? order.advancePaid ?? 150 : 0;
                  const codBalanceDue = isPartialCod
                    ? order.codBalanceDue ?? Math.max(0, order.total - advancePaid)
                    : 0;
                  const refundDue = isPartialCod
                    ? order.refundDueIfAny ?? Math.max(0, advancePaid - order.total)
                    : 0;

                  return (
                  <tr key={order.id} className="hover:bg-slate-900/40 transition-colors">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-mono font-bold text-amber-400 block">{order.id}</span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(order.date).toLocaleDateString('en-IN')}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <span className="font-semibold text-white block">{order.customer.fullName}</span>
                      <span className="text-[11px] text-slate-400">{order.customer.phone}</span>
                      <span className="text-[10px] text-slate-500 block truncate max-w-xs">
                        {order.customer.city}
                      </span>
                    </td>

                    <td className="py-3 px-3">
                      <div className="space-y-0.5 max-w-xs">
                        {order.items.slice(0, 2).map((item, idx) => (
                          <p key={idx} className="truncate text-slate-300 text-[11px]">
                            {item.quantity}x {item.name}
                          </p>
                        ))}
                        {order.items.length > 2 && (
                          <span className="text-[10px] text-slate-500">
                            +{order.items.length - 2} more items
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                      <span className="font-bold text-white text-sm block">
                        ₹{order.total.toLocaleString('en-IN')}
                      </span>
                      {isPartialCod && (
                        <span className="text-[10px] text-amber-300 block">
                          Adv ₹{advancePaid} •{' '}
                          {refundDue > 0
                            ? `Due ₹0 | Refund ₹${refundDue}`
                            : `COD Due ₹${codBalanceDue.toLocaleString('en-IN')}`}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          order.paymentStatus?.toLowerCase() === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {order.paymentStatus} ({order.paymentMethod})
                      </span>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="text-slate-300 font-medium capitalize text-[11px]">
                        {order.orderStatus}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenEditOrder(order)}
                          className="px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white rounded-lg border border-sky-800 flex items-center gap-1 font-semibold text-[11px] transition-colors shadow-sm"
                          title="Edit this sale/order (बिक्री रिकॉर्ड एडिट करें)"
                        >
                          <Edit3 className="w-3 h-3 text-sky-400" />
                          <span>Edit (एडिट)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteOrderRequest(order)}
                          className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800 flex items-center gap-1 font-bold text-[11px] transition-colors shadow-sm"
                          title="Delete this sale record (बिक्री रिकॉर्ड हटाएं)"
                        >
                          <Trash2 className="w-3 h-3 text-rose-400" />
                          <span>Delete (हटाएं)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onViewInvoice(order)}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700"
                          title="Print Invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
