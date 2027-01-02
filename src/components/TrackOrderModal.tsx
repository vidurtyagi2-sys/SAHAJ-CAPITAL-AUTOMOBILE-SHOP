import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types';
import { API_BASE } from '../utils/apiBase';
import {
  X,
  Search,
  CheckCircle2,
  PackageCheck,
  Truck,
  MapPin,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  Phone,
} from 'lucide-react';

interface TrackOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function getExternalCourierTrackUrl(courierName?: string, awb?: string): string {
  const cleanAwb = encodeURIComponent((awb || '').trim());
  const lower = (courierName || '').toLowerCase();
  if (lower.includes('delhivery')) return `https://www.delhivery.com/track/package/${cleanAwb}`;
  if (lower.includes('bluedart') || lower.includes('blue dart'))
    return `https://www.bluedart.com/tracking`;
  if (lower.includes('dtdc')) return `https://www.dtdc.in/tracking.asp`;
  if (lower.includes('xpressbees')) return `https://www.xpressbees.com/shipment/tracking?awbNo=${cleanAwb}`;
  if (lower.includes('ekart')) return `https://ekartlogistics.com/shipmenttrack/${cleanAwb}`;
  if (lower.includes('shadowfax')) return `https://tracker.shadowfax.in/#/track/${cleanAwb}`;
  return `https://app.fship.in/track?awb=${cleanAwb}`;
}

export const TrackOrderModal: React.FC<TrackOrderModalProps> = ({ isOpen, onClose }) => {
  const { orders, settings } = useStore();
  const [orderIdInput, setOrderIdInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [matchedOrder, setMatchedOrder] = useState<Order | null>(null);
  const [searched, setSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedAwb, setCopiedAwb] = useState(false);

  if (!isOpen) return null;

  const normalizeLast10 = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : '';
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOrderId = orderIdInput.trim().replace(/^#/, '');
    const phoneLast10 = normalizeLast10(phoneInput);

    if (!cleanOrderId || !phoneLast10) {
      setMatchedOrder(null);
      setSearched(true);
      setErrorMessage('Please enter both your Order ID and 10-digit registered mobile number.');
      return;
    }

    setIsSearching(true);
    setErrorMessage(null);
    setSearched(false);

    try {
      const resp = await fetch(`${API_BASE}/api/orders/track`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ orderId: cleanOrderId, phone: phoneLast10 }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        found?: boolean;
        order?: Order;
        error?: string;
      };

      if (resp.ok && data.found && data.order) {
        setMatchedOrder(data.order);
        setErrorMessage(null);
        setSearched(true);
        return;
      }

      if (resp.status === 404 || resp.status === 400 || resp.status === 429) {
        setMatchedOrder(null);
        setErrorMessage(
          data.error || 'No matching order found. Please verify your Order ID and mobile number.'
        );
        setSearched(true);
        return;
      }

      // Network/5xx fallback: only match locally when BOTH Order ID and last-10 mobile match
      const upperId = cleanOrderId.toUpperCase();
      const baseUpper = upperId.replace(/-RZP$/, '');
      const localFound = orders.find((o) => {
        if (o.isDeleted === true) return false;
        const oid = o.id.toUpperCase();
        const matchesId = oid === upperId || oid === baseUpper || oid === `${baseUpper}-RZP`;
        return matchesId && normalizeLast10(o.customer.phone || '') === phoneLast10;
      });
      setMatchedOrder(localFound || null);
      setErrorMessage(
        localFound
          ? null
          : data.error || 'Could not reach tracking server. Please try again shortly.'
      );
      setSearched(true);
    } catch {
      const upperId = cleanOrderId.toUpperCase();
      const baseUpper = upperId.replace(/-RZP$/, '');
      const localFound = orders.find((o) => {
        if (o.isDeleted === true) return false;
        const oid = o.id.toUpperCase();
        const matchesId = oid === upperId || oid === baseUpper || oid === `${baseUpper}-RZP`;
        return matchesId && normalizeLast10(o.customer.phone || '') === phoneLast10;
      });
      setMatchedOrder(localFound || null);
      setErrorMessage(
        localFound
          ? null
          : 'Could not reach tracking server. Please check your internet and try again.'
      );
      setSearched(true);
    } finally {
      setIsSearching(false);
    }
  };

  const handleCopyAwb = (awb: string) => {
    navigator.clipboard?.writeText(awb);
    setCopiedAwb(true);
    setTimeout(() => setCopiedAwb(false), 1800);
  };

  const getStepProgress = (status: Order['orderStatus']) => {
    switch (status) {
      case 'pending':
        return 1;
      case 'confirmed':
        return 1;
      case 'packed':
        return 2;
      case 'shipped':
        return 3;
      case 'delivered':
        return 4;
      case 'cancelled':
        return 0;
      default:
        return 1;
    }
  };

  const currentStep = matchedOrder ? getStepProgress(matchedOrder.orderStatus) : 0;
  const isPartialCod =
    matchedOrder?.paymentMode === 'Partial COD' || matchedOrder?.paymentMethod === 'Partial COD';
  const advancePaid = isPartialCod ? matchedOrder?.advancePaid ?? 150 : 0;
  const codBalanceDue = isPartialCod
    ? matchedOrder?.codBalanceDue ?? Math.max(0, (matchedOrder?.total || 0) - 150)
    : 0;
  const refundDue = isPartialCod
    ? matchedOrder?.refundDueIfAny ?? Math.max(0, 150 - (matchedOrder?.total || 0))
    : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-xl max-h-[92dvh] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Sticky Header */}
        <div className="shrink-0 p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-slate-900 truncate">
              Track Motorcycle Parts Shipment
            </h2>
            <p className="text-xs text-slate-500">
              Enter Order ID &amp; registered 10-digit Mobile Number to track any order
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracking modal"
            className="shrink-0 p-2 bg-slate-200/80 hover:bg-red-600 text-slate-700 hover:text-white rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto overscroll-contain">
          {/* Verified Search Form (Order ID + Mobile Number) */}
          <form onSubmit={handleSearch} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  value={orderIdInput}
                  onChange={(e) => setOrderIdInput(e.target.value)}
                  placeholder="Order ID (e.g. SCA-ORD-123456)"
                  required
                  className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-medium"
                />
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="10-digit Mobile Number"
                  required
                  className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-medium"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="w-full px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying &amp; Finding Order...</span>
                </>
              ) : (
                <span>Track Order</span>
              )}
            </button>
          </form>

          {/* Firestore Order Record Result */}
          {matchedOrder ? (
            <div className="space-y-5">
              {/* Order Info Bar */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-slate-500 font-medium">Order ID:</span>
                  <p className="text-slate-900 font-mono font-bold text-sm">{matchedOrder.id}</p>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Estimated Delivery:</span>
                  <p className="text-red-600 font-bold">3 - 7 Business Days</p>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Status:</span>
                  <span className="capitalize block font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {matchedOrder.orderStatus === 'shipped' ? 'Dispatched' : matchedOrder.orderStatus}
                  </span>
                </div>
              </div>

              {/* Progress Stepper Timeline */}
              <div className="py-2">
                <div className="relative flex items-center justify-between">
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-slate-200 w-full z-0" />
                  <div
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-red-600 transition-all duration-500 z-0"
                    style={{
                      width: `${Math.max(0, ((currentStep - 1) / 3) * 100)}%`,
                    }}
                  />

                  <div className="relative z-10 flex flex-col items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                        currentStep >= 1 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      <PackageCheck className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Confirmed</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                        currentStep >= 2 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Packed</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                        currentStep >= 3 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Dispatched</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                        currentStep >= 4 ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      <MapPin className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Delivered</span>
                  </div>
                </div>
              </div>

              {/* Courier Partner & AWB Tracking Card (Visible as soon as Admin saves AWB) */}
              {matchedOrder.trackingNumber ? (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-red-950">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-red-700 block">
                        Courier Partner
                      </span>
                      <strong className="text-sm font-black">
                        {matchedOrder.courierName || 'Fship Courier Partner'}
                      </strong>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] font-bold uppercase text-red-700 block">
                        AWB Tracking Number
                      </span>
                      <strong className="font-mono text-sm font-black text-red-800">
                        {matchedOrder.trackingNumber}
                      </strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-red-200/80">
                    <button
                      type="button"
                      onClick={() => handleCopyAwb(matchedOrder.trackingNumber!)}
                      className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-[11px] rounded-lg border border-red-200 inline-flex items-center gap-1.5 transition-colors"
                    >
                      {copiedAwb ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>{copiedAwb ? 'AWB Copied!' : 'Copy AWB'}</span>
                    </button>
                    <a
                      href={getExternalCourierTrackUrl(
                        matchedOrder.courierName,
                        matchedOrder.trackingNumber
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] rounded-lg inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Track Live on Courier Portal</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  Your order is being packed at our Crossings Republik, Ghaziabad warehouse. Courier Partner &amp; AWB Tracking Number will appear here once dispatched.
                </div>
              )}

              {/* Payment Summary (with Partial COD Breakdown) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Payment Mode:</span>
                  <span className="font-bold text-slate-900 uppercase">
                    {matchedOrder.paymentMode || matchedOrder.paymentMethod} ({matchedOrder.paymentStatus})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 font-medium">Order Total:</span>
                  <span className="font-black text-slate-900 tabular-nums">
                    ₹{matchedOrder.total.toLocaleString('en-IN')}
                  </span>
                </div>
                {isPartialCod && (
                  <>
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Token Advance Paid:</span>
                      <span className="tabular-nums">₹{advancePaid.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-red-700 font-black">
                      {refundDue > 0 ? (
                        <span className="text-emerald-800">
                          Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹
                          {refundDue.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <>
                          <span>Balance Due on Delivery:</span>
                          <span className="tabular-nums">₹{codBalanceDue.toLocaleString('en-IN')}</span>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Order Status Timeline */}
              {Array.isArray(matchedOrder.statusHistory) && matchedOrder.statusHistory.length > 0 && (
                <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2.5 text-xs">
                  <span className="font-bold text-slate-900 block">Order Timeline:</span>
                  <div className="space-y-2">
                    {matchedOrder.statusHistory.map((step, idx) => (
                      <div key={`${step.status}-${idx}`} className="flex items-start gap-2.5">
                        <span
                          className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                            step.done ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-bold ${step.done ? 'text-slate-900' : 'text-slate-500'}`}>
                              {step.title}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono shrink-0">
                              {step.timestamp}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">{step.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Items in this order */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 text-xs">
                <span className="font-bold text-slate-900 block mb-2">Package Items:</span>
                <div className="space-y-1.5">
                  {matchedOrder.items.map((item) => (
                    <div key={item.id} className="flex justify-between text-slate-600">
                      <span className="text-slate-900 font-medium truncate max-w-xs">
                        {item.name} <span className="text-slate-500 font-mono">({item.partNumber})</span>
                      </span>
                      <span className="tabular-nums font-semibold">
                        Qty: {item.quantity} · ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="text-center">
                <a
                  href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(
                    `Hi Sahaj Capital Automobile, I need tracking help for Order ${matchedOrder.id}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
                >
                  <span>Need help? WhatsApp Support at 95489 84717</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ) : searched ? (
            <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-900">No Order Found</p>
              <p className="text-xs text-slate-500 mt-1">
                {errorMessage || 'Please verify the Order ID and registered 10-digit mobile number entered.'}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
