import React from 'react';
import { Order, StoreSettings } from '../types';
import { BrandLogo } from './BrandLogo';
import { BUSINESS_DETAILS } from '../data/policiesData';
import { X, Printer } from 'lucide-react';

interface InvoiceModalProps {
  order: Order | null;
  settings: StoreSettings;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, settings, onClose }) => {
  if (!order) return null;

  const displayPhone = (settings.phone || '').trim() || BUSINESS_DETAILS.supportPhone;
  const primaryEmail = (settings.email || '').trim() || BUSINESS_DETAILS.primaryEmail;
  const secondaryEmail =
    primaryEmail.toLowerCase() === BUSINESS_DETAILS.supportEmail.toLowerCase()
      ? BUSINESS_DETAILS.primaryEmail
      : BUSINESS_DETAILS.supportEmail;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-2xl bg-white text-slate-900 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Modal Controls (Not printed) */}
        <div className="print:hidden p-4 bg-slate-900 text-white flex items-center justify-between">
          <span className="text-xs font-semibold">Tax Invoice & Dispatch Receipt</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Invoice</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="p-8 space-y-6 text-xs text-slate-800 bg-white">
          {/* Header */}
          <div className="flex justify-between items-start border-b border-slate-300 pb-6">
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <BrandLogo size="md" />
                <div>
                  <h1 className="text-lg font-black tracking-tight text-slate-900">
                    SAHAJ CAPITAL AUTOMOBILE
                  </h1>
                  <span className="text-[10px] text-slate-500 font-semibold uppercase">
                    Authorized OEM Bike Spare Parts
                  </span>
                </div>
              </div>
              <p className="text-slate-600 max-w-sm leading-relaxed">{settings.address}</p>
              <p className="text-slate-600 mt-1">
                Phone / WhatsApp: <strong>{displayPhone}</strong>
              </p>
              <p className="text-slate-600 mt-0.5">
                Email: <strong>{primaryEmail}</strong> · Support: {secondaryEmail}
              </p>
              <p className="font-mono text-slate-800 font-bold mt-0.5">GSTIN: {settings.gstin || BUSINESS_DETAILS.gstin}</p>
            </div>

            <div className="text-right">
              <span className="text-lg font-bold text-slate-900 uppercase">Tax Invoice</span>
              <p className="font-mono text-slate-600 mt-1">Invoice #: <strong>INV-{order.id}</strong></p>
              <p className="text-slate-600">Date: {new Date(order.date).toLocaleDateString('en-IN')}</p>
              <p className="text-slate-600">Status: <strong className="uppercase text-emerald-700">{order.paymentStatus}</strong> ({order.paymentMethod})</p>
            </div>
          </div>

          {/* Customer & Shipping Details */}
          <div className="grid grid-cols-2 gap-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <h3 className="font-bold text-slate-900 uppercase text-[11px] mb-1">Billed & Shipped To:</h3>
              <p className="font-bold text-slate-900 text-sm">{order.customer.fullName}</p>
              <p className="text-slate-600">{order.customer.street}</p>
              <p className="text-slate-600">{order.customer.city}, {order.customer.state} - {order.customer.pincode}</p>
              <p className="text-slate-600">Mobile: {order.customer.phone}</p>
            </div>

            <div>
              <h3 className="font-bold text-slate-900 uppercase text-[11px] mb-1">Shipment Information:</h3>
              <p className="text-slate-700">Vehicle Fitment: <strong>{order.customer.bikeModel || 'Motorcycle OEM'}</strong></p>
              <p className="text-slate-700">Courier Partner: <strong>{order.courierName || 'Delhivery Express'}</strong></p>
              <p className="text-slate-700">Waybill / Tracking: <strong className="font-mono">{order.trackingNumber || 'Pending Dispatch'}</strong></p>
              {order.transactionRef && (
                <p className="text-slate-700 truncate">Transaction Ref: <span className="font-mono">{order.transactionRef}</span></p>
              )}
            </div>
          </div>

          {/* Table of items */}
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 text-slate-600 text-[11px] uppercase">
                <th className="py-2">Item Description</th>
                <th className="py-2">OEM Code</th>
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
                  <td className="py-2.5 text-right tabular-nums">₹{item.price.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 text-center tabular-nums">{item.quantity}</td>
                  <td className="py-2.5 text-right font-bold tabular-nums">₹{(item.price * item.quantity).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Calculations Summary */}
          <div className="flex justify-end pt-2">
            <div className="w-64 space-y-1.5 text-right">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="tabular-nums">₹{order.subtotal.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Estimated GST (18% Incl.):</span>
                <span className="tabular-nums">₹{Math.round(order.subtotal * 0.18 / 1.18).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Shipping & Handling:</span>
                <span className="tabular-nums">{order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-300">
                <span>Grand Total:</span>
                <span className="tabular-nums text-blue-700">₹{order.total.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          {/* Footer Terms */}
          <div className="pt-6 border-t border-slate-200 flex justify-between items-end text-[11px] text-slate-500">
            <div>
              <p className="font-semibold text-slate-700">Terms & Conditions:</p>
              <p>• 100% Genuine OEM parts with manufacturer warranty.</p>
              <p>• 7-day hassle-free replacement if part does not fit verified model.</p>
              <p>• Dispatch Hub: Ghaziabad, Uttar Pradesh - 201009.</p>
            </div>
            <div className="text-right">
              <div className="h-10 border-b border-slate-400 w-36 mb-1" />
              <p className="font-bold text-slate-800">Authorized Signatory</p>
              <p className="text-[10px] text-slate-500">{settings.storeName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
