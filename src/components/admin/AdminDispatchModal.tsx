import React, { useState } from 'react';
import { Order } from '../../types';
import { Truck, X, Lock, Loader2 } from 'lucide-react';
import {
  DelhiveryStatus,
  createDelhiveryShipment,
  setupServerAdminPasscode,
  loginServerAdminPasscode,
} from '../../utils/delhiveryApi';

interface AdminDispatchModalProps {
  order: Order;
  initialTrackingNumber: string;
  delhiveryStatus: DelhiveryStatus;
  serverAdminToken: string | null;
  serverAuthMode: 'env' | 'claimed' | 'needs_setup';
  onSetServerAdminToken: (token: string) => void;
  onSetServerAuthMode: (mode: 'env' | 'claimed' | 'needs_setup') => void;
  onConfirmManualDispatch: (orderId: string, courierPartner: string, trackingNumber: string) => void;
  onDelhiveryBooked: (orderId: string, courierName: string, waybill: string) => void;
  onClose: () => void;
}

export const AdminDispatchModal: React.FC<AdminDispatchModalProps> = ({
  order,
  initialTrackingNumber,
  delhiveryStatus,
  serverAdminToken,
  serverAuthMode,
  onSetServerAdminToken,
  onSetServerAuthMode,
  onConfirmManualDispatch,
  onDelhiveryBooked,
  onClose,
}) => {
  const [courierPartner, setCourierPartner] = useState('Delhivery Surface');
  const [trackingNumberInput, setTrackingNumberInput] = useState(initialTrackingNumber);
  const [delhiveryShippingMode, setDelhiveryShippingMode] = useState<'Surface' | 'Express'>('Surface');
  const [delhiveryWeightGrams, setDelhiveryWeightGrams] = useState(500);
  const [bookingDelhivery, setBookingDelhivery] = useState(false);
  const [delhiveryBookError, setDelhiveryBookError] = useState<string | null>(null);

  const [serverPasscodeInput, setServerPasscodeInput] = useState('');
  const [serverAuthError, setServerAuthError] = useState<string | null>(null);
  const [serverAuthLoading, setServerAuthLoading] = useState(false);

  const handleServerAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = serverPasscodeInput.trim();
    if (trimmed.length < 6) {
      setServerAuthError('Passcode must be at least 6 characters.');
      return;
    }
    setServerAuthLoading(true);
    setServerAuthError(null);
    try {
      const res =
        serverAuthMode === 'needs_setup'
          ? await setupServerAdminPasscode(trimmed)
          : await loginServerAdminPasscode(trimmed);

      if (res.success && res.token) {
        onSetServerAdminToken(res.token);
        setServerPasscodeInput('');
        if (serverAuthMode === 'needs_setup') {
          onSetServerAuthMode('claimed');
        }
      } else {
        setServerAuthError(res.error || 'Authentication failed.');
      }
    } catch {
      setServerAuthError('Unable to reach server authentication endpoint.');
    } finally {
      setServerAuthLoading(false);
    }
  };

  const handleBookViaDelhiveryApi = async () => {
    if (!serverAdminToken) {
      setDelhiveryBookError('Please unlock live dispatch with your server admin passcode first.');
      return;
    }

    setBookingDelhivery(true);
    setDelhiveryBookError(null);
    try {
      const totalQty = order.items.reduce((sum, item) => sum + item.quantity, 0) || 1;
      const productsDesc =
        order.items
          .map((item) => `${item.name} x${item.quantity}`)
          .join(', ')
          .slice(0, 180) || 'Motorcycle Spare Parts';

      const result = await createDelhiveryShipment(
        {
          orderId: order.id,
          customerName: order.customer.fullName,
          phone: order.customer.phone,
          address: order.customer.street,
          city: order.customer.city,
          state: order.customer.state || 'Uttar Pradesh',
          pincode: order.customer.pincode,
          paymentMode: order.paymentMethod === 'cod' ? 'cod' : 'prepaid',
          totalAmount: order.total,
          quantity: totalQty,
          productsDesc,
          shippingMode: delhiveryShippingMode,
          weightGrams: Number(delhiveryWeightGrams) || 500,
        },
        serverAdminToken
      );

      if (result.success && result.waybill) {
        const courierName = result.courierName || `Delhivery ${delhiveryShippingMode}`;
        onDelhiveryBooked(order.id, courierName, result.waybill);
      } else {
        setDelhiveryBookError(result.error || 'Delhivery booking failed.');
      }
    } catch {
      setDelhiveryBookError('Could not connect to Delhivery booking API.');
    } finally {
      setBookingDelhivery(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-md bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Truck className="w-5 h-5 text-red-500" />
            <span>Create Shipment (FShip / Delhivery)</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 flex items-center justify-between">
          <div>
            <span className="font-mono font-bold text-white">{order.id}</span>
            <span className="text-slate-400"> · {order.customer.fullName}</span>
          </div>
          <span className="font-mono text-amber-300 font-semibold">
            PIN: {order.customer.pincode}
          </span>
        </div>

        {/* LIVE DELHIVERY API BOOKING PANEL */}
        <div className="p-3.5 rounded-xl bg-slate-950/90 border border-red-900/50 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-red-400" />
              <span>Book Live via Delhivery API</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                delhiveryStatus.configured
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {delhiveryStatus.configured ? 'API READY' : 'ADD TOKEN IN SECRETS'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-slate-400 text-[11px] mb-1">Shipping Mode</label>
              <select
                value={delhiveryShippingMode}
                onChange={(e) => setDelhiveryShippingMode(e.target.value as 'Surface' | 'Express')}
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs"
              >
                <option value="Surface">Delhivery Surface</option>
                <option value="Express">Delhivery Express</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 text-[11px] mb-1">Weight (grams)</label>
              <input
                type="number"
                min={100}
                max={50000}
                step={50}
                value={delhiveryWeightGrams}
                onChange={(e) => setDelhiveryWeightGrams(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
          </div>

          {!serverAdminToken ? (
            <form
              onSubmit={handleServerAdminAuthSubmit}
              className="space-y-2 pt-1 border-t border-slate-800"
            >
              <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                <span>
                  {serverAuthMode === 'needs_setup'
                    ? 'First-time setup: create a server dispatch passcode (min 6 chars) to authorize live Delhivery shipments.'
                    : 'Enter your server admin passcode to authorize live Delhivery booking.'}
                </span>
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={serverPasscodeInput}
                  onChange={(e) => setServerPasscodeInput(e.target.value)}
                  placeholder={
                    serverAuthMode === 'needs_setup' ? 'Create passcode...' : 'Enter passcode...'
                  }
                  className="flex-1 bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={serverAuthLoading}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg text-xs border border-slate-600 disabled:opacity-60"
                >
                  {serverAuthLoading
                    ? '...'
                    : serverAuthMode === 'needs_setup'
                      ? 'Set & Unlock'
                      : 'Unlock'}
                </button>
              </div>
              {serverAuthError && (
                <p className="text-[11px] text-rose-400 font-medium">{serverAuthError}</p>
              )}
            </form>
          ) : (
            <button
              type="button"
              disabled={bookingDelhivery || !delhiveryStatus.configured}
              onClick={handleBookViaDelhiveryApi}
              className="w-full py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold rounded-lg flex items-center justify-center gap-2 transition"
            >
              {bookingDelhivery ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Shipment & AWB...</span>
                </>
              ) : (
                <>
                  <Truck className="w-4 h-4" />
                  <span>Create Shipment (FShip / Delhivery) & Generate AWB</span>
                </>
              )}
            </button>
          )}

          {delhiveryBookError && (
            <p className="text-[11px] text-rose-400 bg-rose-950/50 border border-rose-900 rounded-lg p-2">
              {delhiveryBookError}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500">
          <div className="flex-1 h-px bg-slate-800" />
          <span>OR Manual Waybill Entry</span>
          <div className="flex-1 h-px bg-slate-800" />
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Courier Partner</label>
            <select
              value={courierPartner}
              onChange={(e) => setCourierPartner(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2"
            >
              <option value="Delhivery Surface">Delhivery Surface</option>
              <option value="Delhivery Express">Delhivery Express</option>
              <option value="Blue Dart Aviation">Blue Dart Aviation</option>
              <option value="DTDC Priority">DTDC Priority</option>
              <option value="India Post Speed Post">India Post Speed Post</option>
              <option value="Ekart Logistics">Ekart Logistics</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Waybill / Tracking Number</label>
            <input
              type="text"
              value={trackingNumberInput}
              onChange={(e) => setTrackingNumberInput(e.target.value)}
              placeholder="e.g. 294810294812"
              className="w-full bg-slate-900 border border-slate-700 text-white font-mono rounded-lg px-3 py-2 uppercase"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onConfirmManualDispatch(
                  order.id,
                  courierPartner,
                  trackingNumberInput.trim() || `WAYBILL-${Date.now().toString().slice(-8)}`
                )
              }
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg"
            >
              Confirm Manual Dispatch
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
