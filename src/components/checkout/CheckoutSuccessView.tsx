import React, { useState } from 'react';
import { Order, StoreSettings } from '../../types';
import { BUSINESS_DETAILS } from '../../data/policiesData';
import { formatCurrency2, resolveOrderGstDetails } from '../../utils/gstCalculator';
import { CheckCircle2, PackageCheck, Printer, Info, Copy, Check, Receipt } from 'lucide-react';

interface CheckoutSuccessViewProps {
  order: Order;
  settings?: StoreSettings;
  onClose: () => void;
  onOpenCustomerPortal?: () => void;
  onViewInvoice?: (order: Order) => void;
}

export const CheckoutSuccessView: React.FC<CheckoutSuccessViewProps> = ({
  order,
  settings,
  onClose,
  onOpenCustomerPortal,
  onViewInvoice,
}) => {
  const [copiedOrderId, setCopiedOrderId] = useState(false);
  const gstDetails = resolveOrderGstDetails(order);

  const gstBillingAddress =
    order.gstBillingAddress || settings?.address?.trim() || BUSINESS_DETAILS.registeredAddress;
  const pickupAddress =
    order.pickupAddress || settings?.warehouseAddress?.trim() || BUSINESS_DETAILS.warehouseAddress;
  const gstin = settings?.gstin?.trim() || BUSINESS_DETAILS.gstin;
  const supportPhone = settings?.phone?.trim() || BUSINESS_DETAILS.supportPhone;

  const isPartialCod = order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const advancePaid = isPartialCod ? order.advancePaid ?? 150 : order.total;
  const codBalanceDue = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - 150)
    : order.paymentMethod === 'cod'
      ? order.total
      : 0;
  const refundDueIfAny = isPartialCod ? order.refundDueIfAny ?? Math.max(0, 150 - order.total) : 0;

  const resolvedPaymentId = (order.razorpayPaymentId || order.razorpay_payment_id || '').trim();
  const formattedOrderDate = (() => {
    try {
      const dt = new Date(order.date);
      if (Number.isNaN(dt.getTime())) return '';
      return dt.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  })();
  const formattedAddress = [
    order.customer.street?.trim(),
    [order.customer.city?.trim(), order.customer.state?.trim()].filter(Boolean).join(', '),
    order.customer.pincode?.trim() ? `PIN ${order.customer.pincode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const handleCopyOrderId = () => {
    try {
      navigator.clipboard?.writeText(order.id);
      setCopiedOrderId(true);
      window.setTimeout(() => setCopiedOrderId(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="p-5 sm:p-7 text-center space-y-5">
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold uppercase tracking-wider">
        <Receipt className="w-3.5 h-3.5" />
        <span>Official Payment Confirmation Slip</span>
      </div>

      <div className="w-14 h-14 bg-emerald-50 border-2 border-emerald-500 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
        <CheckCircle2 className="w-9 h-9" />
      </div>

      <div>
        <h3 className="text-xl sm:text-2xl font-black text-slate-900">
          Payment Successful · Order Confirmed
        </h3>
        <p className="text-xs sm:text-sm text-slate-600 mt-1">
          Thank you for shopping with Sahaj Capital Automobile. Your order has been saved and confirmation SMS/Email is on the way.
        </p>

        {/* Prominent Order ID & Amount Paid Slip Summary */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left allow-text-select">
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-red-600">
                Generated Order ID
              </span>
              <span className="font-mono text-sm sm:text-base font-black text-red-800 break-all">
                {order.id}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyOrderId}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-600 hover:text-white text-red-700 text-[11px] font-bold transition-colors cursor-pointer"
            >
              {copiedOrderId ? (
                <>
                  <Check className="w-3.5 h-3.5" />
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

          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col justify-center">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              {isPartialCod ? 'Advance Paid Now' : 'Amount Paid Now'}
            </span>
            <span className="text-lg font-black text-emerald-900 tabular-nums">
              ₹{advancePaid.toLocaleString('en-IN')}
            </span>
            {resolvedPaymentId && (
              <span className="font-mono text-[11px] font-bold text-emerald-800 break-all mt-0.5">
                Payment ID: {resolvedPaymentId}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left text-xs space-y-2">
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Tax Invoice #:</span>
          <span className="text-slate-900 font-mono font-bold text-right">
            {gstDetails.invoiceNumber}
          </span>
        </div>
        {formattedOrderDate && (
          <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
            <span className="text-slate-500 shrink-0">Order Date:</span>
            <span className="text-slate-900 font-semibold text-right">
              {formattedOrderDate}
            </span>
          </div>
        )}
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Customer:</span>
          <span className="text-slate-900 font-bold text-right">
            {order.customer.fullName}
            {order.customer.phone ? ` (${order.customer.phone})` : ''}
          </span>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Delivery Address:</span>
          <span className="text-slate-900 font-medium text-right max-w-xs">
            {formattedAddress || 'Confirmed via Razorpay Checkout'}
          </span>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Payment Mode:</span>
          <span className="text-emerald-700 font-bold uppercase text-right">
            {order.paymentStatus} · {order.paymentMode || order.paymentMethod}
          </span>
        </div>
        {resolvedPaymentId && (
          <div className="flex justify-between gap-2 border-b border-slate-200 pb-2 allow-text-select">
            <span className="text-slate-500 shrink-0">Payment ID:</span>
            <span className="text-slate-900 font-mono font-bold text-right break-all">
              {resolvedPaymentId}
            </span>
          </div>
        )}

        {/* Itemized Order Summary */}
        {Array.isArray(order.items) && order.items.length > 0 && (
          <div className="pt-1 pb-2 border-b border-slate-200 space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Ordered Items ({order.items.reduce((sum, item) => sum + item.quantity, 0)} item
              {order.items.reduce((sum, item) => sum + item.quantity, 0) === 1 ? '' : 's'})
            </p>
            <div className="space-y-1.5">
              {order.items.map((item, idx) => (
                <div key={`${item.id}-${idx}`} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-slate-900 font-semibold leading-snug truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Qty: {item.quantity} × ₹{item.price.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <span className="text-slate-900 font-bold tabular-nums shrink-0">
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Order Total & Partial COD Breakdown */}
        <div className="pt-1 pb-2 border-b border-slate-200 space-y-1.5">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal:</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              ₹{order.subtotal.toLocaleString('en-IN')}
            </span>
          </div>
          {order.discount > 0 && (
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Prepaid Discount:</span>
              <span className="tabular-nums">-₹{order.discount.toLocaleString('en-IN')}</span>
            </div>
          )}
          {!gstDetails.isNonGstInvoice && (
            <>
              <div className="flex justify-between text-slate-600">
                <span>Taxable Value (Excl. GST):</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  ₹{formatCurrency2(gstDetails.taxableValue)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  GST ({gstDetails.gstPercent}% Incl. ·{' '}
                  {gstDetails.isIntraState
                    ? `CGST ₹${formatCurrency2(gstDetails.cgstAmount)} + SGST ₹${formatCurrency2(gstDetails.sgstAmount)}`
                    : `IGST ₹${formatCurrency2(gstDetails.igstAmount)}`}
                  ):
                </span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  ₹{formatCurrency2(gstDetails.gstAmount)}
                </span>
              </div>
            </>
          )}
          <div className="flex justify-between text-slate-600">
            <span>Shipping:</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee.toLocaleString('en-IN')}`}
            </span>
          </div>
          <div className="flex justify-between pt-1 border-t border-slate-200/80">
            <span className="text-slate-800 font-bold">Grand Total (Incl. of all Taxes):</span>
            <span className="text-slate-900 font-black text-sm tabular-nums">
              ₹{order.total.toLocaleString('en-IN')}
            </span>
          </div>

          {isPartialCod && (
            <>
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>Token Advance Paid:</span>
                <span className="tabular-nums">₹{advancePaid.toLocaleString('en-IN')}</span>
              </div>
              {refundDueIfAny > 0 ? (
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-[11px]">
                  Balance Payable on Delivery: ₹0 | Excess Refundable After Delivery: ₹
                  {refundDueIfAny.toLocaleString('en-IN')}
                </div>
              ) : (
                <div className="flex justify-between text-red-700 font-black">
                  <span>Balance Due on Delivery:</span>
                  <span className="text-sm tabular-nums">₹{codBalanceDue.toLocaleString('en-IN')}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Exact Customer Assurance Note for Partial COD */}
        {isPartialCod && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 flex items-start gap-2 text-[11px]">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed font-medium">
              Note: ₹150 token advance is required to confirm your COD order. Any remaining/excess amount after order delivery &amp; shipping adjustment will be refunded directly to your UPI ID or Bank Account.
            </p>
          </div>
        )}

        <div className="pt-1 space-y-1 text-[11px] text-slate-600">
          <p>
            <strong className="text-slate-800">Registered GST Billing Address:</strong> {gstBillingAddress} ·{' '}
            <span className="font-mono font-bold text-slate-800">GSTIN: {gstin}</span>
          </p>
          <p>
            <strong className="text-slate-800">Dispatch Warehouse / Pickup:</strong> {pickupAddress} ·{' '}
            <span>Support: {supportPhone}</span>
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
        {onOpenCustomerPortal && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCustomerPortal();
            }}
            className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl md:shadow-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <PackageCheck className="w-4 h-4" />
            <span>Track Status in My Account</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (onViewInvoice) {
              onViewInvoice(order);
            } else {
              window.print();
            }
          }}
          className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl border border-slate-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Printer className="w-4 h-4 text-slate-500" />
          <span>Download Invoice</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
        >
          Continue Shopping / Go to Home
        </button>
      </div>
    </div>
  );
};
