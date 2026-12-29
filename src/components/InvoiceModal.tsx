import React, { useState, useEffect, useRef } from 'react';
import { Order, StoreSettings } from '../types';
import { BrandLogo } from './BrandLogo';
import { BUSINESS_DETAILS } from '../data/policiesData';
import { formatCurrency2, resolveOrderGstDetails } from '../utils/gstCalculator';
import { normalizeImageUrl } from '../utils/imageUrl';
import { DEFAULT_SIGNATORY_STAMP_URL, prepareTransparentStampUrl } from '../utils/stampAsset';
import { X, Printer, Download, Loader2, AlertCircle } from 'lucide-react';

/**
 * Waits for all images inside a container to finish loading (with a short safety timeout)
 * so logos and Authorized Signatory stamps are never blank inside generated PDFs.
 */
async function waitForImagesReady(container: HTMLElement, timeoutMs = 4500): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      if (img.complete && img.naturalWidth === 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, timeoutMs);
        const done = () => {
          window.clearTimeout(timer);
          resolve();
        };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      });
    })
  );
}

/**
 * Converts modern CSS color functions (oklch, oklab, color-mix) to standard rgba()
 * inside html2canvas's cloned DOM so html2canvas 1.4.x never throws parsing errors
 * on Tailwind v4 styles.
 */
function normalizeColorsForCanvas(sourceRoot: HTMLElement, clonedRoot: HTMLElement): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const toRgba = (cssColor: string): string => {
    if (!cssColor || cssColor === 'transparent' || cssColor === 'none') return cssColor;
    if (!/(oklch|oklab|color-mix|lch|lab)\(/i.test(cssColor)) return cssColor;
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000000';
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
    } catch {
      return '#0f172a';
    }
  };

  const colorProps: Array<keyof CSSStyleDeclaration> = [
    'color',
    'backgroundColor',
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
    'outlineColor',
    'textDecorationColor',
  ];

  const sourceNodes = [sourceRoot, ...Array.from(sourceRoot.querySelectorAll<HTMLElement>('*'))];
  const clonedNodes = [clonedRoot, ...Array.from(clonedRoot.querySelectorAll<HTMLElement>('*'))];
  const count = Math.min(sourceNodes.length, clonedNodes.length);

  for (let i = 0; i < count; i += 1) {
    const computed = window.getComputedStyle(sourceNodes[i]);
    const targetStyle = clonedNodes[i].style;
    for (const prop of colorProps) {
      const val = computed[prop];
      if (typeof val === 'string' && /(oklch|oklab|color-mix|lch|lab)\(/i.test(val)) {
        (targetStyle as unknown as Record<string, string>)[prop as string] = toRgba(val);
      }
    }
    if (computed.boxShadow && /(oklch|oklab|color-mix)\(/i.test(computed.boxShadow)) {
      targetStyle.boxShadow = 'none';
    }
  }
}

interface InvoiceModalProps {
  order: Order | null;
  settings: StoreSettings;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, settings, onClose }) => {
  const invoiceAreaRef = useRef<HTMLDivElement | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [stampError, setStampError] = useState(false);

  const rawStampUrl = (settings.signatoryStampUrl || '').trim();
  const stampSrc = rawStampUrl ? normalizeImageUrl(rawStampUrl) : DEFAULT_SIGNATORY_STAMP_URL;
  const [resolvedStampSrc, setResolvedStampSrc] = useState<string>(stampSrc);
  const stampReadyPromiseRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    setStampError(false);
    setResolvedStampSrc(stampSrc);

    if (!stampSrc) {
      stampReadyPromiseRef.current = Promise.resolve();
      return;
    }

    const work = prepareTransparentStampUrl(stampSrc).then((cleanedUrl) => {
      if (active && cleanedUrl) {
        setResolvedStampSrc(cleanedUrl);
      }
    });
    stampReadyPromiseRef.current = work;

    return () => {
      active = false;
    };
  }, [stampSrc]);

  useEffect(() => {
    setPdfError(null);
  }, [order?.id]);

  useEffect(() => {
    if (!pdfError) return;
    const t = window.setTimeout(() => setPdfError(null), 5000);
    return () => window.clearTimeout(t);
  }, [pdfError]);

  if (!order) return null;

  const displayPhone = (settings.phone || '').trim() || BUSINESS_DETAILS.supportPhone;
  const primaryEmail = (settings.email || '').trim() || BUSINESS_DETAILS.primaryEmail;
  const secondaryEmail =
    primaryEmail.toLowerCase() === BUSINESS_DETAILS.supportEmail.toLowerCase()
      ? BUSINESS_DETAILS.primaryEmail
      : BUSINESS_DETAILS.supportEmail;

  const gstBillingAddress =
    order.gstBillingAddress || settings.address?.trim() || BUSINESS_DETAILS.registeredAddress;
  const warehousePickupAddress =
    order.pickupAddress || settings.warehouseAddress?.trim() || BUSINESS_DETAILS.warehouseAddress;
  const pickupPincode = settings.fshipSourcePincode?.trim() || BUSINESS_DETAILS.pickupPincode;

  const isPartialCod = order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const isFullCod = order.paymentMode === 'COD' || order.paymentMethod === 'cod';
  const advancePaid = isPartialCod
    ? order.advancePaid ?? (order.isWalkInBill ? 0 : 150)
    : isFullCod
      ? order.paymentStatus?.toLowerCase() === 'paid'
        ? order.total
        : 0
      : order.total;
  const codBalanceDue = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - advancePaid)
    : isFullCod
      ? order.paymentStatus?.toLowerCase() === 'paid'
        ? 0
        : order.codBalanceDue ?? order.total
      : 0;
  const refundDueIfAny =
    !order.isWalkInBill && isPartialCod
      ? order.refundDueIfAny ?? Math.max(0, advancePaid - order.total)
      : 0;

  const gstDetails = resolveOrderGstDetails(order);
  const {
    isNonGstInvoice,
    gstPercent: resolvedGstPercent,
    gstAmount: resolvedGstAmount,
    taxableValue,
    cgstAmount,
    sgstAmount,
    igstAmount,
    isIntraState,
    invoiceNumber: displayInvoiceNumber,
  } = gstDetails;
  const showHsnColumn = order.items.some((item) => Boolean(item.hsnCode));
  const safeOrderFileId = String(order.id || displayInvoiceNumber || 'Order')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const handlePrintInvoice = () => {
    setPdfError(null);
    window.print();
  };

  const handleDownloadPdf = async () => {
    const invoiceEl = invoiceAreaRef.current;
    if (!invoiceEl || isGeneratingPdf) return;

    setIsGeneratingPdf(true);
    setPdfError(null);

    try {
      // Wait for fonts and all images (logo + Authorized Signatory stamp) to finish loading
      if (document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      }
      await stampReadyPromiseRef.current;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await waitForImagesReady(invoiceEl, 4500);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);

      const captureWidth = 794; // A4 portrait reference width in px (96 DPI)
      const canvas = await html2canvas(invoiceEl, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: Math.max(invoiceEl.scrollWidth, captureWidth),
        onclone: (clonedDoc) => {
          const clonedEl = clonedDoc.getElementById('invoice-print-area');
          if (!clonedEl) return;
          clonedEl.style.width = `${captureWidth}px`;
          clonedEl.style.maxWidth = `${captureWidth}px`;
          clonedEl.style.margin = '0';
          clonedEl.style.background = '#ffffff';
          clonedEl.style.boxShadow = 'none';
          clonedEl.style.overflow = 'visible';
          normalizeColorsForCanvas(invoiceEl, clonedEl);
        },
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidthMm = pdf.internal.pageSize.getWidth(); // 210mm
      const pageHeightMm = pdf.internal.pageSize.getHeight(); // 297mm
      const marginMm = 10;
      const printableWidthMm = pageWidthMm - marginMm * 2;
      const printableHeightMm = pageHeightMm - marginMm * 2;

      const renderedHeightMm = (canvas.height * printableWidthMm) / canvas.width;

      if (renderedHeightMm <= printableHeightMm) {
        pdf.addImage(imgData, 'PNG', marginMm, marginMm, printableWidthMm, renderedHeightMm, undefined, 'FAST');
      } else {
        // Multi-page slice so long invoices never get cut off
        let remainingHeightMm = renderedHeightMm;
        let positionYmm = marginMm;
        pdf.addImage(imgData, 'PNG', marginMm, positionYmm, printableWidthMm, renderedHeightMm, undefined, 'FAST');
        remainingHeightMm -= printableHeightMm;

        while (remainingHeightMm > 0.5) {
          positionYmm -= printableHeightMm;
          pdf.addPage('a4', 'portrait');
          pdf.addImage(imgData, 'PNG', marginMm, positionYmm, printableWidthMm, renderedHeightMm, undefined, 'FAST');
          // Paint crisp top/bottom margins over bled pixels
          pdf.setFillColor(255, 255, 255);
          pdf.rect(0, 0, pageWidthMm, marginMm, 'F');
          pdf.rect(0, pageHeightMm - marginMm, pageWidthMm, marginMm, 'F');
          remainingHeightMm -= printableHeightMm;
        }
      }

      pdf.save(`Invoice-${safeOrderFileId}.pdf`);
    } catch (err) {
      console.error('[InvoiceModal] PDF generation failed:', err);
      setPdfError(
        'Direct PDF download failed. Opening Print dialog so you can choose "Save as PDF".'
      );
      window.setTimeout(() => {
        window.print();
      }, 350);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:static print:bg-white print:p-0 print:block">
      <div className="relative w-full max-w-2xl max-h-[92dvh] bg-white text-slate-900 rounded-2xl shadow-2xl overflow-hidden flex flex-col print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        {/* Sticky Modal Controls (Not printed) */}
        <div className="print:hidden shrink-0 p-3 sm:p-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold truncate">
            {isNonGstInvoice ? 'Retail Bill & Counter Receipt' : 'Tax Invoice & Dispatch Receipt'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-800 disabled:cursor-wait text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePrintInvoice}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {pdfError && (
          <div
            role="alert"
            className="print:hidden shrink-0 px-4 py-2 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{pdfError}</span>
          </div>
        )}

        {/* Scrollable Printable Invoice Sheet */}
        <div className="flex-1 overflow-y-auto overscroll-contain print:overflow-visible">
          <div
            id="invoice-print-area"
            ref={invoiceAreaRef}
            className="p-5 sm:p-8 space-y-6 text-xs text-slate-800 bg-white"
          >
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4 border-b border-slate-300 pb-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 mb-2">
                  <BrandLogo size="md" crossOrigin="anonymous" />
                  <div>
                    <h1 className="text-lg font-black tracking-tight text-slate-900">
                      SAHAJ CAPITAL AUTOMOBILE
                    </h1>
                    <span className="text-[10px] text-slate-500 font-semibold uppercase">
                      Authorized OEM Bike Spare Parts
                    </span>
                  </div>
                </div>
                <p className="text-slate-700 max-w-md leading-relaxed">
                  <strong className="text-slate-900">Registered GST Billing Address:</strong>{' '}
                  {gstBillingAddress}
                </p>
                <p className="text-slate-700 max-w-md leading-relaxed">
                  <strong className="text-slate-900">Warehouse / Pickup &amp; Dispatch Address:</strong>{' '}
                  {warehousePickupAddress}
                </p>
                <p className="text-slate-600 pt-1">
                  Phone / WhatsApp: <strong>{displayPhone}</strong> ({BUSINESS_DETAILS.localPhone})
                </p>
                <p className="text-slate-600">
                  Email: <strong>{primaryEmail}</strong> · Support: {secondaryEmail}
                </p>
                {!isNonGstInvoice && (
                  <p className="font-mono text-slate-900 font-bold">
                    GSTIN: {settings.gstin || BUSINESS_DETAILS.gstin}
                  </p>
                )}
              </div>

              <div className="sm:text-right shrink-0">
                <span className="text-lg font-bold text-slate-900 uppercase">
                  {isNonGstInvoice ? 'Retail Invoice / Bill' : 'Tax Invoice'}
                </span>
                <p className="font-mono text-slate-600 mt-1">
                  Invoice #: <strong>{displayInvoiceNumber}</strong>
                </p>
                <p className="text-slate-600">
                  Date: {new Date(order.date).toLocaleDateString('en-IN')}
                </p>
                <p className="text-slate-600">
                  Billing Mode: <strong>{order.paymentMode || 'Full Prepaid'}</strong>
                </p>
                <p className="text-slate-600">
                  Status: <strong className="uppercase text-emerald-700">{order.paymentStatus}</strong> ({order.paymentMethod})
                </p>
                {order.razorpayPaymentId && (
                  <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                    Razorpay ID: <strong>{order.razorpayPaymentId}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Customer & Shipping Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <h3 className="font-bold text-slate-900 uppercase text-[11px] mb-1">
                  Billed &amp; Shipped To:
                </h3>
                <p className="font-bold text-slate-900 text-sm">{order.customer.fullName}</p>
                {order.customer.street && <p className="text-slate-600">{order.customer.street}</p>}
                {(order.customer.city || order.customer.state || order.customer.pincode) && (
                  <p className="text-slate-600">
                    {[order.customer.city, order.customer.state].filter(Boolean).join(', ')}
                    {order.customer.pincode ? ` - ${order.customer.pincode}` : ''}
                  </p>
                )}
                <p className="text-slate-600">Mobile: {order.customer.phone}</p>
                {order.customer.email && (
                  <p className="text-slate-600">Email: {order.customer.email}</p>
                )}
                {order.customerGstin && (
                  <p className="font-mono text-slate-900 font-semibold mt-0.5">
                    Customer GSTIN: {order.customerGstin}
                  </p>
                )}
              </div>

              <div>
                <h3 className="font-bold text-slate-900 uppercase text-[11px] mb-1">
                  {order.isWalkInBill ? 'Counter / Dispatch Information:' : 'Shipment Information:'}
                </h3>
                <p className="text-slate-700">
                  Vehicle Fitment: <strong>{order.customer.bikeModel || 'Motorcycle OEM'}</strong>
                </p>
                <p className="text-slate-700">
                  Delivery / Courier:{' '}
                  <strong>
                    {order.courierName ||
                      (order.isWalkInBill ? 'Shop Counter Pickup' : 'Fship / Delhivery Express')}
                  </strong>
                </p>
                {(!order.isWalkInBill || order.trackingNumber) && (
                  <p className="text-slate-700">
                    Waybill / Tracking:{' '}
                    <strong className="font-mono">{order.trackingNumber || 'Pending Dispatch'}</strong>
                  </p>
                )}
                <p className="text-slate-700">
                  Dispatch Origin PIN: <strong className="font-mono">{pickupPincode}</strong>
                </p>
                {order.transactionRef && (
                  <p className="text-slate-700 truncate">
                    Transaction Ref: <span className="font-mono">{order.transactionRef}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Table of items */}
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-300 text-slate-600 text-[11px] uppercase">
                  <th className="py-2">Item Description</th>
                  <th className="py-2">OEM Code</th>
                  {showHsnColumn && <th className="py-2">HSN</th>}
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {order.items.map((item, i) => (
                  <tr key={i} className="py-2">
                    <td className="py-2.5 font-medium text-slate-900 max-w-xs">{item.name}</td>
                    <td className="py-2.5 font-mono text-slate-500">{item.partNumber}</td>
                    {showHsnColumn && (
                      <td className="py-2.5 font-mono text-slate-500">{item.hsnCode || '—'}</td>
                    )}
                    <td className="py-2.5 text-right tabular-nums">
                      ₹{item.price.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 text-center tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 text-right font-bold tabular-nums">
                      ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Calculations Summary */}
            <div className="flex justify-end pt-2">
              <div className="w-84 space-y-1.5 text-right">
                <div className="flex justify-between text-slate-600">
                  <span>
                    {isNonGstInvoice || gstDetails.gstMode === 'exclusive'
                      ? 'Subtotal:'
                      : 'Items Total (Incl. GST):'}
                  </span>
                  <span className="tabular-nums">₹{order.subtotal.toLocaleString('en-IN')}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>{order.isWalkInBill ? 'Discount:' : 'Prepaid Discount:'}</span>
                    <span className="tabular-nums">-₹{order.discount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                {isNonGstInvoice ? (
                  <div className="flex justify-between text-slate-600">
                    <span>GST:</span>
                    <span className="tabular-nums font-medium">Not Applicable (0%)</span>
                  </div>
                ) : (
                  <div className="py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1 text-[11px]">
                    <div className="flex justify-between text-slate-700">
                      <span>Taxable Value (Excl. GST):</span>
                      <span className="tabular-nums font-semibold">
                        ₹{formatCurrency2(taxableValue)}
                      </span>
                    </div>
                    {isIntraState ? (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>
                            CGST ({resolvedGstPercent / 2}%
                            {gstDetails.gstMode === 'inclusive' ? ' Incl.' : ''}):
                          </span>
                          <span className="tabular-nums">₹{formatCurrency2(cgstAmount)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>
                            SGST ({resolvedGstPercent / 2}%
                            {gstDetails.gstMode === 'inclusive' ? ' Incl.' : ''}):
                          </span>
                          <span className="tabular-nums">₹{formatCurrency2(sgstAmount)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="flex justify-between text-slate-600">
                        <span>
                          IGST ({resolvedGstPercent}%
                          {gstDetails.gstMode === 'inclusive' ? ' Incl.' : ''}):
                        </span>
                        <span className="tabular-nums">₹{formatCurrency2(igstAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-800 font-semibold border-t border-slate-200 pt-1">
                      <span>
                        Total GST ({resolvedGstPercent}%{' '}
                        {gstDetails.gstMode === 'exclusive' ? 'Extra' : 'Included'}):
                      </span>
                      <span className="tabular-nums">
                        {gstDetails.gstMode === 'exclusive' ? '+' : ''}₹
                        {formatCurrency2(resolvedGstAmount)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex justify-between text-slate-600">
                  <span>
                    {order.isWalkInBill ? 'Shipping / Fitting Charge:' : 'Shipping & Handling:'}
                  </span>
                  <span className="tabular-nums">
                    {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee.toLocaleString('en-IN')}`}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-300">
                  <span>
                    {order.isWalkInBill
                      ? 'Invoice Total:'
                      : isNonGstInvoice
                        ? 'Order Total:'
                        : 'Grand Total (Incl. of all Taxes):'}
                  </span>
                  <span className="tabular-nums text-blue-700">
                    ₹{order.total.toLocaleString('en-IN')}
                  </span>
                </div>
                {!isNonGstInvoice && gstDetails.gstMode === 'inclusive' && (
                  <p className="text-[10px] text-slate-500 font-medium text-right">
                    All selling prices are inclusive of {resolvedGstPercent}% GST.
                  </p>
                )}

                {(isPartialCod || (order.isWalkInBill && isFullCod && codBalanceDue > 0)) && (
                  <div className="pt-1.5 space-y-1 border-t border-dashed border-slate-300">
                    {advancePaid > 0 && (
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>{order.isWalkInBill ? 'Advance Paid:' : 'Token Advance Paid:'}</span>
                        <span className="tabular-nums">₹{advancePaid.toLocaleString('en-IN')}</span>
                      </div>
                    )}
                    {refundDueIfAny > 0 ? (
                      <div className="text-left p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-[11px]">
                        Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹
                        {refundDueIfAny.toLocaleString('en-IN')}
                      </div>
                    ) : (
                      <div className="flex justify-between text-red-700 font-black text-sm">
                        <span>
                          {order.isWalkInBill ? 'Balance Payable:' : 'Balance Due on Delivery:'}
                        </span>
                        <span className="tabular-nums">
                          ₹{codBalanceDue.toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {order.notes && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700">
                <strong className="text-slate-900">Remarks / Notes:</strong> {order.notes}
              </div>
            )}

            {isPartialCod && !order.isWalkInBill && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-950 font-medium leading-relaxed">
                Note: ₹150 token advance is required to confirm your COD order. Any remaining/excess amount after order delivery &amp; shipping adjustment will be refunded directly to your UPI ID or Bank Account.
              </div>
            )}

            {/* Footer Notes */}
            <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 text-[11px] text-slate-500">
              <div className="space-y-0.5">
                <p className="font-semibold text-slate-700">Dispatch &amp; Warranty Notes:</p>
                <p>• 100% Genuine OEM parts with manufacturer warranty.</p>
                <p>• 7-day hassle-free replacement if part does not fit verified model.</p>
                <p>• Pickup / Dispatch Hub: Crossings Republik, Ghaziabad, Uttar Pradesh - {pickupPincode}.</p>
              </div>
              <div className="text-right self-end shrink-0 flex flex-col items-end">
                <p className="text-[11px] font-bold text-slate-800 mb-1">
                  For {settings.storeName || 'SAHAJ CAPITAL AUTOMOBILE'}
                </p>
                {resolvedStampSrc && !stampError ? (
                  <div className="min-h-[60px] flex items-end justify-end mb-1">
                    <img
                      src={resolvedStampSrc}
                      alt="Authorized Signatory Stamp"
                      crossOrigin="anonymous"
                      onError={() => setStampError(true)}
                      className="max-h-[68px] w-auto max-w-[180px] object-contain select-none"
                    />
                  </div>
                ) : (
                  <div className="h-12 border-b border-slate-400 w-40 mb-1" />
                )}
                <p className="font-bold text-slate-800 border-t border-slate-300 pt-1 px-2">
                  Authorized Signatory
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

