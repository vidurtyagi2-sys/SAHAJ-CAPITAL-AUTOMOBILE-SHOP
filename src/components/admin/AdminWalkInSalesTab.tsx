import React, { useMemo, useState } from 'react';
import { Order, SparePart, WalkInSale } from '../../types';
import {
  exportCombinedSalesToExcel,
  exportWalkInSalesToExcel,
} from '../../utils/excelExport';
import { maskPhone, getExecutiveTableDlpProps } from '../../utils/rbac';
import type { ChangeRequestTarget } from './AdminChangeRequestModal';
import { AdminWalkInSaleModal } from './AdminWalkInSaleModal';
import {
  Store,
  Plus,
  Search,
  Edit3,
  Trash2,
  Printer,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Download,
  TrendingUp,
} from 'lucide-react';

interface AdminWalkInSalesTabProps {
  walkInSales: WalkInSale[];
  orders: Order[];
  products: SparePart[];
  onAddSale: (
    sale: Omit<WalkInSale, 'id' | 'createdAt'>,
    deductStock?: boolean
  ) => WalkInSale;
  onUpdateSale: (id: string, updates: Partial<WalkInSale>) => void;
  onDeleteSale: (id: string) => void;
  onPrintInvoice: (sale: WalkInSale) => void;
  onNotify: (msg: string, sub?: string) => void;
  isExecutive?: boolean;
  isSuperAdmin?: boolean;
  onRequestChangeOrDelete?: (target: ChangeRequestTarget) => void;
}

function getWalkInCollectedAmount(sale: WalkInSale): number {
  if (sale.paymentStatus === 'Paid') return sale.total;
  if (sale.paymentStatus === 'Partial Paid') {
    return Math.min(sale.total, Math.max(0, sale.advancePaid ?? 0));
  }
  return 0;
}

function getWalkInPendingAmount(sale: WalkInSale): number {
  if (sale.paymentStatus === 'Paid') return 0;
  if (typeof sale.balanceDue === 'number') return Math.max(0, sale.balanceDue);
  return Math.max(0, sale.total - getWalkInCollectedAmount(sale));
}

export const AdminWalkInSalesTab: React.FC<AdminWalkInSalesTabProps> = ({
  walkInSales,
  orders,
  products,
  onAddSale,
  onUpdateSale,
  onDeleteSale,
  onPrintInvoice,
  onNotify,
  isExecutive = false,
  isSuperAdmin = false,
  onRequestChangeOrDelete,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'paid' | 'pending' | 'prepaid' | 'cod' | 'gst'
  >('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<WalkInSale | null>(null);
  const [saleToDelete, setSaleToDelete] = useState<WalkInSale | null>(null);
  const dlpProps = getExecutiveTableDlpProps(isExecutive);

  // Sales KPIs comparing Website vs Walk-In Shop vs Combined Grand Total
  const websitePaidRevenue = useMemo(
    () =>
      orders.reduce((sum, o) => {
        if (o.paymentStatus?.toLowerCase() === 'paid') return sum + o.total;
        if (o.paymentStatus === 'Partial Paid') return sum + (o.advancePaid ?? 150);
        return sum;
      }, 0),
    [orders]
  );

  const walkInPaidRevenue = useMemo(
    () => walkInSales.reduce((sum, s) => sum + getWalkInCollectedAmount(s), 0),
    [walkInSales]
  );

  const walkInPendingTotal = useMemo(
    () => walkInSales.reduce((sum, s) => sum + getWalkInPendingAmount(s), 0),
    [walkInSales]
  );

  const grandTotalCombined = websitePaidRevenue + walkInPaidRevenue;

  const todayWalkInTotal = useMemo(() => {
    const todayKey = new Date().toLocaleDateString('en-IN');
    return walkInSales
      .filter((s) => new Date(s.date).toLocaleDateString('en-IN') === todayKey)
      .reduce((sum, s) => sum + s.total, 0);
  }, [walkInSales]);

  const websiteSharePct =
    grandTotalCombined > 0
      ? Math.round((websitePaidRevenue / grandTotalCombined) * 100)
      : 0;
  const walkInSharePct = grandTotalCombined > 0 ? 100 - websiteSharePct : 0;

  const filteredSales = useMemo(() => {
    return walkInSales.filter((sale) => {
      const resolvedBilling =
        sale.billingType ||
        (sale.paymentMethod === 'COD'
          ? 'COD'
          : sale.paymentStatus === 'Partial Paid'
            ? 'Partial COD'
            : 'Prepaid');

      if (filterMode === 'paid' && sale.paymentStatus !== 'Paid') return false;
      if (filterMode === 'pending' && sale.paymentStatus === 'Paid') return false;
      if (filterMode === 'prepaid' && resolvedBilling !== 'Prepaid') return false;
      if (
        filterMode === 'cod' &&
        resolvedBilling !== 'COD' &&
        resolvedBilling !== 'Partial COD'
      ) {
        return false;
      }
      if (
        filterMode === 'gst' &&
        (!sale.gstMode || sale.gstMode === 'none' || !(sale.gstPercent && sale.gstPercent > 0))
      ) {
        return false;
      }

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        sale.id.toLowerCase().includes(q) ||
        (sale.invoiceNumber || '').toLowerCase().includes(q) ||
        sale.customerName.toLowerCase().includes(q) ||
        sale.phone.toLowerCase().includes(q) ||
        (sale.city || '').toLowerCase().includes(q) ||
        (sale.address || '').toLowerCase().includes(q) ||
        (sale.bikeModel || '').toLowerCase().includes(q) ||
        sale.items.some(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.partNumber.toLowerCase().includes(q)
        )
      );
    });
  }, [walkInSales, filterMode, searchQuery]);

  const handleSaveSale = (
    payload: Omit<WalkInSale, 'id' | 'createdAt'>,
    editingSaleId: string | null,
    deductStock: boolean,
    printAfterSave: boolean
  ): WalkInSale => {
    let savedRecord: WalkInSale;
    const existingRecord = editingSaleId
      ? walkInSales.find((s) => s.id === editingSaleId) || editingSale
      : null;

    if (editingSaleId && existingRecord) {
      if (isExecutive) return existingRecord;
      onUpdateSale(editingSaleId, payload);
      savedRecord = {
        ...existingRecord,
        ...payload,
        id: editingSaleId,
      };
      onNotify(
        `Saved successfully! Walk-In Invoice ${payload.invoiceNumber || editingSaleId} updated`,
        `${payload.customerName} — ₹${payload.total.toLocaleString('en-IN')} (${
          payload.billingType || 'Prepaid'
        } · ${payload.gstMode === 'none' ? 'No GST' : `GST ${payload.gstPercent || 0}%`})`
      );
    } else {
      savedRecord = onAddSale(payload, deductStock);
      onNotify(
        `Saved successfully! Walk-In Invoice ${savedRecord.invoiceNumber || savedRecord.id}`,
        `${payload.customerName} — ₹${payload.total.toLocaleString('en-IN')}${
          deductStock ? ' · Stock updated' : ''
        }`
      );
    }

    if (printAfterSave && !isExecutive) {
      setModalOpen(false);
      setEditingSale(null);
      onPrintInvoice(savedRecord);
    }

    return savedRecord;
  };

  const handleDownloadWalkInSheet = async () => {
    if (isExecutive) return;
    const ok = await exportWalkInSalesToExcel(walkInSales);
    if (ok) {
      onNotify(
        'Walk-In Shop Sales Excel Downloaded (.xlsx)',
        `${walkInSales.length} counter invoice record(s) exported with GST, Address & COD/Prepaid breakdown.`
      );
    } else {
      onNotify(
        'No Walk-In Sales to Export',
        'Pehle kam se kam ek Walk-In Shop Sale add karein.'
      );
    }
  };

  const handleDownloadCombinedSheet = async () => {
    if (isExecutive) return;
    const ok = await exportCombinedSalesToExcel(orders, walkInSales);
    if (ok) {
      onNotify(
        'Combined Sales Report Downloaded (.xlsx)',
        `Website (${orders.length}) + Walk-In Shop (${walkInSales.length}) 3-sheet Excel workbook ready.`
      );
    } else {
      onNotify(
        'No Sales Records Found',
        'Website ya Walk-In Shop sale hone par Excel report download hogi.'
      );
    }
  };

  const handleToggleQuickStatus = (sale: WalkInSale) => {
    if (isExecutive) return;
    const nextStatus: 'Paid' | 'Pending' =
      sale.paymentStatus === 'Paid' ? 'Pending' : 'Paid';
    onUpdateSale(sale.id, {
      paymentStatus: nextStatus,
      advancePaid: nextStatus === 'Paid' ? sale.total : 0,
      balanceDue: nextStatus === 'Paid' ? 0 : sale.total,
    });
    onNotify(
      `Bill ${sale.invoiceNumber || sale.id} marked ${nextStatus}`,
      `${sale.customerName} — ₹${sale.total.toLocaleString('en-IN')}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Combined Sales Comparison Strip (Super Admin only) */}
      {!isExecutive && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-gradient-to-br from-amber-500/15 via-[#141822] to-[#141822] border border-amber-500/40 rounded-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs text-amber-300 font-bold uppercase tracking-wider">
              Grand Total Sale (Website + Shop)
            </span>
            <TrendingUp className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
            ₹{grandTotalCombined.toLocaleString('en-IN')}
          </p>
          <div className="mt-2.5 space-y-1">
            <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden flex">
              <div
                className="bg-sky-400 h-full transition-all"
                style={{ width: `${websiteSharePct}%` }}
                title={`Website: ${websiteSharePct}%`}
              />
              <div
                className="bg-emerald-400 h-full transition-all"
                style={{ width: `${walkInSharePct}%` }}
                title={`Walk-In Shop: ${walkInSharePct}%`}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold">
              <span className="text-sky-300">Website {websiteSharePct}%</span>
              <span className="text-emerald-300">Walk-In {walkInSharePct}%</span>
            </div>
          </div>
        </div>

        <div className="p-5 bg-[#141822] border border-sky-500/30 rounded-xl">
          <span className="text-xs text-sky-300 font-semibold">
            Website Online Sales (वेबसाइट बिक्री)
          </span>
          <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
            ₹{websitePaidRevenue.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-slate-400 mt-2 block">
            {orders.length} online order{orders.length === 1 ? '' : 's'} placed
          </span>
        </div>

        <div className="p-5 bg-[#141822] border border-emerald-500/30 rounded-xl">
          <span className="text-xs text-emerald-300 font-semibold">
            Walk-In Shop Sales (दुकान पर बिक्री)
          </span>
          <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
            ₹{walkInPaidRevenue.toLocaleString('en-IN')}
          </p>
          <span className="text-[11px] text-amber-300 mt-2 block tabular-nums">
            {walkInSales.length} invoice{walkInSales.length === 1 ? '' : 's'}
            {walkInPendingTotal > 0
              ? ` · COD/Udhaar Due: ₹${walkInPendingTotal.toLocaleString('en-IN')}`
              : ' · All settled'}
          </span>
        </div>

        <div className="p-5 bg-[#141822] border border-slate-800 rounded-xl">
          <span className="text-xs text-slate-400 font-semibold">
            Today&apos;s Walk-In Counter (आज की दुकान बिक्री)
          </span>
          <p className="text-2xl font-extrabold text-white mt-1.5 tabular-nums">
            ₹{todayWalkInTotal.toLocaleString('en-IN')}
          </p>
            <span className="text-[11px] text-slate-400 mt-2 block">
              Full GST / Non-GST invoice records synced to cloud
            </span>
          </div>
        </div>
      )}

      {/* Main Walk-In Register Card */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden shadow-lg p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-400" />
              <span>Walk-In / Physical Shop Sales &amp; GST Invoices (दुकान बिक्री व बिलिंग)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isExecutive
                ? 'Add new walk-in counter invoices and view entries. Use Request Change or Request Delete for any modification.'
                : 'Address, Qty, COD / Prepaid / Partial COD और GST % (0% से 28%) सब कुछ एडिट करें, टैक्स इनवॉइस प्रिंट करें और Excel शीट डाउनलोड करें।'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEditingSale(null);
                setModalOpen(true);
              }}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Walk-In Sale</span>
            </button>

            {!isExecutive && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadWalkInSheet}
                  disabled={walkInSales.length === 0}
                  className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download Walk-In Sheet (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCombinedSheet}
                  disabled={walkInSales.length === 0 && orders.length === 0}
                  className="px-3.5 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Combined Sheet (Website + Shop)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search walk-in sales"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
            {(
              [
                { id: 'all', label: `All (${walkInSales.length})` },
                { id: 'paid', label: 'Paid' },
                { id: 'pending', label: 'Due / Pending' },
                { id: 'prepaid', label: 'Prepaid' },
                { id: 'cod', label: 'COD / Partial' },
                { id: 'gst', label: 'With GST' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-2.5 py-1.5 rounded font-semibold text-[11px] transition-colors ${
                  filterMode === f.id
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Records Table */}
        {filteredSales.length === 0 ? (
          <div className="py-12 px-4 text-center border border-dashed border-slate-700 rounded-xl bg-slate-900/40">
            <Store className="w-10 h-10 text-slate-500 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-white">
              {walkInSales.length === 0
                ? 'No walk-in sales yet'
                : 'No walk-in invoices found'}
            </h3>
            {walkInSales.length > 0 && (
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Clear the search or filter to view all records.
              </p>
            )}
            {walkInSales.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingSale(null);
                  setModalOpen(true);
                }}
                className="mt-4 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add First Walk-In Invoice</span>
              </button>
            )}
          </div>
        ) : (
          <div
            className={`overflow-x-auto ${dlpProps.className}`}
            onCopy={dlpProps.onCopy}
            onCut={dlpProps.onCut}
            onContextMenu={dlpProps.onContextMenu}
          >
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-3">Invoice / Date</th>
                  <th className="py-3 px-3">Customer &amp; Address</th>
                  <th className="py-3 px-3">Parts &amp; Qty</th>
                  <th className="py-3 px-3">Total &amp; GST</th>
                  <th className="py-3 px-3">Billing &amp; Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredSales.map((sale) => {
                  const billingLabel =
                    sale.billingType ||
                    (sale.paymentMethod === 'COD'
                      ? 'COD'
                      : sale.paymentStatus === 'Partial Paid'
                        ? 'Partial COD'
                        : 'Prepaid');
                  const pendingDue = getWalkInPendingAmount(sale);
                  const totalQty = sale.items.reduce((sum, i) => sum + i.quantity, 0);
                  const gstLabel =
                    sale.gstMode && sale.gstMode !== 'none' && (sale.gstPercent || 0) > 0
                      ? `GST ${sale.gstPercent}% (${
                          sale.gstMode === 'inclusive' ? 'Incl.' : 'Extra'
                        }) · ₹${(sale.gstAmount || 0).toLocaleString('en-IN')}`
                      : 'No GST (0%)';

                  return (
                    <tr key={sale.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-bold text-emerald-400 block">
                          {sale.invoiceNumber || sale.id}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(sale.date).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isSuperAdmin && sale.createdBy && (
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            By: {sale.createdBy}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-xs">
                        <span className="font-bold text-white block">{sale.customerName}</span>
                        <span className="text-[11px] text-slate-400 block">
                          {sale.phone
                            ? isExecutive
                              ? maskPhone(sale.phone)
                              : sale.phone
                            : 'Counter Customer'}
                          {sale.bikeModel ? ` · ${sale.bikeModel}` : ''}
                        </span>
                        {(sale.address || sale.city) && (
                          <span className="text-[10px] text-slate-400 block truncate">
                            {[sale.address, sale.city, sale.pincode].filter(Boolean).join(', ')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="space-y-0.5 max-w-xs">
                          {sale.items.slice(0, 2).map((item, idx) => (
                            <p key={idx} className="truncate text-slate-200 text-[11px]">
                              <span className="font-bold text-amber-400">{item.quantity}x</span>{' '}
                              {item.name}{' '}
                              <span className="text-slate-400">
                                (₹{item.price.toLocaleString('en-IN')})
                              </span>
                            </p>
                          ))}
                          {sale.items.length > 2 && (
                            <span className="text-[10px] text-slate-400">
                              +{sale.items.length - 2} more ({totalQty} pcs total)
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                        <span className="font-extrabold text-white text-sm block">
                          ₹{sale.total.toLocaleString('en-IN')}
                        </span>
                        <span
                          className={`text-[10px] block font-medium ${
                            sale.gstMode && sale.gstMode !== 'none'
                              ? 'text-sky-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {gstLabel}
                        </span>
                        {pendingDue > 0 && (
                          <span className="text-[10px] text-rose-300 font-semibold block">
                            Due: ₹{pendingDue.toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="space-y-1">
                          <span className="text-[11px] font-bold text-slate-200 block">
                            {billingLabel} · {sale.paymentMethod}
                          </span>
                          {isExecutive ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                                sale.paymentStatus === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {sale.paymentStatus === 'Paid' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              <span>{sale.paymentStatus}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleQuickStatus(sale)}
                              title="Click to toggle Paid / Pending"
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                sale.paymentStatus === 'Paid'
                                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                              }`}
                            >
                              {sale.paymentStatus === 'Paid' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              <span>{sale.paymentStatus}</span>
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {isExecutive ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onRequestChangeOrDelete?.({
                                    itemType: 'walkin_sale',
                                    actionType: 'edit',
                                    itemId: sale.id,
                                    itemName: `Walk-In ${sale.invoiceNumber || sale.id} (${sale.customerName})`,
                                  })
                                }
                                className="px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white rounded-lg border border-sky-800 inline-flex items-center gap-1 font-semibold text-[11px] cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Request Change</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onRequestChangeOrDelete?.({
                                    itemType: 'walkin_sale',
                                    actionType: 'delete',
                                    itemId: sale.id,
                                    itemName: `Walk-In ${sale.invoiceNumber || sale.id} (${sale.customerName})`,
                                  })
                                }
                                className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800 inline-flex items-center gap-1 font-bold text-[11px] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Request Delete</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onPrintInvoice(sale)}
                                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 inline-flex items-center gap-1 font-semibold text-[11px]"
                                title="Print Tax Invoice / Cash Memo"
                              >
                                <Printer className="w-3.5 h-3.5 text-amber-400" />
                                <span>Invoice</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSale(sale);
                                  setModalOpen(true);
                                }}
                                className="px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white rounded-lg border border-sky-800 inline-flex items-center gap-1 font-semibold text-[11px]"
                                title="Edit Full Walk-In Invoice Details"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setSaleToDelete(sale)}
                                className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800 inline-flex items-center gap-1 font-bold text-[11px]"
                                title="Delete Walk-In Sale"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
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

      {/* Invoice-Aligned Add / Edit Modal */}
      {modalOpen && (
        <AdminWalkInSaleModal
          key={!isExecutive && editingSale ? editingSale.id : 'new-walkin-invoice'}
          editingSale={isExecutive ? null : editingSale}
          isExecutive={isExecutive}
          products={products}
          onSave={handleSaveSale}
          onClose={() => {
            setModalOpen(false);
            setEditingSale(null);
          }}
        />
      )}

      {/* Delete Confirmation Modal (Super Admin only) */}
      {!isExecutive && saleToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141822] border border-rose-500/40 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">
                  Delete Walk-In Invoice Record?
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Invoice{' '}
                  <span className="font-mono font-bold text-amber-300">
                    {saleToDelete.invoiceNumber || saleToDelete.id}
                  </span>{' '}
                  ({saleToDelete.customerName} — ₹
                  {saleToDelete.total.toLocaleString('en-IN')}) हमेशा के लिए हट जाएगा और कुल बिक्री से घट जाएगा।
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSaleToDelete(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = saleToDelete.id;
                  const label = saleToDelete.invoiceNumber || id;
                  const name = saleToDelete.customerName;
                  onDeleteSale(id);
                  setSaleToDelete(null);
                  onNotify(
                    `Walk-In Invoice Deleted: ${label}`,
                    `${name} का रिकॉर्ड हटा दिया गया और कुल बिक्री अपडेट हो गई।`
                  );
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold rounded-lg"
              >
                Yes, Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
