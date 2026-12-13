import React, { useState } from 'react';
import { Order } from '../../types';
import { Edit3, X, User, Truck, PackageCheck, CheckCircle2 } from 'lucide-react';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';

interface AdminEditOrderModalProps {
  order: Order;
  onSave: (orderId: string, updates: Partial<Order>) => void;
  onClose: () => void;
}

export const AdminEditOrderModal: React.FC<AdminEditOrderModalProps> = ({
  order,
  onSave,
  onClose,
}) => {
  const [orderForm, setOrderForm] = useState({
    fullName: order.customer.fullName || '',
    phone: order.customer.phone || '',
    street: order.customer.street || '',
    city: order.customer.city || '',
    state: order.customer.state || 'Uttar Pradesh',
    pincode: order.customer.pincode || '',
    bikeModel: order.customer.bikeModel || '',
    total: order.total,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    orderStatus: order.orderStatus,
    trackingNumber: order.trackingNumber || '',
    courierName: order.courierName || 'Delhivery Surface',
  });

  const saveFeedback = useSaveFeedback();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveFeedback.runSave(() => {
      onSave(order.id, {
        total: Number(orderForm.total),
        paymentStatus: orderForm.paymentStatus,
        paymentMethod: orderForm.paymentMethod,
        orderStatus: orderForm.orderStatus,
        trackingNumber: orderForm.trackingNumber.trim().toUpperCase() || undefined,
        courierName: orderForm.courierName.trim() || undefined,
        customer: {
          ...order.customer,
          fullName: orderForm.fullName,
          phone: orderForm.phone,
          street: orderForm.street,
          city: orderForm.city,
          state: orderForm.state,
          pincode: orderForm.pincode,
          bikeModel: orderForm.bikeModel,
        },
      });
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-2xl max-h-[92dvh] bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
        <div className="shrink-0 p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-sky-950/40 via-slate-900 to-amber-950/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
              <Edit3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 flex-wrap">
                <span>Edit Complete Order Details (आर्डर एडिट करें)</span>
                <span className="text-amber-400 font-mono text-xs">{order.id}</span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                ग्राहक की जानकारी, पता, पेमेंट व डिलीवरी स्थिति बदलें
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit order modal"
            className="shrink-0 p-2 bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4 text-xs">
          {/* Customer Info Section */}
          <div className="space-y-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <h4 className="font-bold text-xs uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              <span>Customer Contact Details (ग्राहक की जानकारी)</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Customer Full Name *</label>
                <input
                  type="text"
                  required
                  value={orderForm.fullName}
                  onChange={(e) => setOrderForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Phone Number (10 digits) *</label>
                <input
                  type="tel"
                  required
                  value={orderForm.phone}
                  onChange={(e) => setOrderForm((prev) => ({ ...prev, phone: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 font-semibold mb-1">Bike Model (वाहन मॉडल)</label>
                <input
                  type="text"
                  value={orderForm.bikeModel}
                  onChange={(e) => setOrderForm((prev) => ({ ...prev, bikeModel: e.target.value }))}
                  placeholder="e.g. Royal Enfield Classic 350 / Hero Splendor"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Shipping Address Section */}
          <div className="space-y-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <h4 className="font-bold text-xs uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              <span>Shipping Address (डिलीवरी का पता)</span>
            </h4>
            <div className="space-y-3">
              <div>
                <label className="block text-slate-400 font-semibold mb-1">
                  Street / House / Colony Address *
                </label>
                <input
                  type="text"
                  required
                  value={orderForm.street}
                  onChange={(e) => setOrderForm((prev) => ({ ...prev, street: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">City / District *</label>
                  <input
                    type="text"
                    required
                    value={orderForm.city}
                    onChange={(e) => setOrderForm((prev) => ({ ...prev, city: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">State *</label>
                  <input
                    type="text"
                    required
                    value={orderForm.state}
                    onChange={(e) => setOrderForm((prev) => ({ ...prev, state: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Pincode *</label>
                  <input
                    type="text"
                    required
                    value={orderForm.pincode}
                    onChange={(e) => setOrderForm((prev) => ({ ...prev, pincode: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Order Status & Financials */}
          <div className="space-y-3 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
            <h4 className="font-bold text-xs uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <PackageCheck className="w-3.5 h-3.5" />
              <span>Order Status, Amount & Courier Details</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Total Amount (₹) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={orderForm.total}
                  onChange={(e) => setOrderForm((prev) => ({ ...prev, total: Number(e.target.value) }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500 font-bold"
                />
              </div>
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Payment Status</label>
                <select
                  value={orderForm.paymentStatus}
                  onChange={(e) =>
                    setOrderForm((prev) => ({
                      ...prev,
                      paymentStatus: e.target.value as Order['paymentStatus'],
                    }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                >
                  <option value="Paid">Paid (भुगतान प्राप्त)</option>
                  <option value="Partial Paid">Partial Paid (₹150 Token Paid)</option>
                  <option value="paid">paid (Legacy)</option>
                  <option value="pending">Pending (लंबित)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Payment Method</label>
                <select
                  value={orderForm.paymentMethod}
                  onChange={(e) =>
                    setOrderForm((prev) => ({
                      ...prev,
                      paymentMethod: e.target.value as Order['paymentMethod'],
                    }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                >
                  <option value="Online (Razorpay)">Online (Razorpay)</option>
                  <option value="Partial COD">Partial COD (₹150 Advance)</option>
                  <option value="razorpay">Razorpay</option>
                  <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="cod">Cash on Delivery (Legacy COD)</option>
                  <option value="card">Debit / Credit Card</option>
                  <option value="netbanking">Net Banking</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Order Status</label>
                <select
                  value={orderForm.orderStatus}
                  onChange={(e) =>
                    setOrderForm((prev) => ({
                      ...prev,
                      orderStatus: e.target.value as Order['orderStatus'],
                    }))
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500 capitalize"
                >
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="packed">Packed</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Courier Partner</label>
                <input
                  type="text"
                  value={orderForm.courierName}
                  onChange={(e) => setOrderForm((prev) => ({ ...prev, courierName: e.target.value }))}
                  placeholder="e.g. Delhivery Surface"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-slate-400 font-semibold mb-1">Tracking Number / AWB</label>
                <input
                  type="text"
                  value={orderForm.trackingNumber}
                  onChange={(e) =>
                    setOrderForm((prev) => ({ ...prev, trackingNumber: e.target.value }))
                  }
                  placeholder="e.g. DEL-98471789"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>
            </div>
          </div>

          {/* Items List Preview */}
          <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 space-y-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              Items in this order ({order.items.length})
            </span>
            {order.items.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between text-xs py-1 text-slate-300"
              >
                <span className="truncate pr-2">
                  • {item.quantity}x {item.name} ({item.partNumber})
                </span>
                <span className="font-mono text-amber-400">
                  ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800">
            <div className="text-[11px]">
              {saveFeedback.isSaved ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Saved successfully!</span>
                </span>
              ) : (
                <span className="text-slate-400">Saves directly to Firestore without closing.</span>
              )}
            </div>
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
              <AdminSaveButton
                type="submit"
                state={saveFeedback.state}
                label="Save Order Changes"
                className="px-5 py-2 rounded-xl"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
