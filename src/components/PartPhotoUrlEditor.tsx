import React, { useState, useEffect, useMemo } from 'react';
import {
  Link2,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  Plus,
  Image as ImageIcon,
  ClipboardPaste,
  Star,
  Sparkles,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../firebase';
import { useStore } from '../context/StoreContext';
import { apiUrl } from '../utils/apiBase';
import {
  getOptimizedProductImageUrl,
  FALLBACK_PRODUCT_IMAGE,
  resolvePublicAssetUrl,
  validateStrictWebpProductImageUrl,
  WEBP_ONLY_VALIDATION_ERROR,
} from '../utils/imageUrl';
import { compressProductUploadToWebp } from '../utils/photoCompress';

export interface PhotoEditorValidationSummary {
  isValid: boolean;
  errorMessage: string | null;
  slotErrors: Record<number, string>;
}

export function validatePhotoEditorSlots(images: string[]): PhotoEditorValidationSummary {
  const slots = images.length >= 4 ? images : [...images, ...Array(4 - images.length).fill('')];
  const slotErrors: Record<number, string> = {};

  // Slot 0 (imageUrl) is strictly required and must be a valid .webp URL
  const mainCheck = validateStrictWebpProductImageUrl(slots[0]);
  if (!mainCheck.valid) {
    slotErrors[0] = mainCheck.error || WEBP_ONLY_VALIDATION_ERROR;
  }

  // Any filled secondary slot must also be a valid .webp URL
  for (let i = 1; i < slots.length; i += 1) {
    const raw = typeof slots[i] === 'string' ? slots[i].trim() : '';
    if (!raw) continue;
    const check = validateStrictWebpProductImageUrl(raw);
    if (!check.valid) {
      slotErrors[i] = check.error || WEBP_ONLY_VALIDATION_ERROR;
    }
  }

  const firstErrorIndex = Object.keys(slotErrors)
    .map(Number)
    .sort((a, b) => a - b)[0];

  return {
    isValid: Object.keys(slotErrors).length === 0,
    errorMessage:
      firstErrorIndex !== undefined ? slotErrors[firstErrorIndex] : null,
    slotErrors,
  };
}

interface PartPhotoUrlEditorProps {
  images: string[];
  onChange: (nextImages: string[]) => void;
  onValidityChange?: (isValid: boolean, errorMessage: string | null) => void;
  onUploadBusyChange?: (isUploading: boolean) => void;
}

const SLOT_LABELS = [
  'Photo 1 (Main Website Photo - मुख्य फोटो) *',
  'Photo 2 (Side / Angle View)',
  'Photo 3 (OEM Box / Packaging)',
  'Photo 4 (Kit / Extra Angle)',
];

const HD_PRESETS = [
  {
    name: 'Brake Rotor',
    url: resolvePublicAssetUrl('assets/aistudio/fallback_disc_brake_rotor.webp'),
  },
  {
    name: 'Cylinder Piston',
    url: resolvePublicAssetUrl('assets/aistudio/fallback_engine_piston.webp'),
  },
  {
    name: 'Gold Drive Chain',
    url: resolvePublicAssetUrl('assets/aistudio/fallback_drive_chain.webp'),
  },
  {
    name: 'Workshop Assembly',
    url: resolvePublicAssetUrl('assets/aistudio/hero_motorcycle_workshop.webp'),
  },
];

export const PartPhotoUrlEditor: React.FC<PartPhotoUrlEditorProps> = ({
  images,
  onChange,
  onValidityChange,
  onUploadBusyChange,
}) => {
  const { staffSession } = useStore();
  // Track load state per slot index: 'idle' | 'loaded' | 'error'
  const [slotStatus, setSlotStatus] = useState<Record<number, 'idle' | 'loaded' | 'error'>>({});
  const [uploadingSlots, setUploadingSlots] = useState<Record<number, boolean>>({});
  const [slotUploadInfos, setSlotUploadInfos] = useState<Record<number, string>>({});
  const [slotRejectNotices, setSlotRejectNotices] = useState<Record<number, string>>({});
  const [uploadNotice, setUploadNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Ensure at least 4 slots are rendered
  const slots = images.length >= 4 ? images : [...images, ...Array(4 - images.length).fill('')];

  const validation = useMemo(() => validatePhotoEditorSlots(slots), [slots]);

  useEffect(() => {
    onValidityChange?.(validation.isValid, validation.errorMessage);
  }, [validation.isValid, validation.errorMessage, onValidityChange]);

  useEffect(() => {
    const busy = Object.values(uploadingSlots).some(Boolean);
    onUploadBusyChange?.(busy);
  }, [uploadingSlots, onUploadBusyChange]);

  // Reset status when URLs change
  useEffect(() => {
    setSlotStatus((prev) => {
      const next: Record<number, 'idle' | 'loaded' | 'error'> = {};
      slots.forEach((url, idx) => {
        if (!url.trim()) {
          next[idx] = 'idle';
        } else if (prev[idx]) {
          next[idx] = prev[idx];
        }
      });
      return next;
    });
  }, [images.join('|')]);

  const updateSlot = (index: number, rawValue: string) => {
    const trimmed = rawValue.trim();

    // Never allow raw Base64 strings to enter React state, Firestore, or localStorage
    if (/^data:/i.test(trimmed)) {
      const updated = [...slots];
      updated[index] = '';
      setSlotRejectNotices((prev) => ({
        ...prev,
        [index]: WEBP_ONLY_VALIDATION_ERROR,
      }));
      setSlotStatus((prev) => ({ ...prev, [index]: 'error' }));
      setUploadNotice({
        type: 'error',
        text: `Slot ${index + 1}: Base64 data URLs are blocked. ${WEBP_ONLY_VALIDATION_ERROR}`,
      });
      onChange(updated);
      return;
    }

    setSlotRejectNotices((prev) => {
      if (!prev[index]) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });

    const check = validateStrictWebpProductImageUrl(trimmed);
    const updated = [...slots];
    updated[index] = check.valid ? check.normalizedUrl : trimmed;
    setSlotStatus((prev) => ({ ...prev, [index]: 'idle' }));
    if (check.valid) {
      setUploadNotice(null);
    }
    onChange(updated);
  };

  const handlePasteFromClipboard = async (index: number) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        updateSlot(index, text);
      }
    } catch {
      const inputEl = document.getElementById(`part-photo-url-input-${index}`);
      inputEl?.focus();
    }
  };

  const handleFileUpload = async (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const updated = [...slots];
    const nextStatus = { ...slotStatus };
    const summaryParts: string[] = [];
    const errorParts: string[] = [];

    const idToken =
      (await auth.currentUser?.getIdToken().catch(() => '')) || staffSession?.token || '';

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const targetIdx =
        i === 0
          ? index
          : updated.findIndex((u, slotIdx) => slotIdx !== index && !u.trim());
      const resolvedIdx = targetIdx !== -1 ? targetIdx : Math.min(7, index + i);
      if (resolvedIdx >= updated.length && updated.length < 8) {
        updated.push('');
      }
      if (resolvedIdx >= updated.length) break;

      setUploadingSlots((prev) => ({ ...prev, [resolvedIdx]: true }));
      setSlotRejectNotices((prev) => {
        if (!prev[resolvedIdx]) return prev;
        const copy = { ...prev };
        delete copy[resolvedIdx];
        return copy;
      });

      try {
        // 1. Strict client-side conversion (<= 2 MB raw input, 800x800 WebP q=0.75, hard <= 150 KB cap)
        const compressed = await compressProductUploadToWebp(file);

        // 2. Upload compressed WebP to server so ONLY a lightweight .webp URL is saved in Firestore (never Base64)
        const resp = await fetch(apiUrl('/api/admin/upload-webp'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            fileName: file.name,
            imageDataUrl: compressed.dataUrl,
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          url?: string;
          sizeKb?: number;
          error?: string;
        };

        if (!resp.ok || !payload.url) {
          throw new Error(
            payload.error ||
              `Server rejected WebP upload (${resp.status}). Base64 data was NOT saved.`
          );
        }

        updated[resolvedIdx] = payload.url;
        nextStatus[resolvedIdx] = 'loaded';
        const kb = payload.sizeKb ?? compressed.sizeKb;
        setSlotUploadInfos((prev) => ({
          ...prev,
          [resolvedIdx]: `${kb} KB WebP`,
        }));
        summaryParts.push(`Photo ${resolvedIdx + 1}: ${kb} KB WebP`);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : `Upload blocked for ${file.name}. Only WebP <= 150 KB is allowed.`;
        setSlotRejectNotices((prev) => ({ ...prev, [resolvedIdx]: msg }));
        errorParts.push(`Photo ${resolvedIdx + 1}: ${msg}`);
      } finally {
        setUploadingSlots((prev) => ({ ...prev, [resolvedIdx]: false }));
      }
    }

    setSlotStatus(nextStatus);
    if (errorParts.length > 0) {
      setUploadNotice({
        type: 'error',
        text: errorParts.join(' | '),
      });
    } else if (summaryParts.length > 0) {
      setUploadNotice({
        type: 'success',
        text: `Converted & hosted as lightweight .webp (≤800×800px): ${summaryParts.join(' · ')}`,
      });
    }
    onChange(updated);
  };

  const handleMakeMain = (index: number) => {
    if (index === 0 || !slots[index]) return;
    const updated = [...slots];
    const picked = updated[index];
    updated[index] = updated[0];
    updated[0] = picked;
    setSlotStatus({});
    setSlotRejectNotices({});
    onChange(updated);
  };

  const handleAddExtraSlot = () => {
    if (slots.length >= 8) return;
    onChange([...slots, '']);
  };

  const handleRemoveSlot = (index: number) => {
    if (index < 4) {
      setSlotRejectNotices((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      setSlotUploadInfos((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
      const updated = [...slots];
      updated[index] = '';
      setSlotStatus((prev) => ({ ...prev, [index]: 'idle' }));
      onChange(updated);
    } else {
      const updated = slots.filter((_, i) => i !== index);
      setSlotStatus({});
      setSlotRejectNotices({});
      onChange(updated);
    }
  };

  const mainRaw = slots[0] || '';
  const mainCheck = validateStrictWebpProductImageUrl(mainRaw);
  const mainValidUrl = mainCheck.valid ? mainCheck.normalizedUrl : '';
  const mainStatus = slotStatus[0] || 'idle';
  const validPhotoCount = slots.filter((u) => validateStrictWebpProductImageUrl(u).valid).length;

  return (
    <div className="p-4 bg-slate-900/95 border border-slate-700/80 rounded-2xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400">
            <Link2 className="w-4 h-4" />
          </div>
          <div>
            <span className="font-bold text-white text-xs sm:text-sm block">
              Strict WebP Product Photos — केवल .webp URL / Upload (Max 150 KB)
            </span>
            <span className="text-[11px] text-slate-400">
              Mobile Chrome RAM Crash Protection: Only HTTPS .webp URLs or auto-converted ≤150 KB WebP files are accepted
            </span>
          </div>
        </div>
        <span
          className={`text-[11px] border font-bold px-2.5 py-1 rounded-lg ${
            validation.isValid
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          }`}
        >
          {validPhotoCount} Valid .webp Ready
        </span>
      </div>

      {/* Live Main Website Preview + Policy Guide */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
        <div className="md:col-span-4 flex flex-col items-center">
          <div className="w-full aspect-[4/3] max-w-[200px] bg-white rounded-xl border-2 border-slate-700 overflow-hidden flex items-center justify-center p-2 relative shadow-md">
            {mainValidUrl ? (
              <img
                key={mainValidUrl}
                src={getOptimizedProductImageUrl(mainValidUrl, 360)}
                alt="Main Website Preview"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  if (e.currentTarget.dataset.fallbackStage === '2') return;
                  setSlotStatus((prev) => ({ ...prev, 0: 'loaded' }));
                }}
                onError={(e) => {
                  const img = e.currentTarget;
                  const stage = img.dataset.fallbackStage || '0';
                  if (
                    stage === '0' &&
                    img.src !== mainValidUrl &&
                    img.src.includes('/api/optimize-image')
                  ) {
                    img.dataset.fallbackStage = '1';
                    img.src = mainValidUrl;
                    return;
                  }
                  if (stage !== '2') {
                    img.dataset.fallbackStage = '2';
                    img.src = FALLBACK_PRODUCT_IMAGE;
                    setSlotStatus((prev) => ({ ...prev, 0: 'error' }));
                  }
                }}
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-400 text-center p-2">
                <ImageIcon className="w-7 h-7 mb-1 opacity-50" />
                <span className="text-[10px] font-semibold">
                  {mainRaw.trim() ? 'Invalid / Non-WebP Blocked' : 'Valid .webp Required'}
                </span>
              </div>
            )}

            {mainValidUrl && mainStatus === 'error' && (
              <span className="absolute bottom-1.5 right-1.5 bg-rose-600/95 text-white text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                <AlertCircle className="w-2.5 h-2.5" />
                <span>Load Error</span>
              </span>
            )}

            <span className="absolute top-1.5 left-1.5 bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
              Website Preview
            </span>
          </div>

          <div className="mt-1.5 text-[10px] font-semibold text-center">
            {!mainRaw.trim() ? (
              <span className="text-amber-400">Photo 1 requires a valid .webp URL or upload</span>
            ) : !mainCheck.valid ? (
              <span className="text-rose-400 flex items-center justify-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>{WEBP_ONLY_VALIDATION_ERROR}</span>
              </span>
            ) : mainStatus === 'loaded' ? (
              <span className="text-emerald-400 flex items-center justify-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Valid .webp URL verified!
              </span>
            ) : mainStatus === 'error' ? (
              <span className="text-rose-400 flex items-center justify-center gap-1">
                <AlertCircle className="w-3 h-3" /> URL unreachable in preview
              </span>
            ) : (
              <span className="text-sky-400">Loading .webp preview...</span>
            )}
          </div>
        </div>

        {/* Strict Mobile Optimization Rules */}
        <div className="md:col-span-8 space-y-2 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-xs">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Strict WebP-Only &amp; 150 KB Cap (Zero Base64 in Firestore)</span>
          </div>
          <ul className="list-disc list-inside space-y-1 text-slate-300 leading-relaxed">
            <li>
              <strong className="text-white">Paste URL:</strong> Only valid{' '}
              <code className="text-emerald-300">https://.../*.webp</code> or{' '}
              <code className="text-emerald-300">/assets/*.webp</code> links are accepted.{' '}
              <span className="text-rose-300">
                Base64 (<code className="text-rose-200">data:image/...</code>),{' '}
                <code>.png/.jpg/.jpeg/.avif</code>, and slow hosts are blocked.
              </span>
            </li>
            <li>
              <strong className="text-white">Direct File Upload:</strong> Automatically resized to{' '}
              <strong className="text-sky-300">max 800×800px WebP (quality 0.75)</strong> and hosted as a static{' '}
              <code>.webp</code> file. Raw inputs &gt; <strong className="text-amber-300">2 MB</strong> or compressed WebP files &gt;{' '}
              <strong className="text-amber-300">150 KB</strong> are rejected cleanly.
            </li>
          </ul>
          <p className="text-[10px] text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Save button unlocks automatically once Photo 1 has a valid .webp image URL.</span>
          </p>

          {uploadNotice && (
            <p
              className={`text-[10.5px] font-semibold rounded-lg px-2.5 py-1.5 border ${
                uploadNotice.type === 'success'
                  ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                  : 'text-rose-200 bg-rose-500/15 border-rose-500/40'
              }`}
            >
              {uploadNotice.text}
            </p>
          )}
        </div>
      </div>

      {/* Photo URL Slots Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {slots.map((rawUrl, idx) => {
          const trimmed = (rawUrl || '').trim();
          const urlCheck = validateStrictWebpProductImageUrl(trimmed);
          const validSlotUrl = urlCheck.valid ? urlCheck.normalizedUrl : '';
          const slotRejectMsg =
            slotRejectNotices[idx] ||
            (idx === 0
              ? !urlCheck.valid
                ? WEBP_ONLY_VALIDATION_ERROR
                : null
              : trimmed && !urlCheck.valid
                ? WEBP_ONLY_VALIDATION_ERROR
                : null);

          const status = slotStatus[idx] || 'idle';
          const label = SLOT_LABELS[idx] || `Extra Photo #${idx + 1}`;
          const isBusy = Boolean(uploadingSlots[idx]);

          return (
            <div
              key={idx}
              className={`p-3 rounded-xl border space-y-2.5 transition-colors ${
                slotRejectMsg
                  ? 'bg-rose-950/20 border-rose-500/50'
                  : idx === 0
                    ? 'bg-slate-950/90 border-emerald-500/30'
                    : 'bg-slate-950/60 border-slate-800'
              }`}
            >
              {/* Slot Header */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-200 text-[11px] truncate">{label}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {validSlotUrl && status === 'loaded' && !slotRejectMsg && (
                    <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                      <CheckCircle2 className="w-2.5 h-2.5" /> WebP OK
                    </span>
                  )}
                  {((validSlotUrl && status === 'error') || (trimmed && !urlCheck.valid)) && (
                    <span className="text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                      <AlertCircle className="w-2.5 h-2.5" /> Blocked
                    </span>
                  )}
                  {idx > 0 && validSlotUrl && (
                    <button
                      type="button"
                      onClick={() => handleMakeMain(idx)}
                      className="text-[9px] bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30 font-semibold flex items-center gap-0.5"
                      title="Make this the Main Website Photo"
                    >
                      <Star className="w-2.5 h-2.5" /> Main
                    </button>
                  )}
                  {(trimmed || idx >= 4) && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSlot(idx)}
                      className="p-0.5 text-slate-500 hover:text-rose-400 rounded"
                      title={idx < 4 ? 'Clear this photo URL' : 'Remove extra slot'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Thumbnail + Input */}
              <div className="flex items-start gap-2.5">
                <div className="w-16 h-16 bg-white rounded-lg border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center p-1">
                  {validSlotUrl ? (
                    <img
                      key={`${idx}-${validSlotUrl}`}
                      src={getOptimizedProductImageUrl(validSlotUrl, 360)}
                      alt={`Slot ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        if (e.currentTarget.dataset.fallbackStage === '2') return;
                        setSlotStatus((prev) => ({ ...prev, [idx]: 'loaded' }));
                      }}
                      onError={(e) => {
                        const img = e.currentTarget;
                        const stage = img.dataset.fallbackStage || '0';
                        if (
                          stage === '0' &&
                          img.src !== validSlotUrl &&
                          img.src.includes('/api/optimize-image')
                        ) {
                          img.dataset.fallbackStage = '1';
                          img.src = validSlotUrl;
                          return;
                        }
                        if (stage !== '2') {
                          img.dataset.fallbackStage = '2';
                          img.src = FALLBACK_PRODUCT_IMAGE;
                          setSlotStatus((prev) => ({ ...prev, [idx]: 'error' }));
                        }
                      }}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-slate-300" />
                  )}
                </div>

                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-red-400 absolute left-2 top-2 pointer-events-none" />
                    <input
                      id={`part-photo-url-input-${idx}`}
                      type="text"
                      value={rawUrl}
                      onChange={(e) => updateSlot(idx, e.target.value)}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData('text');
                        if (pasted) {
                          e.preventDefault();
                          updateSlot(idx, pasted);
                        }
                      }}
                      placeholder="WebP Image URL"
                      className={`w-full bg-slate-900 border rounded-lg pl-7 pr-2 py-1.5 text-white text-[11px] focus:outline-none transition-colors ${
                        slotRejectMsg
                          ? 'border-rose-500 focus:border-rose-400'
                          : validSlotUrl && status === 'loaded'
                            ? 'border-emerald-500/60 focus:border-emerald-400'
                            : 'border-slate-700 focus:border-red-500'
                      }`}
                    />
                  </div>

                  {slotRejectMsg && (
                    <p className="text-[10px] font-semibold text-rose-400 leading-snug flex items-start gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                      <span>{slotRejectMsg}</span>
                    </p>
                  )}

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handlePasteFromClipboard(idx)}
                      className="inline-flex items-center gap-1 px-2 py-1 bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/30 font-semibold text-[10px] rounded-md transition-colors"
                      title="Paste copied .webp image address"
                    >
                      <ClipboardPaste className="w-3 h-3" />
                      <span>Paste URL</span>
                    </button>

                    <label className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-semibold text-[10px] rounded-md transition-colors">
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      <span>{isBusy ? 'Converting to WebP...' : 'Upload & Auto-WebP'}</span>
                      <input
                        type="file"
                        accept="image/webp,image/png,image/jpeg,image/*"
                        multiple
                        disabled={isBusy}
                        onChange={(e) => void handleFileUpload(idx, e)}
                        className="hidden"
                      />
                    </label>

                    {slotUploadInfos[idx] && validSlotUrl && (
                      <span className="text-[9.5px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 rounded">
                        {slotUploadInfos[idx]}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add More Slot + Quick HD WebP Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-400 mr-1">Quick WebP Presets:</span>
          {HD_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => {
                const updated = [...slots];
                const emptyIdx = updated.findIndex((u) => !u.trim());
                const targetIdx = emptyIdx !== -1 ? emptyIdx : 0;
                updated[targetIdx] = preset.url;
                setSlotStatus((prev) => ({ ...prev, [targetIdx]: 'idle' }));
                setSlotRejectNotices((prev) => {
                  const next = { ...prev };
                  delete next[targetIdx];
                  return next;
                });
                onChange(updated);
              }}
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 rounded-md border border-slate-700 transition-colors"
            >
              + {preset.name}
            </button>
          ))}
        </div>

        {slots.length < 8 && (
          <button
            type="button"
            onClick={handleAddExtraSlot}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3" />
            <span>Add More Photo URL</span>
          </button>
        )}
      </div>
    </div>
  );
};
