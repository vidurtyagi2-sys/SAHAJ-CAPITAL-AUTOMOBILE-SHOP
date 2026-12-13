import React, { useState, useRef } from 'react';
import {
  RotateCcw,
  CheckCircle2,
  Copy,
  Check,
  Search,
  Phone,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  ArrowRight,
  Clock,
  IndianRupee,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BUSINESS_DETAILS } from '../data/policiesData';
import { Order, ReturnReason, ReturnRequest, ReturnRequestType } from '../types';

const REASON_OPTIONS: Array<{ value: ReturnReason; label: string; hint: string }> = [
  {
    value: 'wrong_fit',
    label: "Part doesn't fit my bike",
    hint: 'Covered — free replacement or full refund',
  },
  {
    value: 'damaged',
    label: 'Damaged or defective product arrived',
    hint: 'Covered — free replacement or full refund',
  },
  {
    value: 'wrong_item',
    label: 'Wrong product delivered',
    hint: 'Covered — free replacement or full refund',
  },
  {
    value: 'missing_item',
    label: 'Missing item / accessory in box',
    hint: 'Covered — quick resolution after verification',
  },
  {
    value: 'ordered_wrong_part',
    label: 'Ordered the wrong part by mistake',
    hint: 'We still accept it — shipping & handling deducted from refund',
  },
];

const STATUS_BADGE: Record<
  ReturnRequest['status'],
  { label: string; className: string; stepIndex: number }
> = {
  review: {
    label: 'Under Review',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    stepIndex: 0,
  },
  approved: {
    label: 'Approved',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
    stepIndex: 1,
  },
  refunded: {
    label: 'Refund Processed',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    stepIndex: 2,
  },
  rejected: {
    label: 'Not Eligible / Closed',
    className: 'bg-red-50 text-red-700 border-red-200',
    stepIndex: 0,
  },
};

export const ReturnsExchangesSection: React.FC = () => {
  const { settings, orders, currentUser, returnRequests, submitReturnRequest } = useStore();

  const formCardRef = useRef<HTMLDivElement>(null);
  const orderInputRef = useRef<HTMLInputElement>(null);

  const storeName = settings.storeName?.trim() || BUSINESS_DETAILS.businessName;
  const returnAddress =
    settings.rtoAddress?.trim() ||
    settings.warehouseAddress?.trim() ||
    BUSINESS_DETAILS.rtoAddress;
  const supportPhone = settings.phone?.trim() || BUSINESS_DETAILS.supportPhone;
  const phoneDigits = supportPhone.replace(/\D/g, '').slice(-10) || BUSINESS_DETAILS.phoneDigits;
  const rawWa = (settings.whatsapp || '').replace(/\D/g, '');
  const whatsappDigits = rawWa.length >= 10 ? rawWa : BUSINESS_DETAILS.whatsappDigits;

  const fullCopyAddress = `${storeName}\n${returnAddress}\nPhone: ${supportPhone}`;

  const [copiedAddress, setCopiedAddress] = useState(false);

  // Step 1: Find your order
  const [orderNumberInput, setOrderNumberInput] = useState('');
  const [contactInput, setContactInput] = useState(currentUser?.phone || currentUser?.email || '');
  const [lookupDone, setLookupDone] = useState(false);
  const [matchedOrder, setMatchedOrder] = useState<Order | null>(null);
  const [lookupError, setLookupError] = useState('');

  // Step 2: Return details
  const [customerName, setCustomerName] = useState(currentUser?.name || '');
  const [requestType, setRequestType] = useState<ReturnRequestType>('return');
  const [reason, setReason] = useState<ReturnReason>('wrong_fit');
  const [itemDetails, setItemDetails] = useState('');
  const [refundUpiOrBank, setRefundUpiOrBank] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<ReturnRequest | null>(null);

  const handleCopyAddress = () => {
    navigator.clipboard?.writeText(fullCopyAddress);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2500);
  };

  const handleScrollToForm = () => {
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      orderInputRef.current?.focus();
    }, 350);
  };

  const handleFindOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setFormError('');

    const cleanOrder = orderNumberInput.trim().replace(/^#/, '');
    const cleanContact = contactInput.trim();

    if (!cleanOrder) {
      setLookupError('Please enter your Order Number (e.g. SCA-ORD-1001 or #498196).');
      return;
    }
    if (cleanContact.length < 4) {
      setLookupError('Please enter the email address or 10-digit phone number you ordered with.');
      return;
    }

    const normOrder = cleanOrder.toLowerCase();
    const contactLower = cleanContact.toLowerCase();
    const contactDigits = cleanContact.replace(/\D/g, '').slice(-10);

    const found = orders.find((ord) => {
      const ordIdNorm = ord.id.replace(/^#/, '').trim().toLowerCase();
      const invNorm = (ord.invoiceNumber || '').replace(/^#/, '').trim().toLowerCase();
      const idMatches =
        ordIdNorm === normOrder ||
        ordIdNorm.endsWith(normOrder) ||
        (invNorm && (invNorm === normOrder || invNorm.endsWith(normOrder)));

      if (!idMatches) return false;

      const ordEmail = (ord.customer.email || '').trim().toLowerCase();
      const ordPhone = (ord.customer.phone || '').replace(/\D/g, '').slice(-10);
      const emailMatches = Boolean(ordEmail && contactLower.includes('@') && ordEmail === contactLower);
      const phoneMatches = Boolean(contactDigits.length >= 6 && ordPhone && ordPhone.endsWith(contactDigits));
      return emailMatches || phoneMatches;
    });

    setMatchedOrder(found || null);
    setLookupDone(true);
    setSubmittedRequest(null);

    if (found) {
      setCustomerName(found.customer.fullName || customerName);
      const summary = found.items.map((it) => `${it.name} (x${it.quantity})`).join(', ');
      setItemDetails(summary);
    } else if (!customerName && currentUser?.name) {
      setCustomerName(currentUser.name);
    }
  };

  const handleSubmitReturn = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanOrder = orderNumberInput.trim().replace(/^#/, '');
    const cleanContact = contactInput.trim();

    if (!cleanOrder || !cleanContact) {
      setFormError('Order number and email/phone are required.');
      return;
    }
    if (!customerName.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!itemDetails.trim()) {
      setFormError('Please enter the spare part name or item you want to return/exchange.');
      return;
    }

    setSubmitting(true);
    const isEmail = cleanContact.includes('@');
    const digitsOnly = cleanContact.replace(/\D/g, '');

    const created = submitReturnRequest({
      orderNumber: matchedOrder ? matchedOrder.id : cleanOrder,
      customerName: customerName.trim(),
      contact: cleanContact,
      email: isEmail ? cleanContact.toLowerCase() : matchedOrder?.customer.email || currentUser?.email,
      phone: !isEmail && digitsOnly.length >= 6 ? cleanContact : matchedOrder?.customer.phone || currentUser?.phone,
      requestType,
      reason,
      itemDetails: itemDetails.trim(),
      refundUpiOrBank: refundUpiOrBank.trim() || undefined,
      customerNotes: customerNotes.trim() || undefined,
    });

    setTimeout(() => {
      setSubmitting(false);
      setSubmittedRequest(created);
    }, 250);
  };

  const handleStartAnother = () => {
    setSubmittedRequest(null);
    setLookupDone(false);
    setMatchedOrder(null);
    setOrderNumberInput('');
    setItemDetails('');
    setCustomerNotes('');
    setRefundUpiOrBank('');
    setLookupError('');
    setFormError('');
  };

  const activeStageIndex = submittedRequest
    ? STATUS_BADGE[submittedRequest.status].stepIndex
    : lookupDone
      ? 0
      : -1;

  return (
    <section
      id="returns-exchanges-section"
      className="py-10 sm:py-14 bg-[#fafbfc] w-full max-w-full overflow-x-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Hero Banner */}
        <div className="bg-slate-950 text-white rounded-2xl border border-slate-800 shadow-sm p-6 sm:p-10 relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-red-600/15 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-300 text-xs font-bold tracking-wide uppercase">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>10-day easy returns</span>
            </span>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight text-white">
              Wrong fit or damaged?{' '}
              <span className="text-red-500">Covered.</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Raise your request within 10 days of delivery — the whole thing takes under two minutes.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleScrollToForm}
                className="inline-flex items-center gap-2 px-5 py-3 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-red-600/25 transition-all active:scale-95 cursor-pointer"
              >
                <span>Start a return</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href={`tel:+91${phoneDigits}`}
                className="inline-flex items-center gap-2 px-4 py-3 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs sm:text-sm font-semibold rounded-xl transition-colors"
              >
                <Phone className="w-4 h-4 text-emerald-400" />
                <span>Free Fitment Call: {supportPhone}</span>
              </a>
            </div>
          </div>
        </div>

        {/* Interactive Return / Exchange Portal Card */}
        <div
          ref={formCardRef}
          className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-8 scroll-mt-24"
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 pb-6 border-b border-slate-200">
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Returns, sorted in minutes.
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Start a return or exchange in about two minutes.
              </p>
            </div>

            {/* 3-Step Visual Progress: Review -> Approved -> Refund */}
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto pb-1 sm:pb-0">
              {[
                { key: 'review', label: 'Review', icon: Clock },
                { key: 'approved', label: 'Approved', icon: CheckCircle2 },
                { key: 'refund', label: 'Refund', icon: IndianRupee },
              ].map((step, idx) => {
                const Icon = step.icon;
                const isActive = activeStageIndex >= idx;
                const isCurrent = activeStageIndex === idx;
                return (
                  <React.Fragment key={step.key}>
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                        isCurrent
                          ? 'bg-red-600 text-white border-red-600 shadow-xs'
                          : isActive
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{step.label}</span>
                    </div>
                    {idx < 2 && (
                      <ArrowRight className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {submittedRequest ? (
            /* Confirmation View */
            <div className="py-6 space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-emerald-950">
                        Return Request Submitted!
                      </h3>
                      <p className="text-xs text-emerald-800">
                        Our team at {storeName} has received your request and it is now visible in our Admin Panel for review.
                      </p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-lg bg-white border border-emerald-300 text-xs font-mono font-extrabold text-emerald-800">
                    ID: {submittedRequest.id}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                  <div className="bg-white/90 rounded-lg border border-emerald-200/80 p-3">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Order Number</span>
                    <span className="font-mono font-bold text-slate-900">#{submittedRequest.orderNumber}</span>
                  </div>
                  <div className="bg-white/90 rounded-lg border border-emerald-200/80 p-3">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Request Type</span>
                    <span className="font-bold text-slate-900 capitalize">
                      {submittedRequest.requestType === 'exchange' ? 'Exchange / Replacement' : 'Return & Refund'}
                    </span>
                  </div>
                  <div className="bg-white/90 rounded-lg border border-emerald-200/80 p-3">
                    <span className="text-slate-500 block text-[10px] uppercase font-bold">Current Stage</span>
                    <span className="font-bold text-amber-700">1. Under Review</span>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">Next Step: Wait for approval, then post via ordinary India Post to:</p>
                  <p className="font-semibold text-slate-900">{storeName}</p>
                  <p>{returnAddress}</p>
                  <p className="text-slate-500">Phone: {supportPhone}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    {copiedAddress ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedAddress ? 'Address Copied' : 'Copy address'}</span>
                  </button>
                  <a
                    href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                      `Hi ${storeName}, I raised a ${submittedRequest.requestType} request (${submittedRequest.id}) for Order #${submittedRequest.orderNumber}. Part: ${submittedRequest.itemDetails}. Sharing photo/details here.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Share Photo on WhatsApp</span>
                  </a>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={handleStartAnother}
                  className="text-xs font-bold text-red-600 hover:text-red-700 underline cursor-pointer"
                >
                  ← Submit another return or exchange request
                </button>
              </div>
            </div>
          ) : (
            /* Find Your Order + Return Details Form */
            <div className="pt-6 space-y-6">
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-900 mb-3 flex items-center gap-2">
                  <Search className="w-4 h-4 text-red-600" />
                  <span>Find your order</span>
                </h3>

                <form onSubmit={handleFindOrder} className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-end">
                  <div className="md:col-span-4 space-y-1.5">
                    <label
                      htmlFor="return-order-number"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Order number
                    </label>
                    <input
                      ref={orderInputRef}
                      id="return-order-number"
                      type="text"
                      value={orderNumberInput}
                      onChange={(e) => setOrderNumberInput(e.target.value)}
                      placeholder="#SCA-ORD-1001 or #498196"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-100 text-sm text-slate-900 outline-none"
                    />
                  </div>

                  <div className="md:col-span-5 space-y-1.5">
                    <label
                      htmlFor="return-contact"
                      className="block text-xs font-bold text-slate-700"
                    >
                      Email or phone
                    </label>
                    <input
                      id="return-contact"
                      type="text"
                      value={contactInput}
                      onChange={(e) => setContactInput(e.target.value)}
                      placeholder="you@email.com or 9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-100 text-sm text-slate-900 outline-none"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <button
                      type="submit"
                      className="w-full px-4 py-2.5 bg-slate-900 hover:bg-red-600 text-white text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>Find my order</span>
                    </button>
                  </div>
                </form>

                {lookupError && (
                  <p className="mt-2.5 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{lookupError}</span>
                  </p>
                )}
              </div>

              {lookupDone && (
                <form
                  onSubmit={handleSubmitReturn}
                  className="pt-5 border-t border-slate-200 space-y-5"
                >
                  {matchedOrder ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <PackageCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="text-xs space-y-0.5">
                          <p className="font-extrabold text-emerald-950">
                            Order Found: #{matchedOrder.id} ({matchedOrder.customer.fullName})
                          </p>
                          <p className="text-emerald-800">
                            Total: ₹{matchedOrder.total.toLocaleString('en-IN')} · Status:{' '}
                            <span className="uppercase font-bold">{matchedOrder.orderStatus}</span>
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold text-emerald-700 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 self-start sm:self-center">
                        Verified Order
                      </span>
                    </div>
                  ) : (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Order #{orderNumberInput.trim().replace(/^#/, '')} ready for return request</p>
                        <p className="text-amber-800 mt-0.5">
                          Confirm your part details below — our Ghaziabad team will verify your order in our system and update your status from Review to Approved.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Request Type */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-slate-700">
                      What would you like to do?
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setRequestType('return')}
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          requestType === 'return'
                            ? 'border-red-600 bg-red-50/70 ring-2 ring-red-100'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="block text-sm font-extrabold text-slate-900">
                          Return &amp; Refund
                        </span>
                        <span className="block text-[11px] text-slate-600 mt-0.5">
                          Refund processed same day after quality check
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRequestType('exchange')}
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          requestType === 'exchange'
                            ? 'border-red-600 bg-red-50/70 ring-2 ring-red-100'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="block text-sm font-extrabold text-slate-900">
                          Exchange / Replacement
                        </span>
                        <span className="block text-[11px] text-slate-600 mt-0.5">
                          Get the correct fitting or undamaged replacement part
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Your Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 text-sm text-slate-900 outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Reason for {requestType === 'exchange' ? 'Exchange' : 'Return'} *
                      </label>
                      <select
                        value={reason}
                        onChange={(e) => setReason(e.target.value as ReturnReason)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 text-sm text-slate-900 outline-none"
                      >
                        {REASON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-slate-500">
                        {REASON_OPTIONS.find((o) => o.value === reason)?.hint}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Part Name / SKU &amp; Bike Model *
                      </label>
                      <input
                        type="text"
                        required
                        value={itemDetails}
                        onChange={(e) => setItemDetails(e.target.value)}
                        placeholder="e.g. Front Brake Pad Set — Pulsar NS200"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 text-sm text-slate-900 outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        Refund UPI ID or Bank Details {requestType === 'return' ? '(Recommended)' : '(Optional)'}
                      </label>
                      <input
                        type="text"
                        value={refundUpiOrBank}
                        onChange={(e) => setRefundUpiOrBank(e.target.value)}
                        placeholder="e.g. yourname@okicici or 9876543210@ybl"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 text-sm text-slate-900 outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">
                      Issue Details / Notes (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Briefly describe the fitment mismatch or damage so our team can approve faster..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-red-600 text-sm text-slate-900 outline-none"
                    />
                  </div>

                  {formError && (
                    <p className="text-xs font-semibold text-red-600 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{formError}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <p className="text-[11px] text-slate-500">
                      Requests appear instantly in {storeName}&apos;s Admin Panel for quick approval.
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-md shadow-red-600/20 transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>{submitting ? 'Submitting...' : 'Start a return'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Customer's Own Submitted Return Requests Status Tracker */}
          {returnRequests.length > 0 && (
            <div className="mt-8 pt-6 border-t border-slate-200 space-y-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Your Recent Return / Exchange Requests ({returnRequests.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {returnRequests.slice(0, 4).map((req) => {
                  const badge = STATUS_BADGE[req.status];
                  return (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-slate-900">
                          {req.id} · #{req.orderNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-slate-700 font-semibold truncate">{req.itemDetails}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="capitalize">
                          {req.requestType === 'exchange' ? 'Exchange' : 'Return & Refund'}
                        </span>
                        {req.refundAmount > 0 && (
                          <span className="font-bold text-emerald-700">
                            Refund: ₹{req.refundAmount.toLocaleString('en-IN')}
                            {req.refundRef ? ` (Ref: ${req.refundRef})` : ''}
                          </span>
                        )}
                      </div>
                      {req.adminNotes && (
                        <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                          <strong className="text-slate-800">Store Update:</strong> {req.adminNotes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* How it works */}
        <div className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            How it works
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {/* Step 1 */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-6 flex flex-col gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
                1
              </div>
              <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                Request your return within 10 days of delivery.
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                All you need is your order number and the phone or email you ordered with.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-6 flex flex-col gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
                2
              </div>
              <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                Post it back to us with ordinary India Post.
              </h3>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-700 space-y-1">
                <p className="font-extrabold text-slate-900">{storeName}</p>
                <p className="leading-relaxed">{returnAddress}</p>
                <p className="text-slate-500 font-medium">Phone: {supportPhone}</p>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-900 hover:text-white border border-slate-300 text-[11px] font-bold text-slate-800 transition-colors cursor-pointer"
                >
                  {copiedAddress ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy address</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                Ordinary post is fine — no need for expensive Speed Post.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-6 flex flex-col gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shadow-xs">
                3
              </div>
              <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                Your refund is processed the same day after quality check.
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Banks take 7–10 days to show it in your account.
              </p>
            </div>
          </div>
        </div>

        {/* Good to know */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-8 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-red-600 shrink-0" />
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Good to know
            </h2>
          </div>

          <ul className="space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                ✓
              </span>
              <span>
                <strong className="text-slate-900">Covered:</strong> the part doesn&apos;t fit your bike, or a wrong / damaged product arrived.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                ✓
              </span>
              <span>
                Send it back in its original packaging so it reaches us within 10 days of your request being accepted.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 font-black text-sm flex items-center justify-center shrink-0 mt-0.5">
                •
              </span>
              <span>
                Change of mind alone isn&apos;t covered once we&apos;ve shipped — but if it doesn&apos;t fit or arrives damaged, we&apos;ve got you.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 font-black text-sm flex items-center justify-center shrink-0 mt-0.5">
                •
              </span>
              <span>
                Ordered the wrong part by mistake? We&apos;ll still take it back — just the shipping &amp; handling comes off the refund.
              </span>
            </li>
          </ul>

          {/* Free Fitment Call Highlight */}
          <div className="mt-4 bg-slate-900 text-white rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              <strong className="text-white">Not sure it fits?</strong> Our free fitment call helps you get it right first time — that&apos;s how most returns are avoided altogether.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href={`tel:+91${phoneDigits}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call {supportPhone}</span>
              </a>
              <a
                href={`https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
                  `Hi ${storeName}, I need a free fitment check for my bike spare part.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Fitment Help</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
