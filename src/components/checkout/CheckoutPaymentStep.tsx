import React, { useState, useRef } from 'react';
import { ShippingAddress } from '../../types';
import { GooglePayQrCard } from '../GooglePayQrCard';
import { QrCode, CreditCard, Building2, Truck, ShieldCheck, AlertCircle, CheckCircle2, PhoneCall } from 'lucide-react';

interface CheckoutPaymentStepProps {
  customer: ShippingAddress;
  paymentMethod: 'upi' | 'card' | 'netbanking' | 'cod';
  setPaymentMethod: (method: 'upi' | 'card' | 'netbanking' | 'cod') => void;
  setPreferredPaymentType: (type: 'prepaid' | 'cod') => void;
  utrNumber: string;
  setUtrNumber: (val: string) => void;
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
  utrNumber,
  setUtrNumber,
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
  const [selectedBank, setSelectedBank] = useState('SBI');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [utrError, setUtrError] = useState('');
  const utrInputRef = useRef<HTMLInputElement | null>(null);

  const cleanUtr = utrNumber.replace(/\D/g, '').slice(0, 12);
  const isUtrValid = /^\d{12}$/.test(cleanUtr);
  const isCodUnder300 = paymentMethod === 'cod' && subtotal < 300;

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

      {/* Payment Method Selector Tabs */}
      <div className="grid grid-cols-4 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
        <button
          type="button"
          onClick={() => {
            setPaymentMethod('upi');
            setPreferredPaymentType('prepaid');
            setUtrError('');
          }}
          className={`py-2 px-1.5 rounded-lg font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
            paymentMethod === 'upi'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <div className="flex items-center gap-1">
            <QrCode className="w-3.5 h-3.5" />
            <span>UPI</span>
          </div>
          {prepaidDiscountActive && prepaidPercent > 0 && (
            <span
              className={`text-[9px] font-black ${paymentMethod === 'upi' ? 'text-emerald-100' : 'text-emerald-600'}`}
            >
              {prepaidPercent}% OFF
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setPaymentMethod('card');
            setPreferredPaymentType('prepaid');
            setUtrError('');
          }}
          className={`py-2 px-1.5 rounded-lg font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
            paymentMethod === 'card'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <div className="flex items-center gap-1">
            <CreditCard className="w-3.5 h-3.5" />
            <span>Cards</span>
          </div>
          {prepaidDiscountActive && prepaidPercent > 0 && (
            <span
              className={`text-[9px] font-black ${paymentMethod === 'card' ? 'text-emerald-100' : 'text-emerald-600'}`}
            >
              {prepaidPercent}% OFF
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setPaymentMethod('netbanking');
            setPreferredPaymentType('prepaid');
            setUtrError('');
          }}
          className={`py-2 px-1.5 rounded-lg font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
            paymentMethod === 'netbanking'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <div className="flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" />
            <span>Bank</span>
          </div>
          {prepaidDiscountActive && prepaidPercent > 0 && (
            <span
              className={`text-[9px] font-black ${paymentMethod === 'netbanking' ? 'text-emerald-100' : 'text-emerald-600'}`}
            >
              {prepaidPercent}% OFF
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setPaymentMethod('cod');
            setPreferredPaymentType('cod');
            setUtrError('');
          }}
          className={`py-2 px-1.5 rounded-lg font-bold transition-all flex flex-col items-center justify-center gap-0.5 ${
            paymentMethod === 'cod'
              ? 'bg-red-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <div className="flex items-center gap-1">
            <Truck className="w-3.5 h-3.5" />
            <span>COD</span>
          </div>
          <span
            className={`text-[9px] font-semibold ${paymentMethod === 'cod' ? 'text-red-100' : 'text-slate-400'}`}
          >
            No Off
          </span>
        </button>
      </div>

      {paymentMethod === 'upi' && (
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

          {/* The Exact Google Pay Standee Card */}
          <div className="flex justify-center py-1">
            <GooglePayQrCard amount={grandTotal} />
          </div>

          {/* Required 12-Digit UTR Reference & Transaction details */}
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

      {paymentMethod === 'card' && (
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-4">
          <div>
            <label className="block text-xs text-slate-700 font-bold mb-1">
              Card Number (कार्ड नंबर)
            </label>
            <input
              type="text"
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              placeholder="4532 ···· ···· 8921"
              maxLength={19}
              className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-red-600 font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-700 font-bold mb-1">
                Valid Thru (MM/YY)
              </label>
              <input
                type="text"
                value={cardExpiry}
                onChange={(e) => setCardExpiry(e.target.value)}
                placeholder="12/28"
                maxLength={5}
                className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-red-600 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-700 font-bold mb-1">CVV (3 Digits)</label>
              <input
                type="password"
                value={cardCvv}
                onChange={(e) => setCardCvv(e.target.value)}
                placeholder="•••"
                maxLength={3}
                className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-red-600 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-700 font-bold mb-1">
              Cardholder Name (कार्ड पर नाम)
            </label>
            <input
              type="text"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              placeholder="Name as printed on card"
              className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-red-600"
            />
          </div>
        </div>
      )}

      {paymentMethod === 'netbanking' && (
        <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 space-y-3">
          <span className="text-xs text-slate-600 font-medium">Choose your banking partner:</span>
          <div className="grid grid-cols-3 gap-2">
            {['SBI', 'HDFC', 'ICICI', 'Axis', 'PNB', 'Kotak'].map((bank) => (
              <button
                key={bank}
                type="button"
                onClick={() => setSelectedBank(bank)}
                className={`p-3 rounded-lg border text-xs font-bold text-center transition-all ${
                  selectedBank === bank
                    ? 'border-red-600 bg-red-50 text-red-700 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                {bank} Bank
              </button>
            ))}
          </div>
        </div>
      )}

      {paymentMethod === 'cod' && (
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

          {/* COD Confirmation Note for Orders Below ₹300 */}
          {isCodUnder300 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
              <PhoneCall className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold text-amber-950">
                  COD Order Confirmation Required (Orders Below ₹300)
                </p>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  ₹300 से कम के COD ऑर्डर को डिस्पैच करने से पहले हमारी टीम आपके नंबर{' '}
                  <strong>{customer.phone}</strong> पर Call या WhatsApp से कन्फर्म करेगी। बिना इंतज़ार तुरंत डिस्पैच
                  {prepaidDiscountActive && prepaidPercent > 0 ? ` और ${prepaidPercent}% छूट` : ''} के लिए UPI चुनें।
                </p>
              </div>
            </div>
          )}

          {prepaidDiscountActive && potentialPrepaidSavings > 0 && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-emerald-900">
                COD par {prepaidPercent}% prepaid discount nahi milta. Prepaid (UPI/Card) chunein aur
                turant{' '}
                <span className="text-emerald-700 underline">
                  ₹{potentialPrepaidSavings.toLocaleString('en-IN')} bachayein
                </span>
                !
              </p>
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('upi');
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
          disabled={isProcessing}
          onClick={handleConfirmClick}
          className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-black text-sm rounded-xl transition-all flex items-center gap-2 shadow-lg shadow-red-600/20 active:scale-[0.99] disabled:opacity-50"
        >
          {isProcessing ? (
            <span>Processing Secure Payment...</span>
          ) : (
            <>
              <ShieldCheck className="w-4 h-4" />
              <span>
                {paymentMethod === 'cod'
                  ? `Confirm COD Order ₹${grandTotal.toLocaleString('en-IN')}`
                  : `Confirm & Pay ₹${grandTotal.toLocaleString('en-IN')}`}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
