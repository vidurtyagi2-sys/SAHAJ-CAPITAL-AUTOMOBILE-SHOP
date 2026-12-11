import React, { useEffect, useState } from 'react';
import { Order } from '../types';
import { useStore } from '../context/StoreContext';
import { trackFshipShipment } from '../utils/fshipApi';
import { trackDelhiveryWaybill, DelhiveryTrackResult } from '../utils/delhiveryApi';
import {
  X,
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  Share2,
} from 'lucide-react';

interface AdminTrackOrderModalProps {
  order: Order;
  onClose: () => void;
}

export const AdminTrackOrderModal: React.FC<AdminTrackOrderModalProps> = ({ order, onClose }) => {
  const { settings, fshipApiSignature } = useStore();
  const [liveData, setLiveData] = useState<DelhiveryTrackResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedAwb, setCopiedAwb] = useState(false);

  const fetchLive = async () => {
    if (!order.trackingNumber) return;
    setLoading(true);
    try {
      const fshipRes = await trackFshipShipment(order.trackingNumber, {
        env: settings.fshipEnv || 'staging',
        clientKey: fshipApiSignature || undefined,
      });
      if (fshipRes.found) {
        setLiveData({
          found: true,
          waybill: fshipRes.waybill,
          status: fshipRes.status,
          location: fshipRes.location,
          expectedDelivery: fshipRes.expectedDelivery,
          scans: fshipRes.scans,
        });
        return;
      }

      const res = await trackDelhiveryWaybill(order.trackingNumber);
      setLiveData(
        res.found
          ? res
          : {
              found: false,
              waybill: order.trackingNumber,
              error: fshipRes.error || res.error,
            }
      );
    } catch {
      setLiveData({
        found: false,
        waybill: order.trackingNumber,
        error: 'Unable to reach live courier tracking server.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (order.trackingNumber) {
      fetchLive();
    }
  }, [order.trackingNumber]);

  const handleCopyAwb = () => {
    if (!order.trackingNumber) return;
    navigator.clipboard?.writeText(order.trackingNumber);
    setCopiedAwb(true);
    setTimeout(() => setCopiedAwb(false), 1800);
  };

  const handleCopyCustomerMessage = () => {
    const msg =
      `नमस्ते ${order.customer.fullName}, आपका Sahaj Capital Automobile का ऑर्डर (${order.id}) ` +
      (order.trackingNumber
        ? `${order.courierName || 'FShip / Delhivery'} से डिस्पैच हो गया है। आपका AWB / Tracking Number: ${order.trackingNumber} है। आप हमारी वेबसाइट पर "Track Order" में जाकर लाइव स्टेटस देख सकते हैं।`
        : `कन्फर्म हो गया है। स्टेटस: ${order.orderStatus.toUpperCase()}।`);
    navigator.clipboard?.writeText(msg);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 2500);
  };

  const steps = [
    { key: 'pending', label: 'New Order' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'packed', label: 'Packed' },
    { key: 'shipped', label: 'Shipped (AWB)' },
    { key: 'delivered', label: 'Delivered' },
  ];
  const currentIdx = Math.max(
    0,
    steps.findIndex((s) => s.key === order.orderStatus)
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-xl bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Live Order Tracking (ग्राहक ऑर्डर ट्रैकिंग)</h3>
              <p className="text-[11px] text-slate-400">
                Order <span className="font-mono text-amber-400 font-bold">{order.id}</span> · {order.customer.fullName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {/* AWB & Customer Share Banner */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">
                AWB / Tracking Number ({order.courierName || 'FShip / Delhivery'})
              </span>
              {order.trackingNumber ? (
                <div className="flex items-center gap-2 mt-0.5">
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
                </div>
              ) : (
                <span className="text-amber-400 font-semibold">Shipment / AWB not generated yet</span>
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

          {/* Live FShip / Delhivery Courier Scans */}
          {order.trackingNumber && (
            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-red-400" />
                  <span>Live FShip / Delhivery Courier Status</span>
                </span>
                <button
                  type="button"
                  onClick={fetchLive}
                  disabled={loading}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {loading ? (
                <div className="py-6 text-center text-slate-400 flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                  <span>Fetching live transit scans from courier API...</span>
                </div>
              ) : liveData?.found ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-800/70 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase text-emerald-400 font-bold block">Current Status</span>
                      <span className="text-sm font-black text-white">{liveData.status}</span>
                      {liveData.location && (
                        <span className="block text-[11px] text-emerald-300 mt-0.5">Hub: {liveData.location}</span>
                      )}
                    </div>
                    {liveData.expectedDelivery && (
                      <div className="text-right">
                        <span className="text-[10px] uppercase text-slate-400 block">Expected Delivery</span>
                        <span className="font-mono font-bold text-amber-300">{liveData.expectedDelivery}</span>
                      </div>
                    )}
                  </div>

                  {liveData.scans && liveData.scans.length > 0 && (
                    <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                      {liveData.scans.map((scan, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-start justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-white">{scan.status || 'Transit Update'}</p>
                            {scan.location && <p className="text-[11px] text-slate-400">{scan.location}</p>}
                            {scan.instructions && (
                              <p className="text-[11px] text-slate-500 mt-0.5">{scan.instructions}</p>
                            )}
                          </div>
                          {scan.timestamp && (
                            <span className="text-[10px] font-mono text-slate-500 shrink-0 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {scan.timestamp}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-lg bg-amber-950/40 border border-amber-800/70 text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-amber-100">Live Courier API Scan Not Found</p>
                    <p className="text-[11px] text-amber-200/80 mt-0.5">
                      {liveData?.error ||
                        'Live scans will appear automatically once the courier picks up the parcel and FShip/Delhivery API is active.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Delivery Destination Summary */}
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-wrap justify-between gap-2 text-[11px]">
            <div>
              <span className="text-slate-500 block">Delivering To</span>
              <span className="text-white font-semibold">
                {order.customer.street}, {order.customer.city}, {order.customer.state} - {order.customer.pincode}
              </span>
            </div>
            <div className="text-right">
              <span className="text-slate-500 block">Payment</span>
              <span className="font-bold uppercase text-amber-400">
                {order.paymentMethod} · ₹{order.total.toLocaleString('en-IN')} ({order.paymentStatus})
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
