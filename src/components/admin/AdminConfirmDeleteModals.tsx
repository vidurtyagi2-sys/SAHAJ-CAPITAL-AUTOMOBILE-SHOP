import React from 'react';
import { SparePart, Order } from '../../types';
import { Trash2 } from 'lucide-react';
import { normalizeImageUrl, handleImageErrorFallback } from '../../utils/imageUrl';

interface AdminConfirmDeleteModalsProps {
  products: SparePart[];
  partToDelete: SparePart | null;
  onCancelDeletePart: () => void;
  onConfirmDeletePart: () => void;
  showBulkDeleteConfirm: boolean;
  selectedProductIds: string[];
  onCancelBulkDelete: () => void;
  onConfirmBulkDelete: () => void;
  orderToDelete: Order | null;
  onCancelDeleteOrder: () => void;
  onConfirmDeleteOrder: () => void;
}

export const AdminConfirmDeleteModals: React.FC<AdminConfirmDeleteModalsProps> = ({
  products,
  partToDelete,
  onCancelDeletePart,
  onConfirmDeletePart,
  showBulkDeleteConfirm,
  selectedProductIds,
  onCancelBulkDelete,
  onConfirmBulkDelete,
  orderToDelete,
  onCancelDeleteOrder,
  onConfirmDeleteOrder,
}) => {
  return (
    <>
      {/* MODAL 1: SINGLE SPARE PART DELETE CONFIRMATION */}
      {partToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-[#141822] border-2 border-rose-500/80 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Delete Spare Part (स्पेयर पार्ट हटाएं)
                </h3>
                <p className="text-xs text-rose-300">
                  Permanently deletes from both Admin UI &amp; Firestore database (स्थायी रूप से हटेगा)
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-800 flex items-center gap-3">
              <img
                src={normalizeImageUrl(partToDelete.imageUrl)}
                alt={partToDelete.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={handleImageErrorFallback}
                className="w-14 h-14 object-contain rounded-lg bg-black/50 p-1 border border-slate-800 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white text-xs truncate">{partToDelete.name}</p>
                <p className="text-[11px] font-mono text-amber-400">OEM: {partToDelete.partNumber}</p>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                  <span>Price: ₹{partToDelete.price.toLocaleString('en-IN')}</span>
                  <span>·</span>
                  <span>Stock: {partToDelete.stock} pcs</span>
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              क्या आप वाकई <strong className="text-white">"{partToDelete.name}"</strong> को अपनी इन्वेंट्री और स्टोर से हटाना चाहते हैं?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={onCancelDeletePart}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                Cancel (रद्द करें)
              </button>
              <button
                type="button"
                onClick={onConfirmDeletePart}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-lg shadow-rose-600/30 transition-all hover:scale-[1.02]"
              >
                <Trash2 className="w-4 h-4" />
                <span>Yes, Delete Part (हाँ, पार्ट हटाएं)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: BULK DELETE CONFIRMATION (ACTIVE DELETE BAR) */}
      {showBulkDeleteConfirm && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-lg bg-[#141822] border-2 border-rose-500/80 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30 font-bold text-sm">
                {selectedProductIds.length}
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Bulk Delete {selectedProductIds.length} Spare Parts (एक साथ कई पार्ट्स हटाएं)
                </h3>
                <p className="text-xs text-rose-300">
                  एक्टिव डिलीट बार: चुने हुए सभी {selectedProductIds.length} पार्ट्स हटाए जाएंगे
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-800 max-h-48 overflow-y-auto space-y-1.5 text-xs">
              {products
                .filter((p) => selectedProductIds.includes(p.id))
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between text-slate-300 py-1 border-b border-slate-800/50 last:border-b-0"
                  >
                    <span className="truncate pr-2">• {p.name}</span>
                    <span className="font-mono text-amber-400 shrink-0">
                      ₹{p.price.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
            </div>

            <div className="p-3 bg-rose-950/40 rounded-xl border border-rose-800/60 text-xs text-rose-200">
              ⚠️ चेतावनी: यह क्रिया चुने हुए सभी{' '}
              <strong>{selectedProductIds.length} स्पेयर पार्ट्स</strong> को कैटलॉग और ब्राउज़र स्टोरेज से हमेशा के लिए हटा देगी।
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={onCancelBulkDelete}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                Cancel (रद्द करें)
              </button>
              <button
                type="button"
                onClick={onConfirmBulkDelete}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-lg shadow-rose-600/30 transition-all hover:scale-[1.02]"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete All {selectedProductIds.length} Parts (हाँ, सभी हटाएं)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: DELETE ORDER / SALE RECORD CONFIRMATION */}
      {orderToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-[#141822] border-2 border-rose-500/80 rounded-2xl shadow-2xl overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Move Order to Recycle Bin (आर्डर रीसायकल बिन में भेजें)
                </h3>
                <p className="text-xs text-rose-300">
                  Hides this order permanently from Active Orders until restored or deleted forever
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono text-amber-400 font-bold">{orderToDelete.id}</span>
                <span className="text-slate-400">
                  {new Date(orderToDelete.date).toLocaleDateString('en-IN')}
                </span>
              </div>
              <p className="text-white font-semibold">
                {orderToDelete.customer.fullName} ({orderToDelete.customer.phone})
              </p>
              <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-slate-800/60">
                <span>Total Amount:</span>
                <span className="text-white font-bold text-sm">
                  ₹{orderToDelete.total.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              क्या आप वाकई आर्डर <strong className="text-white">#{orderToDelete.id}</strong> को <strong className="text-amber-300">Recycle Bin</strong> में भेजना चाहते हैं? आप इसे कभी भी Restore कर सकते हैं या वहां से स्थायी रूप से Delete Forever कर सकते हैं।
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={onCancelDeleteOrder}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                Cancel (रद्द करें)
              </button>
              <button
                type="button"
                onClick={onConfirmDeleteOrder}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-lg shadow-rose-600/30 transition-all hover:scale-[1.02]"
              >
                <Trash2 className="w-4 h-4" />
                <span>Move to Recycle Bin</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
