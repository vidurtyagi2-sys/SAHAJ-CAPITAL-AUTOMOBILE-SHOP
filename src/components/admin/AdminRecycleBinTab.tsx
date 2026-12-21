import React, { useState, useMemo } from 'react';
import { Order } from '../../types';
import {
  Trash2,
  RotateCcw,
  Search,
  AlertTriangle,
  Clock,
  CheckCircle2,
  X,
  Loader2,
  Package,
} from 'lucide-react';

interface AdminRecycleBinTabProps {
  deletedOrders: Order[];
  onRestoreOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  onPermanentlyDeleteOrder: (orderId: string) => Promise<{ ok: boolean; error?: string }>;
  onEmptyRecycleBin: () => Promise<{ deletedCount: number; failedCount?: number; error?: string }>;
  onNotify: (msg: string, sub?: string) => void;
}

export const AdminRecycleBinTab: React.FC<AdminRecycleBinTabProps> = ({
  deletedOrders,
  onRestoreOrder,
  onPermanentlyDeleteOrder,
  onEmptyRecycleBin,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmPermanentOrder, setConfirmPermanentOrder] = useState<Order | null>(null);
  const [showEmptyConfirm, setShowEmptyConfirm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);

  const filteredDeleted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return deletedOrders;
    return deletedOrders.filter(
      (order) =>
        order.id.toLowerCase().includes(q) ||
        order.customer.fullName.toLowerCase().includes(q) ||
        order.customer.phone.toLowerCase().includes(q) ||
        (order.trackingNumber || '').toLowerCase().includes(q) ||
        (order.razorpayPaymentId || '').toLowerCase().includes(q)
    );
  }, [deletedOrders, searchQuery]);

  const handleRestore = async (order: Order) => {
    setBusyId(order.id);
    try {
      const res = await onRestoreOrder(order.id);
      if (res.ok) {
        onNotify(
          `✓ Order #${order.id} restored!`,
          'Moved back to Active Orders list and synced with Firestore.'
        );
      } else {
        onNotify(
          `Could not restore #${order.id}`,
          res.error || 'Firestore rejected the restore request. Order stayed in Recycle Bin.'
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!confirmPermanentOrder) return;
    const targetId = confirmPermanentOrder.id;
    setBusyId(targetId);
    try {
      const res = await onPermanentlyDeleteOrder(targetId);
      setConfirmPermanentOrder(null);
      if (res.ok) {
        onNotify(
          `Permanently deleted #${targetId}`,
          'Order removed forever from database and blocked from auto-sync recovery.'
        );
      } else {
        onNotify(
          `Could not permanently delete #${targetId}`,
          res.error || 'Firestore rejected the permanent delete request.'
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmEmptyTrash = async () => {
    setEmptying(true);
    try {
      const res = await onEmptyRecycleBin();
      setShowEmptyConfirm(false);
      if (res.failedCount && res.failedCount > 0) {
        onNotify(
          `Deleted ${res.deletedCount}, failed ${res.failedCount} order(s)`,
          res.error || 'Some orders could not be removed from Firestore.'
        );
      } else {
        onNotify(
          `Recycle Bin emptied (${res.deletedCount} order${res.deletedCount === 1 ? '' : 's'})`,
          'All trashed orders were permanently removed from Firestore.'
        );
      }
    } finally {
      setEmptying(false);
    }
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return 'Unknown time';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Unknown time';
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-[#141822] p-4 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
              <span>Recycle Bin / Trash</span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                {deletedOrders.length} {deletedOrders.length === 1 ? 'order' : 'orders'}
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Deleted orders stay safely here and are hidden from Active Orders, Dashboard &amp; Razorpay auto-sync. Restore them anytime or delete forever.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={deletedOrders.length === 0 || emptying}
          onClick={() => setShowEmptyConfirm(true)}
          className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-rose-600/20 transition cursor-pointer shrink-0"
        >
          <Trash2 className="w-4 h-4" />
          <span>Empty Trash ({deletedOrders.length})</span>
        </button>
      </div>

      {/* Search */}
      {deletedOrders.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trashed orders by Order ID, customer name, phone, or Payment ID..."
            className="w-full bg-[#141822] border border-slate-800 text-white rounded-xl pl-10 pr-4 py-2.5 text-xs focus:outline-none focus:border-rose-500"
          />
        </div>
      )}

      {/* Empty State */}
      {deletedOrders.length === 0 ? (
        <div className="bg-[#141822] border border-slate-800 rounded-2xl p-12 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-white">Recycle Bin is Empty</h4>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            When you delete an order from the Orders tab, it moves here safely instead of being lost immediately.
          </p>
        </div>
      ) : filteredDeleted.length === 0 ? (
        <div className="bg-[#141822] border border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-400">
          No trashed orders matched &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredDeleted.map((order) => (
            <div
              key={order.id}
              className="bg-[#141822] border border-slate-800 hover:border-slate-700 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
            >
              <div className="min-w-0 space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-amber-400">
                    #{order.id}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                    In Recycle Bin
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      order.paymentStatus?.toLowerCase() === 'paid'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : order.paymentStatus === 'Partial Paid'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {order.paymentMethod} · {order.paymentStatus}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                  <div className="text-slate-200 font-semibold truncate">
                    {order.customer.fullName}{' '}
                    <span className="text-slate-400 font-normal">({order.customer.phone})</span>
                  </div>
                  <div className="text-slate-300 font-bold">
                    Total: <span className="text-white">₹{order.total.toLocaleString('en-IN')}</span>
                    <span className="text-slate-500 font-normal ml-2">
                      ({order.items.reduce((sum, i) => sum + i.quantity, 0)} item
                      {order.items.reduce((sum, i) => sum + i.quantity, 0) === 1 ? '' : 's'})
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Package className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate max-w-xs">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ') || 'Spare Part'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-300/90">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Deleted: {formatTimestamp(order.deletedAt)}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRestore(order)}
                  disabled={busyId === order.id}
                  className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-60 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {busyId === order.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>Restore</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPermanentOrder(order)}
                  disabled={busyId === order.id}
                  className="px-3.5 py-2 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  {busyId === order.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Delete Forever</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Confirm Permanent Delete Single Order */}
      {confirmPermanentOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-[#141822] border-2 border-rose-500/80 rounded-2xl shadow-2xl p-6 space-y-4">
            <button
              type="button"
              onClick={() => setConfirmPermanentOrder(null)}
              aria-label="Close confirmation dialog"
              className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Permanently Delete Order?</h3>
                <p className="text-xs text-rose-300">Are you sure? This cannot be undone.</p>
              </div>
            </div>
            <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-800 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-amber-400">
                  #{confirmPermanentOrder.id}
                </span>
                <span className="font-bold text-white">
                  ₹{confirmPermanentOrder.total.toLocaleString('en-IN')}
                </span>
              </div>
              <p className="text-slate-300">
                {confirmPermanentOrder.customer.fullName} ({confirmPermanentOrder.customer.phone})
              </p>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              This will permanently erase the order record from Firestore and block Razorpay auto-sync from bringing it back.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setConfirmPermanentOrder(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === confirmPermanentOrder.id}
                onClick={() => void handleConfirmPermanentDelete()}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-lg shadow-rose-600/30 cursor-pointer"
              >
                {busyId === confirmPermanentOrder.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>Delete Forever</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Empty Recycle Bin */}
      {showEmptyConfirm && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-[#141822] border-2 border-rose-500/80 rounded-2xl shadow-2xl p-6 space-y-4">
            <button
              type="button"
              onClick={() => setShowEmptyConfirm(false)}
              aria-label="Close confirmation dialog"
              className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Empty Recycle Bin?</h3>
                <p className="text-xs text-rose-300">Are you sure? This cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              All <strong className="text-white">{deletedOrders.length}</strong> order
              {deletedOrders.length === 1 ? '' : 's'} in the Recycle Bin will be permanently deleted from Firestore and will never reappear.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowEmptyConfirm(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={emptying}
                onClick={() => void handleConfirmEmptyTrash()}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-lg shadow-rose-600/30 cursor-pointer"
              >
                {emptying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                <span>Empty Trash Forever</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
