import React, { useMemo, useState } from 'react';
import { Order, StoreSettings } from '../types';
import { X, Printer, Package, Copy, Check } from 'lucide-react';
import { BUSINESS_DETAILS } from '../data/policiesData';

interface ShippingLabelModalProps {
  order: Order;
  settings: StoreSettings;
  onClose: () => void;
}

const DEFAULT_WAREHOUSE_NAME = 'SAHAJ CAPITAL AUTOMOBILE';
const DEFAULT_WAREHOUSE_ADDRESS =
  'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016';
const DEFAULT_WAREHOUSE_PHONE = '95489 84717';

/** Deterministic SVG barcode bars from AWB / Order code */
function buildBarcodePattern(code: string): Array<{ x: number; w: number }> {
  const clean = (code || 'SAHAJ-AWB').toUpperCase();
  const bars: Array<{ x: number; w: number }> = [];
  let x = 8;

  // Start guard bars
  bars.push({ x, w: 3 }); x += 5;
  bars.push({ x, w: 1.5 }); x += 4;
  bars.push({ x, w: 3 }); x += 6;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean.charCodeAt(i);
    for (let bit = 0; bit < 4; bit++) {
      const val = (ch >> bit) & 3;
      const barW = val === 0 ? 1.5 : val === 1 ? 2.5 : val === 2 ? 3.5 : 2;
      const gapW = (ch + bit) % 2 === 0 ? 2 : 3.2;
      bars.push({ x, w: barW });
      x += barW + gapW;
    }
  }

  // End guard bars
  bars.push({ x, w: 3 }); x += 5;
  bars.push({ x, w: 1.5 }); x += 4;
  bars.push({ x, w: 3 });

  return bars;
}

export const ShippingLabelModal: React.FC<ShippingLabelModalProps> = ({
  order,
  settings,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const awbCode = order.trackingNumber || `AWB-${order.id.replace(/[^A-Za-z0-9]/g, '')}`;
  const isPartialCod =
    order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const isLegacyCod = order.paymentMethod === 'cod' && !isPartialCod;
  const advancePaid = isPartialCod ? order.advancePaid ?? 150 : 0;
  const codCollectible = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - 150)
    : isLegacyCod
      ? order.total
      : 0;
  const isCodCollectible = codCollectible > 0;
  const totalQty = order.items.reduce((s, item) => s + item.quantity, 0);
  const courierTitle = order.courierName || 'Fship / Delhivery Surface';

  const barcodeBars = useMemo(() => buildBarcodePattern(awbCode), [awbCode]);
  const svgWidth = useMemo(() => {
    const last = barcodeBars[barcodeBars.length - 1];
    return last ? Math.ceil(last.x + last.w + 10) : 260;
  }, [barcodeBars]);

  const handleCopyAwb = () => {
    navigator.clipboard?.writeText(awbCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const pickupWarehouseName = (settings.storeName || '').trim() || DEFAULT_WAREHOUSE_NAME;
  const pickupRtoAddress =
    order.rtoAddress ||
    order.pickupAddress ||
    settings.rtoAddress?.trim() ||
    settings.warehouseAddress?.trim() ||
    BUSINESS_DETAILS.warehouseAddress ||
    DEFAULT_WAREHOUSE_ADDRESS;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:static print:bg-white print:p-0 print:block">
      <div className="relative w-full max-w-xl max-h-[92dvh] bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col print:max-h-none print:max-w-none print:border-0 print:rounded-none print:shadow-none">
        {/* Sticky Modal Top Action Bar (hidden when printing) */}
        <div className="print:hidden shrink-0 p-3.5 sm:p-4 border-b border-slate-800 bg-slate-900/95 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400">
              <Printer className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Shipping Label (शिपिंग लेबल प्रिंट)</h3>
              <p className="text-[11px] text-slate-400">4×6 Thermal &amp; A4 Ready · AWB: {awbCode}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-md transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Label (प्रिंट करें)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shipping label"
              className="p-2 bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain print:overflow-visible">
          {/* PRINTABLE SHIPPING LABEL SHEET */}
          <div className="p-5 bg-slate-950/50 print:p-0 print:bg-white">
            <div
              id="printable-shipping-label"
              className="bg-white text-slate-950 rounded-xl border-2 border-slate-900 overflow-hidden shadow-xl max-w-md mx-auto print:max-w-none print:rounded-none print:shadow-none"
            >
              {/* Header Strip: Courier + Payment Mode / COD Collectible */}
              <div className="grid grid-cols-12 border-b-2 border-slate-900">
                <div className="col-span-7 p-3 border-r-2 border-slate-900">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Courier Partner</p>
                  <p className="text-base font-black uppercase tracking-tight text-slate-950 leading-tight">
                    {courierTitle}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-600 mt-0.5">
                    Surface / Express Priority · India
                  </p>
                </div>
                <div
                  className={`col-span-5 p-3 flex flex-col items-center justify-center text-center ${
                    isCodCollectible ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-950'
                  }`}
                >
                  <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">
                    {isPartialCod ? 'Partial COD' : isCodCollectible ? 'Cash On Delivery' : 'Payment Mode'}
                  </span>
                  <span className="text-lg font-black tracking-tight leading-tight">
                    {isCodCollectible ? 'COD' : 'PREPAID'}
                  </span>
                  {isCodCollectible ? (
                    <>
                      <span className="text-xs font-extrabold mt-0.5 px-2 py-0.5 rounded bg-white text-slate-950">
                        COLLECT ₹{codCollectible.toLocaleString('en-IN')}
                      </span>
                      {isPartialCod && (
                        <span className="text-[9px] font-semibold opacity-80 mt-0.5">
                          Adv Paid: ₹{advancePaid} · Total ₹{order.total}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-[10px] font-bold mt-0.5 text-slate-700">
                      ₹0 TO COLLECT
                    </span>
                  )}
                </div>
              </div>

              {/* AWB Barcode Section */}
              <div className="p-3.5 border-b-2 border-slate-900 text-center bg-white">
                <div className="flex items-center justify-center gap-2 mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    AWB / Waybill Number
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAwb}
                    className="print:hidden text-[10px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="flex justify-center overflow-hidden">
                  <svg
                    viewBox={`0 0 ${svgWidth} 52`}
                    className="h-14 w-full max-w-[320px]"
                    aria-label={`Barcode for ${awbCode}`}
                  >
                    {barcodeBars.map((bar, idx) => (
                      <rect key={idx} x={bar.x} y={2} width={bar.w} height={48} fill="#0f172a" />
                    ))}
                  </svg>
                </div>
                <p className="font-mono text-base font-black tracking-[0.18em] text-slate-950 mt-1">
                  {awbCode}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-600 border-t border-dashed border-slate-300 pt-1.5">
                  <span>ORDER ID: <strong className="font-mono text-slate-950">{order.id}</strong></span>
                  <span>DATE: <strong className="text-slate-950">{new Date(order.date).toLocaleDateString('en-IN')}</strong></span>
                </div>
              </div>

              {/* SHIP TO (Customer Address) */}
              <div className="p-3.5 border-b-2 border-slate-900">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="inline-block text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white px-1.5 py-0.5 rounded">
                      DELIVER TO (ग्राहक का पता)
                    </span>
                    <p className="text-sm font-black text-slate-950 pt-1">{order.customer.fullName}</p>
                    <p className="text-xs font-medium text-slate-800 leading-snug">{order.customer.street}</p>
                    <p className="text-xs font-bold text-slate-900">
                      {order.customer.city}, {order.customer.state}
                    </p>
                    <p className="text-xs font-bold text-slate-900">
                      Phone: <span className="font-mono">{order.customer.phone}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0 border-2 border-slate-900 rounded-lg px-2.5 py-1.5 bg-slate-50">
                    <span className="block text-[9px] font-bold uppercase text-slate-500">DEST PIN</span>
                    <span className="font-mono text-lg font-black text-slate-950 tracking-wider">
                      {order.customer.pincode}
                    </span>
                  </div>
                </div>
              </div>

              {/* Items Summary Table */}
              <div className="p-3 border-b-2 border-slate-900">
                <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-600 pb-1 border-b border-slate-300">
                  <span className="flex items-center gap-1">
                    <Package className="w-3 h-3" />
                    <span>Spare Parts Description (HSN: 87141090)</span>
                  </span>
                  <span>Qty / Amt</span>
                </div>
                <div className="divide-y divide-slate-200 text-[11px] mt-1">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="py-1 flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        {item.name} <span className="font-mono text-[10px] text-slate-500">({item.partNumber})</span>
                      </span>
                      <span className="font-mono font-bold text-slate-950 shrink-0">
                        {item.quantity} × ₹{item.price.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 pt-1.5 border-t border-slate-900 flex items-center justify-between text-xs font-black text-slate-950">
                  <span>TOTAL ITEMS: {totalQty}</span>
                  <span>ORDER VALUE: ₹{order.total.toLocaleString('en-IN')}</span>
                </div>
                {isPartialCod && (
                  <div className="mt-1 flex items-center justify-between text-[11px] font-bold text-slate-800">
                    <span>TOKEN ADVANCE PAID: ₹{advancePaid}</span>
                    <span>COD COLLECTIBLE: ₹{codCollectible.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              {/* Return / Pickup Warehouse Address */}
              <div className="p-3 bg-slate-50 text-[10px] text-slate-700 leading-snug">
                <p className="font-black uppercase text-slate-950">
                  RETURN (RTO) / PICKUP WAREHOUSE: {pickupWarehouseName}
                </p>
                <p>{pickupRtoAddress}</p>
                <p className="mt-0.5 font-semibold text-slate-900">
                  Phone: <span className="font-mono">{DEFAULT_WAREHOUSE_PHONE}</span> · GSTIN:{' '}
                  <span className="font-mono">{settings.gstin || BUSINESS_DETAILS.gstin}</span>
                </p>
                <p className="mt-0.5 text-slate-700">
                  Email: {settings.email?.trim() || BUSINESS_DETAILS.primaryEmail}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
