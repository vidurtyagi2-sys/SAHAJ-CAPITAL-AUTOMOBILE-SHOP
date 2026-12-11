import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
import { normalizeImageUrl, handleImageErrorFallback, DEFAULT_PART_IMAGE } from '../utils/imageUrl';
import { checkDelhiveryServiceability, DelhiveryServiceabilityResult } from '../utils/delhiveryApi';
import {
  X,
  Trash2,
  ArrowRight,
  ShieldCheck,
  Truck,
  ShoppingBag,
  Tag,
  MapPin,
  Clock,
  Package,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Banknote,
  QrCode,
} from 'lucide-react';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  onProceedToCheckout,
}) => {
  const {
    cart,
    removeFromCart,
    updateCartQuantity,
    settings,
    deliveryPincode,
    setDeliveryPincode,
    preferredPaymentType,
    setPreferredPaymentType,
    currentUser,
  } = useStore();
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [checkingCourier, setCheckingCourier] = useState(false);
  const [courierInfo, setCourierInfo] = useState<DelhiveryServiceabilityResult | null>(null);
  const didAutoPrefillPinRef = useRef(false);

  // Pre-fill from logged-in customer profile at most once on first open (never fight backspacing or Clear)
  useEffect(() => {
    if (!isOpen) return;
    if (!didAutoPrefillPinRef.current && !deliveryPincode && currentUser?.pincode && /^\d{6}$/.test(currentUser.pincode)) {
      didAutoPrefillPinRef.current = true;
      setDeliveryPincode(currentUser.pincode);
    }
  }, [isOpen, currentUser?.pincode]);

  // Auto-check live courier serviceability whenever a valid 6-digit pincode is entered
  useEffect(() => {
    let active = true;
    const clean = deliveryPincode.replace(/\D/g, '');
    if (!/^[1-8]\d{5}$/.test(clean)) {
      setCourierInfo(null);
      setCheckingCourier(false);
      return;
    }

    setCheckingCourier(true);
    checkDelhiveryServiceability(clean)
      .then((res) => {
        if (!active) return;
        setCourierInfo(res);
      })
      .catch(() => {
        if (!active) return;
        setCourierInfo(null);
      })
      .finally(() => {
        if (active) setCheckingCourier(false);
      });

    return () => {
      active = false;
    };
  }, [deliveryPincode]);

  if (!isOpen) return null;

  const subtotal = cart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
  const deliveryEstimate = estimateDeliveryByPincode(
    deliveryPincode,
    cart,
    courierInfo?.serviceable ? courierInfo.isOda : undefined
  );

  // Use pincode-calculated maximum delivery charge as soon as valid 6-digit PIN is entered
  const shippingFee =
    subtotal === 0
      ? 0
      : deliveryEstimate.valid
        ? deliveryEstimate.maxDeliveryCharge
        : settings.standardShippingFee;

  // Prepaid 10% Instant Discount (Admin-configurable; strictly ₹0 for COD)
  const prepaidDiscountActive = settings.prepaidDiscountEnabled !== false;
  const prepaidPercent = Math.max(
    0,
    Math.min(50, typeof settings.prepaidDiscountPercent === 'number' ? settings.prepaidDiscountPercent : 10)
  );
  const potentialPrepaidSavings =
    prepaidDiscountActive && prepaidPercent > 0 ? Math.round((subtotal * prepaidPercent) / 100) : 0;

  const activePrepaidDiscount = preferredPaymentType === 'prepaid' ? potentialPrepaidSavings : 0;
  const totalDiscount = Math.min(subtotal, activePrepaidDiscount + couponDiscount);

  const prepaidGrandTotal = Math.max(0, subtotal - Math.min(subtotal, potentialPrepaidSavings + couponDiscount) + shippingFee);
  const codGrandTotal = Math.max(0, subtotal - Math.min(subtotal, couponDiscount) + shippingFee);
  const finalTotal = Math.max(0, subtotal - totalDiscount + shippingFee);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase();
    if (code === 'SAHAJ10' || code === 'MOTO10') {
      const disc = Math.round(subtotal * 0.1);
      setCouponDiscount(disc);
      setCouponMsg({ text: `10% Coupon Applied! Saved ₹${disc}`, isError: false });
    } else if (code === 'RIDER50') {
      const disc = 50;
      setCouponDiscount(disc);
      setCouponMsg({ text: '₹50 Flat Off Applied!', isError: false });
    } else {
      setCouponMsg({ text: 'Invalid coupon code. Try SAHAJ10 or RIDER50', isError: true });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white border-l border-slate-200 h-full flex flex-col shadow-2xl animate-slideLeft">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center text-red-600">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">Your Shopping Cart</h2>
              <span className="text-xs text-slate-500">
                {cart.reduce((sum, i) => sum + i.quantity, 0)} {cart.length === 1 ? 'item' : 'items'} selected
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Middle Area: PIN Code Checker + Prepaid/COD Choice + Cart Items */}
        <div className="flex-1 overflow-y-auto">
          {/* Live PIN Code Delivery Charge & Prepaid vs COD Selector */}
          {cart.length > 0 && (
            <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-red-50/80 via-white to-slate-50 border-b border-red-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cart-pincode-input"
                  className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>Check Delivery Charge (PIN Code डालें)</span>
                </label>
                <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                  <Package className="w-3 h-3 text-slate-400" />
                  ~{deliveryEstimate.estimatedWeightKg} kg
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="cart-pincode-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={deliveryPincode}
                  onChange={(e) => {
                    didAutoPrefillPinRef.current = true;
                    setDeliveryPincode(e.target.value);
                  }}
                  placeholder="Enter 6-digit PIN (e.g. 201009, 400001)"
                  className="flex-1 bg-white border border-slate-300 focus:border-red-600 focus:ring-1 focus:ring-red-600 rounded-lg px-3 py-1.5 text-xs font-mono font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                />
                {deliveryPincode && (
                  <button
                    type="button"
                    onClick={() => {
                      didAutoPrefillPinRef.current = true;
                      setDeliveryPincode('');
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-bold text-slate-500 hover:text-red-600 bg-white border border-slate-200 rounded-lg transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Instant Delivery Charge Result + Prepaid vs COD Booking Choice */}
              {deliveryEstimate.valid ? (
                <div className="space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-200 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 truncate">
                        {checkingCourier ? (
                          <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span className="truncate">
                          {courierInfo?.serviceable && courierInfo.city
                            ? `${courierInfo.city}, ${deliveryEstimate.state}`
                            : deliveryEstimate.state}{' '}
                          ({deliveryEstimate.pincode})
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md shrink-0">
                        <Clock className="w-3 h-3 text-red-600" />
                        {deliveryEstimate.estimatedDays}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                      <div className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                          Approx Charge
                        </p>
                        <p className="text-xs font-black text-slate-900 tabular-nums">
                          ₹{deliveryEstimate.approxMinCharge} – ₹{deliveryEstimate.maxDeliveryCharge}
                        </p>
                      </div>
                      <div className="bg-red-50 border border-red-200/80 rounded-lg px-2.5 py-1.5">
                        <p className="text-[10px] font-bold text-red-700 uppercase tracking-wide">
                          Max Delivery Charge
                        </p>
                        <p className="text-sm font-black text-red-600 tabular-nums">
                          ₹{deliveryEstimate.maxDeliveryCharge}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Post-Pincode Dual Option Selector: Prepaid (Instant 10% OFF) vs COD (No Discount) */}
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-extrabold text-slate-800 flex items-center justify-between">
                      <span>ऑर्डर टाइप चुनें (Select Booking Mode):</span>
                      {prepaidDiscountActive && prepaidPercent > 0 && (
                        <span className="text-[10px] font-bold text-emerald-700">
                          Prepaid पर {prepaidPercent}% Instant छूट
                        </span>
                      )}
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Option 1: Prepaid Order */}
                      <button
                        type="button"
                        onClick={() => setPreferredPaymentType('prepaid')}
                        className={`relative text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer ${
                          preferredPaymentType === 'prepaid'
                            ? 'bg-emerald-50/90 border-emerald-600 shadow-sm'
                            : 'bg-white border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="inline-flex items-center gap-1 text-xs font-black text-slate-900">
                            <QrCode className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            Prepaid
                          </span>
                          {prepaidDiscountActive && prepaidPercent > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black tracking-wide uppercase">
                              {prepaidPercent}% OFF
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-600 leading-tight">
                          UPI / Card / NetBanking
                        </p>
                        <div className="mt-1.5 pt-1.5 border-t border-emerald-200/70 flex items-baseline justify-between">
                          <span className="text-xs font-black text-emerald-700 tabular-nums">
                            ₹{prepaidGrandTotal.toLocaleString('en-IN')}
                          </span>
                          {potentialPrepaidSavings > 0 && (
                            <span className="text-[9px] font-extrabold text-emerald-700">
                              Save ₹{potentialPrepaidSavings}
                            </span>
                          )}
                        </div>
                      </button>

                      {/* Option 2: Cash on Delivery (COD) */}
                      <button
                        type="button"
                        onClick={() => setPreferredPaymentType('cod')}
                        className={`relative text-left p-2.5 rounded-xl border-2 transition-all cursor-pointer ${
                          preferredPaymentType === 'cod'
                            ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-400 text-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="inline-flex items-center gap-1 text-xs font-black">
                            <Banknote
                              className={`w-3.5 h-3.5 shrink-0 ${
                                preferredPaymentType === 'cod' ? 'text-amber-400' : 'text-slate-600'
                              }`}
                            />
                            COD
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              preferredPaymentType === 'cod'
                                ? 'bg-white/15 text-slate-200'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            No Off
                          </span>
                        </div>
                        <p
                          className={`text-[10px] leading-tight ${
                            preferredPaymentType === 'cod' ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          Cash on Delivery
                        </p>
                        <div
                          className={`mt-1.5 pt-1.5 border-t flex items-baseline justify-between ${
                            preferredPaymentType === 'cod' ? 'border-white/15' : 'border-slate-100'
                          }`}
                        >
                          <span className="text-xs font-black tabular-nums">
                            ₹{codGrandTotal.toLocaleString('en-IN')}
                          </span>
                          <span
                            className={`text-[9px] font-semibold ${
                              preferredPaymentType === 'cod' ? 'text-amber-300' : 'text-slate-400'
                            }`}
                          >
                            0% Discount
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              ) : deliveryEstimate.error ? (
                <p className="text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{deliveryEstimate.error}</span>
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    <span>6-अंकों का PIN Code डालें — Delivery Charge और <strong>Prepaid / COD</strong> ऑप्शन तुरंत दिखेंगे।</span>
                  </p>
                  {prepaidDiscountActive && prepaidPercent > 0 && (
                    <p className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>Prepaid Order par Instant {prepaidPercent}% Discount milega (COD par nahi).</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Cart Item List */}
          <div className="p-4 sm:p-5 space-y-3">
            {cart.length === 0 ? (
              <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mb-3 text-red-500">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-slate-900 mb-1">Your cart is empty</h3>
                <p className="text-xs text-slate-500 max-w-xs mb-6">
                  Browse our genuine bike parts catalog and add items for your motorcycle.
                </p>
                <button
                  onClick={onClose}
                  className="px-5 py-2.5 bg-red-600 text-white text-xs font-bold rounded-xl hover:bg-red-700 transition-colors shadow-md shadow-red-600/20"
                >
                  Browse Spare Parts
                </button>
              </div>
            ) : (
              cart.map(item => (
                <div
                  key={item.part.id}
                  className="flex gap-3 p-3 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-red-300 transition-colors items-center"
                >
                  <div className="w-16 h-16 rounded-lg bg-slate-50 p-1 shrink-0 overflow-hidden flex items-center justify-center border border-slate-200">
                    <img
                      src={normalizeImageUrl(item.part.imageUrl) || DEFAULT_PART_IMAGE}
                      alt={item.part.name}
                      loading="lazy"
                      decoding="async"
                      onError={handleImageErrorFallback}
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-slate-900 truncate">
                      {item.part.name}
                    </h4>
                    <p className="text-[11px] font-mono text-slate-500 mb-2">
                      {item.part.partNumber}
                    </p>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center border border-slate-300 bg-slate-50 rounded-lg text-xs">
                        <button
                          onClick={() => updateCartQuantity(item.part.id, item.quantity - 1)}
                          className="px-2.5 py-0.5 text-slate-600 hover:text-slate-900 font-bold"
                        >
                          -
                        </button>
                        <span className="px-2 py-0.5 font-bold text-slate-900 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateCartQuantity(item.part.id, item.quantity + 1)}
                          disabled={item.quantity >= item.part.stock}
                          className="px-2.5 py-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30 font-bold"
                        >
                          +
                        </button>
                      </div>

                      <div className="text-right">
                        <p className="text-sm font-black text-red-600 tabular-nums">
                          ₹{(item.part.price * item.quantity).toLocaleString('en-IN')}
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => removeFromCart(item.part.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors self-start"
                    title="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer & Checkout Area */}
        {cart.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50/90 space-y-3 shrink-0">
            {/* Coupon Code Input */}
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Coupon Code (e.g. SAHAJ10)"
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 uppercase focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-xs font-bold text-white rounded-lg transition-colors"
              >
                Apply
              </button>
            </form>
            {couponMsg && (
              <p className={`text-[11px] font-medium ${couponMsg.isError ? 'text-rose-600' : 'text-emerald-600'}`}>
                {couponMsg.text}
              </p>
            )}

            {/* Calculations Breakdown */}
            <div className="space-y-1.5 text-xs pt-1">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="text-slate-900 font-semibold tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>

              {activePrepaidDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    Prepaid Instant Discount ({prepaidPercent}% OFF)
                  </span>
                  <span className="tabular-nums">-₹{activePrepaidDiscount.toLocaleString('en-IN')}</span>
                </div>
              )}

              {preferredPaymentType === 'cod' && prepaidDiscountActive && prepaidPercent > 0 && (
                <div className="flex justify-between text-slate-400 text-[11px]">
                  <span>Prepaid Discount (Not applicable on COD)</span>
                  <span className="tabular-nums">₹0</span>
                </div>
              )}

              {couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Coupon Discount</span>
                  <span className="tabular-nums">-₹{couponDiscount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600">
                <span>
                  {deliveryEstimate.valid
                    ? `Max Delivery Charge (PIN ${deliveryEstimate.pincode})`
                    : 'Approx Delivery Charge (Base)'}
                </span>
                <span className="tabular-nums font-bold text-slate-900">
                  ₹{shippingFee.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                <span>
                  {preferredPaymentType === 'prepaid' ? 'Prepaid Total' : 'COD Total'}
                </span>
                <span className="text-red-600 tabular-nums text-lg">₹{finalTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Checkout Action */}
            <button
              onClick={() => {
                onClose();
                onProceedToCheckout();
              }}
              className={`w-full py-3 px-4 text-white font-black text-sm rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg active:scale-[0.99] ${
                preferredPaymentType === 'prepaid'
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/25'
                  : 'bg-red-600 hover:bg-red-700 shadow-red-600/25'
              }`}
            >
              <span>
                {preferredPaymentType === 'prepaid'
                  ? activePrepaidDiscount > 0
                    ? `Book Prepaid Order (Save ₹${activePrepaidDiscount})`
                    : 'Book Prepaid Order'
                  : 'Book COD Order (Cash on Delivery)'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {prepaidDiscountActive && prepaidPercent > 0
                  ? `Prepaid par Instant ${prepaidPercent}% OFF · COD Available`
                  : 'Safe & Encrypted Checkout · Instant UPI & COD'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
