import React, { useState } from 'react';
import { StoreSettings } from '../../types';
import { GooglePayQrCard } from '../GooglePayQrCard';
import { DelhiveryStatus, DelhiveryServiceabilityResult } from '../../utils/delhiveryApi';
import {
  Truck,
  ShieldCheck,
  Loader2,
  Search,
  RotateCcw,
  CreditCard,
  Banknote,
} from 'lucide-react';

interface AdminSettingsTabProps {
  settings: StoreSettings;
  updateSettings: (next: Partial<StoreSettings>) => void;
  fshipApiSignature: string;
  updateFshipApiSignature: (signature: string) => void;
  resetToDefaults: () => void;
  delhiveryStatus: DelhiveryStatus;
  delhiveryStatusLoading: boolean;
  refreshDelhiveryConnection: () => void;
  testPincode: string;
  setTestPincode: (pin: string) => void;
  testPincodeLoading: boolean;
  testPincodeResult: DelhiveryServiceabilityResult | null;
  onTestDelhiveryPincode: () => void;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  settings,
  updateSettings,
  resetToDefaults,
  testPincode,
  setTestPincode,
  testPincodeLoading,
  testPincodeResult,
  onTestDelhiveryPincode,
}) => {
  const [confirmingReset, setConfirmingReset] = useState(false);

  const codEnabled = settings.enableCod !== false;
  const upiQrEnabled = settings.enableUpiQr !== false;

  return (
    <div className="max-w-2xl bg-[#141822] border border-slate-800 rounded-xl p-6 space-y-6">
      <div>
        <h3 className="text-base font-bold text-white">Storefront, Payments &amp; Courier Configuration</h3>
        <p className="text-xs text-slate-400">
          Configure business details, Razorpay Full Prepaid &amp; ₹150 Partial COD, and Manual Fship Dispatch
        </p>
      </div>

      <div className="space-y-5 text-xs">
        {/* ================================================================ */}
        {/* CARD 1: PLUG-AND-PLAY PAYMENT METHODS (COD / UPI QR / RAZORPAY)  */}
        {/* ================================================================ */}
        <div className="p-4 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <span className="text-slate-100 font-bold text-xs block">
                  Payment Methods (Checkout Plug-and-Play)
                </span>
                <span className="text-[11px] text-slate-400">
                  Customers only see enabled payment modes at checkout. Enable Razorpay anytime without code changes.
                </span>
              </div>
            </div>
            <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-400 text-[10px] font-bold rounded-md border border-emerald-500/30">
              LIVE SYNC
            </span>
          </div>

          <div className="space-y-2.5">
            {/* Partial COD Toggle */}
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Banknote className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <span className="text-slate-100 font-bold block">
                    Partial COD (₹150 Token Advance Required)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Customer pays ₹150 advance via Razorpay; balance on delivery. 100% Free/Zero-Advance COD is disabled.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateSettings({ enableCod: !codEnabled })}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition-colors shrink-0 ${
                  codEnabled
                    ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {codEnabled ? '✓ ENABLED' : 'DISABLED'}
              </button>
            </div>

            {/* Razorpay Full Prepaid + ₹150 Token Advance Key ID */}
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CreditCard className="w-4 h-4 text-sky-400 shrink-0" />
                  <div>
                    <span className="text-slate-100 font-bold block">
                      Razorpay Checkout (Full Prepaid + ₹150 Partial COD Token)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      UPI, Debit/Credit Cards, Netbanking &amp; Wallets enabled · EMI &amp; Pay Later hidden
                    </span>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-lg text-[11px] font-black border bg-sky-600 text-white border-sky-500 shrink-0">
                  ✓ ACTIVE
                </span>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold text-[11px] mb-1">
                  Razorpay Live Key ID (Publishable Key — e.g. rzp_live_xxxxxxxxxxxx)
                </label>
                <input
                  type="text"
                  value={settings.razorpayKeyId || ''}
                  onChange={(e) => updateSettings({ razorpayKeyId: e.target.value.trim(), enableRazorpay: true })}
                  placeholder="rzp_live_... or rzp_test_..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sky-300 font-mono text-xs focus:outline-none focus:border-sky-500"
                />
                {!(settings.razorpayKeyId || '').trim() && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    Add your Razorpay Live Key ID above so customers can complete Full Prepaid &amp; ₹150 Partial COD payments.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* CARD 2: MANUAL FSHIP PORTAL DISPATCH & SHIPPING ESTIMATOR        */}
        {/* ================================================================ */}
        <div className="p-4 rounded-2xl bg-slate-950/90 border border-red-900/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <span className="text-slate-100 font-bold text-xs block">
                  Fship Manual Portal Dispatch &amp; Pincode Shipping Estimator
                </span>
                <span className="text-[11px] text-slate-400">
                  Static GitHub Pages Ready — zero direct browser Fship API calls (no CORS / 401 errors)
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-black border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
              MANUAL FSHIP MODE
            </span>
          </div>

          {/* Default Pickup & RTO Warehouse Summary */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Default Warehouse / Pickup &amp; RTO Profile</span>
              </span>
              <span className="text-[10px] text-amber-300 font-mono font-bold">
                Origin PIN: {settings.fshipSourcePincode || '201016'}
              </span>
            </div>
            <p className="text-white font-bold">{settings.storeName || 'SAHAJ CAPITAL AUTOMOBILE'}</p>
            <p className="text-slate-300">
              {settings.warehouseAddress ||
                'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016'}
            </p>
            <p className="text-slate-400 font-mono">Dispatch / RTO Phone: 95489 84717</p>
          </div>

          {/* Pincode Shipping Zone Estimator Tester (Pure Local Estimator) */}
          <div className="space-y-2">
            <label className="block text-slate-300 font-semibold text-[11px]">
              Test Pincode Delivery Estimator (Local Pan-India Shipping Calculator from PIN 201016)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={testPincode}
                onChange={(e) => setTestPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit pincode (e.g. 201016)"
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-red-500"
              />
              <button
                type="button"
                onClick={onTestDelhiveryPincode}
                disabled={testPincodeLoading}
                className="px-3.5 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition"
              >
                {testPincodeLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>Estimate Rate</span>
              </button>
            </div>

            {testPincodeResult && (
              <div
                className={`p-2.5 rounded-lg text-[11px] border ${
                  testPincodeResult.serviceable
                    ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                    : 'bg-rose-950/60 border-rose-800 text-rose-300'
                }`}
              >
                {testPincodeResult.serviceable ? (
                  <div className="space-y-0.5">
                    <p className="font-bold text-emerald-200">
                      ✓ Serviceable: {testPincodeResult.pincode} ({testPincodeResult.city || 'India'})
                    </p>
                    <p className="text-emerald-300/90">
                      {testPincodeResult.message || 'Full Prepaid & Partial COD (₹150 Token Advance) supported'}
                    </p>
                  </div>
                ) : (
                  <p className="font-semibold">
                    {testPincodeResult.error || testPincodeResult.message || 'Invalid 6-digit Indian pincode.'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ================================================================ */}
        {/* STOREFRONT DETAILS & UPI CONFIGURATION                           */}
        {/* ================================================================ */}
        <div>
          <label className="block text-slate-300 font-semibold mb-1">Store Name</label>
          <input
            type="text"
            value={settings.storeName}
            onChange={(e) => updateSettings({ storeName: e.target.value })}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-slate-300 font-semibold mb-1">
            Owner UPI ID for Online QR Code Payments (वर्तमान: 9548984717@okbizaxis)
          </label>
          <input
            type="text"
            value={settings.upiId}
            onChange={(e) => updateSettings({ upiId: e.target.value })}
            placeholder="9548984717@okbizaxis"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-amber-400 font-mono text-sm focus:outline-none focus:border-amber-500 font-bold"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            This UPI ID is rendered directly inside checkout QR codes for Google Pay / PhonePe payments.
          </p>
        </div>

        {/* Official Google Pay Merchant QR Code Preview */}
        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-slate-200 font-bold text-xs block">
                Official Google Pay Merchant Standee &amp; QR Card
              </span>
              <span className="text-[11px] text-slate-400">
                SAHAJ CAPITAL AUTOMOBILE (+91 95489 84717 / 095489 84717 · 9548984717@okbizaxis)
              </span>
            </div>
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded-md border border-emerald-500/30">
              {upiQrEnabled ? '✓ ACTIVE' : 'HIDDEN AT CHECKOUT'}
            </span>
          </div>

          <div className="flex justify-center py-2">
            <GooglePayQrCard />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Primary Contact Phone</label>
            <input
              type="text"
              value={settings.phone}
              onChange={(e) => updateSettings({ phone: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">WhatsApp Number (No +)</label>
            <input
              type="text"
              value={settings.whatsapp}
              onChange={(e) => updateSettings({ whatsapp: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-300 font-semibold mb-1">Official Store Contact Email</label>
          <input
            type="email"
            value={settings.email}
            onChange={(e) => updateSettings({ email: e.target.value })}
            placeholder="sahajcapitalautomobile@zohomail.in"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
          />
        </div>

        <div>
          <label className="block text-slate-300 font-semibold mb-1">
            GSTIN (GST Identification Number)
          </label>
          <input
            type="text"
            value={settings.gstin || '09BJDPT6746B1Z0'}
            onChange={(e) => updateSettings({ gstin: e.target.value })}
            placeholder="09BJDPT6746B1Z0"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-amber-400 font-mono font-bold focus:outline-none focus:border-amber-500 uppercase tracking-wider"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            This GSTIN is displayed below the WhatsApp number in the footer and printed on customer tax invoices.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Free Delivery Above (₹)</label>
            <input
              type="number"
              value={settings.freeShippingAbove}
              onChange={(e) => updateSettings({ freeShippingAbove: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Standard Delivery Fee (₹)</label>
            <input
              type="number"
              value={settings.standardShippingFee}
              onChange={(e) => updateSettings({ standardShippingFee: Number(e.target.value) })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Prepaid Instant Discount Control System (Prepaid vs COD) */}
        <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-emerald-300 font-extrabold text-xs block">
                Prepaid Instant Discount System (Prepaid पर छूट · COD पर नहीं)
              </span>
              <span className="text-[11px] text-slate-400">
                UPI / Razorpay से Prepaid ऑर्डर करने पर तुरंत छूट मिलेगी; COD ऑर्डर पर ₹0 छूट।
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  prepaidDiscountEnabled: settings.prepaidDiscountEnabled === false ? true : false,
                })
              }
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition-colors ${
                settings.prepaidDiscountEnabled !== false
                  ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              {settings.prepaidDiscountEnabled !== false ? '✓ ACTIVE (ON)' : 'DISABLED (OFF)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Prepaid Discount Percentage (% OFF)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={
                  typeof settings.prepaidDiscountPercent === 'number'
                    ? settings.prepaidDiscountPercent
                    : 10
                }
                onChange={(e) => {
                  const val = Math.max(0, Math.min(50, Number(e.target.value) || 0));
                  updateSettings({ prepaidDiscountPercent: val });
                }}
                className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-3 py-2 text-emerald-300 font-mono font-black text-sm focus:outline-none focus:border-emerald-400"
              />
            </div>
            <div className="flex items-center gap-2">
              {[5, 10, 15].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    updateSettings({ prepaidDiscountEnabled: true, prepaidDiscountPercent: pct })
                  }
                  className={`flex-1 py-2 rounded-lg text-xs font-extrabold border transition-colors ${
                    (settings.prepaidDiscountPercent ?? 10) === pct &&
                    settings.prepaidDiscountEnabled !== false
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500/50'
                  }`}
                >
                  {pct}% OFF
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-emerald-500/20 text-[11px]">
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-emerald-500/30">
              <span className="text-emerald-400 font-bold block">Prepaid Order (₹2,000 Part)</span>
              <span className="text-white font-black text-sm tabular-nums">
                ₹
                {(
                  2000 -
                  (settings.prepaidDiscountEnabled !== false
                    ? Math.round((2000 * (settings.prepaidDiscountPercent ?? 10)) / 100)
                    : 0)
                ).toLocaleString('en-IN')}
              </span>
              <span className="text-emerald-300 block text-[10px]">
                {settings.prepaidDiscountEnabled !== false
                  ? `Instant ${settings.prepaidDiscountPercent ?? 10}% OFF (-₹${Math.round(
                      (2000 * (settings.prepaidDiscountPercent ?? 10)) / 100
                    )})`
                  : 'Discount Disabled'}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-700">
              <span className="text-amber-300 font-bold block">COD Order (₹2,000 Part)</span>
              <span className="text-white font-black text-sm tabular-nums">₹2,000</span>
              <span className="text-slate-400 block text-[10px]">No Prepaid Discount (0% Off)</span>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-4">
          <div>
            <span className="text-amber-400 font-extrabold text-xs uppercase tracking-wider block">
              Store Addresses: Registered GST Billing vs. Warehouse / Pickup &amp; RTO
            </span>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Tax Invoices &amp; legal headers show the Registered GST Billing Address (201009), while courier pickup, shipping calculation &amp; RTO returns use the Warehouse Address (201016).
            </p>
          </div>

          <div>
            <label className="block text-slate-200 font-semibold mb-1">
              Registered GST Billing Address (Tax Invoices, Receipts &amp; Footer)
            </label>
            <textarea
              rows={2}
              value={settings.address}
              onChange={(e) => updateSettings({ address: e.target.value })}
              placeholder="82, Gali No. 3, Khasra No. 529, Ram Shyam Enclave, Chipiyana Buzurg, Ghaziabad, Uttar Pradesh 201009"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-emerald-300 font-semibold mb-1">
              Warehouse / Pickup Address (Courier Dispatch &amp; Shipping Origin)
            </label>
            <textarea
              rows={2}
              value={
                settings.warehouseAddress ??
                'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016'
              }
              onChange={(e) => updateSettings({ warehouseAddress: e.target.value })}
              placeholder="Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016"
              className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-sky-300 font-semibold mb-1">
                RTO (Return to Origin) Address
              </label>
              <textarea
                rows={2}
                value={
                  settings.rtoAddress ??
                  settings.warehouseAddress ??
                  'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016'
                }
                onChange={(e) => updateSettings({ rtoAddress: e.target.value })}
                placeholder="Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016"
                className="w-full bg-slate-900 border border-sky-500/40 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Pickup / RTO Pincode
              </label>
              <input
                type="text"
                maxLength={6}
                value={settings.fshipSourcePincode || '201016'}
                onChange={(e) =>
                  updateSettings({
                    fshipSourcePincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                  })
                }
                placeholder="201016"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-amber-300 font-mono font-bold text-sm focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Used for Fship/courier rate checks, pickups &amp; RTO returns.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 flex flex-wrap justify-between items-center gap-3">
          <span className="text-slate-400">
            Settings sync automatically to browser storage &amp; Firebase Cloud.
          </span>
          {confirmingReset ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="px-3 py-1.5 bg-slate-800 text-slate-300 hover:bg-slate-700 text-xs font-semibold rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  resetToDefaults();
                  setConfirmingReset(false);
                }}
                className="px-3.5 py-1.5 bg-rose-600 text-white hover:bg-rose-500 text-xs font-bold rounded-lg flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm Reset</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="px-3.5 py-1.5 bg-rose-950/80 text-rose-300 hover:bg-rose-900 text-xs font-semibold rounded-lg border border-rose-800 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
