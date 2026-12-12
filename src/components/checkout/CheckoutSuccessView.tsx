import React from 'react';
import { Order, StoreSettings } from '../../types';
import { BUSINESS_DETAILS } from '../../data/policiesData';
import { CheckCircle2, PackageCheck, Printer } from 'lucide-react';

interface CheckoutSuccessViewProps {
  order: Order;
  settings?: StoreSettings;
  onClose: () => void;
  onOpenCustomerPortal?: () => void;
}

export const CheckoutSuccessView: React.FC<CheckoutSuccessViewProps> = ({
  order,
  settings,
  onClose,
  onOpenCustomerPortal,
}) => {
  const gstBillingAddress =
    order.gstBillingAddress || settings?.address?.trim() || BUSINESS_DETAILS.registeredAddress;
  const pickupAddress =
    order.pickupAddress || settings?.warehouseAddress?.trim() || BUSINESS_DETAILS.warehouseAddress;
  const gstin = settings?.gstin?.trim() || BUSINESS_DETAILS.gstin;
  const supportPhone = settings?.phone?.trim() || BUSINESS_DETAILS.supportPhone;

  return (
    <div className="p-6 sm:p-8 text-center space-y-6">
      <div className="w-16 h-16 bg-emerald-50 border-2 border-emerald-500 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
        <CheckCircle2 className="w-10 h-10" />
      </div>

      <div>
        <h3 className="text-2xl font-black text-slate-900">Parts Booking Confirmed!</h3>
        <p className="text-sm text-slate-600 mt-1">
          Dhanyawad! Sahaj Capital Automobile team is preparing your package.
        </p>
        <div className="inline-block mt-3 px-3 py-1 bg-red-50 border border-red-200 rounded-lg text-red-700 font-mono text-sm font-bold">
          Order Booking ID: {order.id}
        </div>
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left text-xs space-y-2">
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Customer:</span>
          <span className="text-slate-900 font-bold text-right">
            {order.customer.fullName} ({order.customer.phone})
          </span>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Delivery Address:</span>
          <span className="text-slate-900 font-medium text-right max-w-xs">
            {order.customer.street}, {order.customer.city} - {order.customer.pincode}
          </span>
        </div>
        <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
          <span className="text-slate-500 shrink-0">Payment Status:</span>
          <span className="text-emerald-700 font-bold uppercase text-right">
            {order.paymentStatus} via {order.paymentMethod}
          </span>
        </div>
        {order.razorpayPaymentId && (
          <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
            <span className="text-slate-500 shrink-0">Razorpay Payment ID:</span>
            <span className="text-slate-900 font-mono font-bold text-right">{order.razorpayPaymentId}</span>
          </div>
        )}
        <div className="flex justify-between pt-1 pb-2 border-b border-slate-200">
          <span className="text-slate-500">Total Amount:</span>
          <span className="text-red-600 font-black text-sm tabular-nums">
            ₹{order.total.toLocaleString('en-IN')}
          </span>
        </div>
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

      <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
        {onOpenCustomerPortal && (
          <button
            onClick={() => {
              onClose();
              onOpenCustomerPortal();
            }}
            className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-center gap-1.5 transition-colors"
          >
            <PackageCheck className="w-4 h-4" />
            <span>Track Status in My Account</span>
          </button>
        )}

        <button
          onClick={() => {
            window.print();
          }}
          className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold rounded-xl border border-slate-300 flex items-center justify-center gap-2 transition-colors"
        >
          <Printer className="w-4 h-4 text-slate-500" />
          <span>Print Tax Receipt</span>
        </button>

        <button
          onClick={onClose}
          className="px-5 py-2.5 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl transition-colors"
        >
          Continue Shopping
        </button>
      </div>
    </div>
  );
};
