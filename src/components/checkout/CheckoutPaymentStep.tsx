import React, { useState, useRef } from 'react';
import { Order, ShippingAddress } from '../../types';
import { GooglePayQrCard } from '../GooglePayQrCard';
import {
  QrCode,
  CreditCard,
  Truck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  PhoneCall,
  Lock,
} from 'lucide-react';

interface CheckoutPaymentStepProps {
  customer: ShippingAddress;
  paymentMethod: Order['paymentMethod'];
  setPaymentMethod: (method: Order['paymentMethod']) => void;
  setPreferredPaymentType: (type: 'prepaid' | 'cod') => void;
  enableCod: boolean;
  enableUpiQr: boolean;
  enableRazorpay: boolean;
  razorpayKeyId: string;
  utrNumber: string;
  setUtrNumber: (val: string) => void;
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
  onBack: () => void;
  onExecutePayment: () => void;
}

export const CheckoutPaymentStep: React.FC<CheckoutPaymentStepProps> = ({
  customer,
  paymentMethod,
  setPaymentMethod,
  setPreferredPaymentType,
  enableCod,
  enableUpiQr,
  enableRazorpay,
  razorpayKeyId,
  utrNumber,
  setUtrNumber,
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
  onBack,
  onExecutePayment,
}) => {
  const [utrError, setUtrError] = useState('');
  const utrInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveCod = enableCod || (!enableUpiQr && !enableRazorpay);
  const firstPrepaidMethod: Order['paymentMethod'] | null = enableUpiQr
    ? 'upi'
    : enableRazorpay
      ? 'razorpay'
      : null;

  const enabledTabs: Array<{
    id: Order['paymentMethod'];
    label: string;
    sublabel: string;
    isPrepaid: boolean;
  }> = [];

  if (enableUpiQr) {
    enabledTabs.push({
      id: 'upi',
      label: 'Google Pay / UPI QR',
      sublabel: prepaidDiscountActive && prepaidPercent > 0 ? `${prepaidPercent}% OFF` : 'Instant UPI',
      isPrepaid: true,
    });
  }
  if (enableRazorpay) {
    enabledTabs.push({
      id: 'razorpay',
      label: 'Razorpay Online',
      sublabel: prepaidDiscountActive && prepaidPercent > 0 ? `${prepaidPercent}% OFF` : 'Cards / UPI / Bank',
      isPrepaid: true,
    });
  }
  if (effectiveCod) {
    enabledTabs.push({
      id: 'cod',
      label: 'Cash on Delivery',
      sublabel: 'No Off',
      isPrepaid: false,
    });
  }

  const cleanUtr = utrNumber.replace(/\D/g, '').slice(0, 12);
  const isUtrValid = /^\d{12}$/.test(cleanUtr);
  const isCodUnder300 = paymentMethod === 'cod' && subtotal < 300;
  const hasRazorpayKey = razorpayKeyId.trim().length > 0;

  const gridColsClass =
    enabledTabs.length === 1
      ? 'grid-cols-1'
      : enabledTabs.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

  const handleConfirmClick = () => {
    if (paymentMethod === 'upi' && !isUtrValid) {
      setUtrError(
        'Please enter the 12-digit UPI UTR / Reference Number from your payment receipt (Google Pay / PhonePe / Paytm) before confirming.'
      );
      utrInputRef.current?.focus();
      utrInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setUtrError('');
    onExecutePayment();
  };

  return (
    <div className="p-6 space-y-5">
      {/* Amount Banner */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
        <div>
          <span className="text-xs text-slate-500 font-medium">
            {isPrepaidSelected ? 'Prepaid Payable Amount' : 'COD Payable Amount'}
          </span>
          <div className="flex items-baseline gap-2">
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

      {/* Dynamic Enabled Payment Method Selector Tabs */}
      <div className={`grid ${gridColsClass} gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs`}>
        {enabledTabs.map((tab) => {
          const isActive = paymentMethod === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setPaymentMethod(tab.id);
                setPreferredPaymentType(tab.isPrepaid ? 'prepaid' : 'cod');
                setUtrError('');
              }}
              className={`py-2.5 px-2 rounded-lg font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
                isActive
                  ? tab.id === 'cod'
                    ? 'bg-red-600 text-white shadow-xs'
                    : tab.id === 'razorpay'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-1.5">
                {tab.id === 'upi' && <QrCode className="w-3.5 h-3.5" />}
                {tab.id === 'razorpay' && <CreditCard className="w-3.5 h-3.5" />}
                {tab.id === 'cod' && <Truck className="w-3.5 h-3.5" />}
                <span>{tab.label}</span>
              </div>
              <span
                className={`text-[9px] font-black ${
                  isActive
                    ? tab.id === 'cod'
                      ? 'text-red-100'
                      : tab.id === 'razorpay'
                        ? 'text-sky-100'
                        : 'text-emerald-100'
                    : tab.isPrepaid
                      ? 'text-emerald-600'
                      : 'text-slate-400'
                }`}
              >
                {tab.sublabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* GOOGLE PAY / UPI QR PANEL */}
      {paymentMethod === 'upi' && enableUpiQr && (
        <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div>
                <h4 className="font-extrabold text-slate-900 text-xs sm:text-sm">
                  Official Google Pay &amp; UPI QR Code
                </h4>
                <p className="text-[11px] text-slate-500">
                  Scan with Google Pay, PhonePe, Paytm, BHIM or any UPI app
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-semibold">
                Payable Amount
              </span>
              <span className="text-sm font-black text-red-600 font-mono">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <div className="flex justify-center py-1">
            <GooglePayQrCard amount={grandTotal} />
          </div>

          <div
            className={`bg-white p-3.5 rounded-xl border space-y-2.5 transition-colors ${
              utrError
                ? 'border-rose-400 ring-2 ring-rose-100'
                : isUtrValid
                  ? 'border-emerald-300'
                  : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="checkout-upi-utr" className="block text-xs text-slate-800 font-bold">
                12-Digit UPI UTR / Reference No. (पेमेंट के बाद अनिवार्य) <span className="text-red-600">*</span>
              </label>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1 shrink-0 ${
                  isUtrValid
                    ? 'text-emerald-700 bg-emerald-50 border border-emerald-200'
                    : 'text-amber-800 bg-amber-50 border border-amber-200'
                }`}
              >
                {isUtrValid ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" /> 12/12 Verified
                  </>
                ) : (
                  <span>{cleanUtr.length}/12 digits · Required</span>
                )}
              </span>
            </div>
            <input
              ref={utrInputRef}
              id="checkout-upi-utr"
              type="text"
              inputMode="numeric"
              pattern="\d{12}"
              maxLength={12}
              required
              value={cleanUtr}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
                setUtrNumber(digits);
                if (digits.length === 12) setUtrError('');
              }}
              placeholder="Enter 12-digit UTR / UPI Ref No. (e.g. 428910284910)"
              className={`w-full bg-slate-50 border rounded-lg px-3 py-2.5 text-sm text-slate-900 focus:outline-none font-mono tracking-wider ${
                utrError
                  ? 'border-rose-500 focus:border-rose-600'
                  : isUtrValid
                    ? 'border-emerald-500 focus:border-emerald-600 bg-emerald-50/30'
                    : 'border-slate-300 focus:border-red-600'
              }`}
            />
            {utrError ? (
              <p className="text-[11px] text-rose-600 font-semibold flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{utrError}</span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-500">
                Find the 12-digit UTR / UPI Transaction ID in Google Pay, PhonePe, or Paytm payment details after paying ₹{grandTotal.toLocaleString('en-IN')}.
              </p>
            )}
            <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-medium pt-0.5">
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>100% सुरक्षित भुगतान · 0% अतिरिक्त शुल्क · UTR वेरिफाई होते ही तुरंत डिस्पैच</span>
            </div>
          </div>
        </div>
      )}

      {/* RAZORPAY ONLINE PAYMENT PANEL (rendered only when enabled in Admin Settings) */}
      {paymentMethod === 'razorpay' && enableRazorpay && (
        <div className="bg-sky-50/70 p-5 rounded-2xl border border-sky-200 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sky-900 font-extrabold text-sm">
              <CreditCard className="w-5 h-5 text-sky-600" />
              <span>Razorpay Secure Online Payment</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold flex items-center gap-1">
              <Lock className="w-3 h-3" />
              256-Bit SSL
            </span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            Pay <strong className="text-slate-900">₹{grandTotal.toLocaleString('en-IN')}</strong> securely using UPI, Debit/Credit Card, NetBanking, or Wallets via Razorpay Checkout.
          </p>
          {!hasRazorpayKey && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-950 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Razorpay Live Key ID is not configured yet in Admin Settings. Please add your Razorpay Key ID or choose another payment method.
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>Instant Order Confirmation · Automatic Payment Receipt</span>
          </div>
        </div>
      )}

      {/* CASH ON DELIVERY PANEL */}
      {paymentMethod === 'cod' && effectiveCod && (
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-red-600 font-extrabold text-sm">
              <Truck className="w-5 h-5" />
              <span>Cash on Delivery (COD) Selected</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
              0% Discount
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            Pay <strong className="text-slate-900">₹{grandTotal.toLocaleString('en-IN')}</strong> with cash
            or UPI QR directly to the courier executive upon arrival. We will confirm on{' '}
            <strong className="text-slate-900">{customer.phone}</strong> before shipping.
          </p>

          {isCodUnder300 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
              <PhoneCall className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold text-amber-950">
                  COD Order Confirmation Required (Orders Below ₹300)
                </p>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  ₹300 से कम के COD ऑर्डर को डिस्पैच करने से पहले हमारी टीम आपके नंबर{' '}
                  <strong>{customer.phone}</strong> पर Call या WhatsApp से कन्फर्म करेगी।
                  {firstPrepaidMethod
                    ? ` बिना इंतज़ार तुरंत डिस्पैच${prepaidDiscountActive && prepaidPercent > 0 ? ` और ${prepaidPercent}% छूट` : ''} के लिए Prepaid चुनें।`
                    : ''}
                </p>
              </div>
            </div>
          )}

          {firstPrepaidMethod && prepaidDiscountActive && potentialPrepaidSavings > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-emerald-900">
                COD par {prepaidPercent}% prepaid discount nahi milta. Prepaid chunein aur turant{' '}
                <span className="text-emerald-700 underline">
                  ₹{potentialPrepaidSavings.toLocaleString('en-IN')} bachayein
                </span>
                !
              </p>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod(firstPrepaidMethod);
                  setPreferredPaymentType('prepaid');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black whitespace-nowrap transition-colors shrink-0"
              >
                Switch to Prepaid ({prepaidPercent}% OFF)
              </button>
            </div>
          )}
        </div>
      )}

      {paymentError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-xs font-semibold text-rose-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{paymentError}</span>
        </div>
      )}

      {/* Navigation and Confirmation Actions */}
      <div className="pt-2 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-bold text-slate-500 hover:text-slate-900"
        >
          ← Back to Address
        </button>

        <button
          type="button"
          disabled={isProcessing || (paymentMethod === 'razorpay' && !hasRazorpayKey)}
          onClick={handleConfirmClick}
          className={`px-6 py-3 text-white font-black text-sm rounded-xl transition-all flex items-center gap-2 shadow-lg active:scale-[0.99] disabled:opacity-50 ${
            paymentMethod === 'razorpay'
              ? 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/20'
              : 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
          }`}
        >
          {isProcessing ? (
            <span>Processing Secure Payment...</span>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              <span>
                {paymentMethod === 'cod'
                  ? `Confirm COD Order ₹${grandTotal.toLocaleString('en-IN')}`
                  : paymentMethod === 'razorpay'
                    ? `Pay ₹${grandTotal.toLocaleString('en-IN')} with Razorpay`
                    : `Confirm & Pay ₹${grandTotal.toLocaleString('en-IN')}`}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
