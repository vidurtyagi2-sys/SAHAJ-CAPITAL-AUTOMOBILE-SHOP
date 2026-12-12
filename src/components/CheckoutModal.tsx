import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { ShippingAddress, Order } from '../types';
import { BrandLogo } from './BrandLogo';
import { checkDelhiveryServiceability, DelhiveryServiceabilityResult } from '../utils/delhiveryApi';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
import {
  normalizePhoneToE164,
  formatPhoneForCheckoutInput,
} from '../utils/orderWebhook';
import { X } from 'lucide-react';
import { CheckoutAuthStep } from './checkout/CheckoutAuthStep';
import { CheckoutAddressStep } from './checkout/CheckoutAddressStep';
import { CheckoutPaymentStep } from './checkout/CheckoutPaymentStep';
import { CheckoutSuccessView } from './checkout/CheckoutSuccessView';

const DEFAULT_RAZORPAY_KEY_ID = 'rzp_test_UB62kZEaySbopx';
const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayPaymentSuccessResponse {
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  razorpay_signature?: string;
}

interface RazorpayPaymentFailedResponse {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, callback: (response: RazorpayPaymentFailedResponse) => void) => void;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
}

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: Order) => void;
  onOpenCustomerPortal?: () => void;
  onOpenCustomerAuth?: () => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess,
  onOpenCustomerPortal,
  onOpenCustomerAuth,
}) => {
  const {
    cart,
    settings,
    placeOrder,
    selectedBike,
    currentUser,
    deliveryPincode,
    setDeliveryPincode,
    preferredPaymentType,
    setPreferredPaymentType,
    signInFirebaseWithGoogle,
    signInFirebaseWithEmailPassword,
    signUpFirebaseWithEmailPassword,
    loginCustomer,
    loginWithEmailPassword,
    signupWithEmailPassword,
  } = useStore();

  const [step, setStep] = useState<'auth' | 'details' | 'payment' | 'success'>('details');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  // Customer shipping form state
  const [customer, setCustomer] = useState<ShippingAddress>({
    fullName: currentUser?.name || '',
    phone: currentUser?.phone ? formatPhoneForCheckoutInput(currentUser.phone) : '+91 ',
    email: currentUser?.email || '',
    street: currentUser?.address || '',
    city: currentUser?.city || '',
    state: currentUser?.state || '',
    pincode: currentUser?.pincode || deliveryPincode || '',
    bikeModel:
      currentUser?.bikeModel ||
      (selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : ''),
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [pincodeCheckLoading, setPincodeCheckLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState<DelhiveryServiceabilityResult | null>(null);

  // Dynamic Payment Settings from StoreSettings (Razorpay Standard Checkout, UPI QR & COD)
  const enableUpiQr = settings.enableUpiQr !== false;
  const enableRazorpay = settings.enableRazorpay !== false;
  const enableCod = settings.enableCod !== false || (!enableUpiQr && !enableRazorpay);
  const razorpayKeyId = (settings.razorpayKeyId || '').trim() || DEFAULT_RAZORPAY_KEY_ID;

  const resolveEnabledMethod = (pref: 'prepaid' | 'cod'): Order['paymentMethod'] => {
    if (pref === 'cod' && enableCod) return 'cod';
    if (enableRazorpay) return 'razorpay';
    if (enableUpiQr) return 'upi';
    return 'cod';
  };

  // Payment coordination state
  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>(() =>
    resolveEnabledMethod(preferredPaymentType)
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const paymentHandledRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setUtrNumber('');
    setPaymentError(null);
    setPaymentMethod(resolveEnabledMethod(preferredPaymentType));
    if (currentUser) {
      setCustomer((prev) => ({
        ...prev,
        fullName: currentUser.name || prev.fullName,
        phone: currentUser.phone ? formatPhoneForCheckoutInput(currentUser.phone) : prev.phone,
        email: currentUser.email || prev.email,
        street: currentUser.address || prev.street,
        city: currentUser.city || prev.city,
        state: currentUser.state || prev.state,
        pincode: deliveryPincode || currentUser.pincode || prev.pincode,
        bikeModel: currentUser.bikeModel || prev.bikeModel,
      }));
      setStep('details');
    } else {
      if (deliveryPincode) {
        setCustomer((prev) => ({ ...prev, pincode: deliveryPincode }));
      }
      setStep('auth');
    }
    // Intentionally only sync when modal opens or logged-in user changes so typing/backspacing pincode is never overwritten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, isOpen]);

  // Keep paymentMethod valid if Admin toggles payment methods while modal is open
  useEffect(() => {
    const isCurrentAllowed =
      (paymentMethod === 'cod' && enableCod) ||
      (paymentMethod === 'upi' && enableUpiQr) ||
      (paymentMethod === 'razorpay' && enableRazorpay);
    if (!isCurrentAllowed) {
      setPaymentMethod(resolveEnabledMethod(preferredPaymentType));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enableCod, enableUpiQr, enableRazorpay]);

  if (!isOpen) return null;

  const subtotal = cart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
  const pincodeEstimate = estimateDeliveryByPincode(
    customer.pincode,
    cart,
    pincodeResult?.serviceable ? pincodeResult.isOda : undefined
  );
  const shippingFee =
    subtotal === 0
      ? 0
      : pincodeEstimate.valid
        ? pincodeEstimate.maxDeliveryCharge
        : settings.standardShippingFee;

  // Instant Prepaid Discount (Admin-configurable, default 10% OFF; strictly ₹0 for COD)
  const prepaidDiscountActive = settings.prepaidDiscountEnabled !== false;
  const prepaidPercent = Math.max(
    0,
    Math.min(50, typeof settings.prepaidDiscountPercent === 'number' ? settings.prepaidDiscountPercent : 10)
  );
  const potentialPrepaidSavings =
    prepaidDiscountActive && prepaidPercent > 0 ? Math.round((subtotal * prepaidPercent) / 100) : 0;
  const isPrepaidSelected = paymentMethod !== 'cod';
  const activePrepaidDiscount = isPrepaidSelected ? potentialPrepaidSavings : 0;
  const prepaidTotalPreview = Math.max(0, subtotal - potentialPrepaidSavings + shippingFee);
  const codTotalPreview = Math.max(0, subtotal + shippingFee);
  const grandTotal = Math.max(0, subtotal - activePrepaidDiscount + shippingFee);

  const handleCheckoutGuestMobileLogin = (guestName: string, guestPhone: string) => {
    loginCustomer({ name: guestName, phone: guestPhone });
    setCustomer((prev) => ({
      ...prev,
      fullName: guestName,
      phone: formatPhoneForCheckoutInput(guestPhone),
    }));
  };

  const handleCheckoutEmailLogin = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; message: string }> => {
    const fbRes = await signInFirebaseWithEmailPassword(email, password);
    if (fbRes.success) return { success: true, message: 'Logged in successfully!' };
    const localRes = loginWithEmailPassword(email, password);
    if (localRes.success) return localRes;
    return { success: false, message: fbRes.error || localRes.message };
  };

  const handleCheckoutEmailSignup = async (
    email: string,
    password: string,
    name?: string
  ): Promise<{ success: boolean; message: string }> => {
    const fbRes = await signUpFirebaseWithEmailPassword(email, password, name);
    if (fbRes.success) return { success: true, message: 'Account created!' };
    if (fbRes.error?.toLowerCase().includes('not yet enabled')) {
      return signupWithEmailPassword(email, password, name);
    }
    return { success: false, message: fbRes.error || 'Unable to create account.' };
  };

  const validateDetails = (): boolean => {
    const errors: Record<string, string> = {};
    if (!customer.fullName.trim()) errors.fullName = 'Please enter your full name';
    if (!normalizePhoneToE164(customer.phone)) {
      errors.phone = 'Please enter a valid 10-digit mobile number with +91';
    }
    if (!customer.street.trim()) errors.street = 'Delivery address is required';
    if (!customer.city.trim()) errors.city = 'City name is required';
    if (!customer.pincode.trim() || customer.pincode.trim().length !== 6) {
      errors.pincode = 'Valid 6-digit Pincode required';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCheckPincode = async (pinToCheck?: string) => {
    const pin = (pinToCheck ?? customer.pincode).trim();
    if (!/^\d{6}$/.test(pin)) {
      setPincodeResult({
        serviceable: false,
        pincode: pin,
        error: 'Enter a valid 6-digit Indian pincode.',
      });
      return;
    }
    setPincodeCheckLoading(true);
    setPincodeResult(null);
    try {
      const res = await checkDelhiveryServiceability(pin);
      setPincodeResult(res);
      if (res.serviceable && res.city) {
        setCustomer((prev) => ({
          ...prev,
          city: prev.city.trim() ? prev.city : res.city || prev.city,
        }));
      }
    } finally {
      setPincodeCheckLoading(false);
    }
  };

  const handleDetailsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateDetails()) {
      setStep('payment');
    }
  };

  const finalizePlacedOrder = (
    method: Order['paymentMethod'],
    transactionRef?: string,
    razorpayPaymentId?: string
  ) => {
    const normalizedPhone = normalizePhoneToE164(customer.phone) || customer.phone.trim();
    const normalizedCustomer: ShippingAddress = {
      ...customer,
      phone: normalizedPhone,
    };
    const newOrder = placeOrder(
      normalizedCustomer,
      method,
      transactionRef,
      shippingFee,
      activePrepaidDiscount,
      razorpayPaymentId
    );

    setIsProcessing(false);
    setUtrNumber('');
    setPaymentError(null);
    setCreatedOrder(newOrder);
    setStep('success');
    onOrderSuccess(newOrder);
  };

  const loadRazorpayCheckoutScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      const rzpWin = window as unknown as RazorpayWindow;
      if (rzpWin.Razorpay) {
        resolve(true);
        return;
      }
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
      );
      if (existing) {
        if (existing.dataset.rzpLoadState === 'error') {
          existing.remove();
        } else {
          existing.addEventListener(
            'load',
            () => resolve(Boolean((window as unknown as RazorpayWindow).Razorpay)),
            { once: true }
          );
          existing.addEventListener('error', () => resolve(false), { once: true });
          return;
        }
      }
      const script = document.createElement('script');
      script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
      script.async = true;
      script.onload = () => {
        script.dataset.rzpLoadState = 'loaded';
        resolve(Boolean((window as unknown as RazorpayWindow).Razorpay));
      };
      script.onerror = () => {
        script.dataset.rzpLoadState = 'error';
        resolve(false);
      };
      document.body.appendChild(script);
    });
  };

  const handleExecutePayment = async () => {
    if (isProcessing) return;
    setPaymentError(null);

    if (paymentMethod === 'upi') {
      const cleanUtr = utrNumber.replace(/\D/g, '').trim();
      if (!/^\d{12}$/.test(cleanUtr)) {
        return;
      }
      setIsProcessing(true);
      setTimeout(() => finalizePlacedOrder('upi', `UTR: ${cleanUtr}`), 800);
      return;
    }

    if (paymentMethod === 'razorpay' || paymentMethod === 'Online (Razorpay)') {
      if (!enableRazorpay || !razorpayKeyId) {
        setPaymentError('Online payment is currently unavailable. Please choose Cash on Delivery.');
        return;
      }
      const amountInPaise = Math.round(grandTotal * 100);
      if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
        setPaymentError('Order total must be greater than ₹0 to pay online.');
        return;
      }

      paymentHandledRef.current = false;
      setIsProcessing(true);

      const loaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = (window as unknown as RazorpayWindow).Razorpay;
      if (!loaded || !RazorpayCtor) {
        setIsProcessing(false);
        setPaymentError(
          'Could not load Razorpay Checkout. Please check your internet connection and try again, or use Cash on Delivery.'
        );
        return;
      }

      const contactNumber =
        normalizePhoneToE164(customer.phone) || customer.phone.replace(/\D/g, '').slice(-10);

      try {
        const rzp = new RazorpayCtor({
          key: razorpayKeyId,
          amount: amountInPaise,
          currency: 'INR',
          name: 'SAHAJ CAPITAL AUTOMOBILE',
          description: 'Two-Wheeler Genuine Spare Parts Order',
          prefill: {
            name: customer.fullName.trim(),
            email: customer.email.trim(),
            contact: contactNumber,
          },
          config: {
            display: {
              blocks: {
                allowed_methods: {
                  name: 'Pay Online (UPI, Cards, Netbanking & Wallets)',
                  instruments: [
                    { method: 'upi' },
                    { method: 'card' },
                    { method: 'netbanking' },
                    { method: 'wallet' },
                  ],
                },
              },
              hide: [
                { method: 'emi' },
                { method: 'paylater' },
              ],
              sequence: ['block.allowed_methods'],
              preferences: {
                show_default_blocks: false,
              },
            },
          },
          theme: { color: '#dc2626' },
          handler: (response: RazorpayPaymentSuccessResponse) => {
            if (paymentHandledRef.current) return;
            const paymentId = (response?.razorpay_payment_id || '').trim();
            if (!paymentId) {
              setIsProcessing(false);
              setPaymentError(
                'Payment verification failed because no Razorpay payment ID was returned. Please try again.'
              );
              return;
            }
            paymentHandledRef.current = true;
            finalizePlacedOrder('Online (Razorpay)', `RZP: ${paymentId}`, paymentId);
          },
          modal: {
            ondismiss: () => {
              if (paymentHandledRef.current) return;
              setIsProcessing(false);
              setPaymentError(
                'Payment was cancelled before completion. No order was placed — you can retry or select Cash on Delivery.'
              );
            },
          },
        });

        rzp.on('payment.failed', (failureResponse: RazorpayPaymentFailedResponse) => {
          if (paymentHandledRef.current) return;
          paymentHandledRef.current = true;
          setIsProcessing(false);
          const reason = failureResponse?.error?.description?.trim();
          setPaymentError(
            reason
              ? `Payment failed: ${reason}. No order was placed — please try again or choose Cash on Delivery.`
              : 'Online payment failed or was declined. No order was placed — please try again or choose Cash on Delivery.'
          );
        });

        rzp.open();
      } catch {
        setIsProcessing(false);
        setPaymentError(
          'Unable to open Razorpay Checkout. Please retry or select another payment method.'
        );
      }
      return;
    }

    // COD flow
    setIsProcessing(true);
    setTimeout(() => finalizePlacedOrder('cod', undefined), 700);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-2xl max-h-[92dvh] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Sticky Header with Sahaj Capital Automobile Logo & Always-Visible Close (X) Button */}
        <div className="shrink-0 p-3.5 sm:p-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                {step === 'auth' && 'Customer Login for Booking'}
                {step === 'details' && 'Step 1: Shipping & Delivery Details'}
                {step === 'payment' && 'Step 2: Payment & Booking Confirmation'}
                {step === 'success' && 'Booking Confirmed Successfully!'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {step === 'auth' && 'Log in with your email or mobile to book motorcycle parts'}
                {step === 'details' && 'Confirm your shipping address in Ghaziabad or across India'}
                {step === 'payment' && 'Razorpay Online Payment, Google Pay UPI QR or Cash on Delivery'}
                {step === 'success' && `Order ID: ${createdOrder?.id} · Track anytime in your account`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="shrink-0 p-2 bg-slate-200/80 hover:bg-red-600 text-slate-700 hover:text-white rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* STEP 0: CUSTOMER LOGIN / GUEST MOBILE CHECKOUT */}
          {step === 'auth' && (
            <CheckoutAuthStep
              onGoogleLogin={signInFirebaseWithGoogle}
              onGuestMobileLogin={handleCheckoutGuestMobileLogin}
              onEmailLogin={handleCheckoutEmailLogin}
              onEmailSignup={handleCheckoutEmailSignup}
              onSuccess={() => setStep('details')}
              onOpenCustomerAuth={onOpenCustomerAuth}
            />
          )}

          {/* STEP 1: SHIPPING ADDRESS & PINCODE ESTIMATOR */}
          {step === 'details' && (
            <CheckoutAddressStep
              currentUser={currentUser}
              cart={cart}
              customer={customer}
              setCustomer={setCustomer}
              formErrors={formErrors}
              pincodeEstimate={pincodeEstimate}
              pincodeCheckLoading={pincodeCheckLoading}
              pincodeResult={pincodeResult}
              setPincodeResult={setPincodeResult}
              setDeliveryPincode={setDeliveryPincode}
              onCheckPincode={handleCheckPincode}
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              setPreferredPaymentType={setPreferredPaymentType}
              enableCod={enableCod}
              enableUpiQr={enableUpiQr}
              enableRazorpay={enableRazorpay}
              isPrepaidSelected={isPrepaidSelected}
              prepaidDiscountActive={prepaidDiscountActive}
              prepaidPercent={prepaidPercent}
              potentialPrepaidSavings={potentialPrepaidSavings}
              activePrepaidDiscount={activePrepaidDiscount}
              subtotal={subtotal}
              shippingFee={shippingFee}
              prepaidTotalPreview={prepaidTotalPreview}
              codTotalPreview={codTotalPreview}
              grandTotal={grandTotal}
              onSubmit={handleDetailsSubmit}
              onClose={onClose}
            />
          )}

          {/* STEP 2: PAYMENT METHOD & CONFIRMATION */}
          {step === 'payment' && (
            <CheckoutPaymentStep
              customer={customer}
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              setPreferredPaymentType={setPreferredPaymentType}
              enableCod={enableCod}
              enableUpiQr={enableUpiQr}
              enableRazorpay={enableRazorpay}
              razorpayKeyId={razorpayKeyId}
              utrNumber={utrNumber}
              setUtrNumber={setUtrNumber}
              paymentError={paymentError}
              isPrepaidSelected={isPrepaidSelected}
              prepaidDiscountActive={prepaidDiscountActive}
              prepaidPercent={prepaidPercent}
              potentialPrepaidSavings={potentialPrepaidSavings}
              activePrepaidDiscount={activePrepaidDiscount}
              subtotal={subtotal}
              shippingFee={shippingFee}
              grandTotal={grandTotal}
              isProcessing={isProcessing}
              onBack={() => setStep('details')}
              onExecutePayment={handleExecutePayment}
            />
          )}

          {/* STEP 3: ORDER SUCCESS SCREEN */}
          {step === 'success' && createdOrder && (
            <CheckoutSuccessView
              order={createdOrder}
              settings={settings}
              onClose={onClose}
              onOpenCustomerPortal={onOpenCustomerPortal}
            />
          )}
        </div>
      </div>
    </div>
  );
};
