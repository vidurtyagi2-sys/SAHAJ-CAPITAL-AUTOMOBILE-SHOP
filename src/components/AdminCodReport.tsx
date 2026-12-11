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
} from 'lucide-react';
import { exportCodReportToExcel } from '../utils/excelExport';

interface AdminCodReportProps {
  orders: Order[];
  onTogglePaymentStatus: (orderId: string, nextStatus: 'paid' | 'pending') => void;
  onGenerateLabel: (order: Order) => void;
  onTrackOrder: (order: Order) => void;
  onViewInvoice: (order: Order) => void;
}

export const AdminCodReport: React.FC<AdminCodReportProps> = ({
  orders,
  onTogglePaymentStatus,
  onGenerateLabel,
  onTrackOrder,
  onViewInvoice,
}) => {
  const [codFilter, setCodFilter] = useState<'all' | 'pending' | 'collected' | 'shipped' | 'delivered'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const codOrders = useMemo(
    () => orders.filter((o) => o.paymentMethod === 'cod'),
    [orders]
  );

  const stats = useMemo(() => {
    const totalCount = codOrders.length;
    const totalAmount = codOrders.reduce((sum, o) => sum + o.total, 0);
    const collectedOrders = codOrders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = codOrders.filter((o) => o.paymentStatus !== 'paid' && o.orderStatus !== 'cancelled');
    const collectedAmount = collectedOrders.reduce((sum, o) => sum + o.total, 0);
    const pendingAmount = pendingOrders.reduce((sum, o) => sum + o.total, 0);

    return {
      totalCount,
      totalAmount,
      collectedCount: collectedOrders.length,
      collectedAmount,
      pendingCount: pendingOrders.length,
      pendingAmount,
    };
  }, [codOrders]);

  const filteredCodOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return codOrders.filter((order) => {
      if (codFilter === 'pending' && order.paymentStatus === 'paid') return false;
      if (codFilter === 'collected' && order.paymentStatus !== 'paid') return false;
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
            <h3 className="text-base font-bold text-white">COD Payment & Remittance Report (COD रिपोर्ट)</h3>
            <p className="text-xs text-slate-400">
              सभी Cash-on-Delivery ऑर्डर्स का कलेक्शन, बाकी राशि और कूरियर सेटलमेंट ट्रैकिंग
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => exportCodReportToExcel(orders)}
          disabled={codOrders.length === 0}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md transition"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Export COD Report (.xlsx)</span>
        </button>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total COD Orders (कुल COD)</span>
            <PackageCheck className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-black text-white tabular-nums">{stats.totalCount}</p>
          <p className="text-[11px] text-slate-500">All Cash-on-Delivery shipments</p>
        </div>

        <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total COD Value (कुल राशि)</span>
            <Banknote className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-black text-amber-400 tabular-nums">
            ₹{stats.totalAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-slate-500">Gross COD order amount</p>
        </div>

        <div className="bg-[#141822] border border-emerald-900/60 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>COD Collected (वसूल हुआ)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-400 tabular-nums">
            ₹{stats.collectedAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-emerald-500/80">{stats.collectedCount} orders settled / paid</p>
        </div>

        <div className="bg-[#141822] border border-rose-900/60 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-rose-300">
            <span>Pending COD Collection (बाकी)</span>
            <Clock className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-black text-rose-400 tabular-nums">
            ₹{stats.pendingAmount.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-rose-400/80">{stats.pendingCount} orders pending remittance</p>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All COD (${stats.totalCount})` },
            { id: 'pending', label: `Pending Collection (${stats.pendingCount})` },
            { id: 'collected', label: `Collected / Paid (${stats.collectedCount})` },
            { id: 'shipped', label: 'In Transit / Shipped' },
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
            placeholder="Search Order ID, Phone, AWB..."
            className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white focus:outline-none focus:border-red-500"
          />
        </div>
      </div>

      {/* COD Orders Table */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden">
        {filteredCodOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Banknote className="w-10 h-10 mx-auto text-slate-600" />
            <p className="text-sm font-bold text-white">No COD Orders Found</p>
            <p className="text-xs text-slate-400">
              जब कोई ग्राहक Cash on Delivery (COD) से ऑर्डर करेगा तो उसकी पूरी पेमेंट रिपोर्ट यहाँ दिखेगी।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px] border-b border-slate-800">
                <tr>
                  <th className="py-3 px-4">Order ID & Date</th>
                  <th className="py-3 px-4">Customer & Location</th>
                  <th className="py-3 px-4">AWB / Courier</th>
                  <th className="py-3 px-4">Order Status</th>
                  <th className="py-3 px-4 text-right">COD Amount</th>
                  <th className="py-3 px-4">COD Payment</th>
                  <th className="py-3 px-4 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredCodOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-900/40 transition">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-amber-400 block">{order.id}</span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(order.date).toLocaleDateString('en-IN')}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-white block">{order.customer.fullName}</span>
                      <span className="text-[11px] text-slate-400 block">
                        {order.customer.phone} · {order.customer.city} ({order.customer.pincode})
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {order.trackingNumber ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-sky-300">{order.trackingNumber}</span>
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
                          </div>
                          <span className="text-[11px] text-slate-500 block">{order.courierName || 'FShip / Delhivery'}</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500 italic">Not Shipped Yet</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-bold uppercase text-[10px]">
                        {order.orderStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-white tabular-nums text-sm">
                      ₹{order.total.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          onTogglePaymentStatus(order.id, order.paymentStatus === 'paid' ? 'pending' : 'paid')
                        }
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] border transition ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                        }`}
                        title="Click to toggle COD Collected / Pending"
                      >
                        {order.paymentStatus === 'paid' ? '✓ COD Collected' : 'Mark Collected'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onGenerateLabel(order)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700"
                          title="Generate & Print Shipping Label"
                        >
                          <Tag className="w-3.5 h-3.5" />
                        </button>
                        {order.trackingNumber && (
                          <button
                            type="button"
                            onClick={() => onTrackOrder(order)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700"
                            title="Live Track Order"
                          >
                            <Truck className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewInvoice(order)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                          title="Print Tax Invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
