import React from 'react';
import { CartItem, CustomerUser, Order, ShippingAddress } from '../../types';
import { estimateDeliveryByPincode } from '../../utils/shippingEstimator';
import { extractIndianMobileDigits } from '../../utils/orderWebhook';
import { Truck, CreditCard, Sparkles, Banknote, ArrowRight, MessageCircle, Info, Loader2 } from 'lucide-react';

export interface LocalPincodeCheckResult {
  serviceable: boolean;
  pincode: string;
  city?: string;
  state?: string;
  areaName?: string;
  zoneLabel?: string;
  estimatedDays?: string;
  prepaid?: boolean;
  partialCod?: boolean;
  error?: string;
}

interface CheckoutAddressStepProps {
  currentUser: CustomerUser | null;
  cart: CartItem[];
  customer: ShippingAddress;
  setCustomer: React.Dispatch<React.SetStateAction<ShippingAddress>>;
  formErrors: Record<string, string>;
  pincodeEstimate: ReturnType<typeof estimateDeliveryByPincode>;
  pincodeCheckLoading: boolean;
  pincodeResult: LocalPincodeCheckResult | null;
  setPincodeResult: React.Dispatch<React.SetStateAction<LocalPincodeCheckResult | null>>;
  setDeliveryPincode: (pin: string) => void;
  onCheckPincode: (pinToCheck?: string) => void;
  paymentMethod: Order['paymentMethod'];
  setPaymentMethod: (method: Order['paymentMethod']) => void;
  setPreferredPaymentType: (type: 'prepaid' | 'cod') => void;
  enablePartialCod: boolean;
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

const PARTIAL_COD_ADVANCE = 150;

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
  setPaymentMethod,
  setPreferredPaymentType,
  enablePartialCod,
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
  const partialCodBalanceDue = Math.max(0, codTotalPreview - PARTIAL_COD_ADVANCE);
  const partialCodRefundDue = Math.max(0, PARTIAL_COD_ADVANCE - codTotalPreview);

  return (
    <form onSubmit={onSubmit} className="p-5 sm:p-6 space-y-4">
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
            Mobile Number (फ़ोन नंबर) *
          </label>
          <div
            className={`flex items-stretch w-full bg-white border ${
              formErrors.phone ? 'border-rose-500' : 'border-slate-300'
            } rounded-lg overflow-hidden focus-within:border-red-600 focus-within:ring-1 focus-within:ring-red-600`}
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center px-3 bg-slate-100 border-r border-slate-300 text-slate-800 font-mono font-bold text-sm select-none shrink-0"
            >
              +91
            </span>
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              value={extractIndianMobileDigits(customer.phone)}
              onChange={(e) => {
                const digits = extractIndianMobileDigits(e.target.value);
                setCustomer({ ...customer, phone: digits ? `+91 ${digits}` : '+91 ' });
              }}
              placeholder="10-digit mobile number"
              maxLength={14}
              className="w-full bg-white text-slate-900 px-3 py-2 text-sm focus:outline-none font-mono"
            />
          </div>
          <p className="text-[10px] text-slate-500 mt-0.5">
            +91 fixed hai — sirf apna 10-digit mobile number dalein (SMS update ke liye)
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Pincode (पिनकोड) *</label>
          <div className="flex gap-1.5">
            <input
              type="text"
              inputMode="numeric"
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
                if (val.length < 6) {
                  setPincodeResult(null);
                }
              }}
              placeholder="6-digit PIN"
              maxLength={6}
              className={`w-full bg-white border ${formErrors.pincode ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-2.5 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-mono`}
            />
            <button
              type="button"
              disabled={pincodeCheckLoading || customer.pincode.trim().length !== 6}
              onClick={() => onCheckPincode()}
              className="px-2.5 py-2 bg-slate-900 hover:bg-red-600 disabled:opacity-40 text-white text-[11px] font-bold rounded-lg whitespace-nowrap transition-colors flex items-center gap-1"
              title="Fetch city, state & delivery zone from PIN code"
            >
              {pincodeCheckLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Check'}
            </button>
          </div>
          {pincodeCheckLoading ? (
            <p className="text-[10px] text-red-600 font-semibold mt-0.5 flex items-center gap-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Fetching city &amp; state...</span>
            </p>
          ) : pincodeResult?.serviceable && pincodeResult.city ? (
            <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
              ✓ Auto-filled: {pincodeResult.city}
              {pincodeResult.state ? `, ${pincodeResult.state}` : ''}
            </p>
          ) : (
            <p className="text-[10px] text-slate-500 mt-0.5">
              6-digit PIN dalte hi City &amp; State auto-fill hoga
            </p>
          )}
          {formErrors.pincode && <p className="text-[11px] text-rose-600 mt-1">{formErrors.pincode}</p>}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">City (शहर) *</label>
          <input
            type="text"
            value={customer.city}
            onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
            placeholder={pincodeCheckLoading ? 'Fetching city...' : 'Auto-fills from Pincode'}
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
            placeholder={pincodeCheckLoading ? 'Fetching state...' : 'Auto-fills from Pincode'}
            className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
          />
        </div>
      </div>

      {/* Instant Pincode Delivery Charge Card + Full Prepaid vs Partial COD Mode Choice */}
      {pincodeEstimate.valid && (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  Delivery to{' '}
                  {customer.city.trim()
                    ? `${customer.city.trim()}, ${customer.state.trim() || pincodeEstimate.state}`
                    : pincodeEstimate.state}{' '}
                  ({pincodeEstimate.pincode}) · {pincodeEstimate.estimatedDays}
                </span>
              </p>
              <p className="text-[11px] text-slate-600">
                Dispatched from Ghaziabad (PIN 201016) · {pincodeEstimate.zoneLabel} · Est. ~
                {pincodeEstimate.estimatedWeightKg} kg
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

          {/* Dual Option: Option A (Full Prepaid Online) vs Option B (Partial COD ₹150 Token Advance) */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-extrabold text-slate-900">
                Choose Payment Mode (भुगतान का तरीका चुनें)
              </span>
              {prepaidDiscountActive && prepaidPercent > 0 && (
                <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                  Full Prepaid = Instant {prepaidPercent}% OFF
                </span>
              )}
            </div>

            <div className={`grid grid-cols-1 ${enablePartialCod ? 'sm:grid-cols-2' : ''} gap-2.5`}>
              {/* Option A — Full Prepaid Online (Recommended) */}
              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('razorpay');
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
                    <CreditCard className="w-4 h-4 text-emerald-600 shrink-0" />
                    Full Prepaid Online
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">
                    {prepaidDiscountActive && prepaidPercent > 0 ? `${prepaidPercent}% OFF` : 'Recommended'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  Recommended · UPI, Cards, Netbanking &amp; Wallets
                </p>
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

              {/* Option B — Partial COD (₹150 Token Advance Required) */}
              {enablePartialCod && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('Partial COD');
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
                        className={`w-4 h-4 shrink-0 ${!isPrepaidSelected ? 'text-amber-400' : 'text-slate-600'}`}
                      />
                      Partial COD (₹150 Advance)
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        !isPrepaidSelected ? 'bg-amber-400/20 text-amber-300' : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      ₹150 Now
                    </span>
                  </div>
                  <p
                    className={`text-[11px] mt-1 ${!isPrepaidSelected ? 'text-slate-300' : 'text-slate-500'}`}
                  >
                    Pay ₹150 Token Advance Now, Balance on Delivery
                  </p>
                  <div
                    className={`mt-2 pt-1.5 border-t flex items-center justify-between gap-2 ${
                      !isPrepaidSelected ? 'border-white/15' : 'border-slate-100'
                    }`}
                  >
                    <span className="text-sm font-black tabular-nums">
                      ₹{codTotalPreview.toLocaleString('en-IN')}
                    </span>
                    <span
                      className={`text-[10px] font-semibold text-right ${!isPrepaidSelected ? 'text-amber-300' : 'text-slate-500'}`}
                    >
                      {partialCodRefundDue > 0
                        ? `₹0 Due | ₹${partialCodRefundDue} Refundable`
                        : `₹${partialCodBalanceDue.toLocaleString('en-IN')} on Delivery`}
                    </span>
                  </div>
                </button>
              )}
            </div>

            {/* Customer Assurance Note right below Partial COD option */}
            {!isPrepaidSelected && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] text-amber-950 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed font-medium">
                  Note: ₹150 token advance is required to confirm your COD order. Any remaining/excess amount after order delivery &amp; shipping adjustment will be refunded directly to your UPI ID or Bank Account.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Local Pincode Verification Banner (Zero external API calls) */}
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
                    Pan-India Courier Delivery Available —{' '}
                    {pincodeResult.city
                      ? `${pincodeResult.city}${pincodeResult.state ? `, ${pincodeResult.state}` : ''}`
                      : pincodeResult.state}{' '}
                    ({pincodeResult.pincode})
                  </span>
                </p>
                <p className="text-[11px] text-emerald-700">
                  ✓ Full Prepaid Online Supported
                  {pincodeResult.partialCod ? ' · ✓ Partial COD (₹150 Token Advance) Available' : ''}
                  {pincodeResult.estimatedDays ? ` · Est. ${pincodeResult.estimatedDays}` : ''}
                </p>
              </>
            ) : (
              <p className="font-semibold">
                {pincodeResult.error || 'Enter a valid 6-digit Indian pincode.'}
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
          {!isPrepaidSelected && (
            <p className="text-[11px] font-bold text-amber-800 mt-1">
              Token Advance Now: ₹150 ·{' '}
              {partialCodRefundDue > 0
                ? `Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹${partialCodRefundDue.toLocaleString('en-IN')}`
                : `Balance Due on Delivery: ₹${partialCodBalanceDue.toLocaleString('en-IN')}`}
            </p>
          )}
        </div>
        <div className="text-right shrink-0">
          <span className="text-slate-500">
            {isPrepaidSelected ? 'Prepaid Payable:' : 'Order Total:'}
          </span>
          <p className="text-base font-black text-red-600 tabular-nums">
            ₹{grandTotal.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* WhatsApp COD Support Note */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-600 px-1">
        <a
          href="https://wa.me/919548984717?text=Hi%20Sahaj%20Capital%20Automobile%2C%20I%20need%20help%20with%20COD%20order."
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Need help with COD? WhatsApp us at 95489 84717</span>
        </a>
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
                ? `Continue Full Prepaid (Save ₹${activePrepaidDiscount})`
                : 'Continue to Prepaid Payment'
              : 'Continue Partial COD (Pay ₹150 Advance)'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </form>
  );
};
