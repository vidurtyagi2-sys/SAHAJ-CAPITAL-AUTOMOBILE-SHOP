import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { ShippingAddress, Order } from '../types';
import { BrandLogo } from './BrandLogo';
import { checkDelhiveryServiceability, DelhiveryServiceabilityResult } from '../utils/delhiveryApi';
import { estimateDeliveryByPincode } from '../utils/shippingEstimator';
import {
  sendOrderConfirmationWebhook,
  normalizePhoneToE164,
  formatPhoneForCheckoutInput,
} from '../utils/orderWebhook';
import { sendOrderConfirmationEmail } from '../utils/orderEmail';
import { X } from 'lucide-react';
import { CheckoutAuthStep } from './checkout/CheckoutAuthStep';
import { CheckoutAddressStep } from './checkout/CheckoutAddressStep';
import { CheckoutPaymentStep } from './checkout/CheckoutPaymentStep';
import { CheckoutSuccessView } from './checkout/CheckoutSuccessView';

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
    state: currentUser?.state || 'Uttar Pradesh',
    pincode: currentUser?.pincode || deliveryPincode || '',
    bikeModel:
      currentUser?.bikeModel ||
      (selectedBike ? `${selectedBike.brand} ${selectedBike.model}` : 'Royal Enfield Classic 350'),
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [pincodeCheckLoading, setPincodeCheckLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState<DelhiveryServiceabilityResult | null>(null);

  // Dynamic Payment Settings from StoreSettings (COD & UPI QR default ON, Razorpay default OFF)
  const enableUpiQr = settings.enableUpiQr !== false;
  const enableRazorpay = settings.enableRazorpay === true;
  const enableCod = settings.enableCod !== false || (!enableUpiQr && !enableRazorpay);
  const razorpayKeyId = (settings.razorpayKeyId || '').trim();

  const resolveEnabledMethod = (pref: 'prepaid' | 'cod'): Order['paymentMethod'] => {
    if (pref === 'cod' && enableCod) return 'cod';
    if (enableUpiQr) return 'upi';
    if (enableRazorpay) return 'razorpay';
    return 'cod';
  };

  // Payment coordination state
  const [paymentMethod, setPaymentMethod] = useState<Order['paymentMethod']>(() =>
    resolveEnabledMethod(preferredPaymentType)
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [utrNumber, setUtrNumber] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);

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
      errors.phone = 'Valid mobile number with +91 required (e.g. +91 9876543210)';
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

  const finalizePlacedOrder = (method: Order['paymentMethod'], transactionRef?: string) => {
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
      activePrepaidDiscount
    );

    setIsProcessing(false);
    setUtrNumber('');
    setPaymentError(null);
    setCreatedOrder(newOrder);
    setStep('success');
    onOrderSuccess(newOrder);

    // Automatically trigger Make.com webhook & EmailJS order confirmation email in the background
    sendOrderConfirmationWebhook(newOrder);
    void sendOrderConfirmationEmail(newOrder);
  };

  const loadRazorpayCheckoutScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(true), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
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

    if (paymentMethod === 'razorpay') {
      if (!enableRazorpay || !razorpayKeyId) {
        setPaymentError('Razorpay is not configured yet. Please select another payment method.');
        return;
      }
      setIsProcessing(true);
      const loaded = await loadRazorpayCheckoutScript();
      const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (evt: string, cb: (res: unknown) => void) => void } }).Razorpay;
      if (!loaded || !RazorpayCtor) {
        setIsProcessing(false);
        setPaymentError('Could not load Razorpay Checkout. Please check your internet connection or use UPI QR / COD.');
        return;
      }
      try {
        const rzp = new RazorpayCtor({
          key: razorpayKeyId,
          amount: Math.round(grandTotal * 100),
          currency: 'INR',
          name: settings.storeName || 'Sahaj Capital Automobile',
          description: `Spare Parts Booking (${cart.reduce((s, i) => s + i.quantity, 0)} items)`,
          prefill: {
            name: customer.fullName,
            email: customer.email || settings.email,
            contact: customer.phone.replace(/\D/g, '').slice(-10),
          },
          theme: { color: '#dc2626' },
          handler: (response: { razorpay_payment_id?: string }) => {
            const ref = response?.razorpay_payment_id
              ? `RZP: ${response.razorpay_payment_id}`
              : `RZP: ${Date.now()}`;
            finalizePlacedOrder('razorpay', ref);
          },
          modal: {
            ondismiss: () => {
              setIsProcessing(false);
            },
          },
        });
        rzp.on('payment.failed', () => {
          setIsProcessing(false);
          setPaymentError('Razorpay payment was cancelled or failed. You can retry or switch payment mode.');
        });
        rzp.open();
      } catch {
        setIsProcessing(false);
        setPaymentError('Unable to launch Razorpay Checkout. Please verify the Razorpay Key ID in Admin Settings.');
      }
      return;
    }

    // COD flow
    setIsProcessing(true);
    setTimeout(() => finalizePlacedOrder('cod', undefined), 700);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Header with Sahaj Capital Automobile Logo */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                {step === 'auth' && 'Customer Login for Booking'}
                {step === 'details' && 'Step 1: Shipping & Delivery Details'}
                {step === 'payment' && 'Step 2: Payment & Booking Confirmation'}
                {step === 'success' && 'Booking Confirmed Successfully!'}
              </h2>
              <p className="text-xs text-slate-500">
                {step === 'auth' && 'Log in with your email or mobile to book motorcycle parts'}
                {step === 'details' && 'Confirm your shipping address in Ghaziabad or across India'}
                {step === 'payment' && 'Official Google Pay QR, Instant UPI or Cash on Delivery'}
                {step === 'success' && `Order ID: ${createdOrder?.id} · Track anytime in your account`}
              </p>
            </div>
          </div>
          {step !== 'success' && (
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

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
            onClose={onClose}
            onOpenCustomerPortal={onOpenCustomerPortal}
          />
        )}
      </div>
    </div>
  );
};
