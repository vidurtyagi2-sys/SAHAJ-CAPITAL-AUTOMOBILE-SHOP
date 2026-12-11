import React, { useState } from 'react';
import { Order, StoreSettings } from '../../types';
import { Truck, X, Lock, Loader2, CheckCircle2, PackageCheck, AlertCircle } from 'lucide-react';
import {
  DelhiveryStatus,
  setupServerAdminPasscode,
  loginServerAdminPasscode,
} from '../../utils/delhiveryApi';
import {
  createFshipForwardOrder,
  registerFshipPickup,
  isOrderAllowedForFship,
} from '../../utils/fshipApi';

interface AdminDispatchModalProps {
  order: Order;
  settings: StoreSettings;
  fshipApiSignature: string;
  initialTrackingNumber: string;
  delhiveryStatus: DelhiveryStatus;
  serverAdminToken: string | null;
  serverAuthMode: 'env' | 'claimed' | 'needs_setup';
  onSetServerAdminToken: (token: string) => void;
  onSetServerAuthMode: (mode: 'env' | 'claimed' | 'needs_setup') => void;
  onConfirmManualDispatch: (orderId: string, courierPartner: string, trackingNumber: string) => void;
  onFshipBooked: (orderId: string, courierName: string, waybill: string, fshipOrderId?: string) => void;
  onPickupRegistered: (orderId: string, waybill: string) => void;
  onClose: () => void;
}

export const AdminDispatchModal: React.FC<AdminDispatchModalProps> = ({
  order,
  settings,
  fshipApiSignature,
  initialTrackingNumber,
  delhiveryStatus,
  serverAdminToken,
  serverAuthMode,
  onSetServerAdminToken,
  onSetServerAuthMode,
  onConfirmManualDispatch,
  onFshipBooked,
  onPickupRegistered,
  onClose,
}) => {
  const [courierPartner, setCourierPartner] = useState(order.courierName || 'Fship Surface');
  const [trackingNumberInput, setTrackingNumberInput] = useState(initialTrackingNumber || order.trackingNumber || '');
  const [expressType, setExpressType] = useState<'surface' | 'air'>('surface');
  const [weightGrams, setWeightGrams] = useState(500);
  const [bookingFship, setBookingFship] = useState(false);
  const [fshipBookError, setFshipBookError] = useState<string | null>(null);
  const [bookedWaybill, setBookedWaybill] = useState<string>(order.trackingNumber || '');
  const [bookedFshipOrderId, setBookedFshipOrderId] = useState<string>(order.fshipOrderId || '');
  const [pickupDone, setPickupDone] = useState<boolean>(order.pickupRegistered === true);
  const [registeringPickup, setRegisteringPickup] = useState(false);
  const [pickupMessage, setPickupMessage] = useState<string | null>(null);

  const [serverPasscodeInput, setServerPasscodeInput] = useState('');
  const [serverAuthError, setServerAuthError] = useState<string | null>(null);
  const [serverAuthLoading, setServerAuthLoading] = useState(false);

  const fshipEligibility = isOrderAllowedForFship(order, settings);
  const fshipEnv = settings.fshipEnv === 'production' ? 'production' : 'staging';
  const hasAnyFshipKey = Boolean(fshipApiSignature.trim() || delhiveryStatus.configured);
  const activeWaybill = bookedWaybill.trim() || trackingNumberInput.trim();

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

  const handleBookOnFship = async () => {
    if (!serverAdminToken) {
      setFshipBookError('Please unlock live dispatch with your server admin passcode first.');
      return;
    }
    if (!fshipEligibility.allowed) {
      setFshipBookError(fshipEligibility.reason || 'Order is not allowed for Fship.');
      return;
    }

    setBookingFship(true);
    setFshipBookError(null);
    setPickupMessage(null);
    try {
      const products = order.items.map((item) => ({
        productName: item.name,
        sku: item.partNumber || item.id,
        quantity: item.quantity,
        unitPrice: item.price,
        hsnCode: '87141090',
      }));

      const result = await createFshipForwardOrder(
        {
          orderId: order.id,
          customerName: order.customer.fullName,
          customerEmail: order.customer.email,
          phone: order.customer.phone,
          address: order.customer.street,
          city: order.customer.city,
          state: order.customer.state || 'Uttar Pradesh',
          pincode: order.customer.pincode,
          paymentMode: order.paymentMethod === 'cod' ? 'cod' : 'prepaid',
          orderAmount: order.total,
          weightGrams: Number(weightGrams) || 500,
          length: 15,
          width: 15,
          height: 12,
          expressType,
          pickAddressId: settings.fshipPickupAddressId || undefined,
          products,
        },
        serverAdminToken,
        {
          env: fshipEnv,
          clientKey: fshipApiSignature,
          sourcePincode: settings.fshipSourcePincode || '201009',
        }
      );

      if (result.success && result.waybill) {
        const courierName = result.courierName || `Fship ${expressType === 'air' ? 'Air' : 'Surface'}`;
        setBookedWaybill(result.waybill);
        setTrackingNumberInput(result.waybill);
        setCourierPartner(courierName);
        if (result.apiorderid) setBookedFshipOrderId(result.apiorderid);
        onFshipBooked(order.id, courierName, result.waybill, result.apiorderid);
      } else {
        setFshipBookError(result.error || 'Fship booking failed. You can use Manual Waybill Entry below.');
      }
    } catch {
      setFshipBookError('Could not connect to Fship booking API. Use Manual Waybill Entry below.');
    } finally {
      setBookingFship(false);
    }
  };

  const handleRegisterPickup = async () => {
    if (!serverAdminToken) {
      setFshipBookError('Please unlock server admin passcode first to register pickup.');
      return;
    }
    if (!activeWaybill) {
      setFshipBookError('Generate or enter a Waybill / AWB first.');
      return;
    }

    setRegisteringPickup(true);
    setFshipBookError(null);
    setPickupMessage(null);
    try {
      const res = await registerFshipPickup(activeWaybill, serverAdminToken, {
        env: fshipEnv,
        clientKey: fshipApiSignature,
      });
      if (res.success) {
        setPickupDone(true);
        setPickupMessage(res.message || 'Pickup registered successfully on Fship!');
        onPickupRegistered(order.id, activeWaybill);
      } else {
        setFshipBookError(res.error || 'Could not register pickup on Fship.');
      }
    } catch {
      setFshipBookError('Network error while registering Fship pickup.');
    } finally {
      setRegisteringPickup(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-md bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Truck className="w-5 h-5 text-red-500" />
            <span>Dispatch Shipment &amp; AWB</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 flex items-center justify-between gap-2">
          <div className="truncate">
            <span className="font-mono font-bold text-white">{order.id}</span>
            <span className="text-slate-400"> · {order.customer.fullName}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                order.paymentMethod === 'cod'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {order.paymentMethod === 'cod' ? 'COD' : 'PREPAID'}
            </span>
            <span className="font-mono text-amber-300 font-semibold">PIN: {order.customer.pincode}</span>
          </div>
        </div>

        {/* LIVE FSHIP API BOOKING & PICKUP PANEL */}
        {settings.fshipEnabled ? (
          <div className="p-3.5 rounded-xl bg-slate-950/90 border border-red-900/50 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-red-400" />
                <span>Fship API V1.2.3.2 ({fshipEnv === 'production' ? 'PROD' : 'STAGING'})</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  hasAnyFshipKey
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {hasAnyFshipKey ? 'READY' : 'KEY PENDING'}
              </span>
            </div>

            {!fshipEligibility.allowed ? (
              <div className="p-2.5 rounded-lg bg-amber-950/50 border border-amber-700/60 text-[11px] text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{fshipEligibility.reason}</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1">Express Type</label>
                    <select
                      value={expressType}
                      onChange={(e) => setExpressType(e.target.value as 'surface' | 'air')}
                      className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <option value="surface">Surface (Standard)</option>
                      <option value="air">Air (Express)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 text-[11px] mb-1">Weight (grams)</label>
                    <input
                      type="number"
                      min={100}
                      max={50000}
                      step={50}
                      value={weightGrams}
                      onChange={(e) => setWeightGrams(Number(e.target.value))}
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
                          ? 'First-time setup: create a server dispatch passcode (min 6 chars) to authorize live Fship booking.'
                          : 'Enter your server admin passcode to authorize live Fship booking & pickup.'}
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
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={bookingFship}
                      onClick={handleBookOnFship}
                      className="w-full py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold rounded-lg flex items-center justify-center gap-2 transition"
                    >
                      {bookingFship ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Booking on Fship...</span>
                        </>
                      ) : (
                        <>
                          <Truck className="w-4 h-4" />
                          <span>Book on Fship (Generate AWB)</span>
                        </>
                      )}
                    </button>

                    {bookedWaybill && (
                      <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700/60 text-[11px] text-emerald-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            AWB Saved: <code className="font-mono text-white">{bookedWaybill}</code>
                          </span>
                          {bookedFshipOrderId && (
                            <span className="text-[10px] text-emerald-300 font-mono">
                              ID: {bookedFshipOrderId}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={registeringPickup || pickupDone}
                          onClick={handleRegisterPickup}
                          className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 transition"
                        >
                          {registeringPickup ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Registering Pickup...</span>
                            </>
                          ) : pickupDone ? (
                            <>
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Pickup Registered ✓</span>
                            </>
                          ) : (
                            <>
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Register Pickup on Fship</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {pickupMessage && (
                  <p className="text-[11px] text-emerald-300 bg-emerald-950/40 border border-emerald-800 rounded-lg p-2">
                    {pickupMessage}
                  </p>
                )}

                {fshipBookError && (
                  <p className="text-[11px] text-rose-400 bg-rose-950/50 border border-rose-900 rounded-lg p-2">
                    {fshipBookError}
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-400">
            Fship Auto-AWB is currently OFF. Enable <strong className="text-slate-200">Fship Courier API (V1.2.3.2)</strong> in{' '}
            <strong className="text-slate-200">Admin → Settings</strong> anytime, or enter a manual Waybill below.
          </div>
        )}

        <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500">
          <div className="flex-1 h-px bg-slate-800" />
          <span>Manual Waybill Entry (Fallback)</span>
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
              <option value="Fship Surface">Fship Surface</option>
              <option value="Fship Air">Fship Air</option>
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
              Close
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
