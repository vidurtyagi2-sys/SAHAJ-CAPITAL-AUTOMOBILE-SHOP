import React, { useState } from 'react';
import { Order, StoreSettings } from '../../types';
import { BUSINESS_DETAILS } from '../../data/policiesData';
import {
  Truck,
  X,
  Copy,
  Check,
  Printer,
  CheckCircle2,
  MapPin,
  Package,
  ExternalLink,
} from 'lucide-react';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';

interface AdminDispatchModalProps {
  order: Order;
  settings: StoreSettings;
  initialTrackingNumber: string;
  onConfirmManualDispatch: (orderId: string, courierPartner: string, trackingNumber: string) => void;
  onOpenLabelModal?: (order: Order) => void;
  onClose: () => void;
}

const DEFAULT_WAREHOUSE_NAME = 'SAHAJ CAPITAL AUTOMOBILE';
const DEFAULT_WAREHOUSE_ADDRESS =
  'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016';
const DEFAULT_WAREHOUSE_PHONE = '95489 84717';

const COURIER_PRESETS = [
  'Delhivery',
  'Fship Surface',
  'Blue Dart',
  'DTDC',
  'Xpressbees',
  'Ekart',
  'Shadowfax',
  'India Post',
];

export const AdminDispatchModal: React.FC<AdminDispatchModalProps> = ({
  order,
  settings,
  initialTrackingNumber,
  onConfirmManualDispatch,
  onOpenLabelModal,
  onClose,
}) => {
  const [courierPartner, setCourierPartner] = useState(order.courierName || 'Delhivery');
  const [trackingNumberInput, setTrackingNumberInput] = useState(
    initialTrackingNumber || order.trackingNumber || ''
  );
  const totalQty = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const [weightGrams, setWeightGrams] = useState<number>(Math.max(500, totalQty * 450));
  const [copiedFship, setCopiedFship] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const saveFeedback = useSaveFeedback();

  const isPartialCod =
    order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const isLegacyCod = order.paymentMethod === 'cod' && !isPartialCod;
  const advancePaid = isPartialCod
    ? order.advancePaid ?? 150
    : isLegacyCod
      ? 0
      : order.total;
  const collectibleCodAmount = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - 150)
    : isLegacyCod
      ? order.total
      : 0;
  const refundDueIfAny = isPartialCod
    ? order.refundDueIfAny ?? Math.max(0, 150 - order.total)
    : 0;

  const isFshipCod = collectibleCodAmount > 0;
  const paymentTypeLabel = isPartialCod
    ? isFshipCod
      ? `COD (Partial COD — ₹${advancePaid} Token Advance Paid)`
      : `Prepaid (Partial COD ₹${advancePaid} Advance Covers Full Order)`
    : isLegacyCod
      ? 'COD'
      : 'Prepaid';

  const pickupName = (settings.storeName || '').trim() || DEFAULT_WAREHOUSE_NAME;
  const pickupAddress =
    order.pickupAddress ||
    settings.warehouseAddress?.trim() ||
    BUSINESS_DETAILS.warehouseAddress ||
    DEFAULT_WAREHOUSE_ADDRESS;
  const pickupPhone = DEFAULT_WAREHOUSE_PHONE;

  const fullCustomerAddress = [
    order.customer.street,
    order.customer.city,
    order.customer.state,
  ]
    .filter(Boolean)
    .join(', ');

  const itemNamesLine = order.items
    .map((item) => `${item.name} (${item.partNumber}) x${item.quantity}`)
    .join('; ');

  const weightKg = (Math.max(100, Number(weightGrams) || 500) / 1000).toFixed(2);

  const handleCopyForFship = () => {
    const fshipBlock = [
      `=== FSHIP DISPATCH ORDER (${order.id}) ===`,
      `Customer Name: ${order.customer.fullName}`,
      `Phone: ${order.customer.phone}`,
      `Full Address: ${fullCustomerAddress}`,
      `Pincode: ${order.customer.pincode}`,
      `Item Names: ${itemNamesLine}`,
      `Weight: ${weightKg} kg (${Math.max(100, Number(weightGrams) || 500)} g)`,
      `Payment Type: ${isFshipCod ? 'COD' : 'Prepaid'} (${paymentTypeLabel})`,
      `Order Total: Rs.${order.total}`,
      ...(isPartialCod ? [`Token Advance Paid: Rs.${advancePaid}`] : []),
      `Collectible COD Amount: Rs.${collectibleCodAmount}`,
      ...(refundDueIfAny > 0 ? [`Excess Refundable After Delivery: Rs.${refundDueIfAny}`] : []),
      `---`,
      `Pickup / RTO Warehouse: ${pickupName}`,
      `Pickup Address: ${pickupAddress}`,
      `Pickup Phone: ${pickupPhone}`,
    ].join('\n');

    navigator.clipboard?.writeText(fshipBlock);
    setCopiedFship(true);
    setTimeout(() => setCopiedFship(false), 2600);
  };

  const handleDispatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCourier = courierPartner.trim();
    const cleanAwb = trackingNumberInput.trim().toUpperCase();
    if (!cleanCourier) {
      setValidationError('Please enter the Courier Partner Name (e.g. Delhivery, Blue Dart, DTDC).');
      return;
    }
    if (!cleanAwb) {
      setValidationError('Please enter the AWB Tracking Number generated from Fship portal.');
      return;
    }
    setValidationError(null);
    saveFeedback.runSave(() => {
      onConfirmManualDispatch(order.id, cleanCourier, cleanAwb);
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-lg max-h-[92dvh] bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Sticky Header with Always-Visible (X) Close Button */}
        <div className="shrink-0 p-4 border-b border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white truncate">
                Manual Fship Dispatch &amp; AWB Tracking
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Copy order details for Fship portal, print label &amp; save AWB
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dispatch modal"
            className="shrink-0 p-2 bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white rounded-xl transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-xs">
          {/* Order Summary & Collectible COD Banner */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono font-bold text-amber-400 text-sm">{order.id}</span>
                <span className="text-slate-400"> · {order.customer.fullName}</span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {order.customer.phone} · PIN: <strong className="text-white font-mono">{order.customer.pincode}</strong>
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border ${
                  isFshipCod
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {isFshipCod ? `COD COLLECT: ₹${collectibleCodAmount.toLocaleString('en-IN')}` : 'PREPAID (₹0 COD)'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800 text-[11px]">
              <div>
                <span className="text-slate-500 block">Order Total</span>
                <strong className="text-white font-mono">₹{order.total.toLocaleString('en-IN')}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Advance Paid</span>
                <strong className="text-emerald-400 font-mono">₹{advancePaid.toLocaleString('en-IN')}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Fship COD Amt</span>
                <strong className={`font-mono ${isFshipCod ? 'text-amber-300' : 'text-slate-300'}`}>
                  ₹{collectibleCodAmount.toLocaleString('en-IN')}
                </strong>
              </div>
            </div>

            {refundDueIfAny > 0 && (
              <p className="text-[11px] text-emerald-300 bg-emerald-950/60 border border-emerald-800 rounded-lg px-2.5 py-1.5 font-semibold">
                Order Total &lt; ₹150: Book as Prepaid (₹0 COD). Refund ₹{refundDueIfAny} to customer after delivery.
              </p>
            )}
          </div>

          {/* Step 1: One-Click Copy for Fship + Print Shipping Label */}
          <div className="p-4 rounded-xl bg-slate-950/90 border border-red-900/50 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Package className="w-4 h-4 text-red-400" />
                <span>Step 1: Copy Order for Fship Portal</span>
              </span>
              <a
                href="https://app.fship.in"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-sky-400 hover:text-sky-300 font-semibold inline-flex items-center gap-1"
              >
                <span>Open Fship</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2.5 items-end">
              <div>
                <label className="block text-slate-400 text-[11px] mb-1">Package Weight (grams)</label>
                <input
                  type="number"
                  min={100}
                  max={50000}
                  step={50}
                  value={weightGrams}
                  onChange={(e) => setWeightGrams(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-red-500"
                />
              </div>
              <div className="text-[11px] text-slate-400 bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5">
                <span className="block text-[10px] text-slate-500">Items &amp; Weight</span>
                <strong className="text-slate-200">{totalQty} item(s) · {weightKg} kg</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyForFship}
                className={`py-2.5 px-3 font-extrabold rounded-xl flex items-center justify-center gap-1.5 transition shadow-md ${
                  copiedFship
                    ? 'bg-emerald-600 text-white'
                    : 'bg-red-600 hover:bg-red-500 text-white'
                }`}
              >
                {copiedFship ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedFship ? 'Copied for Fship!' : 'One-Click Copy Order for Fship'}</span>
              </button>

              {onOpenLabelModal && (
                <button
                  type="button"
                  onClick={() => onOpenLabelModal(order)}
                  className="py-2.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold rounded-xl flex items-center justify-center gap-1.5 transition shadow-md"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Shipping Label</span>
                </button>
              )}
            </div>

            {/* Pickup & RTO Warehouse Box */}
            <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 space-y-0.5">
              <p className="font-bold text-emerald-400 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Warehouse Pickup &amp; RTO Address:</span>
              </p>
              <p className="font-bold text-white">{pickupName}</p>
              <p className="text-slate-300">{pickupAddress}</p>
              <p className="text-slate-400 font-mono">Phone: {pickupPhone}</p>
            </div>
          </div>

          {/* Step 2: Enter Courier Partner & AWB Tracking Number */}
          <form onSubmit={handleDispatchSubmit} className="space-y-3 pt-1">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              <div className="flex-1 h-px bg-slate-800" />
              <span>Step 2: Save Courier Partner &amp; AWB Tracking</span>
              <div className="flex-1 h-px bg-slate-800" />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Courier Partner Name *
              </label>
              <input
                type="text"
                value={courierPartner}
                onChange={(e) => {
                  setCourierPartner(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="e.g. Delhivery, Blue Dart, DTDC, Xpressbees"
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
              />
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {COURIER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCourierPartner(preset)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                      courierPartner === preset
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                AWB Tracking Number *
              </label>
              <input
                type="text"
                value={trackingNumberInput}
                onChange={(e) => {
                  setTrackingNumberInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Paste AWB / Waybill Number from Fship portal"
                className="w-full bg-slate-900 border border-slate-700 text-white font-mono rounded-lg px-3 py-2 uppercase tracking-wider focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Saving updates the order status to <strong className="text-emerald-400">Dispatched</strong> and immediately shows live tracking to the customer in Track Order &amp; My Account.
              </p>
            </div>

            {validationError && (
              <p className="text-[11px] text-rose-400 bg-rose-950/50 border border-rose-800 rounded-lg px-3 py-2 font-semibold">
                {validationError}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800">
              <div className="text-[11px]">
                {saveFeedback.isSaved && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>AWB Saved &amp; Dispatched!</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-semibold cursor-pointer"
                >
                  Close
                </button>
                <AdminSaveButton
                  type="submit"
                  state={saveFeedback.state}
                  label="Save AWB & Mark Dispatched"
                  className="px-4 py-2 rounded-xl"
                />
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
