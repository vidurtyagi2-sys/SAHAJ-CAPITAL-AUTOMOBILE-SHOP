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
  isProcessing?: boolean;
  isVerifyingPayment?: boolean;
  onBack: () => void;
  onExecutePayment?: () => void;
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
  onBack,
}) => {
  const isPartialCod = paymentMethod === 'Partial COD';
  const hasRazorpayKey = razorpayKeyId.trim().length > 0;
  const codBalanceDue = Math.max(0, grandTotal - PARTIAL_COD_ADVANCE);
  const refundDueIfAny = Math.max(0, PARTIAL_COD_ADVANCE - grandTotal);

  return (
    <div className="p-3 sm:p-4 space-y-2.5 sm:space-y-3">
      {/* Compact Amount & Deliver-To Summary */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-xl font-black text-red-600 tabular-nums leading-none">
              ₹{grandTotal.toLocaleString('en-IN')}
            </span>
            {activePrepaidDiscount > 0 && (
              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                Saved ₹{activePrepaidDiscount.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 mt-1 truncate">
            ₹{subtotal.toLocaleString('en-IN')}
            {activePrepaidDiscount > 0 ? ` − ₹${activePrepaidDiscount}` : ''} + Delivery{' '}
            {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
          </p>
        </div>
        <div className="text-right text-[11px] text-slate-600 shrink-0 max-w-[46%]">
          <div className="flex items-center justify-end gap-1.5">
            <strong className="text-slate-900 truncate">{customer.fullName}</strong>
            <button
              type="button"
              onClick={onBack}
              className="text-[10px] font-bold text-red-600 hover:underline shrink-0"
            >
              Edit
            </button>
          </div>
          <p className="text-[10px] text-slate-500 truncate">
            {customer.city}{customer.pincode ? ` - ${customer.pincode}` : ''}
          </p>
        </div>
      </div>

      {/* Compact Side-by-Side Payment Mode Cards */}
      <div className={`grid ${enablePartialCod ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
        <button
          type="button"
          onClick={() => {
            setPaymentMethod('razorpay');
            setPreferredPaymentType('prepaid');
          }}
          className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
            isPrepaidSelected
              ? 'bg-emerald-50/90 border-emerald-600'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-black text-slate-900 flex items-center gap-1 min-w-0">
              <CreditCard className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">Full Prepaid</span>
            </span>
            <span className="shrink-0 px-1 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black leading-none">
              {prepaidDiscountActive && prepaidPercent > 0 ? `-${prepaidPercent}%` : 'Best'}
            </span>
          </div>
          <p className="text-[10px] text-slate-600 mt-1 leading-tight">
            UPI, Cards, Netbank &amp; Wallets
          </p>
          {prepaidDiscountActive && prepaidPercent > 0 && (
            <p className="text-[10px] font-extrabold text-emerald-700 mt-1 flex items-center gap-0.5 truncate">
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
              {prepaidPercent}% OFF Applied
            </p>
          )}
        </button>

        {enablePartialCod && (
          <button
            type="button"
            onClick={() => {
              setPaymentMethod('Partial COD');
              setPreferredPaymentType('cod');
            }}
            className={`p-2.5 sm:p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
              isPartialCod
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 hover:border-slate-400 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] sm:text-xs font-black flex items-center gap-1 min-w-0">
                <Banknote
                  className={`w-3.5 h-3.5 shrink-0 ${isPartialCod ? 'text-amber-400' : 'text-red-600'}`}
                />
                <span className="truncate">Partial COD</span>
              </span>
              <span
                className={`shrink-0 px-1 py-0.5 rounded text-[9px] font-black leading-none ${
                  isPartialCod ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                }`}
              >
                ₹150
              </span>
            </div>
            <p className={`text-[10px] mt-1 leading-tight ${isPartialCod ? 'text-slate-300' : 'text-slate-600'}`}>
              ₹150 Token Now, Rest on Delivery
            </p>
            <p className={`text-[10px] font-bold mt-1 truncate ${isPartialCod ? 'text-amber-300' : 'text-slate-500'}`}>
              {refundDueIfAny > 0 ? '₹0 balance due' : `₹${codBalanceDue.toLocaleString('en-IN')} on delivery`}
            </p>
          </button>
        )}
      </div>

      {/* OPTION A DETAILS: FULL PREPAID */}
      {isPrepaidSelected && (
        <div className="bg-sky-50/70 p-3 rounded-xl border border-sky-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sky-900 font-extrabold text-xs">
              <CreditCard className="w-4 h-4 text-sky-600 shrink-0" />
              Razorpay Secure Checkout
            </span>
            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold flex items-center gap-1">
              <Lock className="w-2.5 h-2.5" />
              SSL
            </span>
          </div>
          <p className="text-[11px] text-slate-700 leading-snug">
            Pay <strong className="text-slate-900">₹{grandTotal.toLocaleString('en-IN')}</strong> via GPay, PhonePe, Paytm, BHIM, Cards or Netbanking. Zero cash needed at delivery.
          </p>
          {!hasRazorpayKey && (
            <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-950 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>Payment gateway is temporarily unavailable. Please contact support or try again shortly.</span>
            </div>
          )}
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] text-emerald-700 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            <span>Instant Confirmation · Priority Dispatch · GST Receipt</span>
          </div>
        </div>
      )}

      {/* OPTION B DETAILS: PARTIAL COD */}
      {isPartialCod && enablePartialCod && (
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-300 space-y-2.5">
          <div className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-700">
              <span>Order Total</span>
              <span className="font-bold text-slate-900 tabular-nums">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-emerald-700 font-bold">
              <span>Token Advance Now (Razorpay)</span>
              <span className="tabular-nums">₹{PARTIAL_COD_ADVANCE}</span>
            </div>
            <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2">
              {refundDueIfAny > 0 ? (
                <div className="w-full p-1.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-extrabold text-[11px] text-center">
                  Balance Due: ₹0 · Excess Refundable: ₹{refundDueIfAny.toLocaleString('en-IN')}
                </div>
              ) : (
                <>
                  <span className="font-extrabold text-slate-900">Balance on Delivery</span>
                  <span className="text-sm font-black text-red-600 tabular-nums">
                    ₹{codBalanceDue.toLocaleString('en-IN')}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 flex items-start gap-1.5 text-[10px] sm:text-[11px] text-amber-950">
            <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-snug font-medium">
              Note: ₹150 token advance is required to confirm your COD order. Any remaining/excess amount after order delivery &amp; shipping adjustment will be refunded directly to your UPI ID or Bank Account.
            </p>
          </div>

          {prepaidDiscountActive && potentialPrepaidSavings > 0 && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
              <p className="text-[10px] sm:text-[11px] font-bold text-emerald-900 leading-tight">
                Save ₹{potentialPrepaidSavings.toLocaleString('en-IN')} ({prepaidPercent}% OFF) with Prepaid!
              </p>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('razorpay');
                  setPreferredPaymentType('prepaid');
                }}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black whitespace-nowrap transition-colors"
              >
                Switch
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact WhatsApp Help */}
      <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between gap-2 text-[11px]">
        <a
          href="https://wa.me/919548984717?text=Hi%20Sahaj%20Capital%20Automobile%2C%20I%20need%20help%20with%20COD%20order."
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-bold text-emerald-800 hover:text-emerald-950 hover:underline"
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Need help? WhatsApp 95489 84717</span>
        </a>
        <span className="text-[10px] text-emerald-700 font-semibold hidden sm:inline">Instant Support</span>
      </div>

      {paymentError && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-[11px] font-semibold text-rose-700 flex items-start gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{paymentError}</span>
        </div>
      )}
    </div>
  );
};
