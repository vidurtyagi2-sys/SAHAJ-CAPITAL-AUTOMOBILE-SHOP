import React, { useState, useEffect, useMemo } from 'react';
import { StoreSettings } from '../../types';
import { GooglePayQrCard } from '../GooglePayQrCard';
import { DelhiveryStatus, DelhiveryServiceabilityResult } from '../../utils/delhiveryApi';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';
import { compressImageFileToDataUrl, LOGO_COMPRESS_OPTIONS } from '../../utils/photoCompress';
import { resolvePublicAssetUrl, normalizeImageUrl } from '../../utils/imageUrl';
import { DEFAULT_SIGNATORY_STAMP_URL, prepareTransparentStampUrl } from '../../utils/stampAsset';
import {
  Truck,
  ShieldCheck,
  Loader2,
  Search,
  RotateCcw,
  CreditCard,
  Banknote,
  Store,
  MapPin,
  Percent,
  Upload,
  X,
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
  onNotify?: (message: string, subText?: string) => void;
}

const DEFAULT_WAREHOUSE_ADDRESS =
  'Flat No. C-605, Tower C, Gardenia Square, Crossings Republik, Ghaziabad, Uttar Pradesh 201016';

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  settings,
  updateSettings,
  resetToDefaults,
  testPincode,
  setTestPincode,
  testPincodeLoading,
  testPincodeResult,
  onTestDelhiveryPincode,
  onNotify,
}) => {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [draft, setDraft] = useState<StoreSettings>(() => ({ ...settings }));
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoStatus, setLogoStatus] = useState<string | null>(null);
  const [stampUploading, setStampUploading] = useState(false);
  const [stampStatus, setStampStatus] = useState<string | null>(null);
  const effectiveStampSrc =
    (draft.signatoryStampUrl && normalizeImageUrl(draft.signatoryStampUrl)) ||
    DEFAULT_SIGNATORY_STAMP_URL;
  const [stampPreviewSrc, setStampPreviewSrc] = useState<string>(effectiveStampSrc);

  const paymentSave = useSaveFeedback();
  const storeDetailsSave = useSaveFeedback();
  const shippingDiscountSave = useSaveFeedback();
  const addressSave = useSaveFeedback();
  const saveAllFeedback = useSaveFeedback();

  // Keep draft synced when settings update externally (e.g. Firebase hydration or Reset)
  useEffect(() => {
    setDraft({ ...settings });
  }, [settings]);

  useEffect(() => {
    let active = true;
    setStampPreviewSrc(effectiveStampSrc);
    prepareTransparentStampUrl(effectiveStampSrc).then((cleanedUrl) => {
      if (active && cleanedUrl) setStampPreviewSrc(cleanedUrl);
    });
    return () => {
      active = false;
    };
  }, [effectiveStampSrc]);

  const patchDraft = (patch: Partial<StoreSettings>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoUploading(true);
    setLogoStatus(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, LOGO_COMPRESS_OPTIONS);
      patchDraft({ logoUrl: compressed.dataUrl });
      setLogoStatus(`Optimized logo ready (${compressed.width}x${compressed.height}px · ${compressed.sizeKb} KB). Click Save Store Details to publish.`);
    } catch (err) {
      setLogoStatus(err instanceof Error ? err.message : 'Could not optimize logo image.');
    } finally {
      setLogoUploading(false);
    }
  };

  const handleStampFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStampUploading(true);
    setStampStatus(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, LOGO_COMPRESS_OPTIONS);
      patchDraft({ signatoryStampUrl: compressed.dataUrl });
      setStampStatus(
        `Optimized stamp ready (${compressed.width}x${compressed.height}px · ${compressed.sizeKb} KB). Click Save Store Details to publish.`
      );
    } catch (err) {
      setStampStatus(err instanceof Error ? err.message : 'Could not optimize stamp image.');
    } finally {
      setStampUploading(false);
    }
  };

  const codEnabled = draft.enableCod !== false;
  const upiQrEnabled = draft.enableUpiQr !== false;

  const isPaymentDirty = useMemo(
    () =>
      (draft.enableCod !== false) !== (settings.enableCod !== false) ||
      (draft.razorpayKeyId || '').trim() !== (settings.razorpayKeyId || '').trim(),
    [draft.enableCod, draft.razorpayKeyId, settings.enableCod, settings.razorpayKeyId]
  );

  const isStoreDetailsDirty = useMemo(
    () =>
      draft.storeName !== settings.storeName ||
      (draft.logoUrl || '') !== (settings.logoUrl || '') ||
      (draft.signatoryStampUrl || '') !== (settings.signatoryStampUrl || '') ||
      draft.upiId !== settings.upiId ||
      draft.phone !== settings.phone ||
      draft.whatsapp !== settings.whatsapp ||
      draft.email !== settings.email ||
      (draft.gstin || '09BJDPT6746B1Z0') !== (settings.gstin || '09BJDPT6746B1Z0'),
    [draft, settings]
  );

  const isShippingDiscountDirty = useMemo(
    () =>
      Number(draft.freeShippingAbove) !== Number(settings.freeShippingAbove) ||
      Number(draft.standardShippingFee) !== Number(settings.standardShippingFee) ||
      (draft.prepaidDiscountEnabled !== false) !== (settings.prepaidDiscountEnabled !== false) ||
      Number(draft.prepaidDiscountPercent ?? 10) !== Number(settings.prepaidDiscountPercent ?? 10),
    [draft, settings]
  );

  const isAddressDirty = useMemo(
    () =>
      draft.address !== settings.address ||
      (draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS) !==
        (settings.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS) ||
      (draft.rtoAddress ?? draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS) !==
        (settings.rtoAddress ?? settings.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS) ||
      (draft.fshipSourcePincode || '201016') !== (settings.fshipSourcePincode || '201016'),
    [draft, settings]
  );

  const hasAnyUnsaved =
    isPaymentDirty || isStoreDetailsDirty || isShippingDiscountDirty || isAddressDirty;

  const handleSavePaymentSettings = () => {
    paymentSave.runSave(() => {
      updateSettings({
        enableCod: draft.enableCod !== false,
        razorpayKeyId: (draft.razorpayKeyId || '').trim(),
        enableRazorpay: true,
      });
      onNotify?.(
        'Saved successfully! Payment & COD Settings updated',
        'Razorpay & ₹150 Partial COD token settings synced to Store & Firestore.'
      );
    });
  };

  const handleSaveStoreDetails = () => {
    storeDetailsSave.runSave(() => {
      updateSettings({
        storeName: draft.storeName.trim() || settings.storeName,
        logoUrl: (draft.logoUrl || '').trim(),
        signatoryStampUrl: (draft.signatoryStampUrl || '').trim(),
        upiId: draft.upiId.trim(),
        phone: draft.phone.trim(),
        whatsapp: draft.whatsapp.trim(),
        email: draft.email.trim(),
        gstin: (draft.gstin || '09BJDPT6746B1Z0').trim().toUpperCase(),
      });
      setLogoStatus(null);
      setStampStatus(null);
      onNotify?.(
        'Saved successfully! Store & Contact Details updated',
        'Store Name, Logo, Stamp, UPI ID, Phone, WhatsApp, Email & GSTIN saved to Store & Firestore.'
      );
    });
  };

  const handleSaveShippingDiscount = () => {
    shippingDiscountSave.runSave(() => {
      const clampedPct = Math.max(0, Math.min(50, Number(draft.prepaidDiscountPercent ?? 10) || 0));
      updateSettings({
        freeShippingAbove: Math.max(0, Number(draft.freeShippingAbove) || 0),
        standardShippingFee: Math.max(0, Number(draft.standardShippingFee) || 0),
        prepaidDiscountEnabled: draft.prepaidDiscountEnabled !== false,
        prepaidDiscountPercent: clampedPct,
      });
      onNotify?.(
        'Saved successfully! Shipping & Prepaid Discount updated',
        'Free delivery threshold, shipping fee & prepaid discount synced to Store & Firestore.'
      );
    });
  };

  const handleSaveAddresses = () => {
    addressSave.runSave(() => {
      updateSettings({
        address: draft.address.trim(),
        warehouseAddress: (draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS).trim(),
        rtoAddress: (draft.rtoAddress ?? draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS).trim(),
        fshipSourcePincode: (draft.fshipSourcePincode || '201016').replace(/\D/g, '').slice(0, 6) || '201016',
      });
      onNotify?.(
        'Saved successfully! Store & Warehouse Addresses updated',
        'Registered GST Billing, Warehouse Pickup, RTO Address & Origin Pincode synced.'
      );
    });
  };

  const handleSaveAllSettings = () => {
    saveAllFeedback.runSave(() => {
      const clampedPct = Math.max(0, Math.min(50, Number(draft.prepaidDiscountPercent ?? 10) || 0));
      updateSettings({
        ...draft,
        storeName: draft.storeName.trim() || settings.storeName,
        signatoryStampUrl: (draft.signatoryStampUrl || '').trim(),
        upiId: draft.upiId.trim(),
        phone: draft.phone.trim(),
        whatsapp: draft.whatsapp.trim(),
        email: draft.email.trim(),
        gstin: (draft.gstin || '09BJDPT6746B1Z0').trim().toUpperCase(),
        razorpayKeyId: (draft.razorpayKeyId || '').trim(),
        enableRazorpay: true,
        freeShippingAbove: Math.max(0, Number(draft.freeShippingAbove) || 0),
        standardShippingFee: Math.max(0, Number(draft.standardShippingFee) || 0),
        prepaidDiscountEnabled: draft.prepaidDiscountEnabled !== false,
        prepaidDiscountPercent: clampedPct,
        address: draft.address.trim(),
        warehouseAddress: (draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS).trim(),
        rtoAddress: (draft.rtoAddress ?? draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS).trim(),
        fshipSourcePincode: (draft.fshipSourcePincode || '201016').replace(/\D/g, '').slice(0, 6) || '201016',
      });
      onNotify?.(
        'Saved successfully! All Store & Payment Settings synced',
        'All settings are now persisted to React state, browser storage & Firebase Firestore.'
      );
    });
  };

  return (
    <div className="w-full max-w-3xl bg-[#141822] border border-slate-800 rounded-xl p-4 sm:p-6 space-y-6 shadow-lg">
      {/* Header + Top Save All Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-white">Storefront, Payments &amp; Courier Configuration</h3>
          <p className="text-xs text-slate-400">
            Configure business details, Razorpay Full Prepaid &amp; ₹150 Partial COD, and Manual Fship Dispatch
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasAnyUnsaved && (
            <span className="text-[11px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 rounded-lg">
              Unsaved changes
            </span>
          )}
          <AdminSaveButton
            state={saveAllFeedback.state}
            onClick={handleSaveAllSettings}
            dirty={hasAnyUnsaved}
            label="Save All Settings"
          />
        </div>
      </div>

      <div className="space-y-5 text-xs">
        {/* ================================================================ */}
        {/* CARD 1: PLUG-AND-PLAY PAYMENT METHODS (COD / UPI QR / RAZORPAY)  */}
        {/* ================================================================ */}
        <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <CreditCard className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-slate-100 font-bold text-xs block">
                  Payment Methods (Razorpay Full Prepaid &amp; ₹150 Partial COD)
                </span>
                <span className="text-[11px] text-slate-400">
                  Customers only see enabled payment modes at checkout. Click Save Changes to persist immediately.
                </span>
              </div>
            </div>
            <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-400 text-[10px] font-bold rounded-md border border-emerald-500/30 shrink-0">
              FIRESTORE SYNC
            </span>
          </div>

          <div className="space-y-2.5">
            {/* Partial COD Toggle */}
            <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <Banknote className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0">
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
                onClick={() => patchDraft({ enableCod: !codEnabled })}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition-colors shrink-0 self-start sm:self-center cursor-pointer ${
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CreditCard className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-slate-100 font-bold block">
                      Razorpay Checkout (Full Prepaid + ₹150 Partial COD Token)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      UPI, Debit/Credit Cards, Netbanking &amp; Wallets enabled · EMI &amp; Pay Later hidden
                    </span>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-lg text-[11px] font-black border bg-sky-600 text-white border-sky-500 shrink-0">
                  ✓ ACTIVE
                </span>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold text-[11px] mb-1">
                  Razorpay Publishable Key ID
                </label>
                <input
                  type="text"
                  value={draft.razorpayKeyId || ''}
                  onChange={(e) => patchDraft({ razorpayKeyId: e.target.value, enableRazorpay: true })}
                  placeholder="Razorpay Key ID"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sky-300 font-mono text-xs focus:outline-none focus:border-sky-500"
                />
                {!(draft.razorpayKeyId || '').trim() && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    Add your Razorpay Live Key ID above so customers can complete Full Prepaid &amp; ₹150 Partial COD payments.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {isPaymentDirty ? 'You have unsaved payment changes.' : 'Payment & COD token settings are up to date.'}
            </span>
            <AdminSaveButton
              state={paymentSave.state}
              onClick={handleSavePaymentSettings}
              dirty={isPaymentDirty}
              label="Save Payment Settings"
            />
          </div>
        </div>

        {/* ================================================================ */}
        {/* CARD 2: MANUAL FSHIP PORTAL DISPATCH & SHIPPING ESTIMATOR        */}
        {/* ================================================================ */}
        <div className="p-4 rounded-xl bg-slate-950/90 border border-red-900/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-slate-100 font-bold text-xs block">
                  Fship Manual Portal Dispatch &amp; Pincode Shipping Estimator
                </span>
                <span className="text-[11px] text-slate-400">
                  Static GitHub Pages Ready — zero direct browser Fship API calls (no CORS / 401 errors)
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-black border bg-emerald-500/15 text-emerald-300 border-emerald-500/30 shrink-0">
              MANUAL FSHIP MODE
            </span>
          </div>

          {/* Default Pickup & RTO Warehouse Summary */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-[11px] text-slate-300 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Default Warehouse / Pickup &amp; RTO Profile</span>
              </span>
              <span className="text-[10px] text-amber-300 font-mono font-bold">
                Origin PIN: {draft.fshipSourcePincode || '201016'}
              </span>
            </div>
            <p className="text-white font-bold">{draft.storeName || 'SAHAJ CAPITAL AUTOMOBILE'}</p>
            <p className="text-slate-300">
              {draft.warehouseAddress || DEFAULT_WAREHOUSE_ADDRESS}
            </p>
            <p className="text-slate-400 font-mono">Dispatch / RTO Phone: 95489 84717</p>
          </div>

          {/* Pincode Shipping Zone Estimator Tester (Pure Local Estimator) */}
          <div className="space-y-2">
            <label className="block text-slate-300 font-semibold text-[11px]">
              Pincode Delivery Estimator (from PIN 201016)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={6}
                value={testPincode}
                onChange={(e) => setTestPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6-digit PIN Code"
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-red-500"
              />
              <button
                type="button"
                onClick={onTestDelhiveryPincode}
                disabled={testPincodeLoading}
                className="px-3.5 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition shrink-0"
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
        {/* CARD 3: STOREFRONT DETAILS, CONTACT & UPI CONFIGURATION          */}
        {/* ================================================================ */}
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <span className="text-slate-100 font-bold text-xs block">
                Store Identity, UPI ID, Contact &amp; GSTIN
              </span>
              <span className="text-[11px] text-slate-400">
                Displayed across storefront header, footer, checkout QR &amp; GST Tax Invoices
              </span>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Store Name</label>
            <input
              type="text"
              value={draft.storeName}
              onChange={(e) => patchDraft({ storeName: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Store Brand Logo (Auto-compressed to max 300px WebP/PNG under 30 KB) */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-slate-200 font-bold text-xs block">
                  Store Brand Logo (Auto-Compressed ≤ 300px · Under 30 KB)
                </span>
                <span className="text-[11px] text-slate-400">
                  Any uploaded custom logo is automatically resized &amp; compressed for fast mobile loading.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 border border-sky-500/40 rounded-lg text-[11px] font-bold transition-colors">
                  {logoUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{logoUploading ? 'Compressing...' : 'Upload Custom Logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={logoUploading}
                    onChange={handleLogoFileUpload}
                    className="hidden"
                  />
                </label>
                {draft.logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      patchDraft({ logoUrl: '' });
                      setLogoStatus('Reverted to default brand logo. Click Save Store Details to apply.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold"
                  >
                    <X className="w-3 h-3" />
                    <span>Default Logo</span>
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <div className="h-12 px-3 rounded-lg bg-white border border-slate-700 flex items-center justify-center shrink-0">
                <img
                  src={
                    (draft.logoUrl && draft.logoUrl.trim()) ||
                    resolvePublicAssetUrl('assets/aistudio/logo-transparent-png_2e6cd935.png')
                  }
                  alt="Store Logo Preview"
                  width={140}
                  height={44}
                  decoding="async"
                  className="h-10 w-auto max-w-[140px] object-contain"
                />
              </div>
              <span className="text-[11px] text-slate-400">
                {logoStatus || (draft.logoUrl ? 'Using custom compressed logo.' : 'Using default brand logo asset.')}
              </span>
            </div>
          </div>

          {/* Authorized Signatory Stamp / Signature for Invoices */}
          <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-slate-200 font-bold text-xs block">
                  Authorized Signatory Stamp / Signature (Printed on Invoices &amp; PDFs)
                </span>
                <span className="text-[11px] text-slate-400">
                  Upload a transparent PNG/WebP stamp (auto-compressed ≤ 300px) or paste a Cloudinary/HTTPS URL.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 rounded-lg text-[11px] font-bold transition-colors">
                  {stampUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{stampUploading ? 'Compressing...' : 'Upload Stamp'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={stampUploading}
                    onChange={handleStampFileUpload}
                    className="hidden"
                  />
                </label>
                {draft.signatoryStampUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      patchDraft({ signatoryStampUrl: '' });
                      setStampStatus('Reverted to default Authorized Signatory stamp. Click Save Store Details to apply.');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-[11px] font-semibold"
                  >
                    <X className="w-3 h-3" />
                    <span>Default Stamp</span>
                  </button>
                )}
              </div>
            </div>

            <input
              type="url"
              value={
                draft.signatoryStampUrl && draft.signatoryStampUrl.startsWith('data:')
                  ? ''
                  : draft.signatoryStampUrl || ''
              }
              onChange={(e) => {
                patchDraft({ signatoryStampUrl: e.target.value });
                setStampStatus(null);
              }}
              placeholder="Optional: Paste Cloudinary / HTTPS stamp image URL..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-[11px] placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />

            <div className="flex items-center gap-3 pt-0.5">
              <div className="h-[68px] min-w-[140px] px-3 rounded-lg bg-white border border-slate-700 flex flex-col items-center justify-center shrink-0">
                <img
                  src={stampPreviewSrc}
                  alt="Authorized Signatory Stamp Preview"
                  crossOrigin="anonymous"
                  className="max-h-[58px] w-auto max-w-[160px] object-contain"
                />
              </div>
              <span className="text-[11px] text-slate-400">
                {stampStatus ||
                  (draft.signatoryStampUrl
                    ? 'Using custom uploaded Authorized Signatory stamp.'
                    : 'Using default Authorized Signatory stamp & signature asset.')}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Owner UPI ID for Online QR Code Payments
            </label>
            <input
              type="text"
              value={draft.upiId}
              onChange={(e) => patchDraft({ upiId: e.target.value })}
              placeholder="UPI ID"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-amber-400 font-mono text-sm focus:outline-none focus:border-amber-500 font-bold"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              This UPI ID is rendered directly inside checkout QR codes for Google Pay / PhonePe payments.
            </p>
          </div>

          {/* Official Google Pay Merchant QR Code Preview */}
          <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-slate-200 font-bold text-xs block">
                  Official Google Pay Merchant Standee &amp; QR Card
                </span>
                <span className="text-[11px] text-slate-400 break-words">
                  SAHAJ CAPITAL AUTOMOBILE (+91 95489 84717 / 095489 84717 · 9548984717@okbizaxis)
                </span>
              </div>
              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded-md border border-emerald-500/30 shrink-0">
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
                value={draft.phone}
                onChange={(e) => patchDraft({ phone: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">WhatsApp Number (No +)</label>
              <input
                type="text"
                value={draft.whatsapp}
                onChange={(e) => patchDraft({ whatsapp: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Official Store Contact Email</label>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => patchDraft({ email: e.target.value })}
                placeholder="Store Email"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                GSTIN (GST Identification Number)
              </label>
              <input
                type="text"
                value={draft.gstin || '09BJDPT6746B1Z0'}
                onChange={(e) => patchDraft({ gstin: e.target.value })}
                placeholder="GSTIN"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-amber-400 font-mono font-bold focus:outline-none focus:border-amber-500 uppercase tracking-wider"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {isStoreDetailsDirty ? 'You have unsaved store/contact changes.' : 'Store & contact details are saved.'}
            </span>
            <AdminSaveButton
              state={storeDetailsSave.state}
              onClick={handleSaveStoreDetails}
              dirty={isStoreDetailsDirty}
              label="Save Store & Contact Details"
            />
          </div>
        </div>

        {/* ================================================================ */}
        {/* CARD 4: SHIPPING FEES & PREPAID INSTANT DISCOUNT SYSTEM          */}
        {/* ================================================================ */}
        <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Percent className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-emerald-300 font-extrabold text-xs block">
                  Shipping Fees &amp; Prepaid Instant Discount (Prepaid पर छूट · COD पर नहीं)
                </span>
                <span className="text-[11px] text-slate-400">
                  UPI / Razorpay से Prepaid ऑर्डर करने पर तुरंत छूट मिलेगी; COD ऑर्डर पर ₹0 छूट।
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                patchDraft({
                  prepaidDiscountEnabled: draft.prepaidDiscountEnabled === false ? true : false,
                })
              }
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black border transition-colors shrink-0 cursor-pointer ${
                draft.prepaidDiscountEnabled !== false
                  ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              {draft.prepaidDiscountEnabled !== false ? '✓ ACTIVE (ON)' : 'DISABLED (OFF)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Free Delivery Above (₹)</label>
              <input
                type="number"
                value={draft.freeShippingAbove}
                onChange={(e) => patchDraft({ freeShippingAbove: Number(e.target.value) })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Standard Delivery Fee (₹)</label>
              <input
                type="number"
                value={draft.standardShippingFee}
                onChange={(e) => patchDraft({ standardShippingFee: Number(e.target.value) })}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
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
                  typeof draft.prepaidDiscountPercent === 'number'
                    ? draft.prepaidDiscountPercent
                    : 10
                }
                onChange={(e) => {
                  const val = Math.max(0, Math.min(50, Number(e.target.value) || 0));
                  patchDraft({ prepaidDiscountPercent: val });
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
                    patchDraft({ prepaidDiscountEnabled: true, prepaidDiscountPercent: pct })
                  }
                  className={`flex-1 py-2 rounded-lg text-xs font-extrabold border transition-colors cursor-pointer ${
                    (draft.prepaidDiscountPercent ?? 10) === pct &&
                    draft.prepaidDiscountEnabled !== false
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500/50'
                  }`}
                >
                  {pct}% OFF
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-emerald-500/20 text-[11px]">
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-emerald-500/30">
              <span className="text-emerald-400 font-bold block">Prepaid Order (₹2,000 Part)</span>
              <span className="text-white font-black text-sm tabular-nums">
                ₹
                {(
                  2000 -
                  (draft.prepaidDiscountEnabled !== false
                    ? Math.round((2000 * (draft.prepaidDiscountPercent ?? 10)) / 100)
                    : 0)
                ).toLocaleString('en-IN')}
              </span>
              <span className="text-emerald-300 block text-[10px]">
                {draft.prepaidDiscountEnabled !== false
                  ? `Instant ${draft.prepaidDiscountPercent ?? 10}% OFF (-₹${Math.round(
                      (2000 * (draft.prepaidDiscountPercent ?? 10)) / 100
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

          <div className="pt-2 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {isShippingDiscountDirty
                ? 'You have unsaved shipping/discount changes.'
                : 'Shipping & prepaid discount settings are saved.'}
            </span>
            <AdminSaveButton
              state={shippingDiscountSave.state}
              onClick={handleSaveShippingDiscount}
              dirty={isShippingDiscountDirty}
              label="Save Shipping & Discount"
            />
          </div>
        </div>

        {/* ================================================================ */}
        {/* CARD 5: REGISTERED GST, WAREHOUSE PICKUP & RTO ADDRESSES         */}
        {/* ================================================================ */}
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-4">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0 mt-0.5">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <span className="text-amber-400 font-extrabold text-xs uppercase tracking-wider block">
                Store Addresses: Registered GST Billing vs. Warehouse / Pickup &amp; RTO
              </span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Tax Invoices &amp; legal headers show the Registered GST Billing Address (201009), while courier pickup, shipping calculation &amp; RTO returns use the Warehouse Address (201016).
              </p>
            </div>
          </div>

          <div>
            <label className="block text-slate-200 font-semibold mb-1">
              Registered GST Billing Address (Tax Invoices, Receipts &amp; Footer)
            </label>
            <textarea
              rows={2}
              value={draft.address}
              onChange={(e) => patchDraft({ address: e.target.value })}
              placeholder="Billing Address"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-emerald-300 font-semibold mb-1">
              Warehouse / Pickup Address (Courier Dispatch &amp; Shipping Origin)
            </label>
            <textarea
              rows={2}
              value={draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS}
              onChange={(e) => patchDraft({ warehouseAddress: e.target.value })}
              placeholder="Warehouse Address"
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
                value={draft.rtoAddress ?? draft.warehouseAddress ?? DEFAULT_WAREHOUSE_ADDRESS}
                onChange={(e) => patchDraft({ rtoAddress: e.target.value })}
                placeholder="RTO Address"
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
                value={draft.fshipSourcePincode || '201016'}
                onChange={(e) =>
                  patchDraft({
                    fshipSourcePincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                  })
                }
                placeholder="Origin PIN Code"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-amber-300 font-mono font-bold text-sm focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Used for Fship/courier rate checks, pickups &amp; RTO returns.
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              {isAddressDirty ? 'You have unsaved address changes.' : 'Address & origin pincode settings are saved.'}
            </span>
            <AdminSaveButton
              state={addressSave.state}
              onClick={handleSaveAddresses}
              dirty={isAddressDirty}
              label="Save Address Settings"
            />
          </div>
        </div>

        {/* Bottom Save All + Reset Footer */}
        <div className="pt-4 border-t border-slate-800 flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <AdminSaveButton
              state={saveAllFeedback.state}
              onClick={handleSaveAllSettings}
              dirty={hasAnyUnsaved}
              label="Save All Settings"
            />
            <span className="text-slate-400 text-[11px]">
              Saves directly to browser storage &amp; Firebase Cloud without exiting.
            </span>
          </div>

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
              <span>Reset Store Data</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
