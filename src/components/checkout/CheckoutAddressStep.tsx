import React from 'react';
import { CartItem, CustomerUser, Order, ShippingAddress } from '../../types';
import { estimateDeliveryByPincode } from '../../utils/shippingEstimator';
import { extractIndianMobileDigits } from '../../utils/orderWebhook';
import { Truck, CreditCard, Sparkles, Banknote, MessageCircle, Info, Loader2 } from 'lucide-react';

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
  onClose?: () => void;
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
}) => {
  const partialCodBalanceDue = Math.max(0, codTotalPreview - PARTIAL_COD_ADVANCE);
  const partialCodRefundDue = Math.max(0, PARTIAL_COD_ADVANCE - codTotalPreview);
  const itemCount = cart.reduce((s, i) => s + i.quantity, 0);

  return (
    <form
      id="checkout-address-form"
      onSubmit={onSubmit}
      className="p-3 sm:p-4 space-y-2.5 sm:space-y-3"
    >
      {currentUser && (
        <div className="px-2.5 py-1.5 bg-red-50/70 border border-red-200 rounded-lg flex items-center justify-between gap-2 text-[11px] text-red-900">
          <span className="truncate">
            <strong>{currentUser.name}</strong> ({currentUser.phone})
          </span>
          <span className="text-emerald-700 font-bold shrink-0">✓ Verified</span>
        </div>
      )}

      {/* Name & Mobile */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
            Full Name *
          </label>
          <input
            type="text"
            data-field="fullName"
            enterKeyHint="next"
            autoComplete="name"
            value={customer.fullName}
            onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
            placeholder="Full Name"
            className={`w-full bg-white border ${formErrors.fullName ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-3 py-1.5 sm:py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600`}
          />
          {formErrors.fullName && (
            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{formErrors.fullName}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
            Mobile Number *
          </label>
          <div
            className={`flex items-stretch w-full bg-white border ${
              formErrors.phone ? 'border-rose-500' : 'border-slate-300'
            } rounded-lg overflow-hidden focus-within:border-red-600 focus-within:ring-1 focus-within:ring-red-600`}
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center px-2.5 bg-slate-100 border-r border-slate-300 text-slate-800 font-mono font-bold text-xs sm:text-sm select-none shrink-0"
            >
              +91
            </span>
            <input
              type="tel"
              data-field="phone"
              inputMode="numeric"
              enterKeyHint="next"
              autoComplete="tel-national"
              value={extractIndianMobileDigits(customer.phone)}
              onChange={(e) => {
                const digits = extractIndianMobileDigits(e.target.value);
                setCustomer({ ...customer, phone: digits ? `+91 ${digits}` : '+91 ' });
              }}
              placeholder="10-digit mobile"
              maxLength={14}
              className="w-full bg-white text-slate-900 px-2.5 py-1.5 sm:py-2 text-sm focus:outline-none font-mono"
            />
          </div>
          {formErrors.phone && (
            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{formErrors.phone}</p>
          )}
        </div>
      </div>

      {/* Delivery Address */}
      <div>
        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
          Delivery Address *
        </label>
        <textarea
          rows={2}
          data-field="street"
          enterKeyHint="next"
          autoComplete="street-address"
          value={customer.street}
          onChange={(e) => setCustomer({ ...customer, street: e.target.value })}
          placeholder="House/Flat No., Street, Landmark"
          className={`w-full bg-white border ${formErrors.street ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-3 py-1.5 text-sm leading-snug focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600`}
        />
        {formErrors.street && (
          <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{formErrors.street}</p>
        )}
      </div>

      {/* PIN Code + City (side-by-side even on mobile) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
            PIN Code *
          </label>
          <div className="flex gap-1">
            <input
              type="text"
              data-field="pincode"
              inputMode="numeric"
              enterKeyHint="next"
              autoComplete="postal-code"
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
              className={`w-full min-w-0 bg-white border ${formErrors.pincode ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-2.5 py-1.5 sm:py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-mono`}
            />
            <button
              type="button"
              disabled={pincodeCheckLoading || customer.pincode.trim().length !== 6}
              onClick={() => onCheckPincode()}
              className="shrink-0 px-2 py-1.5 bg-slate-900 hover:bg-red-600 disabled:opacity-40 text-white text-[10px] font-bold rounded-lg whitespace-nowrap transition-colors flex items-center"
            >
              {pincodeCheckLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Check'}
            </button>
          </div>
          {formErrors.pincode && (
            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{formErrors.pincode}</p>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
            City *
          </label>
          <input
            type="text"
            data-field="city"
            enterKeyHint="next"
            autoComplete="address-level2"
            value={customer.city}
            onChange={(e) => setCustomer({ ...customer, city: e.target.value })}
            placeholder="City"
            className={`w-full bg-white border ${formErrors.city ? 'border-rose-500' : 'border-slate-300'} text-slate-900 rounded-lg px-2.5 py-1.5 sm:py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600`}
          />
          {formErrors.city && (
            <p className="text-[10px] text-rose-600 mt-0.5 font-medium">{formErrors.city}</p>
          )}
        </div>
      </div>

      {/* State + Bike Model (side-by-side even on mobile) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
            State
          </label>
          <input
            type="text"
            enterKeyHint="next"
            autoComplete="address-level1"
            value={customer.state}
            onChange={(e) => setCustomer({ ...customer, state: e.target.value })}
            placeholder="State"
            className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 sm:py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
            Bike Model
          </label>
          <input
            type="text"
            enterKeyHint="next"
            value={customer.bikeModel}
            onChange={(e) => setCustomer({ ...customer, bikeModel: e.target.value })}
            placeholder="e.g. Splendor, Pulsar"
            className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-2.5 py-1.5 sm:py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
          />
        </div>
      </div>

      {/* Optional Email */}
      <div>
        <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
          Email <span className="text-slate-400 font-normal">(optional, for GST invoice)</span>
        </label>
        <input
          type="email"
          enterKeyHint="done"
          autoComplete="email"
          value={customer.email}
          onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
          placeholder="you@example.com"
          className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg px-3 py-1.5 sm:py-2 text-sm focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
        />
      </div>

      {/* Single Merged Delivery Info Strip (replaces duplicate red + green banners) */}
      {pincodeCheckLoading && (
        <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-1.5 font-medium">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-600 shrink-0" />
          <span>Checking serviceability &amp; delivery charges...</span>
        </div>
      )}

      {!pincodeCheckLoading && pincodeResult && !pincodeResult.serviceable && (
        <div className="px-2.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-800">
          {pincodeResult.error || 'Enter a valid 6-digit Indian pincode.'}
        </div>
      )}

      {!pincodeCheckLoading && pincodeEstimate.valid && (
        <div className="px-2.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold truncate">
                {pincodeResult?.city || customer.city.trim()
                  ? `${pincodeResult?.city || customer.city.trim()}, ${pincodeResult?.state || customer.state.trim() || pincodeEstimate.state}`
                  : pincodeEstimate.state}{' '}
                ({pincodeEstimate.pincode}) · {pincodeEstimate.estimatedDays}
              </p>
              <p className="text-[10px] text-emerald-700 truncate">
                ✓ Prepaid{enablePartialCod ? ' · ✓ Partial COD (₹150 Token)' : ''} · ~{pincodeEstimate.estimatedWeightKg} kg from Ghaziabad
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="block text-[9px] font-bold uppercase text-emerald-700 leading-none">
              Delivery
            </span>
            <span className="text-xs font-black text-emerald-900 tabular-nums">
              {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
            </span>
          </div>
        </div>
      )}

      {/* Compact Side-by-Side Payment Mode Selector (2-col even on mobile) */}
      <div className="pt-0.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-slate-900">
            Payment Mode
          </span>
          {prepaidDiscountActive && prepaidPercent > 0 && (
            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
              Prepaid = {prepaidPercent}% OFF
            </span>
          )}
        </div>

        <div className={`grid ${enablePartialCod ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
          <button
            type="button"
            onClick={() => {
              setPaymentMethod('razorpay');
              setPreferredPaymentType('prepaid');
            }}
            className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
              isPrepaidSelected
                ? 'bg-emerald-50 border-emerald-600'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] sm:text-xs font-black text-slate-900 flex items-center gap-1 min-w-0">
                <CreditCard className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">Full Prepaid</span>
              </span>
              {prepaidDiscountActive && prepaidPercent > 0 && (
                <span className="shrink-0 px-1 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black leading-none">
                  -{prepaidPercent}%
                </span>
              )}
            </div>
            <p className="text-sm font-black text-emerald-700 tabular-nums mt-1 leading-none">
              ₹{prepaidTotalPreview.toLocaleString('en-IN')}
            </p>
            <p className="text-[10px] font-semibold text-emerald-700 mt-1 flex items-center gap-0.5 truncate">
              {potentialPrepaidSavings > 0 ? (
                <>
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  Save ₹{potentialPrepaidSavings.toLocaleString('en-IN')}
                </>
              ) : (
                <span className="text-slate-500 font-normal">UPI, Cards, Netbank</span>
              )}
            </p>
          </button>

          {enablePartialCod && (
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('Partial COD');
                setPreferredPaymentType('cod');
              }}
              className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                !isPrepaidSelected
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 hover:border-slate-400 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] sm:text-xs font-black flex items-center gap-1 min-w-0">
                  <Banknote
                    className={`w-3.5 h-3.5 shrink-0 ${!isPrepaidSelected ? 'text-amber-400' : 'text-slate-600'}`}
                  />
                  <span className="truncate">Partial COD</span>
                </span>
                <span
                  className={`shrink-0 px-1 py-0.5 rounded text-[9px] font-black leading-none ${
                    !isPrepaidSelected ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  ₹150
                </span>
              </div>
              <p className="text-sm font-black tabular-nums mt-1 leading-none">
                ₹{codTotalPreview.toLocaleString('en-IN')}
              </p>
              <p
                className={`text-[10px] mt-1 truncate ${
                  !isPrepaidSelected ? 'text-amber-300 font-semibold' : 'text-slate-500'
                }`}
              >
                {partialCodRefundDue > 0
                  ? `₹0 due · ₹${partialCodRefundDue} ref.`
                  : `₹150 now · ₹${partialCodBalanceDue.toLocaleString('en-IN')} COD`}
              </p>
            </button>
          )}
        </div>

        {/* Customer Assurance Note (compact, shown when Partial COD selected) */}
        {!isPrepaidSelected && (
          <div className="px-2.5 py-2 rounded-lg bg-amber-50 border border-amber-300 text-[10px] sm:text-[11px] text-amber-950 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-snug font-medium">
              Note: ₹150 token advance is required to confirm your COD order. Any remaining/excess amount after order delivery &amp; shipping adjustment will be refunded directly to your UPI ID or Bank Account.
            </p>
          </div>
        )}
      </div>

      {/* Compact One-Line Order Summary + WhatsApp Help */}
      <div className="px-2.5 py-2 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between gap-2 text-[11px]">
        <div className="min-w-0">
          <p className="text-slate-700 font-semibold truncate">
            {itemCount} item{itemCount === 1 ? '' : 's'} · ₹{subtotal.toLocaleString('en-IN')}
            {activePrepaidDiscount > 0 && (
              <span className="text-emerald-700 font-bold">
                {' '}−₹{activePrepaidDiscount.toLocaleString('en-IN')}
              </span>
            )}
            {' '}+ Delivery {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
          </p>
        </div>
        <span className="font-black text-slate-900 tabular-nums shrink-0">
          ₹{grandTotal.toLocaleString('en-IN')}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] px-0.5">
        <a
          href="https://wa.me/919548984717?text=Hi%20Sahaj%20Capital%20Automobile%2C%20I%20need%20help%20with%20COD%20order."
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Need help? WhatsApp 95489 84717</span>
        </a>
      </div>
    </form>
  );
};
