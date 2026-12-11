import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types';
import { trackDelhiveryWaybill, DelhiveryTrackResult } from '../utils/delhiveryApi';
import { trackFshipShipment } from '../utils/fshipApi';
import { X, Search, CheckCircle2, PackageCheck, Truck, MapPin, AlertCircle, RefreshCw } from 'lucide-react';

interface TrackOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TrackOrderModal: React.FC<TrackOrderModalProps> = ({ isOpen, onClose }) => {
  const { orders, settings } = useStore();
  const [searchInput, setSearchInput] = useState('');
  const [matchedOrder, setMatchedOrder] = useState<Order | null>(orders[0] || null);
  const [searched, setSearched] = useState(false);

  const [liveTracking, setLiveTracking] = useState<DelhiveryTrackResult | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  if (!isOpen) return null;

  const fetchLiveCourierStatus = async (waybill: string) => {
    setLoadingLive(true);
    setLiveTracking(null);
    try {
      // 1. Query Fship V1.2.3.2 tracking proxy first
      const fshipResult = await trackFshipShipment(waybill, {
        env: settings.fshipEnv || 'staging',
      });
      if (fshipResult.found) {
        setLiveTracking(fshipResult);
        return;
      }

      // 2. If backend proxy exists but Fship didn't find scans, try legacy Delhivery route
      if (fshipResult.configured !== false) {
        const fallbackResult = await trackDelhiveryWaybill(waybill);
        if (fallbackResult.found) {
          setLiveTracking(fallbackResult);
          return;
        }
      }

      // 3. Otherwise store result (gracefully suppressed when matchedOrder timeline is shown)
      setLiveTracking(fshipResult);
    } finally {
      setLoadingLive(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchInput.trim();
    const upper = query.toUpperCase();
    const found = orders.find(
      (o) =>
        o.id.toUpperCase() === upper ||
        o.customer.phone.includes(query) ||
        (o.trackingNumber && o.trackingNumber.toUpperCase() === upper)
    );
    setMatchedOrder(found || null);
    setSearched(true);
    setLiveTracking(null);

    const waybillToCheck =
      found?.trackingNumber || (/^[A-Za-z0-9_-]{6,40}$/.test(query) && !found ? query : '');
    if (waybillToCheck) {
      await fetchLiveCourierStatus(waybillToCheck);
    }
  };

  const getStepProgress = (status: Order['orderStatus']) => {
    switch (status) {
      case 'pending': return 1;
      case 'confirmed': return 1;
      case 'packed': return 2;
      case 'shipped': return 3;
      case 'delivered': return 4;
      case 'cancelled': return 0;
      default: return 1;
    }
  };

  const currentStep = matchedOrder ? getStepProgress(matchedOrder.orderStatus) : 0;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="relative w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900">Track Motorcycle Parts Shipment</h2>
            <p className="text-xs text-slate-500">Order ID, Mobile Number या Fship / Courier Waybill (AWB) डालें</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Search Bar */}
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Order ID, Mobile, or Fship Waybill / AWB..."
                className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-medium"
              />
            </div>
            <button
              type="submit"
              disabled={loadingLive}
              className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-sm transition-colors"
            >
              {loadingLive ? 'Tracking...' : 'Track'}
            </button>
          </form>

          {/* Live Fship / Courier API Tracking Result (gracefully skipped if unconfigured & order timeline is visible) */}
          {liveTracking && (liveTracking.found || !matchedOrder || liveTracking.configured !== false) && (
            <div
              className={`rounded-xl border p-4 text-xs space-y-3 ${
                liveTracking.found
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              {liveTracking.found ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2.5">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                        Live {(liveTracking.provider || 'fship').toUpperCase()} Courier Status
                      </span>
                      <p className="text-sm font-black text-slate-900 mt-0.5">
                        {liveTracking.status}
                        {liveTracking.location ? ` · ${liveTracking.location}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs bg-white px-2.5 py-1 rounded-lg border border-emerald-200 font-bold text-slate-800">
                      AWB: {liveTracking.waybill}
                    </span>
                  </div>

                  {(liveTracking.origin || liveTracking.destination || liveTracking.expectedDelivery) && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-slate-700">
                      {liveTracking.origin && (
                        <div>
                          <span className="text-slate-500 block">Origin</span>
                          <strong>{liveTracking.origin}</strong>
                        </div>
                      )}
                      {liveTracking.destination && (
                        <div>
                          <span className="text-slate-500 block">Destination</span>
                          <strong>{liveTracking.destination}</strong>
                        </div>
                      )}
                      {liveTracking.expectedDelivery && (
                        <div>
                          <span className="text-slate-500 block">Expected Delivery</span>
                          <strong className="text-emerald-700">{liveTracking.expectedDelivery.slice(0, 10)}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {liveTracking.scans && liveTracking.scans.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-emerald-200 max-h-48 overflow-y-auto">
                      <span className="font-bold text-slate-800 block">Transit History ({liveTracking.scans.length} scans):</span>
                      {liveTracking.scans.slice(0, 8).map((scan, idx) => (
                        <div key={idx} className="flex items-start justify-between gap-3 bg-white p-2 rounded-lg border border-emerald-100">
                          <div>
                            <p className="font-bold text-slate-900">{scan.status}</p>
                            <p className="text-[11px] text-slate-600">{scan.instructions || scan.location}</p>
                          </div>
                          <div className="text-right shrink-0 text-[10px] text-slate-500 font-mono">
                            <span className="block font-semibold text-slate-700">{scan.location}</span>
                            <span>{scan.timestamp}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-start gap-2 text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Live Courier Lookup ({liveTracking.waybill})</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">{liveTracking.error}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Local / Firestore Order Record Result */}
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
                    {matchedOrder.orderStatus}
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
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      currentStep >= 1 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                    }`}>
                      <PackageCheck className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Confirmed</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      currentStep >= 2 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                    }`}>
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Packed</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      currentStep >= 3 ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                    }`}>
                      <Truck className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Dispatched</span>
                  </div>

                  <div className="relative z-10 flex flex-col items-center">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                      currentStep >= 4 ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-200 text-slate-500'
                    }`}>
                      <MapPin className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-bold text-slate-800 mt-1">Delivered</span>
                  </div>
                </div>
              </div>

              {/* Courier details if dispatched */}
              {matchedOrder.trackingNumber && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-red-900 font-bold">
                    <span>Courier Partner: {matchedOrder.courierName || 'Fship Courier'}</span>
                    <span>Waybill: <strong className="font-mono">{matchedOrder.trackingNumber}</strong></span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-600">
                      Fetch live transit scans from Fship courier tracking.
                    </p>
                    <button
                      type="button"
                      disabled={loadingLive}
                      onClick={() => fetchLiveCourierStatus(matchedOrder.trackingNumber!)}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-[11px] rounded-lg flex items-center gap-1.5 transition-colors shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
                      <span>Live Fship Status</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Order Status Timeline (always available from Firestore/local order record) */}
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
                      <span className="tabular-nums font-semibold">Qty: {item.quantity} · ₹{(item.price * item.quantity).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : searched && !liveTracking?.found ? (
            <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-900">No Order Found</p>
              <p className="text-xs text-slate-500 mt-1">
                Please verify the Order ID, phone number, or Delhivery AWB entered.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
