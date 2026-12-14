import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { ShippingAddress, Order } from '../types';
import { BrandLogo } from './BrandLogo';
import { estimateDeliveryByPincode, isTestOrderCart } from '../utils/shippingEstimator';
import { lookupIndianPincode } from '../utils/pincodeLookup';
import {
  normalizePhoneToE164,
  formatPhoneForCheckoutInput,
} from '../utils/orderWebhook';
import { X } from 'lucide-react';
import { CheckoutAuthStep } from './checkout/CheckoutAuthStep';
import { CheckoutAddressStep, LocalPincodeCheckResult } from './checkout/CheckoutAddressStep';
import { CheckoutPaymentStep } from './checkout/CheckoutPaymentStep';
import { CheckoutSuccessView } from './checkout/CheckoutSuccessView';
import {
  clearPendingRazorpayCheckout,
  generateCheckoutOrderId,
  markPendingRazorpayCaptured,
  savePendingRazorpayCheckout,
  setRazorpayCheckoutPaused,
  unlockMobileScrollAfterRazorpay,
} from '../utils/pendingRazorpayOrder';

const DEFAULT_RAZORPAY_KEY_ID = 'rzp_test_UB62kZEaySbopx';
const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
export const PARTIAL_COD_ADVANCE_AMOUNT = 150;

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
  recoveredOrder?: Order | null;
  onClearRecoveredOrder?: () => void;
  onRazorpayActiveChange?: (active: boolean) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess,
  onOpenCustomerPortal,
  onOpenCustomerAuth,
  recoveredOrder = null,
  onClearRecoveredOrder,
  onRazorpayActiveChange,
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
  const [pincodeResult, setPincodeResult] = useState<LocalPincodeCheckResult | null>(null);
  const pincodeAbortRef = useRef<AbortController | null>(null);
  const lastFetchedPinRef = useRef<string>('');

  // Production Launch Payment Modes: Full Prepaid Online (Razorpay) + Partial COD (₹150 Token Advance via Razorpay)
  // 100% Free/Zero-Advance COD is strictly disabled.
  const enableRazorpay = settings.enableRazorpay !== false;
  const enablePartialCod = settings.enableCod !== false;
  const razorpayKeyId = (settings.razorpayKeyId || '').trim() || DEFAULT_RAZORPAY_KEY_ID;

  const resolveEnabledMethod = (pref: 'prepaid' | 'cod'): Order['paymentMethod'] => {
    if (pref === 'cod' && enablePartialCod) return 'Partial COD';
    return 'razorpay';
  };

  // Payment coordination state
  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>(() =>
    resolveEnabledMethod(preferredPaymentType)
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const paymentHandledRef = useRef(false);

  const setPaymentBusy = (active: boolean) => {
    setIsProcessing(active);
    setRazorpayCheckoutPaused(active);
    onRazorpayActiveChange?.(active);
  };

  useEffect(() => {
    return () => {
      setRazorpayCheckoutPaused(false);
      onRazorpayActiveChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const performPincodeLookup = async (pinToCheck: string, forceOverwriteCity = true) => {
    const pin = pinToCheck.replace(/\D/g, '').slice(0, 6);
    if (!/^[1-8]\d{5}$/.test(pin)) {
      setPincodeResult({
        serviceable: false,
        pincode: pin,
        error: 'Enter a valid 6-digit Indian pincode.',
      });
      return;
    }

    pincodeAbortRef.current?.abort();
    const controller = new AbortController();
    pincodeAbortRef.current = controller;
    lastFetchedPinRef.current = pin;
    setPincodeCheckLoading(true);

    const est = estimateDeliveryByPincode(pin, cart);
    const location = await lookupIndianPincode(pin, controller.signal);
    if (controller.signal.aborted) return;

    if (location.valid && est.valid) {
      const resolvedState = location.state || est.state;
      const resolvedCity = location.city;

      setPincodeResult({
        serviceable: true,
        pincode: pin,
        city: resolvedCity || undefined,
        state: resolvedState,
        areaName: location.areaName,
        zoneLabel: est.zoneLabel,
        estimatedDays: est.estimatedDays,
        prepaid: true,
        partialCod: enablePartialCod,
      });

      setCustomer((prev) => {
        if (prev.pincode.replace(/\D/g, '') !== pin) return prev;
        return {
          ...prev,
          city: resolvedCity
            ? forceOverwriteCity || !prev.city.trim()
              ? resolvedCity
              : prev.city
            : prev.city,
          state: resolvedState || prev.state,
        };
      });

      setFormErrors((prev) => {
        const next = { ...prev };
        if (resolvedCity) delete next.city;
        delete next.pincode;
        return next;
      });
    } else {
      setPincodeResult({
        serviceable: false,
        pincode: pin,
        error: location.error || est.error || 'Enter a valid 6-digit Indian pincode.',
      });
    }

    setPincodeCheckLoading(false);
  };

  useEffect(() => {
    if (!isOpen) {
      pincodeAbortRef.current?.abort();
      lastFetchedPinRef.current = '';
      setPaymentBusy(false);
      setStep('details');
      setCreatedOrder(null);
      return;
    }

    // If opened to display a recovered post-UPI-redirect order, go straight to Order Placed Successfully screen
    if (recoveredOrder) {
      setPaymentBusy(false);
      setPaymentError(null);
      setCreatedOrder(recoveredOrder);
      setStep('success');
      return;
    }

    setPaymentError(null);
    setPaymentMethod(isTestOrderCart(cart) ? 'razorpay' : resolveEnabledMethod(preferredPaymentType));
    if (currentUser) {
      const initialPin = (deliveryPincode || currentUser.pincode || customer.pincode || '')
        .replace(/\D/g, '')
        .slice(0, 6);
      const initialCity = currentUser.city || customer.city || '';
      setCustomer((prev) => ({
        ...prev,
        fullName: currentUser.name || prev.fullName,
        phone: currentUser.phone ? formatPhoneForCheckoutInput(currentUser.phone) : prev.phone,
        email: currentUser.email || prev.email,
        street: currentUser.address || prev.street,
        city: currentUser.city || prev.city,
        state: currentUser.state || prev.state,
        pincode: initialPin || prev.pincode,
        bikeModel: currentUser.bikeModel || prev.bikeModel,
      }));
      setStep((prevStep) => (prevStep === 'success' ? prevStep : 'details'));
      if (/^[1-8]\d{5}$/.test(initialPin) && !initialCity.trim()) {
        void performPincodeLookup(initialPin, true);
      }
    } else {
      if (deliveryPincode) {
        setCustomer((prev) => ({ ...prev, pincode: deliveryPincode }));
      }
      setStep((prevStep) => (prevStep === 'success' ? prevStep : 'auth'));
    }
    // Intentionally only sync when modal opens, recoveredOrder changes, or logged-in user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, isOpen, recoveredOrder]);

  // Mobile UPI app-switch safety guard: if user returns from Paytm/PhonePe and Razorpay overlay vanished without firing ondismiss, unfreeze UI
  useEffect(() => {
    if (!isOpen || !isProcessing) return;
    let timerId: number | null = null;
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        if (paymentHandledRef.current) return;
        const rzpContainer = document.querySelector('.razorpay-container');
        const isRzpVisible =
          rzpContainer instanceof HTMLElement &&
          window.getComputedStyle(rzpContainer).display !== 'none' &&
          window.getComputedStyle(rzpContainer).visibility !== 'hidden';
        if (!isRzpVisible) {
          setPaymentBusy(false);
        }
      }, 2500);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (timerId !== null) window.clearTimeout(timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isProcessing]);

  // Automatically fetch City & State whenever a valid 6-digit PIN code is entered in Shipping & Delivery Details
  useEffect(() => {
    if (!isOpen || step !== 'details') return;
    const cleanPin = customer.pincode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      if (lastFetchedPinRef.current && cleanPin.length < 6) {
        lastFetchedPinRef.current = '';
      }
      return;
    }
    if (!/^[1-8]\d{5}$/.test(cleanPin)) return;
    if (lastFetchedPinRef.current === cleanPin) return;

    void performPincodeLookup(cleanPin, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.pincode, isOpen, step]);

  // Keep paymentMethod valid if Admin toggles Partial COD while modal is open
  useEffect(() => {
    const isCurrentAllowed =
      paymentMethod === 'razorpay' ||
      paymentMethod === 'Online (Razorpay)' ||
      (paymentMethod === 'Partial COD' && enablePartialCod);
    if (!isCurrentAllowed) {
      setPaymentMethod(resolveEnabledMethod(preferredPaymentType));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enablePartialCod, enableRazorpay]);

  if (!isOpen) return null;

  const subtotal = cart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
  const isTestCart = isTestOrderCart(cart);
  const pincodeEstimate = estimateDeliveryByPincode(customer.pincode, cart);
  const shippingFee =
    subtotal === 0 || isTestCart
      ? 0
      : pincodeEstimate.valid
        ? pincodeEstimate.maxDeliveryCharge
        : settings.standardShippingFee;

  // Instant Prepaid Discount (Admin-configurable, default 10% OFF; strictly ₹0 for Partial COD & ₹1 Test Product)
  const prepaidDiscountActive = !isTestCart && settings.prepaidDiscountEnabled !== false;
  const prepaidPercent = Math.max(
    0,
    Math.min(50, typeof settings.prepaidDiscountPercent === 'number' ? settings.prepaidDiscountPercent : 10)
  );
  const potentialPrepaidSavings =
    prepaidDiscountActive && prepaidPercent > 0 ? Math.round((subtotal * prepaidPercent) / 100) : 0;
  const isPrepaidSelected = paymentMethod !== 'cod' && paymentMethod !== 'Partial COD';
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

  const handleCheckPincode = (pinToCheck?: string) => {
    const pin = (pinToCheck ?? customer.pincode).trim();
    void performPincodeLookup(pin, true);
  };

  const handleDetailsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateDetails()) {
      setStep('payment');
    }
  };

  const handleCloseModal = () => {
    setPaymentBusy(false);
    if (recoveredOrder) {
      onClearRecoveredOrder?.();
    }
    onClose();
  };

  const finalizePlacedOrder = (
    method: Order['paymentMethod'],
    transactionRef?: string,
    razorpayPaymentId?: string,
    snapshot?: {
      orderId?: string;
      customer: ShippingAddress;
      cart: typeof cart;
      shippingFee: number;
      discount: number;
    }
  ) => {
    setPaymentBusy(false);
    const effectiveCustomer: ShippingAddress = snapshot?.customer || {
      ...customer,
      phone: normalizePhoneToE164(customer.phone) || customer.phone.trim(),
    };
    const effectiveShipping = snapshot ? snapshot.shippingFee : shippingFee;
    const appliedDiscount = snapshot
      ? snapshot.discount
      : method === 'Partial COD' || method === 'cod'
        ? 0
        : activePrepaidDiscount;

    const newOrder = placeOrder(
      effectiveCustomer,
      method,
      transactionRef,
      effectiveShipping,
      appliedDiscount,
      razorpayPaymentId,
      snapshot?.cart,
      snapshot?.orderId
    );

    setPaymentError(null);
    setCreatedOrder(newOrder);
    setStep('success');
    try {
      onOrderSuccess(newOrder);
    } catch (err) {
      console.warn('[Checkout] onOrderSuccess callback warning:', err);
    }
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

    const isPartialCod = paymentMethod === 'Partial COD';
    if (!razorpayKeyId) {
      setPaymentError('Razorpay payment gateway is currently unavailable. Please contact support at 95489 84717.');
      return;
    }

    const payableNowInRupees = isPartialCod ? PARTIAL_COD_ADVANCE_AMOUNT : grandTotal;
    const amountInPaise = Math.round(payableNowInRupees * 100);
    if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
      setPaymentError('Payable amount must be greater than ₹0 to proceed.');
      return;
    }

    paymentHandledRef.current = false;
    // Immediately pause heavy background marquees, visitor polling, and banner timers to keep Chrome RAM minimal during UPI switch
    setPaymentBusy(true);

    const loaded = await loadRazorpayCheckoutScript();
    const RazorpayCtor = (window as unknown as RazorpayWindow).Razorpay;
    if (!loaded || !RazorpayCtor) {
      setPaymentBusy(false);
      setPaymentError(
        'Could not load Razorpay Checkout. Please check your internet connection and try again.'
      );
      return;
    }

    const contactNumber =
      normalizePhoneToE164(customer.phone) || customer.phone.replace(/\D/g, '').slice(-10);

    // Pre-generate Order ID and persist the immutable pending order payload in localStorage BEFORE opening Razorpay
    const pendingOrderId = generateCheckoutOrderId();
    const normalizedCustomerSnapshot: ShippingAddress = {
      ...customer,
      phone: contactNumber || customer.phone.trim(),
    };
    const cartSnapshot = cart.map((item) => ({ ...item }));
    const appliedDiscountSnapshot = isPartialCod ? 0 : activePrepaidDiscount;
    const shippingFeeSnapshot = shippingFee;
    const resolvedMethod: 'Online (Razorpay)' | 'Partial COD' = isPartialCod
      ? 'Partial COD'
      : 'Online (Razorpay)';

    savePendingRazorpayCheckout({
      orderId: pendingOrderId,
      customer: normalizedCustomerSnapshot,
      cart: cartSnapshot,
      paymentMethod: resolvedMethod,
      shippingFee: shippingFeeSnapshot,
      discount: appliedDiscountSnapshot,
      subtotal,
      grandTotal,
      payableNow: payableNowInRupees,
    });

    try {
      const rzp = new RazorpayCtor({
        key: razorpayKeyId,
        amount: amountInPaise,
        currency: 'INR',
        name: 'SAHAJ CAPITAL AUTOMOBILE',
        description: isPartialCod
          ? `Partial COD ₹150 Token Advance · ${pendingOrderId}`
          : `Genuine Spare Parts Order · ${pendingOrderId}`,
        notes: {
          order_id: pendingOrderId,
          customer_phone: contactNumber,
        },
        prefill: {
          name: customer.fullName.trim(),
          email: customer.email.trim(),
          contact: contactNumber,
        },
        config: {
          display: {
            blocks: {
              allowed_methods: {
                name: isPartialCod
                  ? 'Pay ₹150 Token Advance (UPI, Cards, Netbanking & Wallets)'
                  : 'Pay Online (UPI, Cards, Netbanking & Wallets)',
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
          try {
            unlockMobileScrollAfterRazorpay();
            if (paymentHandledRef.current) return;
            const paymentId = (response?.razorpay_payment_id || '').trim();
            if (!paymentId) {
              setPaymentBusy(false);
              setPaymentError(
                'Payment verification failed because no Razorpay payment ID was returned. Please try again.'
              );
              return;
            }
            paymentHandledRef.current = true;
            // Mark payment captured immediately in localStorage before finalizing state & Firestore write
            markPendingRazorpayCaptured(paymentId, pendingOrderId);

            finalizePlacedOrder(
              resolvedMethod,
              isPartialCod ? `RZP-ADV: ${paymentId}` : `RZP: ${paymentId}`,
              paymentId,
              {
                orderId: pendingOrderId,
                customer: normalizedCustomerSnapshot,
                cart: cartSnapshot,
                shippingFee: shippingFeeSnapshot,
                discount: appliedDiscountSnapshot,
              }
            );
          } catch (err) {
            console.error('[RazorpayHandler] Error finalizing order:', err);
            setPaymentBusy(false);
            setPaymentError(
              'Payment succeeded, but there was a brief browser hiccup. Please check My Account or contact support at 95489 84717.'
            );
          }
        },
        modal: {
          ondismiss: () => {
            if (paymentHandledRef.current) {
              setPaymentBusy(false);
              return;
            }
            clearPendingRazorpayCheckout();
            setPaymentBusy(false);
            setPaymentError(
              isPartialCod
                ? '₹150 token advance payment was cancelled. No COD order was placed — please complete the ₹150 token payment or choose Full Prepaid Online.'
                : 'Payment was cancelled before completion. No order was placed — you can retry or select Partial COD (₹150 advance).'
            );
          },
        },
      });

      rzp.on('payment.failed', (failureResponse: RazorpayPaymentFailedResponse) => {
        if (paymentHandledRef.current) {
          setPaymentBusy(false);
          return;
        }
        paymentHandledRef.current = true;
        clearPendingRazorpayCheckout();
        setPaymentBusy(false);
        const reason = failureResponse?.error?.description?.trim();
        setPaymentError(
          reason
            ? `Payment failed: ${reason}. No order was placed — please try again.`
            : 'Payment failed or was declined. No order was placed — please try again.'
        );
      });

      rzp.open();
    } catch {
      clearPendingRazorpayCheckout();
      setPaymentBusy(false);
      setPaymentError(
        'Unable to open Razorpay Checkout. Please retry or contact us on WhatsApp at 95489 84717.'
      );
    }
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
                {step === 'success' && 'Order Placed Successfully'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate">
                {step === 'auth' && 'Log in with your email or mobile to book motorcycle parts'}
                {step === 'details' && 'Confirm your shipping address in Ghaziabad or across India'}
                {step === 'payment' && 'Full Prepaid Online (Recommended) or Partial COD (₹150 Token Advance)'}
                {step === 'success' && `Order ID: ${createdOrder?.id} · Track anytime in your account`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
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
              enablePartialCod={enablePartialCod}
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
              enablePartialCod={enablePartialCod}
              razorpayKeyId={razorpayKeyId}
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
              onClose={handleCloseModal}
              onOpenCustomerPortal={onOpenCustomerPortal}
            />
          )}
        </div>
      </div>
    </div>
  );
};
