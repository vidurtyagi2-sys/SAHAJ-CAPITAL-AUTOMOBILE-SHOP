import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GstMode,
  SparePart,
  WalkInBillingType,
  WalkInPaymentMethod,
  WalkInSale,
  WalkInSaleItem,
} from '../../types';
import { lookupIndianPincode } from '../../utils/pincodeLookup';
import {
  Store,
  Plus,
  Search,
  Trash2,
  X,
  Package,
  AlertTriangle,
  Printer,
  MapPin,
  Receipt,
  CreditCard,
  Loader2,
  Minus,
  CheckCircle2,
} from 'lucide-react';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';

interface AdminWalkInSaleModalProps {
  editingSale: WalkInSale | null;
  isExecutive?: boolean;
  products: SparePart[];
  onSave: (
    payload: Omit<WalkInSale, 'id' | 'createdAt'>,
    editingSaleId: string | null,
    deductStock: boolean,
    printAfterSave: boolean
  ) => WalkInSale | void;
  onClose: () => void;
}

const PAYMENT_METHODS: WalkInPaymentMethod[] = [
  'Cash',
  'UPI',
  'Card',
  'NetBanking',
  'COD',
  'Udhaar / Credit',
];

const GST_PRESETS = [5, 12, 18, 28];

function createEmptyItem(idx: number): WalkInSaleItem {
  return {
    id: `row-${Date.now()}-${idx}`,
    name: '',
    partNumber: 'COUNTER',
    hsnCode: '8714',
    price: 0,
    quantity: 1,
  };
}

function toDatetimeLocalValue(isoString?: string): string {
  const d = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const AdminWalkInSaleModal: React.FC<AdminWalkInSaleModalProps> = ({
  editingSale: rawEditingSale,
  isExecutive = false,
  products,
  onSave,
  onClose,
}) => {
  const editingSale = isExecutive ? null : rawEditingSale;
  // Invoice & Customer Billing Address
  const [activeSaleId, setActiveSaleId] = useState<string | null>(editingSale ? editingSale.id : null);
  const saveFeedback = useSaveFeedback();
  const [invoiceNumber, setInvoiceNumber] = useState(editingSale?.invoiceNumber || '');
  const [saleDate, setSaleDate] = useState(toDatetimeLocalValue(editingSale?.date));
  const [customerName, setCustomerName] = useState(editingSale?.customerName || '');
  const [phone, setPhone] = useState(editingSale?.phone || '');
  const [email, setEmail] = useState(editingSale?.email || '');
  const [customerGstin, setCustomerGstin] = useState(editingSale?.customerGstin || '');
  const [address, setAddress] = useState(editingSale?.address || '');
  const [pincode, setPincode] = useState(editingSale?.pincode || '201016');
  const [city, setCity] = useState(editingSale?.city || 'Ghaziabad');
  const [stateName, setStateName] = useState(editingSale?.state || 'Uttar Pradesh');
  const [bikeModel, setBikeModel] = useState(editingSale?.bikeModel || '');
  const [pinLookupLoading, setPinLookupLoading] = useState(false);
  const [pinLookupNote, setPinLookupNote] = useState<string | null>(null);
  const lastLookedUpPinRef = useRef<string>(editingSale?.pincode || '201016');

  // Parts & Qty
  const [items, setItems] = useState<WalkInSaleItem[]>(
    editingSale && editingSale.items.length > 0
      ? editingSale.items.map((it) => ({ ...it }))
      : [createEmptyItem(1)]
  );
  const [catalogSearch, setCatalogSearch] = useState('');

  // GST Settings
  const [gstMode, setGstMode] = useState<GstMode>(editingSale?.gstMode || 'none');
  const [gstPercent, setGstPercent] = useState<number>(
    typeof editingSale?.gstPercent === 'number'
      ? editingSale.gstPercent
      : editingSale?.gstMode && editingSale.gstMode !== 'none'
        ? 18
        : 0
  );

  // Payment, COD / Prepaid, Charges & Dispatch
  const [billingType, setBillingType] = useState<WalkInBillingType>(
    editingSale?.billingType ||
      (editingSale?.paymentMethod === 'COD'
        ? 'COD'
        : editingSale?.paymentStatus === 'Partial Paid'
          ? 'Partial COD'
          : 'Prepaid')
  );
  const [paymentMethod, setPaymentMethod] = useState<WalkInPaymentMethod>(
    editingSale?.paymentMethod || 'Cash'
  );
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Partial Paid' | 'Pending'>(
    editingSale?.paymentStatus || 'Paid'
  );
  const [discount, setDiscount] = useState<number>(editingSale?.discount || 0);
  const [shippingFee, setShippingFee] = useState<number>(editingSale?.shippingFee || 0);
  const [advancePaid, setAdvancePaid] = useState<number>(
    typeof editingSale?.advancePaid === 'number' ? editingSale.advancePaid : 150
  );
  const [courierName, setCourierName] = useState(
    editingSale?.courierName || 'Shop Counter Pickup'
  );
  const [trackingNumber, setTrackingNumber] = useState(editingSale?.trackingNumber || '');
  const [transactionRef, setTransactionRef] = useState(editingSale?.transactionRef || '');
  const [notes, setNotes] = useState(editingSale?.notes || '');
  const [deductStock, setDeductStock] = useState<boolean>(
    editingSale ? Boolean(editingSale.deductedStock) : true
  );
  const [formError, setFormError] = useState<string | null>(null);

  // Auto-lookup City & State when a new 6-digit Indian PIN code is typed
  useEffect(() => {
    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length !== 6 || cleanPin === lastLookedUpPinRef.current) return;

    const controller = new AbortController();
    setPinLookupLoading(true);
    setPinLookupNote(null);

    void lookupIndianPincode(cleanPin, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setPinLookupLoading(false);
      lastLookedUpPinRef.current = cleanPin;
      if (res.valid) {
        if (res.city) setCity(res.city);
        if (res.state) setStateName(res.state);
        setPinLookupNote(`Auto-filled: ${res.city || ''}${res.state ? `, ${res.state}` : ''}`);
      } else {
        setPinLookupNote('PIN not found — you can type City & State manually.');
      }
    });

    return () => controller.abort();
  }, [pincode]);

  const matchingCatalogParts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.partNumber.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [products, catalogSearch]);

  // Live Invoice Calculations
  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, i) => sum + Math.max(0, Number(i.price) || 0) * Math.max(1, Number(i.quantity) || 1),
        0
      ),
    [items]
  );

  const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const safeShipping = Math.max(0, Number(shippingFee) || 0);
  const afterDiscount = Math.max(0, subtotal - safeDiscount);
  const effectiveGstPercent =
    gstMode === 'none' ? 0 : Math.max(0, Math.min(50, Number(gstPercent) || 0));

  const gstAmount = useMemo(() => {
    if (gstMode === 'none' || effectiveGstPercent <= 0) return 0;
    if (gstMode === 'exclusive') {
      return Math.round((afterDiscount * effectiveGstPercent) / 100);
    }
    // Inclusive GST extracted from afterDiscount
    return Math.round((afterDiscount * effectiveGstPercent) / (100 + effectiveGstPercent));
  }, [gstMode, effectiveGstPercent, afterDiscount]);

  const taxableValue =
    gstMode === 'inclusive' ? Math.max(0, afterDiscount - gstAmount) : afterDiscount;

  const grandTotal =
    gstMode === 'exclusive'
      ? Math.max(0, afterDiscount + gstAmount + safeShipping)
      : Math.max(0, afterDiscount + safeShipping);

  const isIntraState =
    !stateName.trim() || stateName.trim().toLowerCase().includes('uttar pradesh');

  const resolvedAdvancePaid = useMemo(() => {
    if (billingType === 'Prepaid') {
      return paymentStatus === 'Paid' ? grandTotal : 0;
    }
    if (billingType === 'COD') {
      return paymentStatus === 'Paid' ? grandTotal : 0;
    }
    // Partial COD
    return Math.max(0, Math.min(grandTotal, Number(advancePaid) || 0));
  }, [billingType, paymentStatus, grandTotal, advancePaid]);

  const resolvedBalanceDue = useMemo(() => {
    if (paymentStatus === 'Paid') return 0;
    return Math.max(0, grandTotal - resolvedAdvancePaid);
  }, [paymentStatus, grandTotal, resolvedAdvancePaid]);

  const handleSelectBillingType = (nextType: WalkInBillingType) => {
    setBillingType(nextType);
    if (nextType === 'Prepaid') {
      setPaymentStatus('Paid');
      if (paymentMethod === 'COD' || paymentMethod === 'Udhaar / Credit') {
        setPaymentMethod('UPI');
      }
    } else if (nextType === 'COD') {
      setPaymentStatus('Pending');
      setPaymentMethod('COD');
      setAdvancePaid(0);
    } else {
      setPaymentStatus('Partial Paid');
      setPaymentMethod('UPI');
      if (advancePaid <= 0) setAdvancePaid(150);
    }
  };

  const handleSelectGstMode = (nextMode: GstMode) => {
    setGstMode(nextMode);
    if (nextMode === 'none') {
      setGstPercent(0);
    } else if (gstPercent <= 0) {
      setGstPercent(18);
    }
  };

  const handleAddCatalogPart = (part: SparePart) => {
    setItems((prev) => {
      const cleaned =
        prev.length === 1 && !prev[0].name.trim() && prev[0].price === 0 ? [] : prev;
      const existingIdx = cleaned.findIndex((row) => row.productId === part.id);
      if (existingIdx !== -1) {
        return cleaned.map((row, i) =>
          i === existingIdx ? { ...row, quantity: row.quantity + 1 } : row
        );
      }
      return [
        ...cleaned,
        {
          id: `cat-${part.id}-${Date.now()}`,
          productId: part.id,
          name: part.name,
          partNumber: part.partNumber,
          hsnCode: '8714',
          price: part.price,
          quantity: 1,
        },
      ];
    });
    setFormError(null);
  };

  const handleUpdateItem = (idx: number, patch: Partial<WalkInSaleItem>) => {
    setItems((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => {
      if (prev.length <= 1) return [createEmptyItem(1)];
      return prev.filter((_, i) => i !== idx);
    });
  };

  const submitForm = (printAfterSave: boolean) => {
    const cleanCustomer = customerName.trim();
    if (!cleanCustomer) {
      setFormError('ग्राहक का नाम दर्ज करें (Please enter customer name).');
      return;
    }

    const validItems = items
      .map((it) => ({
        ...it,
        name: it.name.trim(),
        partNumber: (it.partNumber || 'COUNTER').trim() || 'COUNTER',
        hsnCode: it.hsnCode?.trim() || undefined,
        price: Math.max(0, Number(it.price) || 0),
        quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
      }))
      .filter((it) => it.name.length > 0);

    if (validItems.length === 0) {
      setFormError('कम से कम एक स्पेयर पार्ट जोड़ें (Please add at least one spare part).');
      return;
    }

    const calcSubtotal = validItems.reduce((sum, it) => sum + it.price * it.quantity, 0);
    const calcDiscount = Math.min(calcSubtotal, Math.max(0, Number(discount) || 0));
    const calcShipping = Math.max(0, Number(shippingFee) || 0);
    const calcAfterDiscount = Math.max(0, calcSubtotal - calcDiscount);
    const calcGstPct = gstMode === 'none' ? 0 : Math.max(0, Math.min(50, Number(gstPercent) || 0));
    const calcGstAmt =
      gstMode === 'none' || calcGstPct <= 0
        ? 0
        : gstMode === 'exclusive'
          ? Math.round((calcAfterDiscount * calcGstPct) / 100)
          : Math.round((calcAfterDiscount * calcGstPct) / (100 + calcGstPct));
    const calcTotal =
      gstMode === 'exclusive'
        ? Math.max(0, calcAfterDiscount + calcGstAmt + calcShipping)
        : Math.max(0, calcAfterDiscount + calcShipping);

    const calcAdvance =
      billingType === 'Partial COD'
        ? Math.max(0, Math.min(calcTotal, Number(advancePaid) || 0))
        : paymentStatus === 'Paid'
          ? calcTotal
          : 0;
    const calcBalance = paymentStatus === 'Paid' ? 0 : Math.max(0, calcTotal - calcAdvance);

    const isoDate = saleDate ? new Date(saleDate).toISOString() : new Date().toISOString();

    const payload: Omit<WalkInSale, 'id' | 'createdAt'> = {
      invoiceNumber: invoiceNumber.trim() || undefined,
      date: isoDate,
      customerName: cleanCustomer,
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      city: city.trim() || undefined,
      state: stateName.trim() || undefined,
      pincode: pincode.replace(/\D/g, '').slice(0, 6) || undefined,
      customerGstin: customerGstin.trim().toUpperCase() || undefined,
      bikeModel: bikeModel.trim() || undefined,
      items: validItems,
      subtotal: calcSubtotal,
      discount: calcDiscount,
      shippingFee: calcShipping,
      gstMode,
      gstPercent: calcGstPct,
      gstAmount: calcGstAmt,
      total: calcTotal,
      billingType,
      paymentMethod,
      paymentStatus,
      advancePaid: calcAdvance,
      balanceDue: calcBalance,
      courierName: courierName.trim() || undefined,
      trackingNumber: trackingNumber.trim() || undefined,
      transactionRef: transactionRef.trim() || undefined,
      notes: notes.trim() || undefined,
      deductedStock: activeSaleId ? (editingSale?.deductedStock ?? true) : deductStock,
    };

    if (isExecutive && activeSaleId) {
      return;
    }

    if (printAfterSave && !isExecutive) {
      const saved = onSave(payload, activeSaleId, activeSaleId ? false : deductStock, true);
      if (saved && saved.id && !activeSaleId) {
        setActiveSaleId(saved.id);
      }
      return;
    }

    saveFeedback.runSave(() => {
      const saved = onSave(
        payload,
        isExecutive ? null : activeSaleId,
        activeSaleId ? false : deductStock,
        false
      );
      if (isExecutive) {
        window.setTimeout(() => {
          onClose();
        }, 450);
      } else if (saved && saved.id && !activeSaleId) {
        setActiveSaleId(saved.id);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#121620] border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[94dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="shrink-0 bg-[#141925] border-b border-slate-800 px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">
                {editingSale
                  ? `Edit Walk-In Invoice (${editingSale.invoiceNumber || editingSale.id})`
                  : 'New Walk-In Sale & GST Invoice (दुकान बिल व इनवॉइस बनाएं)'}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Address, Qty, COD / Prepaid, GST % (0%–28%) — सब कुछ एडिट और प्रिंट करें
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Invoice Form Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitForm(false);
          }}
          className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6"
        >
          {formError && (
            <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{formError}</span>
            </div>
          )}

          {/* SECTION 1: Invoice Details & Customer Billing Address */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>1. Invoice &amp; Customer Billing Address (ग्राहक व पता विवरण)</span>
              </h4>
              {pinLookupNote && (
                <span className="text-[11px] text-emerald-400 font-medium">{pinLookupNote}</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Invoice # (ऑटो / कस्टम)
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder={editingSale ? `INV-${editingSale.id}` : 'Invoice Number'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Invoice Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Customer Full Name (नाम) *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Name"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Mobile Number (मोबाइल)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile Number"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Full Billing / Delivery Address (पूरा पता)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Billing Address"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1 flex items-center justify-between">
                  <span>PIN Code (6-digit)</span>
                  {pinLookupLoading && <Loader2 className="w-3 h-3 animate-spin text-amber-400" />}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="PIN Code"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  City (शहर)
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  State (राज्य)
                </label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="State"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Vehicle / Bike Model
                </label>
                <input
                  type="text"
                  value={bikeModel}
                  onChange={(e) => setBikeModel(e.target.value)}
                  placeholder="Bike Model"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Customer GSTIN (optional)
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                  placeholder="Customer GSTIN"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Customer Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </section>

          {/* SECTION 2: Spare Parts & Quantities */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" />
                <span>2. Invoice Items, OEM/HSN Code, Rate &amp; Qty ({items.length})</span>
              </h4>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [...prev, createEmptyItem(prev.length + 1)])
                }
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-[11px] rounded-lg border border-slate-700 inline-flex items-center gap-1 self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Manual Part Row</span>
              </button>
            </div>

            {/* Quick Inventory Picker */}
            <div className="p-3 bg-slate-900/75 border border-slate-800 rounded-xl space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-300">
                  Quick Pick from Shop Inventory (1-Click Add)
                </span>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search spare parts"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-1">
                {matchingCatalogParts.map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => handleAddCatalogPart(part)}
                    className="flex items-center justify-between gap-2 text-left px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-white truncate">{part.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {part.partNumber} · Stock: {part.stock}
                      </p>
                    </div>
                    <span className="text-[11px] font-extrabold text-amber-400 shrink-0 tabular-nums">
                      + ₹{part.price}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Editable Line Items Grid */}
            <div className="space-y-2">
              <div className="hidden sm:grid grid-cols-12 gap-2 px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <div className="col-span-4">Item Description</div>
                <div className="col-span-2">OEM Code</div>
                <div className="col-span-1">HSN</div>
                <div className="col-span-2">Rate (₹)</div>
                <div className="col-span-2">Qty</div>
                <div className="col-span-1 text-right">Line ₹</div>
              </div>

              {items.map((item, idx) => {
                const lineTotal =
                  Math.max(0, Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1);
                return (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-900/70 p-2.5 rounded-lg border border-slate-800"
                  >
                    <div className="col-span-12 sm:col-span-4">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleUpdateItem(idx, { name: e.target.value })}
                        placeholder="Part Name"
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-2">
                      <input
                        type="text"
                        value={item.partNumber}
                        onChange={(e) => handleUpdateItem(idx, { partNumber: e.target.value })}
                        placeholder="Part Number"
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-1">
                      <input
                        type="text"
                        value={item.hsnCode || ''}
                        onChange={(e) => handleUpdateItem(idx, { hsnCode: e.target.value })}
                        placeholder="HSN"
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-300 font-mono focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <input
                        type="number"
                        min={0}
                        value={item.price}
                        onChange={(e) =>
                          handleUpdateItem(idx, {
                            price: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        placeholder="Rate"
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white tabular-nums focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateItem(idx, {
                            quantity: Math.max(1, (Number(item.quantity) || 1) - 1),
                          })
                        }
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          handleUpdateItem(idx, {
                            quantity: Math.max(1, Math.round(Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full text-center bg-slate-950 border border-slate-700 rounded px-1.5 py-1.5 text-xs text-white tabular-nums focus:outline-none focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateItem(idx, {
                            quantity: (Number(item.quantity) || 1) + 1,
                          })
                        }
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1">
                      <span className="text-[11px] font-bold text-amber-300 tabular-nums hidden sm:inline">
                        ₹{lineTotal.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="p-1.5 text-rose-400 hover:bg-rose-950 rounded"
                        title="Remove row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION 3: GST Configuration */}
          <section className="space-y-3">
            <div className="border-b border-slate-800 pb-2">
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5" />
                <span>3. GST Settings (GST लिया है या नहीं — कितने % GST?)</span>
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
              <div className="md:col-span-6 space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  GST Mode (जीएसटी प्रकार चुनें)
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  {(
                    [
                      { id: 'none', label: 'No GST (0%)' },
                      { id: 'inclusive', label: 'GST Included' },
                      { id: 'exclusive', label: 'GST Extra (+)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectGstMode(opt.id)}
                      className={`px-2 py-2 rounded-md text-[11px] font-bold transition-colors ${
                        gstMode === opt.id
                          ? 'bg-amber-500 text-black shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-6 space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  GST Percentage % (कितने % GST लिया?)
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {GST_PRESETS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      disabled={gstMode === 'none'}
                      onClick={() => setGstPercent(rate)}
                      className={`px-3 py-2 rounded-lg text-xs font-bold border tabular-nums transition-colors disabled:opacity-40 ${
                        gstMode !== 'none' && effectiveGstPercent === rate
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {rate}%
                    </button>
                  ))}
                  <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] text-slate-400">Custom:</span>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      disabled={gstMode === 'none'}
                      value={gstMode === 'none' ? 0 : gstPercent}
                      onChange={(e) =>
                        setGstPercent(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
                      }
                      className="w-14 bg-transparent text-xs font-bold text-white tabular-nums focus:outline-none disabled:opacity-40"
                    />
                    <span className="text-xs font-bold text-slate-400">%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Live GST Tax Breakdown Info Bar */}
            <div className="px-3.5 py-2.5 rounded-lg bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              {gstMode === 'none' || effectiveGstPercent === 0 ? (
                <span className="text-slate-300 font-medium">
                  Non-GST Retail Bill / Cash Memo — Invoice par{' '}
                  <strong className="text-white">No GST (0%)</strong> print hoga.
                </span>
              ) : (
                <>
                  <span className="text-slate-300">
                    Taxable Value:{' '}
                    <strong className="text-white">
                      ₹{taxableValue.toLocaleString('en-IN')}
                    </strong>{' '}
                    · Total GST ({effectiveGstPercent}%{' '}
                    {gstMode === 'inclusive' ? 'Included' : 'Extra'}):{' '}
                    <strong className="text-emerald-300">
                      ₹{gstAmount.toLocaleString('en-IN')}
                    </strong>
                  </span>
                  <span className="text-[11px] text-amber-300 font-semibold">
                    {isIntraState
                      ? `CGST (${effectiveGstPercent / 2}%): ₹${(gstAmount / 2).toFixed(2)} + SGST (${effectiveGstPercent / 2}%): ₹${(gstAmount / 2).toFixed(2)}`
                      : `IGST (${effectiveGstPercent}%): ₹${gstAmount.toLocaleString('en-IN')}`}
                  </span>
                </>
              )}
            </div>
          </section>

          {/* SECTION 4: Payment Mode (Prepaid / COD / Partial COD), Charges & Dispatch */}
          <section className="space-y-3">
            <div className="border-b border-slate-800 pb-2">
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                <span>4. Payment Type (Prepaid / COD / Partial COD), Discount &amp; Dispatch</span>
              </h4>
            </div>

            {/* Prepaid vs COD vs Partial COD Selector */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Order Billing Type (COD या Prepaid चुनें)
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  {(
                    [
                      { id: 'Prepaid', label: 'Prepaid' },
                      { id: 'COD', label: 'COD' },
                      { id: 'Partial COD', label: 'Partial COD' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectBillingType(opt.id)}
                      className={`px-2 py-2 rounded-md text-[11px] font-bold transition-colors ${
                        billingType === opt.id
                          ? 'bg-emerald-500 text-black shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                  Payment Method (पेमेंट माध्यम)
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => {
                    const val = e.target.value as WalkInPaymentMethod;
                    setPaymentMethod(val);
                    if (val === 'Udhaar / Credit' || val === 'COD') {
                      if (billingType === 'Prepaid') setBillingType('COD');
                      setPaymentStatus('Pending');
                    }
                  }}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5">
                  Payment Status (स्थिति)
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(e.target.value as 'Paid' | 'Partial Paid' | 'Pending')
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="Paid">Paid (पूरा भुगतान प्राप्त)</option>
                  <option value="Partial Paid">Partial Paid (एडवांस प्राप्त)</option>
                  <option value="Pending">Pending / COD Due (बाकी)</option>
                </select>
              </div>
            </div>

            {/* Discount, Shipping, Advance Paid, Transaction Ref */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Discount ₹ (छूट)
                </label>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white tabular-nums focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Shipping / Fitting Charge ₹
                </label>
                <input
                  type="number"
                  min={0}
                  value={shippingFee}
                  onChange={(e) => setShippingFee(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="Shipping Charge"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white tabular-nums focus:outline-none focus:border-amber-500"
                />
              </div>

              {billingType === 'Partial COD' ? (
                <div>
                  <label className="block text-[11px] font-semibold text-emerald-300 mb-1">
                    Advance Paid ₹ (टोकन एडवांस)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={grandTotal}
                    value={advancePaid}
                    onChange={(e) => setAdvancePaid(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-slate-900 border border-emerald-500/50 rounded-lg px-3 py-2 text-xs text-white tabular-nums focus:outline-none focus:border-emerald-400"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    UPI / Transaction Ref (optional)
                  </label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Transaction Reference"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Delivery / Courier Partner
                </label>
                <input
                  type="text"
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="Courier Partner"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              {billingType === 'Partial COD' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    UPI / Transaction Ref (optional)
                  </label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Transaction Reference"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Waybill / Tracking # (optional)
                </label>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="AWB Number"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className={billingType === 'Partial COD' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Invoice Notes / Warranty Remarks (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Invoice Notes"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {!editingSale && (
              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-900/70 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductStock}
                  onChange={(e) => setDeductStock(e.target.checked)}
                  className="rounded border-slate-600 text-amber-500 focus:ring-amber-500"
                />
                <span className="text-xs text-slate-300 font-medium">
                  Auto-deduct sold quantities from Shop Inventory for catalog parts
                </span>
              </label>
            )}
          </section>
        </form>

        {/* Sticky Footer: Live Invoice Summary & Save / Print Buttons */}
        <div className="shrink-0 bg-[#141925] border-t border-slate-800 px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
            <div>
              <span className="text-[10px] text-slate-400 uppercase block">Subtotal</span>
              <span className="text-xs font-bold text-slate-200">
                ₹{subtotal.toLocaleString('en-IN')}
              </span>
            </div>
            {safeDiscount > 0 && (
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Discount</span>
                <span className="text-xs font-bold text-emerald-400">
                  -₹{safeDiscount.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div>
              <span className="text-[10px] text-slate-400 uppercase block">
                {gstMode === 'none'
                  ? 'GST (0%)'
                  : `GST (${effectiveGstPercent}% ${gstMode === 'inclusive' ? 'Incl.' : 'Extra'})`}
              </span>
              <span className="text-xs font-bold text-sky-300">
                ₹{gstAmount.toLocaleString('en-IN')}
              </span>
            </div>
            {safeShipping > 0 && (
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Shipping</span>
                <span className="text-xs font-bold text-slate-200">
                  +₹{safeShipping.toLocaleString('en-IN')}
                </span>
              </div>
            )}
            <div>
              <span className="text-[10px] text-amber-400 uppercase font-bold block">
                Grand Total ({billingType})
              </span>
              <span className="text-lg font-extrabold text-white">
                ₹{grandTotal.toLocaleString('en-IN')}
              </span>
            </div>
            {resolvedBalanceDue > 0 && (
              <div className="pl-2 border-l border-slate-700">
                <span className="text-[10px] text-rose-300 uppercase font-bold block">
                  {billingType === 'Partial COD'
                    ? `Adv ₹${resolvedAdvancePaid.toLocaleString('en-IN')} · Due`
                    : 'Balance Due'}
                </span>
                <span className="text-sm font-extrabold text-rose-400">
                  ₹{resolvedBalanceDue.toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {saveFeedback.isSaved && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 mr-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Saved!</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-lg cursor-pointer"
            >
              Close
            </button>
            {!isExecutive && (
              <button
                type="button"
                onClick={() => submitForm(true)}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{activeSaleId ? 'Save & Print Invoice' : 'Save & Print Invoice'}</span>
              </button>
            )}
            <AdminSaveButton
              state={saveFeedback.state}
              onClick={() => submitForm(false)}
              label={!isExecutive && activeSaleId ? 'Save Changes' : 'Save Sale'}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
