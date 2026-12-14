import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, Smartphone, X } from 'lucide-react';
import { PendingRazorpayCheckout } from '../utils/pendingRazorpayOrder';
import { BrandLogo } from './BrandLogo';

interface PendingPaymentRecoveryModalProps {
  pending: PendingRazorpayCheckout | null;
  onConfirmPaid: (referenceId: string) => void;
  onRetryCheckout: () => void;
  onDismiss: () => void;
}

export const PendingPaymentRecoveryModal: React.FC<PendingPaymentRecoveryModalProps> = ({
  pending,
  onConfirmPaid,
  onRetryCheckout,
  onDismiss,
}) => {
  const [referenceInput, setReferenceInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!pending) return null;

  const isPartialCod = pending.paymentMethod === 'Partial COD';
  const totalItems = pending.cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const cleanedRef =
      referenceInput.trim().replace(/[^a-zA-Z0-9_\-.]/g, '').slice(0, 64) ||
      `UPI-REC-${Date.now().toString().slice(-8)}`;
    onConfirmPaid(cleanedRef);
    setSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-4 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                Complete Your Payment
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Mobile UPI / Razorpay Session Recovery
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close recovery prompt"
            className="shrink-0 p-1.5 bg-slate-200/80 hover:bg-slate-300 text-slate-700 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          <div className="flex items-start gap-3 p-3.5 bg-amber-50 border border-amber-200 rounded-xl">
            <Smartphone className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 leading-relaxed">
              <p className="font-bold text-sm text-amber-900 mb-0.5">
                Returned from Paytm / UPI App?
              </p>
              <p>
                Your browser reloaded while Razorpay checkout was open. Your order details are safely
                preserved — confirm below if your payment went through, or retry checkout.
              </p>
            </div>
          </div>

          {/* Saved Order Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Customer</span>
              <span className="font-bold text-slate-900 text-right truncate">
                {pending.customer.fullName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Items ({totalItems})</span>
              <span className="font-semibold text-slate-800 text-right truncate max-w-[65%]">
                {pending.cart.map((c) => `${c.part.name} ×${c.quantity}`).join(', ')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Payment Mode</span>
              <span className="font-bold text-slate-900">
                {isPartialCod ? 'Partial COD (₹150 Advance)' : 'Full Prepaid (Razorpay)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <span className="text-slate-700 font-bold">Amount Paid Now</span>
              <span className="text-base font-extrabold text-emerald-700">
                ₹{pending.payableNow.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <form onSubmit={handleConfirm} className="space-y-3">
            <div>
              <label
                htmlFor="recovery-upi-ref"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                UPI UTR / Razorpay Payment ID <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                id="recovery-upi-ref"
                type="text"
                value={referenceInput}
                onChange={(e) => setReferenceInput(e.target.value)}
                placeholder="e.g. pay_xxx or 12-digit Paytm/UPI UTR"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Yes, I Paid — Confirm &amp; Save Order</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onRetryCheckout}
              className="w-full py-2.5 px-3 bg-slate-900 hover:bg-red-600 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Not Paid — Retry</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          </div>

          <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Need help? Call or WhatsApp us at +91 95489 84717</span>
          </p>
        </div>
      </div>
    </div>
  );
};
