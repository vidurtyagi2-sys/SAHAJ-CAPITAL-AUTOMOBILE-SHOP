import React, { useState } from 'react';
import { Order } from '../types';
import {
  X,
  Truck,
  CheckCircle2,
  Copy,
  Check,
  Share2,
  ExternalLink,
} from 'lucide-react';

interface AdminTrackOrderModalProps {
  order: Order;
  onClose: () => void;
}

export const AdminTrackOrderModal: React.FC<AdminTrackOrderModalProps> = ({ order, onClose }) => {
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedAwb, setCopiedAwb] = useState(false);

  const isPartialCod = order.paymentMode === 'Partial COD' || order.paymentMethod === 'Partial COD';
  const advancePaid = isPartialCod ? order.advancePaid ?? 150 : 0;
  const codBalanceDue = isPartialCod
    ? order.codBalanceDue ?? Math.max(0, order.total - 150)
    : order.paymentMethod === 'cod'
      ? order.total
      : 0;
  const refundDue = isPartialCod ? order.refundDueIfAny ?? Math.max(0, 150 - order.total) : 0;

  const handleCopyAwb = () => {
    if (!order.trackingNumber) return;
    navigator.clipboard?.writeText(order.trackingNumber);
    setCopiedAwb(true);
    setTimeout(() => setCopiedAwb(false), 1800);
  };

  const handleCopyCustomerMessage = () => {
    const codNote = isPartialCod
      ? refundDue > 0
        ? ` (₹${advancePaid} Token Advance Paid · ₹0 Balance on Delivery · ₹${refundDue} Refundable after delivery)`
        : ` (₹${advancePaid} Token Advance Paid · Balance Due on Delivery: ₹${codBalanceDue})`
      : '';
    const msg =
      `नमस्ते ${order.customer.fullName}, आपका Sahaj Capital Automobile का ऑर्डर (${order.id})${codNote} ` +
      (order.trackingNumber
        ? `${order.courierName || 'Fship Courier'} से डिस्पैच हो गया है। आपका AWB / Tracking Number: ${order.trackingNumber} है। आप हमारी वेबसाइट पर "Track Order" में जाकर लाइव स्टेटस देख सकते हैं।`
        : `कन्फर्म हो गया है। स्टेटस: ${order.orderStatus.toUpperCase()}।`);
    navigator.clipboard?.writeText(msg);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2500);
  };

  const steps = [
    { key: 'pending', label: 'New Order' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'packed', label: 'Packed' },
    { key: 'shipped', label: 'Dispatched' },
    { key: 'delivered', label: 'Delivered' },
  ];
  const currentIdx = Math.max(
    0,
    steps.findIndex((s) => s.key === order.orderStatus)
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-xl max-h-[92dvh] bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Sticky Header */}
        <div className="shrink-0 p-4 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Order Tracking &amp; Dispatch Details
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Order <span className="font-mono text-amber-400 font-bold">{order.id}</span> · {order.customer.fullName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tracking modal"
            className="shrink-0 p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5 text-xs">
          {/* AWB & Customer Share Banner */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                AWB / Tracking Number ({order.courierName || 'Fship Courier'})
              </span>
              {order.trackingNumber ? (
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="font-mono text-base font-black text-sky-300 tracking-wider">
                    {order.trackingNumber}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAwb}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold inline-flex items-center gap-1 border border-slate-700"
                  >
                    {copiedAwb ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedAwb ? 'Copied' : 'Copy AWB'}</span>
                  </button>
                  <a
                    href={`https://app.fship.in/track?awb=${encodeURIComponent(order.trackingNumber)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold inline-flex items-center gap-1"
                  >
                    <span>Fship Track</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ) : (
                <span className="text-amber-400 font-semibold">AWB not entered yet — use Dispatch button to add</span>
              )}
            </div>

            <button
              type="button"
              onClick={handleCopyCustomerMessage}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1.5 transition"
            >
              {copiedMsg ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedMsg ? 'Message Copied!' : 'Copy Customer Track Msg'}</span>
            </button>
          </div>

          {/* Order Milestone Stepper */}
          <div className="grid grid-cols-5 gap-1.5">
            {steps.map((step, idx) => {
              const done = order.orderStatus !== 'cancelled' && idx <= currentIdx;
              return (
                <div
                  key={step.key}
                  className={`p-2 rounded-lg text-center border ${
                    done
                      ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-300'
                      : 'bg-slate-900/60 border-slate-800 text-slate-500'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 mx-auto mb-1 ${done ? 'text-emerald-400' : 'text-slate-600'}`}
                  />
                  <span className="text-[10px] font-bold block leading-tight">{step.label}</span>
                </div>
              );
            })}
          </div>

          {/* Order Timeline */}
          {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
              <span className="font-bold text-white block">Saved Dispatch &amp; Status Timeline</span>
              <div className="space-y-2">
                {order.statusHistory.map((step, idx) => (
                  <div
                    key={`${step.status}-${idx}`}
                    className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className={`font-bold ${step.done ? 'text-white' : 'text-slate-500'}`}>
                        {step.title}
                      </p>
                      <p className="text-[11px] text-slate-400">{step.description}</p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">{step.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Delivery Destination & Payment Breakdown Summary */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2 text-[11px]">
            <div>
              <span className="text-slate-500 block">Delivering To</span>
              <span className="text-white font-semibold">
                {order.customer.street}, {order.customer.city}, {order.customer.state} - {order.customer.pincode}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-800 flex flex-wrap justify-between gap-2">
              <div>
                <span className="text-slate-500 block">Payment Mode</span>
                <span className="font-bold uppercase text-amber-400">
                  {order.paymentMode || order.paymentMethod} ({order.paymentStatus})
                </span>
              </div>
              <div className="text-right">
                <span className="text-slate-500 block">Order Total</span>
                <span className="font-black text-white">₹{order.total.toLocaleString('en-IN')}</span>
                {isPartialCod && (
                  <span className="block text-[10px] text-emerald-400 font-bold">
                    Advance Paid: ₹{advancePaid} ·{' '}
                    {refundDue > 0
                      ? `Balance: ₹0 (₹${refundDue} Refundable)`
                      : `COD Collectible: ₹${codBalanceDue}`}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
