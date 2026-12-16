import React from 'react';
import { Order, ShippingAddress } from '../../types';
import {
  CreditCard,
  Banknote,
  ShieldCheck,
  AlertCircle,
  Lock,
  MessageCircle,
  Sparkles,
  Info,
} from 'lucide-react';

interface CheckoutPaymentStepProps {
  customer: ShippingAddress;
  paymentMethod: Order['paymentMethod'];
  setPaymentMethod: (method: Order['paymentMethod']) => void;
  setPreferredPaymentType: (type: 'prepaid' | 'cod') => void;
  enablePartialCod: boolean;
  razorpayKeyId: string;
  paymentError?: string | null;
  isPrepaidSelected: boolean;
  prepaidDiscountActive: boolean;
  prepaidPercent: number;
  potentialPrepaidSavings: number;
  activePrepaidDiscount: number;
  subtotal: number;
  shippingFee: number;
  grandTotal: number;
  isProcessing: boolean;
  isVerifyingPayment?: boolean;
  onBack: () => void;
  onExecutePayment: () => void;
}

const PARTIAL_COD_ADVANCE = 150;

export const CheckoutPaymentStep: React.FC<CheckoutPaymentStepProps> = ({
  customer,
  paymentMethod,
  setPaymentMethod,
  setPreferredPaymentType,
  enablePartialCod,
  razorpayKeyId,
  paymentError,
  isPrepaidSelected,
  prepaidDiscountActive,
  prepaidPercent,
  potentialPrepaidSavings,
  activePrepaidDiscount,
  subtotal,
  shippingFee,
  grandTotal,
  isProcessing,
  isVerifyingPayment = false,
  onBack,
  onExecutePayment,
}) => {
  const isPartialCod = paymentMethod === 'Partial COD';
  const hasRazorpayKey = razorpayKeyId.trim().length > 0;
  const codBalanceDue = Math.max(0, grandTotal - PARTIAL_COD_ADVANCE);
  const refundDueIfAny = Math.max(0, PARTIAL_COD_ADVANCE - grandTotal);

  return (
    <div className="p-5 sm:p-6 space-y-5">
      {/* Amount Banner */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
        <div>
          <span className="text-xs text-slate-500 font-medium">
            {isPrepaidSelected ? 'Full Prepaid Payable Amount' : 'Order Total (Partial COD)'}
          </span>
          <div className="flex items-baseline gap-2 flex-wrap">
            <p className="text-2xl font-black text-red-600 tabular-nums">
              ₹{grandTotal.toLocaleString('en-IN')}
            </p>
            {activePrepaidDiscount > 0 && (
              <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                Saved ₹{activePrepaidDiscount.toLocaleString('en-IN')} ({prepaidPercent}% OFF)
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Subtotal ₹{subtotal.toLocaleString('en-IN')}
            {activePrepaidDiscount > 0 ? ` − ₹${activePrepaidDiscount} Prepaid Off` : ''} + Delivery ₹
            {shippingFee}
          </p>
        </div>
        <div className="text-right text-xs text-slate-600 shrink-0">
          <span>
            Shipping to: <strong className="text-slate-900">{customer.fullName}</strong>
          </span>
          <p className="text-[11px] text-slate-500">
            {customer.city}, {customer.pincode}
          </p>
        </div>
      </div>

      {/* 2 Production Payment Mode Cards: Option A (Full Prepaid Online) & Option B (Partial COD ₹150 Advance) */}
      <div className={`grid grid-cols-1 ${enablePartialCod ? 'sm:grid-cols-2' : ''} gap-3`}>
        {/* Option A — Full Prepaid Online (Recommended) */}
        <button
          type="button"
          onClick={() => {
            setPaymentMethod('razorpay');
            setPreferredPaymentType('prepaid');
          }}
          className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
            isPrepaidSelected
              ? 'bg-emerald-50/90 border-emerald-600 shadow-xs'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
              Option A: Full Prepaid Online
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
              Recommended
            </span>
          </div>
          <p className="text-[11px] text-slate-600 leading-snug">
            Pay full amount via Razorpay (UPI, Debit/Credit Cards, Netbanking &amp; Wallets).
          </p>
          {prepaidDiscountActive && prepaidPercent > 0 && (
            <p className="text-[11px] font-extrabold text-emerald-700 mt-1.5 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Instant {prepaidPercent}% Prepaid Discount Applied
            </p>
          )}
        </button>

        {/* Option B — Partial COD (₹150 Token Advance Required) */}
        {enablePartialCod && (
          <button
            type="button"
            onClick={() => {
              setPaymentMethod('Partial COD');
              setPreferredPaymentType('cod');
            }}
            className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
              isPartialCod
                ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                : 'bg-white border-slate-200 hover:border-slate-400 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-black flex items-center gap-1.5">
                <Banknote className={`w-4 h-4 shrink-0 ${isPartialCod ? 'text-amber-400' : 'text-red-600'}`} />
                Option B: Partial COD
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-black ${
                  isPartialCod ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                }`}
              >
                ₹150 Token Advance
              </span>
            </div>
            <p className={`text-[11px] leading-snug ${isPartialCod ? 'text-slate-300' : 'text-slate-600'}`}>
              Partial COD (Pay ₹150 Token Advance Now, Balance on Delivery)
            </p>
            <p className={`text-[10px] font-bold mt-1.5 ${isPartialCod ? 'text-amber-300' : 'text-slate-500'}`}>
              Pay ₹150 online now · Remaining cash/UPI on delivery
            </p>
          </button>
        )}
      </div>

      {/* OPTION A DETAILS PANEL: FULL PREPAID ONLINE */}
      {isPrepaidSelected && (
        <div className="bg-sky-50/70 p-4 sm:p-5 rounded-2xl border border-sky-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sky-900 font-extrabold text-sm">
              <CreditCard className="w-5 h-5 text-sky-600" />
              <span>Full Prepaid Online — Razorpay Checkout</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold flex items-center gap-1">
              <Lock className="w-3 h-3" />
              256-Bit SSL
            </span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Pay <strong className="text-slate-900">₹{grandTotal.toLocaleString('en-IN')}</strong> securely via UPI (Google Pay, PhonePe, Paytm, BHIM), Debit/Credit Cards, Netbanking, or Wallets. Zero cash handling required at delivery.
          </p>
          {!hasRazorpayKey && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-950 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Razorpay Key ID is not configured yet in Admin Settings. Please configure it before taking live payments.
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>Instant Order Confirmation · Priority Same-Day Dispatch · Automatic GST Receipt</span>
          </div>
        </div>
      )}

      {/* OPTION B DETAILS PANEL: PARTIAL COD (₹150 TOKEN ADVANCE) */}
      {isPartialCod && enablePartialCod && (
        <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-300 space-y-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-slate-900 font-extrabold text-sm">
              <Banknote className="w-5 h-5 text-red-600" />
              <span>Partial COD (Pay ₹150 Token Advance Now, Balance on Delivery)</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
              ₹150 Token Required
            </span>
          </div>

          {/* Clear Partial COD Payment Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-700">
              <span>Order Total</span>
              <span className="font-bold text-slate-900 tabular-nums">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-emerald-700 font-bold">
              <span>Token Advance Paid Now (via Razorpay)</span>
              <span className="tabular-nums">₹{PARTIAL_COD_ADVANCE}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
              {refundDueIfAny > 0 ? (
                <div className="w-full p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-extrabold text-xs text-center">
                  Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹
                  {refundDueIfAny.toLocaleString('en-IN')}
                </div>
              ) : (
                <>
                  <span className="font-extrabold text-slate-900">Balance Due on Delivery</span>
                  <span className="text-base font-black text-red-600 tabular-nums">
                    ₹{codBalanceDue.toLocaleString('en-IN')}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Exact Customer Assurance Note */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed font-medium">
              Note: ₹150 token advance is required to confirm your COD order. Any remaining/excess amount after order delivery &amp; shipping adjustment will be refunded directly to your UPI ID or Bank Account.
            </p>
          </div>

          {prepaidDiscountActive && potentialPrepaidSavings > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-emerald-900">
                Save <span className="text-emerald-700 underline">₹{potentialPrepaidSavings.toLocaleString('en-IN')}</span> instantly ({prepaidPercent}% OFF) by switching to Full Prepaid Online!
              </p>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('razorpay');
                  setPreferredPaymentType('prepaid');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black whitespace-nowrap transition-colors shrink-0"
              >
                Switch to Full Prepaid ({prepaidPercent}% OFF)
              </button>
            </div>
          )}
        </div>
      )}

      {/* WhatsApp COD Support Note */}
      <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between gap-2 text-xs">
        <a
          href="https://wa.me/919548984717?text=Hi%20Sahaj%20Capital%20Automobile%2C%20I%20need%20help%20with%20COD%20order."
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-bold text-emerald-800 hover:text-emerald-950 hover:underline"
        >
          <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Need help with COD? WhatsApp us at 95489 84717</span>
        </a>
        <span className="text-[10px] text-emerald-700 font-semibold hidden sm:inline">Instant Support</span>
      </div>

      {paymentError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs font-semibold text-rose-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{paymentError}</span>
        </div>
      )}

      {/* Navigation and Confirmation Actions */}
      <div className="pt-2 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-bold text-slate-500 hover:text-slate-900"
        >
          ← Back to Address
        </button>

        <button
          type="button"
          disabled={isProcessing || !hasRazorpayKey}
          onClick={onExecutePayment}
          className="px-6 py-3 bg-red-600 hover:bg-red-700 md:shadow-red-600/20 text-white font-black text-sm rounded-xl transition-colors flex items-center gap-2 md:shadow-lg disabled:opacity-50"
        >
          {isVerifyingPayment ? (
            <span>Verifying Payment &amp; Generating Order ID...</span>
          ) : isProcessing ? (
            <span>Opening Razorpay Checkout...</span>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isPartialCod
                  ? 'Pay ₹150 Advance & Confirm Partial COD'
                  : `Pay Online ₹${grandTotal.toLocaleString('en-IN')}`}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
