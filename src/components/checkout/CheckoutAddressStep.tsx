import React from 'react';
import { CartItem, CustomerUser, Order, ShippingAddress } from '../../types';
import { DelhiveryServiceabilityResult } from '../../utils/delhiveryApi';
import { estimateDeliveryByPincode } from '../../utils/shippingEstimator';
import { Truck, QrCode, Sparkles, Banknote, ArrowRight } from 'lucide-react';

interface CheckoutAddressStepProps {
  currentUser: CustomerUser | null;
  cart: CartItem[];
  customer: ShippingAddress;
  setCustomer: React.Dispatch<React.SetStateAction<ShippingAddress>>;
  formErrors: Record<string, string>;
  pincodeEstimate: ReturnType<typeof estimateDeliveryByPincode>;
  pincodeCheckLoading: boolean;
  pincodeResult: DelhiveryServiceabilityResult | null;
  setPincodeResult: React.Dispatch<React.SetStateAction<DelhiveryServiceabilityResult | null>>;
  setDeliveryPincode: (pin: string) => void;
  onCheckPincode: (pinToCheck?: string) => void;
  paymentMethod: Order['paymentMethod'];
  setPaymentMethod: (method: Order['paymentMethod']) => void;
  setPreferredPaymentType: (type: 'prepaid' | 'cod') => void;
  enableCod: boolean;
  enableUpiQr: boolean;
  enableRazorpay: boolean;
  isPrepaidSelected: boolean;
  prepaidDiscountActive: boolean;
  prepaidPercent: number;
  potentialPrepaidSavings: number;
  activePrepaidDiscount: number;
  subtotal: number;
  shippingFee: number;
  prepaidTotalPreview: number;
  codTotalPreview: number;
  grandTotal: number;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const CheckoutAddressStep: React.FC<CheckoutAddressStepProps> = ({
  currentUser,
  cart,
  customer,
  setCustomer,
  formErrors,
  pincodeEstimate,
  pincodeCheckLoading,
  pincodeResult,
  setPincodeResult,
  setDeliveryPincode,
  onCheckPincode,
  paymentMethod,
  setPaymentMethod,
  setPreferredPaymentType,
  enableCod,
  enableUpiQr,
  enableRazorpay,
  isPrepaidSelected,
  prepaidDiscountActive,
  prepaidPercent,
  potentialPrepaidSavings,
  activePrepaidDiscount,
  subtotal,
  shippingFee,
  prepaidTotalPreview,
  codTotalPreview,
  grandTotal,
  onSubmit,
  onClose,
}) => {
  const hasAnyPrepaidEnabled = enableUpiQr || enableRazorpay;
  const effectiveCod = enableCod || !hasAnyPrepaidEnabled;
  const firstPrepaidMethod: Order['paymentMethod'] = enableRazorpay ? 'razorpay' : 'upi';
  const prepaidSubtitle = [enableRazorpay ? 'Online Payment (Razorpay)' : null, enableUpiQr ? 'Google Pay / UPI QR' : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <form onSubmit={onSubmit} className="p-6 space-y-4">
      {currentUser && (
        <div className="p-2.5 bg-red-50/70 border border-red-200 rounded-lg flex items-center justify-between text-xs text-red-900">
          <span>
            Logged in as: <strong>{currentUser.name}</strong> ({currentUser.phone})
          </span>
          <span className="text-emerald-700 font-bold">✓ Verified Customer</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Full Name (पूरा नाम) *
          </label>
          <input
            type="text"
            value={customer.fullName}
            onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
            placeholder="Enter your full name"
            className={`w-full bg-white border ${formErrors.fullName ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600`}
          />
          {formErrors.fullName && <p className="text-[11px] text-rose-600 mt-1">{formErrors.fullName}</p>}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Mobile Number with +91 (फ़ोन नंबर) *
          </label>
          <input
            type="tel"
            value={customer.phone}
            onChange={(e) => {
              const sanitized = e.target.value.replace(/[^\d+\s-]/g, '');
              setCustomer({ ...customer, phone: sanitized });
            }}
            placeholder="+91 10-digit mobile number"
            maxLength={16}
            className={`w-full bg-white border ${formErrors.phone ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-mono`}
          />
          <p className="text-[10px] text-slate-500 mt-0.5">
            Country code +91 ke saath 10-digit mobile number dalein
          </p>
          {formErrors.phone && <p className="text-[11px] text-rose-600 mt-1">{formErrors.phone}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Email Address (ईमेल)
          </label>
          <input
            type="email"
            value={customer.email}
            onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
            placeholder="Enter your email address"
            className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Your Bike Model (बाइक का मॉडल)
          </label>
          <input
            type="text"
            value={customer.bikeModel}
            onChange={(e) => setCustomer({ ...customer, bikeModel: e.target.value })}
            placeholder="Enter your motorcycle brand & model"
            className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          House / Street Address (मकान नंबर / पता) *
        </label>
        <textarea
          rows={2}
          value={customer.street}
          onChange={(e) => setCustomer({ ...customer, street: e.target.value })}
          placeholder="House / Flat No., Landmark, Colony or Street name"
          className={`w-full bg-white border ${formErrors.street ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600`}
        />
        {formErrors.street && <p className="text-[11px] text-rose-600 mt-1">{formErrors.street}</p>}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">City (शहर) *</label>
          <input
            type="text"
            value={customer.city}
            onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
            placeholder="Enter your city"
            className={`w-full bg-white border ${formErrors.city ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600`}
          />
          {formErrors.city && <p className="text-[11px] text-rose-600 mt-1">{formErrors.city}</p>}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">State (राज्य)</label>
          <input
            type="text"
            value={customer.state}
            onChange={(e) => setCustomer({ ...customer, state: e.target.value })}
            placeholder="Enter your state"
            className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Pincode (पिनकोड) *</label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={customer.pincode}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                const est = estimateDeliveryByPincode(val, cart);
                setCustomer((prev) => ({
                  ...prev,
                  pincode: val,
                  state: est.valid && est.state ? est.state : prev.state,
                }));
                setDeliveryPincode(val);
                setPincodeResult(null);
              }}
              placeholder="6-digit PIN"
              maxLength={6}
              className={`w-full bg-white border ${formErrors.pincode ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-2.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-mono`}
            />
            <button
              type="button"
              disabled={pincodeCheckLoading || customer.pincode.trim().length !== 6}
              onClick={() => onCheckPincode()}
              className="px-2.5 py-2 bg-slate-900 hover:bg-red-600 disabled:opacity-40 text-white text-[11px] font-bold rounded-lg whitespace-nowrap transition-colors"
              title="Check live courier availability"
            >
              {pincodeCheckLoading ? '...' : 'Check'}
            </button>
          </div>
          {formErrors.pincode && <p className="text-[11px] text-rose-600 mt-1">{formErrors.pincode}</p>}
        </div>
      </div>

      {/* Instant Pincode Maximum & Approx Delivery Charge Card + Prepaid vs COD Mode Choice */}
      {pincodeEstimate.valid && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  Delivery to {pincodeEstimate.state} ({pincodeEstimate.pincode}) ·{' '}
                  {pincodeEstimate.estimatedDays}
                </span>
              </p>
              <p className="text-[11px] text-slate-600">
                {pincodeEstimate.zoneLabel} · Est. Weight ~{pincodeEstimate.estimatedWeightKg} kg
              </p>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <span className="block text-[10px] font-bold uppercase text-red-700">
                Max Delivery Charge
              </span>
              <span className="text-sm font-black text-red-600 tabular-nums">
                ₹{pincodeEstimate.maxDeliveryCharge}
              </span>
              <span className="block text-[10px] text-slate-500">
                Approx ₹{pincodeEstimate.approxMinCharge}–₹{pincodeEstimate.maxDeliveryCharge}
              </span>
            </div>
          </div>

          {/* Dual Option after Pincode: Prepaid (Instant 10% OFF) vs COD (No Discount) */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900">
                आप कैसे ऑर्डर बुक करना चाहते हैं? (Choose Payment Mode)
              </span>
              {prepaidDiscountActive && prepaidPercent > 0 && (
                <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                  Prepaid = Instant {prepaidPercent}% OFF
                </span>
              )}
            </div>
            <div
              className={`grid grid-cols-1 ${hasAnyPrepaidEnabled && effectiveCod ? 'sm:grid-cols-2' : ''} gap-2.5`}
            >
              {hasAnyPrepaidEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    if (paymentMethod === 'cod') setPaymentMethod(firstPrepaidMethod);
                    setPreferredPaymentType('prepaid');
                  }}
                  className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                    isPrepaidSelected
                      ? 'bg-emerald-50 border-emerald-600 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-emerald-600" />
                      Prepaid Order (Online)
                    </span>
                    {prepaidDiscountActive && prepaidPercent > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                        {prepaidPercent}% OFF
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">{prepaidSubtitle}</p>
                  <div className="mt-2 pt-1.5 border-t border-emerald-200/70 flex items-center justify-between">
                    <span className="text-sm font-black text-emerald-700 tabular-nums">
                      ₹{prepaidTotalPreview.toLocaleString('en-IN')}
                    </span>
                    {potentialPrepaidSavings > 0 && (
                      <span className="text-[10px] font-extrabold text-emerald-700 flex items-center gap-0.5">
                        <Sparkles className="w-3 h-3" />
                        Save ₹{potentialPrepaidSavings.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </button>
              )}

              {effectiveCod && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('cod');
                    setPreferredPaymentType('cod');
                  }}
                  className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                    !isPrepaidSelected
                      ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                      : 'bg-white border-slate-200 hover:border-slate-400 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black flex items-center gap-1.5">
                      <Banknote
                        className={`w-4 h-4 ${!isPrepaidSelected ? 'text-amber-400' : 'text-slate-600'}`}
                      />
                      Cash on Delivery (COD)
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        !isPrepaidSelected ? 'bg-white/15 text-slate-200' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      No Discount
                    </span>
                  </div>
                  <p
                    className={`text-[11px] mt-1 ${!isPrepaidSelected ? 'text-slate-300' : 'text-slate-500'}`}
                  >
                    डिलीवरी के समय नकद / QR भुगतान
                  </p>
                  <div
                    className={`mt-2 pt-1.5 border-t flex items-center justify-between ${
                      !isPrepaidSelected ? 'border-white/15' : 'border-slate-100'
                    }`}
                  >
                    <span className="text-sm font-black tabular-nums">
                      ₹{codTotalPreview.toLocaleString('en-IN')}
                    </span>
                    <span
                      className={`text-[10px] font-semibold ${!isPrepaidSelected ? 'text-amber-300' : 'text-slate-400'}`}
                    >
                      Full Price (0% Off)
                    </span>
                  </div>
                </button>
              )}
            </div>

            {!isPrepaidSelected && subtotal < 300 && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-950">
                Note: For COD orders below ₹300, our team confirms the order via Call/WhatsApp before dispatch.
                {hasAnyPrepaidEnabled ? ' Choose Prepaid for instant dispatch.' : ''}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Delhivery Pincode Serviceability Banner */}
      {pincodeResult && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
            pincodeResult.serviceable
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="space-y-0.5">
            {pincodeResult.serviceable ? (
              <>
                <p className="font-bold flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Courier Delivery Verified — {pincodeResult.city}
                    {pincodeResult.stateCode ? `, ${pincodeResult.stateCode}` : ''} ({pincodeResult.pincode})
                  </span>
                </p>
                <p className="text-[11px] text-emerald-700">
                  {pincodeResult.prepaid ? '✓ Prepaid Supported' : ''}
                  {pincodeResult.prepaid && pincodeResult.cod ? ' · ' : ''}
                  {pincodeResult.cod ? '✓ Cash on Delivery (COD) Available' : 'Prepaid Only'}
                  {pincodeResult.isOda ? ' · Remote/ODA Area' : ''}
                </p>
              </>
            ) : (
              <p className="font-semibold">
                {pincodeResult.error || pincodeResult.message || 'Pincode not serviceable by courier.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Order Summary strip */}
      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs gap-3">
        <div className="min-w-0">
          <span className="text-slate-500 font-medium">
            {cart.reduce((s, i) => s + i.quantity, 0)} items in booking
          </span>
          <p className="text-slate-900 font-bold truncate max-w-xs">
            {cart.map((i) => i.part.name).join(', ')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Subtotal ₹{subtotal.toLocaleString('en-IN')}
            {activePrepaidDiscount > 0 && (
              <span className="text-emerald-700 font-bold">
                {' '}− Prepaid {prepaidPercent}% Off (₹{activePrepaidDiscount.toLocaleString('en-IN')})
              </span>
            )}
            {' '}+ Delivery ₹{shippingFee}
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-slate-500">
            {isPrepaidSelected ? 'Prepaid Payable:' : 'COD Payable:'}
          </span>
          <p className="text-base font-black text-red-600 tabular-nums">
            ₹{grandTotal.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      <div className="pt-2 flex justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900"
        >
          Cancel
        </button>
        <button
          type="submit"
          className={`px-6 py-2.5 text-white font-extrabold text-sm rounded-xl transition-all flex items-center gap-2 shadow-md active:scale-[0.99] ${
            isPrepaidSelected
              ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
              : 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
          }`}
        >
          <span>
            {isPrepaidSelected
              ? activePrepaidDiscount > 0
                ? `Continue Prepaid (Save ₹${activePrepaidDiscount})`
                : 'Continue to Prepaid Payment'
              : 'Continue with COD'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
};
