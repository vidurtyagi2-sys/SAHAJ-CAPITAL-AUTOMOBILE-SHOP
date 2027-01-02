import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { ShippingAddress, Order, CartItem } from '../types';
import { BrandLogo } from './BrandLogo';
import { estimateDeliveryByPincode, isTestOrderCart } from '../utils/shippingEstimator';
import { lookupIndianPincode } from '../utils/pincodeLookup';
import {
  extractIndianMobileDigits,
  normalizePhoneToE164,
  formatPhoneForCheckoutInput,
} from '../utils/orderWebhook';
import { API_BASE } from '../utils/apiBase';
import { markOrderEmailSent } from '../utils/orderEmail';
import { AlertTriangle, ArrowRight, CheckCircle2, Copy, ShieldCheck, X } from 'lucide-react';
import { CheckoutAuthStep } from './checkout/CheckoutAuthStep';
import { CheckoutAddressStep, LocalPincodeCheckResult } from './checkout/CheckoutAddressStep';
import { CheckoutPaymentStep } from './checkout/CheckoutPaymentStep';
import { CheckoutSuccessView } from './checkout/CheckoutSuccessView';
import { buildNewOrderRecord } from '../utils/storeHelpers';
import {
  clearActiveOrderId,
  clearBeforeUnloadHandlers,
  clearLastPaidOrderFromSession,
  clearPaymentSuccessUrlParams,
  clearPendingRazorpayCheckout,
  forceCleanupRazorpayOverlay,
  generateCheckoutOrderId,
  markPendingRazorpayCaptured,
  saveLastPaidOrderToSession,
  savePendingRazorpayCheckout,
  setPaymentSuccessUrlParams,
  setRazorpayCheckoutPaused,
  snapshotFromConfirmedOrder,
  unlockMobileScrollAfterRazorpay,
} from '../utils/pendingRazorpayOrder';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
const RAZORPAY_HOSTED_CHECKOUT_URL = 'https://api.razorpay.com/v1/checkout/embedded';
export const PARTIAL_COD_ADVANCE_AMOUNT = 150;

function isMobileBrowser(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
  );
}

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
  off?: (event: string, callback?: (response: RazorpayPaymentFailedResponse) => void) => void;
  close?: () => void;
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
}

export interface CheckoutConfirmPayload {
  orderId: string;
  razorpayPaymentId: string;
  customer: ShippingAddress;
  paymentMethod: 'Online (Razorpay)' | 'Partial COD';
  shippingFeeOverride: number;
  discountOverride: number;
  cartOverride: CartItem[];
  transactionRef: string;
}

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: Order, confirmPayload?: CheckoutConfirmPayload) => void;
  onOpenCustomerPortal?: () => void;
  onOpenCustomerAuth?: () => void;
  recoveredOrder?: Order | null;
  onClearRecoveredOrder?: () => void;
  resumedDraftOrder?: Order | null;
  onClearResumedDraftOrder?: () => void;
  onRazorpayActiveChange?: (active: boolean) => void;
  onRazorpayOpened?: (razorpayOrderId: string, storeOrderId: string) => void;
  onRazorpayDismissed?: (razorpayOrderId: string, storeOrderId: string) => void;
  onViewInvoice?: (order: Order) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess,
  onOpenCustomerPortal,
  onOpenCustomerAuth,
  recoveredOrder = null,
  onClearRecoveredOrder,
  resumedDraftOrder = null,
  onClearResumedDraftOrder,
  onRazorpayActiveChange,
  onRazorpayOpened,
  onRazorpayDismissed,
  onViewInvoice,
}) => {
  const {
    cart,
    settings,
    createDraftOrder,
    confirmDraftOrderPayment,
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
  const [paymentFallbackAlert, setPaymentFallbackAlert] = useState<{
    paymentId: string;
    orderId: string;
    message: string;
  } | null>(null);
  const [copiedFallbackPid, setCopiedFallbackPid] = useState(false);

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
  const razorpayKeyId = (
    settings.razorpayKeyId ||
    String(import.meta.env?.VITE_RAZORPAY_KEY_ID || '')
  ).trim();

  const resolveEnabledMethod = (pref: 'prepaid' | 'cod'): Order['paymentMethod'] => {
    if (pref === 'cod' && enablePartialCod) return 'Partial COD';
    return 'razorpay';
  };

  // Payment coordination state
  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>(() =>
    resolveEnabledMethod(preferredPaymentType)
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [isRazorpayPopupOpen, setIsRazorpayPopupOpen] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const paymentHandledRef = useRef(false);
  const razorpayActiveRef = useRef(false);
  const rzpInstanceRef = useRef<RazorpayInstance | null>(null);
  const rzpFailedListenerRef = useRef<((response: RazorpayPaymentFailedResponse) => void) | null>(null);

  const destroyRazorpayInstance = () => {
    const instance = rzpInstanceRef.current;
    const failedListener = rzpFailedListenerRef.current;
    rzpInstanceRef.current = null;
    rzpFailedListenerRef.current = null;
    if (!instance) return;
    try {
      if (failedListener && typeof instance.off === 'function') {
        instance.off('payment.failed', failedListener);
      }
    } catch {
      // ignore listener detach errors
    }
    try {
      if (typeof instance.close === 'function') {
        instance.close();
      }
    } catch {
      // ignore close errors
    }
  };
  const wasOpenRef = useRef(false);
  const resumedDraftOrderIdRef = useRef<string | null>(null);
  const createDraftOrderRef = useRef(createDraftOrder);
  createDraftOrderRef.current = createDraftOrder;
  const confirmDraftOrderPaymentRef = useRef(confirmDraftOrderPayment);
  confirmDraftOrderPaymentRef.current = confirmDraftOrderPayment;
  const onOrderSuccessRef = useRef(onOrderSuccess);
  onOrderSuccessRef.current = onOrderSuccess;
  const activeCheckoutSnapshotRef = useRef<{
    orderId: string;
    method: 'Online (Razorpay)' | 'Partial COD';
    isPartialCod: boolean;
    customer: ShippingAddress;
    cart: typeof cart;
    shippingFee: number;
    discount: number;
  } | null>(null);

  const setPaymentBusy = (active: boolean) => {
    razorpayActiveRef.current = active;
    setIsProcessing(active);
    if (active) {
      clearBeforeUnloadHandlers();
      setRazorpayCheckoutPaused(true);
    } else {
      setIsVerifyingPayment(false);
      setIsRazorpayPopupOpen(false);
      unlockMobileScrollAfterRazorpay();
    }
    onRazorpayActiveChange?.(active);
  };

  useEffect(() => {
    return () => {
      destroyRazorpayInstance();
      razorpayActiveRef.current = false;
      unlockMobileScrollAfterRazorpay();
      onRazorpayActiveChange?.(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preload Razorpay checkout.js on desktop only (mobile uses Hosted Checkout form POST) and warm up Render backend
  useEffect(() => {
    if (!isOpen) return;
    if (!isMobileBrowser() && !(window as unknown as RazorpayWindow).Razorpay) {
      void loadRazorpayCheckoutScript();
    }
    void fetch(`${API_BASE}/api/health`, { method: 'GET' }).catch(() => {
      // silent warmup ping for Render cold start
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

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
      wasOpenRef.current = false;
      activeCheckoutSnapshotRef.current = null;
      resumedDraftOrderIdRef.current = null;
      pincodeAbortRef.current?.abort();
      lastFetchedPinRef.current = '';
      setPaymentBusy(false);
      setPaymentFallbackAlert(null);
      setCopiedFallbackPid(false);
      setStep('details');
      setCreatedOrder(null);
      return;
    }

    // Never reset checkout step or state while Razorpay / UPI app switch is actively in progress
    if (razorpayActiveRef.current) {
      return;
    }

    // Once an order is confirmed or recovered, lock the modal on the payment confirmation slip
    // regardless of empty cart or auth/store re-renders until the user explicitly closes it.
    if (recoveredOrder || createdOrder) {
      wasOpenRef.current = true;
      setPaymentBusy(false);
      setPaymentError(null);
      setPaymentFallbackAlert(null);
      if (recoveredOrder && createdOrder?.id !== recoveredOrder.id) {
        setCreatedOrder(recoveredOrder);
      }
      setStep('success');
      return;
    }

    // If opened from Step C Mobile Tab Reload Recovery banner for a Pending Payment draft order
    if (resumedDraftOrder) {
      wasOpenRef.current = true;
      resumedDraftOrderIdRef.current = resumedDraftOrder.id;
      setPaymentBusy(false);
      setPaymentError(null);
      setPaymentFallbackAlert(null);
      if (resumedDraftOrder.customer) {
        setCustomer({
          fullName: resumedDraftOrder.customer.fullName || '',
          phone: resumedDraftOrder.customer.phone
            ? formatPhoneForCheckoutInput(resumedDraftOrder.customer.phone)
            : '+91 ',
          email: resumedDraftOrder.customer.email || '',
          street: resumedDraftOrder.customer.street || '',
          city: resumedDraftOrder.customer.city || '',
          state: resumedDraftOrder.customer.state || '',
          pincode: resumedDraftOrder.customer.pincode || '',
          bikeModel: resumedDraftOrder.customer.bikeModel || '',
        });
      }
      setPaymentMethod(
        resumedDraftOrder.paymentMethod === 'Partial COD' && enablePartialCod
          ? 'Partial COD'
          : 'razorpay'
      );
      setStep('payment');
      return;
    }

    const justOpened = !wasOpenRef.current;
    wasOpenRef.current = true;

    if (justOpened) {
      setPaymentError(null);
      setPaymentFallbackAlert(null);
      setPaymentMethod(isTestOrderCart(cart) ? 'razorpay' : resolveEnabledMethod(preferredPaymentType));
    }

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
      setStep((prevStep) =>
        prevStep === 'success' || prevStep === 'payment' ? prevStep : 'details'
      );
      if (/^[1-8]\d{5}$/.test(initialPin) && !initialCity.trim()) {
        void performPincodeLookup(initialPin, true);
      }
    } else if (justOpened) {
      if (deliveryPincode) {
        setCustomer((prev) => ({ ...prev, pincode: deliveryPincode }));
      }
      setStep((prevStep) => (prevStep === 'success' ? prevStep : 'auth'));
    }
    // Intentionally only sync when modal opens, recoveredOrder/resumedDraftOrder changes, or logged-in user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, isOpen, recoveredOrder, resumedDraftOrder]);

  // Mobile UPI app-switch safety guard: only unlock if the Razorpay DOM is completely gone long after returning from Paytm/GPay/PhonePe
  useEffect(() => {
    if (!isOpen || !isProcessing) return;
    let timerId: number | null = null;
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (timerId !== null) window.clearTimeout(timerId);
      // Give Razorpay's iframe plenty of time (15s) to finish polling UPI confirmation after returning from Paytm/PhonePe/GPay
      timerId = window.setTimeout(() => {
        if (paymentHandledRef.current) return;
        const rzpContainer = document.querySelector('.razorpay-container');
        const rzpFrame = document.querySelector('iframe.razorpay-checkout-frame');
        const isRzpStillMounted =
          (rzpContainer instanceof HTMLElement &&
            window.getComputedStyle(rzpContainer).display !== 'none') ||
          Boolean(rzpFrame);
        if (!isRzpStillMounted) {
          setPaymentBusy(false);
        }
      }, 15000);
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

  // Support resumed draft orders cleanly even if mobile tab reload cleared the live cart
  const effectiveCart =
    cart.length > 0
      ? cart
      : resumedDraftOrder && Array.isArray(resumedDraftOrder.items) && resumedDraftOrder.items.length > 0
        ? resumedDraftOrder.items.map((item) => ({
            part: {
              id: item.id,
              name: item.name,
              partNumber: item.partNumber,
              category: 'Spare Parts',
              brand: 'Sahaj OEM Genuine',
              compatibleBikes: [],
              isUniversal: true,
              isTestProduct: item.price <= 1 && resumedDraftOrder.total <= 1,
              price: item.price,
              mrp: item.price,
              stock: 99,
              imageUrl: item.imageUrl || '',
              images: item.imageUrl ? [item.imageUrl] : [],
              description: '',
              specs: {},
              isGenuineOem: true,
              rating: 5,
              reviewCount: 1,
              createdAt: resumedDraftOrder.date,
            },
            quantity: item.quantity,
          }))
        : [];

  const subtotal = effectiveCart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
  const isTestCart = isTestOrderCart(effectiveCart);
  const freeShippingThreshold =
    typeof settings.freeShippingAbove === 'number' && settings.freeShippingAbove > 0
      ? settings.freeShippingAbove
      : 1000;
  const qualifiesFreeShipping = subtotal >= freeShippingThreshold;
  const pincodeEstimate = estimateDeliveryByPincode(customer.pincode, effectiveCart);
  const shippingFee =
    subtotal === 0 || isTestCart || qualifiesFreeShipping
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
    const phoneDigits = extractIndianMobileDigits(customer.phone);
    if (phoneDigits.length !== 10 || !normalizePhoneToE164(`+91${phoneDigits}`)) {
      errors.phone = 'Please enter a valid 10-digit Indian mobile number';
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
    const errors: Record<string, string> = {};
    if (!customer.fullName.trim()) errors.fullName = 'Please enter your full name';
    const phoneDigits = extractIndianMobileDigits(customer.phone);
    if (phoneDigits.length !== 10 || !normalizePhoneToE164(`+91${phoneDigits}`)) {
      errors.phone = 'Please enter a valid 10-digit Indian mobile number';
    }
    if (!customer.street.trim()) errors.street = 'Delivery address is required';
    if (!customer.city.trim()) errors.city = 'City name is required';
    if (!customer.pincode.trim() || customer.pincode.trim().length !== 6) {
      errors.pincode = 'Valid 6-digit Pincode required';
    }

    setFormErrors(errors);
    if (Object.keys(errors).length === 0) {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setStep('payment');
    } else {
      const firstInvalidField = ['fullName', 'phone', 'street', 'pincode', 'city'].find(
        (key) => errors[key]
      );
      if (firstInvalidField) {
        window.requestAnimationFrame(() => {
          const el = document.querySelector<HTMLElement>(
            `#checkout-address-form [data-field="${firstInvalidField}"]`
          );
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus({ preventScroll: true });
          }
        });
      }
    }
  };

  const handleCloseModal = () => {
    if (razorpayActiveRef.current && step !== 'success') {
      const rzpVisible = Boolean(
        document.querySelector('.razorpay-container') ||
          document.querySelector('iframe.razorpay-checkout-frame')
      );
      if (rzpVisible) return;
    }
    const closingSuccessSlip = Boolean(createdOrder || recoveredOrder || step === 'success');
    activeCheckoutSnapshotRef.current = null;
    resumedDraftOrderIdRef.current = null;
    setPaymentBusy(false);
    setPaymentFallbackAlert(null);
    setCreatedOrder(null);
    setStep('details');
    if (closingSuccessSlip) {
      clearLastPaidOrderFromSession();
      clearPaymentSuccessUrlParams();
    }
    if (recoveredOrder) {
      onClearRecoveredOrder?.();
    }
    if (resumedDraftOrder) {
      onClearResumedDraftOrder?.();
    }
    onClose();
  };

  /**
   * Step B: Immediately renders the lightweight Order Confirmation screen with Order ID
   * & Payment ID, updates the pre-saved Firestore draft via `updateDoc` (with `setDoc`
   * fallback), clears cart & `sca_active_order_id`, and dispatches EmailJS + SMS in background.
   */
  const finalizeConfirmedPayment = async (params: {
    orderId: string;
    paymentId: string;
    method: 'Online (Razorpay)' | 'Partial COD';
    isPartialCod: boolean;
    customerSnapshot: ShippingAddress;
    cartSnapshot: typeof effectiveCart;
    shippingFeeSnapshot: number;
    discountSnapshot: number;
  }) => {
    const {
      orderId,
      paymentId,
      method,
      isPartialCod,
      customerSnapshot,
      cartSnapshot,
      shippingFeeSnapshot,
      discountSnapshot,
    } = params;

    const txRef = isPartialCod ? `RZP-ADV: ${paymentId}` : `RZP: ${paymentId}`;

    // 1. Immediately display the lightweight confirmation screen BEFORE any async network awaits
    const instantOrder = buildNewOrderRecord({
      cart: cartSnapshot,
      customer: customerSnapshot,
      currentUser,
      settings,
      paymentMethod: method,
      transactionRef: txRef,
      shippingFeeOverride: shippingFeeSnapshot,
      discountOverride: discountSnapshot,
      razorpayPaymentId: paymentId,
      orderIdOverride: orderId,
      isDraft: false,
    });

    // Guarantee confirmation slip survives reloads or browser tab discards (sessionStorage + localStorage)
    saveLastPaidOrderToSession(snapshotFromConfirmedOrder(instantOrder));
    setPaymentSuccessUrlParams(instantOrder.id);

    // Tear down Razorpay listeners and overlay immediately before handing off to standalone confirmation screen
    destroyRazorpayInstance();
    activeCheckoutSnapshotRef.current = null;
    resumedDraftOrderIdRef.current = null;
    setIsRazorpayPopupOpen(false);
    unlockMobileScrollAfterRazorpay();
    setPaymentBusy(false);
    setPaymentError(null);
    setPaymentFallbackAlert(null);
    onClearResumedDraftOrder?.();

    const confirmPayload: CheckoutConfirmPayload = {
      orderId,
      razorpayPaymentId: paymentId,
      customer: customerSnapshot,
      paymentMethod: method,
      shippingFeeOverride: shippingFeeSnapshot,
      discountOverride: discountSnapshot,
      cartOverride: cartSnapshot,
      transactionRef: txRef,
    };

    // Hand off immediately to App.tsx so CheckoutModal & Razorpay unmount right away,
    // keeping mobile RAM free while confirmDraftOrderPayment runs cleanly in the background.
    try {
      onOrderSuccessRef.current(instantOrder, confirmPayload);
    } catch (err) {
      console.warn('[Checkout] onOrderSuccess callback warning:', err);
      // Fallback: if App.tsx handler ever threw, ensure order persistence still executes here
      void confirmDraftOrderPaymentRef.current(confirmPayload).then(({ order: finalizedOrder }) => {
        saveLastPaidOrderToSession(snapshotFromConfirmedOrder(finalizedOrder));
        setPaymentSuccessUrlParams(finalizedOrder.id);
        setCreatedOrder(finalizedOrder);
        setStep('success');
      });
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

  const createBackendRazorpayOrder = async (params: {
    amountInPaise: number;
    receipt: string;
    notes: Record<string, string>;
    orderId: string;
    name: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    bikeModel?: string;
    items: Array<{
      id: string;
      name: string;
      partNumber: string;
      price: number;
      quantity: number;
      imageUrl: string;
    }>;
    subtotal: number;
    discount: number;
    shippingFee: number;
    totalAmount: number;
    paymentMode: 'Online (Razorpay)' | 'Partial COD';
  }): Promise<{ ok: true; id: string; amount: number; currency: string } | { ok: false; error: string }> => {
    const endpoint = `${API_BASE}/api/razorpay/create-order`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 45000) : null;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          amount: params.amountInPaise,
          currency: 'INR',
          receipt: params.receipt,
          notes: params.notes,
          orderId: params.orderId,
          name: params.name,
          phone: params.phone,
          email: params.email,
          address: params.address,
          city: params.city,
          state: params.state,
          pincode: params.pincode,
          bikeModel: params.bikeModel,
          items: params.items,
          subtotal: params.subtotal,
          discount: params.discount,
          shippingFee: params.shippingFee,
          totalAmount: params.totalAmount,
          paymentMode: params.paymentMode,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        const bodySnippet = await res.text().catch(() => '');
        console.error('[Checkout] Razorpay create-order non-JSON response:', {
          endpoint,
          status: res.status,
          statusText: res.statusText,
          contentType,
          bodySnippet: bodySnippet.slice(0, 300),
        });
        return {
          ok: false,
          error:
            'Payment service is temporarily unavailable. Please try again in a moment or contact support at 95489 84717.',
        };
      }

      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: string;
      };

      if (!res.ok || !data?.id) {
        console.error('[Checkout] Razorpay create-order failed:', {
          endpoint,
          status: res.status,
          statusText: res.statusText,
          data,
        });
        return {
          ok: false,
          error: data?.error || `Could not initialize Razorpay order (HTTP ${res.status}). Please retry.`,
        };
      }

      return {
        ok: true,
        id: data.id,
        amount: typeof data.amount === 'number' ? data.amount : params.amountInPaise,
        currency: data.currency || 'INR',
      };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      console.error('[Checkout] Razorpay create-order fetch error:', {
        endpoint,
        isAbort,
        name: err instanceof Error ? err.name : 'UnknownError',
        message: err instanceof Error ? err.message : String(err),
        error: err,
      });
      return {
        ok: false,
        error: isAbort
          ? 'Payment server took too long to respond (waking up). Please tap Pay again in a few seconds.'
          : 'Could not connect to the payment server. Please check your internet connection and retry.',
      };
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  };

  const verifyBackendRazorpayPayment = async (params: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }, timeoutMs = 6500): Promise<{
    verified: boolean;
    networkError?: boolean;
    error?: string;
    notifications?: {
      smsSent?: boolean;
      emailSent?: boolean;
      customerEmailSent?: boolean;
      ownerEmailSent?: boolean;
    };
  }> => {
    const endpoint = `${API_BASE}/api/razorpay/verify-payment`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(params),
        ...(controller ? { signal: controller.signal } : {}),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        const bodySnippet = await res.text().catch(() => '');
        console.error('[Checkout] Razorpay verify-payment non-JSON response:', {
          endpoint,
          status: res.status,
          statusText: res.statusText,
          contentType,
          orderId: params.razorpay_order_id,
          paymentId: params.razorpay_payment_id,
          bodySnippet: bodySnippet.slice(0, 300),
        });
        return {
          verified: false,
          networkError: true,
          error: 'Payment verification server returned an unexpected response.',
        };
      }

      const data = (await res.json().catch(() => ({}))) as {
        verified?: boolean;
        error?: string;
        notifications?: {
          smsSent?: boolean;
          emailSent?: boolean;
          customerEmailSent?: boolean;
          ownerEmailSent?: boolean;
        };
      };
      if (res.ok && data?.verified === true) {
        return { verified: true, notifications: data.notifications };
      }

      console.error('[Checkout] Razorpay verify-payment rejected:', {
        endpoint,
        status: res.status,
        statusText: res.statusText,
        orderId: params.razorpay_order_id,
        paymentId: params.razorpay_payment_id,
        data,
      });
      return {
        verified: false,
        networkError: res.status >= 500,
        error: data?.error || 'Payment signature could not be verified.',
      };
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      console.error('[Checkout] Razorpay verify-payment fetch error:', {
        endpoint,
        isAbort,
        orderId: params.razorpay_order_id,
        paymentId: params.razorpay_payment_id,
        name: err instanceof Error ? err.name : 'UnknownError',
        message: err instanceof Error ? err.message : String(err),
        error: err,
      });
      return {
        verified: false,
        networkError: true,
        error: 'Unable to reach payment verification server.',
      };
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  };

  /**
   * Mobile Hosted Checkout: submits a standard top-level HTML POST form (same tab)
   * directly to https://api.razorpay.com/v1/checkout/embedded without loading checkout.js
   * or opening any Razorpay iframe.
   */
  const submitMobileHostedRazorpayForm = (params: {
    isPartialCod: boolean;
    amountInPaise: number;
    payableNowInRupees: number;
    contactNumber: string;
    pendingOrderId: string;
    razorpayOrderId: string;
    razorpayOrderCurrency: string;
    orderNotes: Record<string, string>;
    normalizedCustomerSnapshot: ShippingAddress;
    cartSnapshot: typeof cart;
    appliedDiscountSnapshot: number;
    shippingFeeSnapshot: number;
    resolvedMethod: 'Online (Razorpay)' | 'Partial COD';
  }) => {
    const {
      isPartialCod,
      amountInPaise,
      payableNowInRupees,
      contactNumber,
      pendingOrderId,
      razorpayOrderId,
      razorpayOrderCurrency,
      orderNotes,
      normalizedCustomerSnapshot,
      cartSnapshot,
      appliedDiscountSnapshot,
      shippingFeeSnapshot,
      resolvedMethod,
    } = params;

    activeCheckoutSnapshotRef.current = {
      orderId: pendingOrderId,
      method: resolvedMethod,
      isPartialCod,
      customer: normalizedCustomerSnapshot,
      cart: cartSnapshot,
      shippingFee: shippingFeeSnapshot,
      discount: appliedDiscountSnapshot,
    };

    savePendingRazorpayCheckout({
      pendingOrderId,
      orderId: pendingOrderId,
      razorpayOrderId,
      order_id: razorpayOrderId,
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
      const callbackBase = (API_BASE || window.location.origin).replace(/\/+$/, '');
      const callbackUrl = `${callbackBase}/api/razorpay/callback?return_origin=${encodeURIComponent(
        window.location.origin
      )}`;
      const cancelUrl = `${window.location.origin}/?payment_failed=cancelled`;
      const description = isPartialCod
        ? `Partial COD ₹150 Token Advance · ${pendingOrderId}`
        : `Genuine Spare Parts Order · ${pendingOrderId}`;

      const form = document.createElement('form');
      form.method = 'POST';
      form.action = RAZORPAY_HOSTED_CHECKOUT_URL;
      form.target = '_self';
      form.style.display = 'none';

      const appendField = (name: string, value: string) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
      };

      // Never include the key secret — only the public key_id and server-created order_id.
      appendField('key_id', razorpayKeyId);
      appendField('order_id', razorpayOrderId);
      appendField('amount', String(amountInPaise));
      appendField('currency', razorpayOrderCurrency || 'INR');
      appendField('name', 'SAHAJ CAPITAL AUTOMOBILE');
      appendField('description', description);
      appendField('prefill[name]', normalizedCustomerSnapshot.fullName.trim());
      appendField('prefill[email]', normalizedCustomerSnapshot.email.trim());
      appendField('prefill[contact]', contactNumber);

      Object.entries(orderNotes).slice(0, 15).forEach(([k, v]) => {
        const trimmedVal = String(v ?? '').trim().slice(0, 256);
        if (trimmedVal) {
          appendField(`notes[${k}]`, trimmedVal);
        }
      });

      appendField('callback_url', callbackUrl);
      appendField('cancel_url', cancelUrl);
      appendField('redirect', 'true');
      appendField('webview_intent', 'true');
      appendField('theme[color]', '#dc2626');

      clearBeforeUnloadHandlers();
      document.body.appendChild(form);
      form.submit();
    } catch {
      setPaymentBusy(false);
      setPaymentError(
        'Unable to redirect to Razorpay Hosted Checkout. Please retry or contact us on WhatsApp at 95489 84717.'
      );
    }
  };

  const launchRazorpayCheckout = (
    RazorpayCtor: NonNullable<RazorpayWindow['Razorpay']>,
    params: {
      isPartialCod: boolean;
      amountInPaise: number;
      payableNowInRupees: number;
      contactNumber: string;
      pendingOrderId: string;
      razorpayOrderId: string;
      razorpayOrderCurrency: string;
      orderNotes: Record<string, string>;
      normalizedCustomerSnapshot: ShippingAddress;
      cartSnapshot: typeof cart;
      appliedDiscountSnapshot: number;
      shippingFeeSnapshot: number;
      resolvedMethod: 'Online (Razorpay)' | 'Partial COD';
    }
  ) => {
    const {
      isPartialCod,
      amountInPaise,
      payableNowInRupees,
      contactNumber,
      pendingOrderId,
      razorpayOrderId,
      razorpayOrderCurrency,
      orderNotes,
      normalizedCustomerSnapshot,
      cartSnapshot,
      appliedDiscountSnapshot,
      shippingFeeSnapshot,
      resolvedMethod,
    } = params;

    // Keep full checkout payload in React ref AND module memory (plus localStorage pending_razorpay_order) so mobile UPI app-switch reload never loses it
    activeCheckoutSnapshotRef.current = {
      orderId: pendingOrderId,
      method: resolvedMethod,
      isPartialCod,
      customer: normalizedCustomerSnapshot,
      cart: cartSnapshot,
      shippingFee: shippingFeeSnapshot,
      discount: appliedDiscountSnapshot,
    };

    savePendingRazorpayCheckout({
      pendingOrderId,
      orderId: pendingOrderId,
      razorpayOrderId,
      order_id: razorpayOrderId,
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
      const baseRazorpayOptions: Record<string, unknown> = {
        key: razorpayKeyId,
        amount: amountInPaise,
        currency: razorpayOrderCurrency || 'INR',
        order_id: razorpayOrderId,
        name: 'SAHAJ CAPITAL AUTOMOBILE',
        description: isPartialCod
          ? `Partial COD ₹150 Token Advance · ${pendingOrderId}`
          : `Genuine Spare Parts Order · ${pendingOrderId}`,
        redirect: false,
        retry: {
          enabled: true,
          max_count: 4,
        },
        notes: orderNotes,
        prefill: {
          name: normalizedCustomerSnapshot.fullName.trim(),
          email: normalizedCustomerSnapshot.email.trim(),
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
        modal: {
          confirm_close: false,
          escape: true,
          handleback: false,
          backdropclose: false,
          ondismiss: () => {
            setIsRazorpayPopupOpen(false);
            forceCleanupRazorpayOverlay();
            if (paymentHandledRef.current) {
              setPaymentBusy(false);
              return;
            }
            setPaymentBusy(false);
            // Keep pending_razorpay_order & sca_active_order_id intact when a Razorpay order ID exists,
            // because mobile UPI apps (e.g. Paytm) can capture payment even if Chrome crashes/dismisses the frame.
            // Hand off to the parent confirming flow to verify real status with the server before showing retry.
            if (razorpayOrderId && onRazorpayDismissed) {
              onRazorpayDismissed(razorpayOrderId, pendingOrderId);
              return;
            }
            if (razorpayOrderId) {
              return;
            }
            activeCheckoutSnapshotRef.current = null;
            clearActiveOrderId();
            clearPendingRazorpayCheckout();
            setPaymentError(
              isPartialCod
                ? '₹150 token advance payment was cancelled. No COD order was placed — please complete the ₹150 token payment or choose Full Prepaid Online.'
                : 'Payment was cancelled before completion. No order was placed — you can retry or select Partial COD (₹150 advance).'
            );
          },
        },
        handler: async (response: RazorpayPaymentSuccessResponse) => {
          const paymentId = (response?.razorpay_payment_id || '').trim();
          const returnedOrderId = (response?.razorpay_order_id || razorpayOrderId || '').trim();
          const signature = (response?.razorpay_signature || '').trim();
          const snap = activeCheckoutSnapshotRef.current;
          const finalOrderId = snap?.orderId || pendingOrderId;
          const finalMethod = snap?.method || resolvedMethod;
          const finalIsPartial = snap ? snap.isPartialCod : isPartialCod;
          const finalCustomer = snap?.customer || normalizedCustomerSnapshot;
          const finalCart = snap?.cart || cartSnapshot;
          const finalShipping = snap ? snap.shippingFee : shippingFeeSnapshot;
          const finalDiscount = snap ? snap.discount : appliedDiscountSnapshot;
          const finalSubtotal = finalCart.reduce((acc, item) => acc + item.part.price * item.quantity, 0);
          const finalTotal = Math.max(0, finalSubtotal - finalDiscount + finalShipping);
          const finalPaidAmount = finalIsPartial ? PARTIAL_COD_ADVANCE_AMOUNT : finalTotal;

          try {
            setIsRazorpayPopupOpen(false);
            unlockMobileScrollAfterRazorpay();
            if (paymentHandledRef.current) return;
            if (!paymentId) {
              setPaymentBusy(false);
              setPaymentError(
                'Payment confirmation did not include a Razorpay Payment ID. Please try again or contact support at 95489 84717.'
              );
              return;
            }

            // Immediately persist confirmation slip to sessionStorage (`sahaj_last_paid_order`)
            // and update URL (`?payment_success=1&orderId=...`) BEFORE any async calls
            // so even an instant mobile browser tab reload still displays CheckoutSuccessView.
            saveLastPaidOrderToSession({
              orderId: finalOrderId,
              paymentId,
              amount: finalPaidAmount,
              total: finalTotal,
              subtotal: finalSubtotal,
              discount: finalDiscount,
              shippingFee: finalShipping,
              paymentMethod: finalMethod,
              paymentMode: finalIsPartial ? 'Partial COD' : 'Full Prepaid',
              paymentStatus: finalIsPartial ? 'Partial Paid' : 'Paid',
              advancePaid: finalPaidAmount,
              codBalanceDue: finalIsPartial ? Math.max(0, finalTotal - finalPaidAmount) : 0,
              refundDueIfAny: finalIsPartial ? Math.max(0, finalPaidAmount - finalTotal) : 0,
              customerName: finalCustomer.fullName || 'Valued Customer',
              customerPhone: finalCustomer.phone,
              customerEmail: finalCustomer.email,
              customerStreet: finalCustomer.street,
              customerCity: finalCustomer.city,
              customerState: finalCustomer.state,
              customerPincode: finalCustomer.pincode,
              items: finalCart.map((item) => ({
                id: item.part.id,
                name: item.part.name,
                partNumber: item.part.partNumber,
                price: item.part.price,
                quantity: item.quantity,
              })),
              timestamp: Date.now(),
            });
            setPaymentSuccessUrlParams(finalOrderId);

            setIsVerifyingPayment(true);

            // Verify Razorpay HMAC-SHA256 signature on backend (bounded timeout so cold Render never blocks a paid customer)
            if (returnedOrderId && signature) {
              const verification = await verifyBackendRazorpayPayment(
                {
                  razorpay_order_id: returnedOrderId,
                  razorpay_payment_id: paymentId,
                  razorpay_signature: signature,
                },
                6500
              );
              if (
                verification.notifications?.emailSent ||
                verification.notifications?.customerEmailSent ||
                verification.notifications?.ownerEmailSent
              ) {
                markOrderEmailSent(finalOrderId, {
                  customerSent: verification.notifications?.customerEmailSent,
                  ownerSent: verification.notifications?.ownerEmailSent,
                });
              }
              if (!verification.verified && !verification.networkError) {
                clearLastPaidOrderFromSession();
                clearPaymentSuccessUrlParams();
                setPaymentBusy(false);
                setPaymentError(
                  verification.error ||
                    'Payment signature verification failed. If money was deducted, please contact support at 95489 84717.'
                );
                return;
              }
            }

            paymentHandledRef.current = true;
            markPendingRazorpayCaptured(paymentId, finalOrderId);

            // Save confirmed order in Firestore, clear cart, trigger SMS/email confirmation,
            // and lock modal on CheckoutSuccessView (Payment Confirmation Slip & Order ID).
            await finalizeConfirmedPayment({
              orderId: finalOrderId,
              paymentId,
              method: finalMethod,
              isPartialCod: finalIsPartial,
              customerSnapshot: finalCustomer,
              cartSnapshot: finalCart,
              shippingFeeSnapshot: finalShipping,
              discountSnapshot: finalDiscount,
            });
          } catch (err) {
            console.error('[RazorpayHandler] Error finalizing order:', err);
            setIsRazorpayPopupOpen(false);
            unlockMobileScrollAfterRazorpay();
            setPaymentBusy(false);
            setPaymentFallbackAlert({
              paymentId: paymentId || 'Captured (Check UPI App)',
              orderId: finalOrderId,
              message:
                'Your payment succeeded, but your browser experienced a brief sync hiccup. Please save your Payment ID below or tap WhatsApp Support — your order is safe with us.',
            });
          }
        },
      };

      destroyRazorpayInstance();
      const rzp = new RazorpayCtor(baseRazorpayOptions);
      rzpInstanceRef.current = rzp;

      // NOTE: Do NOT mark paymentHandledRef = true or clear the snapshot on payment.failed,
      // because Razorpay keeps the modal open so the customer can retry UPI/Paytm immediately
      // and trigger handler(response) on the retry!
      const handlePaymentFailed = (failureResponse: RazorpayPaymentFailedResponse) => {
        if (paymentHandledRef.current) return;
        const reason = failureResponse?.error?.description?.trim();
        setPaymentError(
          reason
            ? `Payment attempt failed: ${reason}. You can retry inside the payment popup or try another UPI app.`
            : 'Payment attempt was declined. You can retry inside the payment popup or try another UPI app.'
        );
      };
      rzpFailedListenerRef.current = handlePaymentFailed;
      rzp.on('payment.failed', handlePaymentFailed);

      // Immediately clear any active beforeunload handler right before calling rzp.open()
      clearBeforeUnloadHandlers();
      setIsRazorpayPopupOpen(true);
      rzp.open();
      onRazorpayOpened?.(razorpayOrderId, pendingOrderId);
    } catch {
      setIsRazorpayPopupOpen(false);
      activeCheckoutSnapshotRef.current = null;
      clearActiveOrderId();
      clearPendingRazorpayCheckout();
      setPaymentBusy(false);
      setPaymentError(
        'Unable to open Razorpay Checkout. Please retry or contact us on WhatsApp at 95489 84717.'
      );
    }
  };

  const handleExecutePayment = async () => {
    if (isProcessing) return;
    setPaymentError(null);
    setPaymentFallbackAlert(null);

    const isPartialCod = paymentMethod === 'Partial COD';
    if (!razorpayKeyId) {
      setPaymentError('Payment gateway is temporarily unavailable. Please contact support or try again shortly.');
      return;
    }

    const payableNowInRupees = isPartialCod ? PARTIAL_COD_ADVANCE_AMOUNT : grandTotal;
    const amountInPaise = Math.round(payableNowInRupees * 100);
    if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
      setPaymentError('Payable amount must be greater than ₹0 to proceed.');
      return;
    }

    paymentHandledRef.current = false;
    // Immediately disable beforeunload prompts & pause heavy background tasks BEFORE Step A & Razorpay
    clearBeforeUnloadHandlers();
    setPaymentBusy(true);

    const phoneDigits = extractIndianMobileDigits(customer.phone);
    const contactNumber =
      normalizePhoneToE164(customer.phone) || (phoneDigits.length === 10 ? `+91${phoneDigits}` : '');
    const pendingOrderId = resumedDraftOrderIdRef.current || generateCheckoutOrderId();
    const normalizedCustomerSnapshot: ShippingAddress = {
      ...customer,
      phone: contactNumber || customer.phone.trim(),
    };
    const cartSnapshot = effectiveCart.map((item) => ({ ...item }));
    const appliedDiscountSnapshot = isPartialCod ? 0 : activePrepaidDiscount;
    const shippingFeeSnapshot = shippingFee;
    const resolvedMethod: 'Online (Razorpay)' | 'Partial COD' = isPartialCod
      ? 'Partial COD'
      : 'Online (Razorpay)';

    // Step A (Pre-Save Draft Order): Save sanitized 'Pending Payment' document to Firestore
    // and create a server-side Razorpay Order (payment_capture: 1) in parallel BEFORE opening Razorpay.
    const draftPromise = Promise.race([
      createDraftOrderRef.current({
        orderId: pendingOrderId,
        customer: normalizedCustomerSnapshot,
        paymentMethod: resolvedMethod,
        shippingFeeOverride: shippingFeeSnapshot,
        discountOverride: appliedDiscountSnapshot,
        cartOverride: cartSnapshot,
      }),
      new Promise((resolve) => window.setTimeout(resolve, 2200)),
    ]).catch((draftErr) => {
      console.warn('[Checkout] Draft pre-save notice (continuing to Razorpay):', draftErr);
    });

    const itemsSummary = cartSnapshot
      .map((item) => `${item.quantity}x ${item.part.name}`)
      .join(', ')
      .slice(0, 240);

    const razorpayOrderNotes: Record<string, string> = {
      order_id: pendingOrderId,
      order_doc_id: pendingOrderId,
      customer_name: normalizedCustomerSnapshot.fullName.trim().slice(0, 100),
      customer_phone: contactNumber,
      customer_email: normalizedCustomerSnapshot.email.trim().slice(0, 100),
      customer_address: normalizedCustomerSnapshot.street.trim().slice(0, 200),
      customer_city: normalizedCustomerSnapshot.city.trim().slice(0, 60),
      customer_state: normalizedCustomerSnapshot.state.trim().slice(0, 60),
      customer_pincode: normalizedCustomerSnapshot.pincode.trim().slice(0, 12),
      payment_method: resolvedMethod,
      items_summary: itemsSummary || 'Motorcycle Spare Parts',
      subtotal: String(Math.round(subtotal)),
      discount: String(Math.round(appliedDiscountSnapshot)),
      shipping_fee: String(Math.round(shippingFeeSnapshot)),
      total: String(Math.round(grandTotal)),
    };

    // Save lightweight pending order backup in localStorage BEFORE network/Razorpay calls
    // so mobile reloads or redirects never lose checkout details.
    savePendingRazorpayCheckout({
      pendingOrderId,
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

    const razorpayOrderPromise = createBackendRazorpayOrder({
      amountInPaise,
      receipt: pendingOrderId.slice(0, 40),
      notes: razorpayOrderNotes,
      orderId: pendingOrderId,
      name: normalizedCustomerSnapshot.fullName.trim(),
      phone: contactNumber || normalizedCustomerSnapshot.phone.trim(),
      email: normalizedCustomerSnapshot.email.trim(),
      address: normalizedCustomerSnapshot.street.trim(),
      city: normalizedCustomerSnapshot.city.trim(),
      state: normalizedCustomerSnapshot.state.trim(),
      pincode: normalizedCustomerSnapshot.pincode.trim(),
      bikeModel: normalizedCustomerSnapshot.bikeModel?.trim() || undefined,
      items: cartSnapshot.map((item) => ({
        id: item.part.id,
        name: item.part.name,
        partNumber: item.part.partNumber,
        price: item.part.price,
        quantity: item.quantity,
        imageUrl:
          typeof item.part.imageUrl === 'string' && item.part.imageUrl.trim().startsWith('data:')
            ? ''
            : item.part.imageUrl,
      })),
      subtotal: Math.round(subtotal),
      discount: Math.round(appliedDiscountSnapshot),
      shippingFee: Math.round(shippingFeeSnapshot),
      totalAmount: Math.round(grandTotal),
      paymentMode: resolvedMethod,
    });

    const [, razorpayOrderRes] = await Promise.all([draftPromise, razorpayOrderPromise]);

    if (!razorpayOrderRes.ok) {
      clearActiveOrderId();
      setPaymentBusy(false);
      setPaymentError(razorpayOrderRes.error);
      return;
    }

    const launchParams = {
      isPartialCod,
      amountInPaise: razorpayOrderRes.amount,
      payableNowInRupees,
      contactNumber,
      pendingOrderId,
      razorpayOrderId: razorpayOrderRes.id,
      razorpayOrderCurrency: razorpayOrderRes.currency,
      orderNotes: razorpayOrderNotes,
      normalizedCustomerSnapshot,
      cartSnapshot,
      appliedDiscountSnapshot,
      shippingFeeSnapshot,
      resolvedMethod,
    };

    // Mobile: bypass checkout.js / Razorpay iframe completely and submit a top-level POST form
    if (isMobileBrowser()) {
      submitMobileHostedRazorpayForm(launchParams);
      return;
    }

    const existingRazorpayCtor = (window as unknown as RazorpayWindow).Razorpay;
    if (existingRazorpayCtor) {
      launchRazorpayCheckout(existingRazorpayCtor, launchParams);
      return;
    }

    // Fallback: load checkout.js on demand on desktop if preload has not finished yet
    const loaded = await loadRazorpayCheckoutScript();
    const RazorpayCtor = (window as unknown as RazorpayWindow).Razorpay;
    if (!loaded || !RazorpayCtor) {
      setPaymentBusy(false);
      setPaymentError(
        'Could not load Razorpay Checkout. Please check your internet connection and try again.'
      );
      return;
    }
    launchRazorpayCheckout(RazorpayCtor, launchParams);
  };

  const activeConfirmedOrder = createdOrder || recoveredOrder;
  const effectiveStep: 'auth' | 'details' | 'payment' | 'success' = activeConfirmedOrder
    ? 'success'
    : step;
  const isRazorpayOverlayActive = isRazorpayPopupOpen && effectiveStep === 'payment';

  const isPartialCodSelected = paymentMethod === 'Partial COD';
  const hasRazorpayKey = razorpayKeyId.trim().length > 0;
  const totalCartQty = effectiveCart.reduce((s, i) => s + i.quantity, 0);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 transition-opacity ${
        isRazorpayOverlayActive
          ? 'opacity-0 pointer-events-none'
          : 'bg-black/60 opacity-100'
      }`}
    >
      <div className="relative w-full max-w-xl h-[100dvh] sm:h-auto sm:max-h-[92dvh] bg-white border-0 sm:border border-slate-200 rounded-none sm:rounded-2xl md:shadow-2xl overflow-hidden flex flex-col">
        {/* Compact Sticky Header with Logo, Step Progress & Always-Visible Close Button */}
        <div className="shrink-0 px-3.5 py-2.5 sm:px-4 sm:py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                  {effectiveStep === 'auth' && 'Customer Login'}
                  {effectiveStep === 'details' && 'Delivery & Payment Mode'}
                  {effectiveStep === 'payment' && 'Confirm & Pay'}
                  {effectiveStep === 'success' && 'Order Confirmed'}
                </h2>
                <p className="text-[11px] text-slate-500 truncate">
                  {effectiveStep === 'auth' && 'Quick sign-in to book genuine parts'}
                  {effectiveStep === 'details' && `${totalCartQty} item${totalCartQty === 1 ? '' : 's'} · Pan-India delivery`}
                  {effectiveStep === 'payment' && `${customer.city || 'India'}${customer.pincode ? ` - ${customer.pincode}` : ''} · Secure Razorpay`}
                  {effectiveStep === 'success' && `Order ID: ${activeConfirmedOrder?.id}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCloseModal}
              aria-label="Close checkout"
              className="shrink-0 p-1.5 sm:p-2 bg-slate-200/80 hover:bg-red-600 text-slate-700 hover:text-white rounded-lg sm:rounded-xl transition-colors"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          {(effectiveStep === 'details' || effectiveStep === 'payment') && (
            <div className="mt-2 flex items-center gap-1.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => effectiveStep === 'payment' && setStep('details')}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full transition-colors ${
                  effectiveStep === 'details'
                    ? 'bg-red-600 text-white'
                    : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-pointer'
                }`}
              >
                <span>{effectiveStep === 'payment' ? '✓' : '1'}</span>
                <span>Details</span>
              </button>
              <div
                className={`h-0.5 flex-1 rounded-full ${
                  effectiveStep === 'payment' ? 'bg-red-500' : 'bg-slate-200'
                }`}
              />
              <span
                className={`flex items-center gap-1 px-2 py-0.5 rounded-full ${
                  effectiveStep === 'payment'
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-200/80 text-slate-500'
                }`}
              >
                <span>2</span>
                <span>Pay</span>
              </span>
              <div className="h-0.5 flex-1 rounded-full bg-slate-200" />
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-500">
                <span>3</span>
                <span>Done</span>
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* Visible Fallback Alert Banner if an unexpected error ever occurs inside Razorpay handler */}
          {paymentFallbackAlert && (
            <div className="m-4 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2.5 allow-text-select">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-extrabold">Payment Captured — Save Your Payment ID</p>
                  <p className="text-xs text-amber-900 leading-relaxed">{paymentFallbackAlert.message}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-white/90 border border-amber-200 rounded-lg p-2.5">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Order ID</span>
                  <span className="font-mono font-extrabold text-slate-900">{paymentFallbackAlert.orderId}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Razorpay Payment ID</span>
                    <span className="font-mono font-extrabold text-emerald-700 break-all">
                      {paymentFallbackAlert.paymentId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        navigator.clipboard?.writeText(paymentFallbackAlert.paymentId);
                        setCopiedFallbackPid(true);
                        window.setTimeout(() => setCopiedFallbackPid(false), 2000);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-red-600 transition-colors cursor-pointer"
                  >
                    {copiedFallbackPid ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <a
                  href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(
                    `Namaste Sahaj Capital Automobile, my payment succeeded.\nOrder ID: ${paymentFallbackAlert.orderId}\nPayment ID: ${paymentFallbackAlert.paymentId}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  Share on WhatsApp (95489 84717)
                </a>
              </div>
            </div>
          )}

          {/* STEP 0: CUSTOMER LOGIN / GUEST MOBILE CHECKOUT */}
          {effectiveStep === 'auth' && (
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
          {effectiveStep === 'details' && (
            <CheckoutAddressStep
              currentUser={currentUser}
              cart={effectiveCart}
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
          {effectiveStep === 'payment' && (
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
              isVerifyingPayment={isVerifyingPayment}
              onBack={() => setStep('details')}
              onExecutePayment={handleExecutePayment}
            />
          )}

          {/* STEP 3: ORDER SUCCESS SCREEN */}
          {effectiveStep === 'success' && activeConfirmedOrder && (
            <CheckoutSuccessView
              order={activeConfirmedOrder}
              settings={settings}
              onClose={handleCloseModal}
              onOpenCustomerPortal={onOpenCustomerPortal}
              onViewInvoice={onViewInvoice}
            />
          )}
        </div>

        {/* Always-Visible Sticky Bottom Action Bar (Never buried below scroll or mobile keyboard) */}
        {effectiveStep === 'details' && (
          <div className="shrink-0 border-t border-slate-200 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500 leading-none">
                {isPartialCodSelected ? 'Pay Now (Token)' : 'Payable Total'}
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-base sm:text-lg font-black text-slate-900 tabular-nums leading-none">
                  ₹{(isPartialCodSelected ? PARTIAL_COD_ADVANCE_AMOUNT : grandTotal).toLocaleString('en-IN')}
                </span>
                {isPrepaidSelected && activePrepaidDiscount > 0 ? (
                  <span className="text-[10px] font-extrabold text-emerald-700 truncate">
                    Save ₹{activePrepaidDiscount.toLocaleString('en-IN')}
                  </span>
                ) : isPartialCodSelected ? (
                  <span className="text-[10px] font-semibold text-slate-500 truncate">
                    of ₹{grandTotal.toLocaleString('en-IN')}
                  </span>
                ) : null}
              </div>
            </div>

            <button
              type="submit"
              form="checkout-address-form"
              className={`shrink-0 px-4 sm:px-6 py-2.5 text-white font-extrabold text-xs sm:text-sm rounded-xl transition-all flex items-center gap-1.5 shadow-md active:scale-[0.98] cursor-pointer ${
                isPrepaidSelected
                  ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                  : 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
              }`}
            >
              <span>
                {isPartialCodSelected ? 'Continue (₹150 COD)' : 'Continue to Pay'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}

        {effectiveStep === 'payment' && (
          <div className="shrink-0 border-t border-slate-200 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setStep('details')}
                disabled={isProcessing}
                className="shrink-0 px-2.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors disabled:opacity-50"
              >
                ← Back
              </button>
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500 leading-none">
                  {isPartialCodSelected ? 'Token Advance' : 'Pay Now'}
                </span>
                <span className="text-base sm:text-lg font-black text-red-600 tabular-nums leading-tight block">
                  ₹{(isPartialCodSelected ? PARTIAL_COD_ADVANCE_AMOUNT : grandTotal).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={isProcessing || !hasRazorpayKey}
              onClick={handleExecutePayment}
              className={`shrink-0 px-4 sm:px-6 py-2.5 text-white font-black text-xs sm:text-sm rounded-xl transition-all flex items-center gap-1.5 shadow-md active:scale-[0.98] disabled:opacity-50 cursor-pointer ${
                isPartialCodSelected
                  ? 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
                  : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
              }`}
            >
              {isVerifyingPayment ? (
                <span>Verifying...</span>
              ) : isProcessing ? (
                <span>Opening...</span>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {isPartialCodSelected
                      ? 'Pay ₹150 & Confirm'
                      : `Pay ₹${grandTotal.toLocaleString('en-IN')}`}
                  </span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
