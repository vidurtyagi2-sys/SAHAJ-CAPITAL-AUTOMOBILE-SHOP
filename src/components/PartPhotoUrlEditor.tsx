import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import {
  normalizeImageUrl,
  getOptimizedProductImageUrl,
  DEFAULT_PART_IMAGE,
  FALLBACK_PRODUCT_IMAGE,
  resolvePublicAssetUrl,
} from '../utils/imageUrl';
import {
  compressImageDataUrl,
  compressImageFileToDataUrl,
  getDataUrlByteSize,
  PRODUCT_PHOTO_COMPRESS_OPTIONS,
} from '../utils/photoCompress';

interface PartPhotoUrlEditorProps {
  images: string[];
  onChange: (nextImages: string[]) => void;
}

const SLOT_LABELS = [
  'Photo 1 (Main Website Photo - मुख्य फोटो)',
  'Photo 2 (Side / Angle View)',
  'Photo 3 (OEM Box / Packaging)',
  'Photo 4 (Kit / Extra Angle)',
];

const HD_PRESETS = [
  { name: 'Brake Rotor', url: resolvePublicAssetUrl('assets/aistudio/fallback_disc_brake_rotor.webp') },
  { name: 'Cylinder Piston', url: resolvePublicAssetUrl('assets/aistudio/fallback_engine_piston.webp') },
  { name: 'Gold Drive Chain', url: resolvePublicAssetUrl('assets/aistudio/fallback_drive_chain.webp') },
  { name: 'Workshop Assembly', url: resolvePublicAssetUrl('assets/aistudio/hero_motorcycle_workshop.webp') },
];

export const PartPhotoUrlEditor: React.FC<PartPhotoUrlEditorProps> = ({ images, onChange }) => {
  // Track load state per slot index: 'idle' | 'loaded' | 'error'
  const [slotStatus, setSlotStatus] = useState<Record<number, 'idle' | 'loaded' | 'error'>>({});
  const [compressingSlots, setCompressingSlots] = useState<Record<number, boolean>>({});
  const [compressionNotice, setCompressionNotice] = useState<string | null>(null);

  // Ensure at least 4 slots are rendered
  const slots = images.length >= 4 ? images : [...images, ...Array(4 - images.length).fill('')];

  // Reset status when URL changes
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
    const normalized = normalizeImageUrl(rawValue);
    if (
      normalized.startsWith('data:image/') &&
      getDataUrlByteSize(normalized) > 45 * 1024
    ) {
      setCompressingSlots((prev) => ({ ...prev, [index]: true }));
      void compressImageDataUrl(normalized, PRODUCT_PHOTO_COMPRESS_OPTIONS)
        .then((compressed) => {
          const updated = [...slots];
          updated[index] = compressed.dataUrl;
          setSlotStatus((prev) => ({ ...prev, [index]: 'loaded' }));
          setCompressionNotice(
            `Photo ${index + 1} auto-compressed to ${compressed.sizeKb} KB WebP (${compressed.width}×${compressed.height}px)`
          );
          onChange(updated);
        })
        .catch(() => {
          const updated = [...slots];
          updated[index] = normalized;
          setSlotStatus((prev) => ({ ...prev, [index]: 'idle' }));
          onChange(updated);
        })
        .finally(() => {
          setCompressingSlots((prev) => ({ ...prev, [index]: false }));
        });
      return;
    }

    const updated = [...slots];
    updated[index] = normalized;
    setSlotStatus((prev) => ({ ...prev, [index]: normalized ? 'idle' : 'idle' }));
    onChange(updated);
  };

  const handlePasteFromClipboard = async (index: number) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        updateSlot(index, text);
      }
    } catch {
      // Clipboard API may be blocked in iframe; user can Ctrl+V / long-press Paste directly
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

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const targetIdx = i === 0 ? index : updated.findIndex((u, slotIdx) => slotIdx !== index && !u.trim());
      const resolvedIdx = targetIdx !== -1 ? targetIdx : Math.min(7, index + i);
      if (resolvedIdx >= updated.length && updated.length < 8) {
        updated.push('');
      }
      if (resolvedIdx >= updated.length) break;

      setCompressingSlots((prev) => ({ ...prev, [resolvedIdx]: true }));
      try {
        const compressed = await compressImageFileToDataUrl(file, PRODUCT_PHOTO_COMPRESS_OPTIONS);
        updated[resolvedIdx] = compressed.dataUrl;
        nextStatus[resolvedIdx] = 'loaded';
        summaryParts.push(`Photo ${resolvedIdx + 1}: ${compressed.sizeKb} KB`);
      } catch (err) {
        setCompressionNotice(
          err instanceof Error
            ? err.message
            : `Could not compress ${file.name}. Please choose a JPG, PNG, or WebP image.`
        );
      } finally {
        setCompressingSlots((prev) => ({ ...prev, [resolvedIdx]: false }));
      }
    }

    setSlotStatus(nextStatus);
    if (summaryParts.length > 0) {
      setCompressionNotice(`Auto-compressed to WebP (≤480px): ${summaryParts.join(' · ')}`);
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
    onChange(updated);
  };

  const handleAddExtraSlot = () => {
    if (slots.length >= 8) return;
    onChange([...slots, '']);
  };

  const handleRemoveSlot = (index: number) => {
    if (index < 4) {
      updateSlot(index, '');
    } else {
      const updated = slots.filter((_, i) => i !== index);
      setSlotStatus({});
      onChange(updated);
    }
  };

  const mainUrl = normalizeImageUrl(slots[0]);
  const mainStatus = slotStatus[0] || 'idle';
  const validPhotoCount = slots.filter((u) => normalizeImageUrl(u).length > 0).length;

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
              Parts Photos System — Image Address (URL) डालें
            </span>
            <span className="text-[11px] text-slate-400">
              कोई भी Image Address पेस्ट करें और फोटो तुरंत वेबसाइट पर शो हो जाएगी
            </span>
          </div>
        </div>
        <span className="text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold px-2.5 py-1 rounded-lg">
          {validPhotoCount} Photo{validPhotoCount === 1 ? '' : 's'} Ready
        </span>
      </div>

      {/* Quick How-to Banner + Live Main Website Preview */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
        {/* Live Website Card Preview */}
        <div className="md:col-span-4 flex flex-col items-center">
          <div className="w-full aspect-[4/3] max-w-[200px] bg-white rounded-xl border-2 border-slate-700 overflow-hidden flex items-center justify-center p-2 relative shadow-md">
            {mainUrl ? (
              <img
                key={mainUrl}
                src={getOptimizedProductImageUrl(mainUrl, 360)}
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
                  if (stage === '0' && img.src !== mainUrl && img.src.includes('/api/optimize-image')) {
                    img.dataset.fallbackStage = '1';
                    img.src = mainUrl;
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
                <span className="text-[10px] font-semibold">Main Photo Preview</span>
              </div>
            )}

            {mainUrl && mainStatus === 'error' && (
              <span className="absolute bottom-1.5 right-1.5 bg-rose-600/95 text-white text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                <AlertCircle className="w-2.5 h-2.5" />
                <span>Fallback Shown</span>
              </span>
            )}

            <span className="absolute top-1.5 left-1.5 bg-red-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
              Website Preview
            </span>
          </div>
          <div className="mt-1.5 text-[10px] font-semibold">
            {!mainUrl ? (
              <span className="text-slate-400">नीचे Photo 1 में Image Address पेस्ट करें</span>
            ) : mainStatus === 'loaded' ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> वेबसाइट पर बिल्कुल सही दिखेगी!
              </span>
            ) : mainStatus === 'error' ? (
              <span className="text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> यह लिंक फोटो नहीं है — Copy image address करें
              </span>
            ) : (
              <span className="text-sky-400">Loading preview...</span>
            )}
          </div>
        </div>

        {/* Instructions */}
        <div className="md:col-span-8 space-y-2 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5 text-amber-300 font-bold text-xs">
            <Sparkles className="w-3.5 h-3.5" />
            <span>फोटो का Image Address कैसे डालें? (बहुत आसान है)</span>
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-300 leading-relaxed">
            <li>
              Google Images, Amazon, Flipkart, IndiaMART या किसी भी साइट पर फोटो पर <strong className="text-white">Right-Click</strong> (या मोबाइल में Long Press) करें।
            </li>
            <li>
              <strong className="text-emerald-300">&quot;Copy image address&quot;</strong> (इमेज एड्रेस कॉपी करें) चुनें।
            </li>
            <li>
              नीचे किसी भी Photo Box में पेस्ट करें — ऊपर लाइव प्रिव्यू दिखेगा, फिर <strong className="text-white">Save</strong> करते ही फोटो वेबसाइट पर शो हो जाएगी!
            </li>
          </ol>
          <p className="text-[10px] text-slate-400">
            ✓ Direct Image URL (JPG / PNG / WEBP) · ✓ Google Images · ✓ Google Drive Share Link · ✓ Phone/PC Upload (auto-compressed ≤480px WebP under ~45 KB).
          </p>
          {compressionNotice && (
            <p className="text-[10.5px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1">
              {compressionNotice}
            </p>
          )}
        </div>
      </div>

      {/* Photo URL Slots Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {slots.map((rawUrl, idx) => {
          const cleanUrl = normalizeImageUrl(rawUrl);
          const status = slotStatus[idx] || 'idle';
          const label = SLOT_LABELS[idx] || `Extra Photo #${idx + 1}`;

          return (
            <div
              key={idx}
              className={`p-3 rounded-xl border space-y-2.5 transition-colors ${
                idx === 0
                  ? 'bg-slate-950/90 border-red-500/40'
                  : 'bg-slate-950/60 border-slate-800'
              }`}
            >
              {/* Slot Header */}
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-200 text-[11px] truncate">
                  {label}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {cleanUrl && status === 'loaded' && (
                    <span className="text-[9px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                      <CheckCircle2 className="w-2.5 h-2.5" /> Live
                    </span>
                  )}
                  {cleanUrl && status === 'error' && (
                    <span className="text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                      <AlertCircle className="w-2.5 h-2.5" /> Error
                    </span>
                  )}
                  {idx > 0 && cleanUrl && (
                    <button
                      type="button"
                      onClick={() => handleMakeMain(idx)}
                      className="text-[9px] bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30 font-semibold flex items-center gap-0.5"
                      title="Make this the Main Website Photo"
                    >
                      <Star className="w-2.5 h-2.5" /> Main
                    </button>
                  )}
                  {(cleanUrl || idx >= 4) && (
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
                  {cleanUrl ? (
                    <img
                      key={`${idx}-${cleanUrl}`}
                      src={getOptimizedProductImageUrl(cleanUrl, 360)}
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
                        if (stage === '0' && img.src !== cleanUrl && img.src.includes('/api/optimize-image')) {
                          img.dataset.fallbackStage = '1';
                          img.src = cleanUrl;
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
                      placeholder="Paste Image Address (https://...)"
                      className={`w-full bg-slate-900 border rounded-lg pl-7 pr-2 py-1.5 text-white text-[11px] focus:outline-none transition-colors ${
                        cleanUrl && status === 'error'
                          ? 'border-rose-500 focus:border-rose-400'
                          : cleanUrl && status === 'loaded'
                          ? 'border-emerald-500/60 focus:border-emerald-400'
                          : 'border-slate-700 focus:border-red-500'
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handlePasteFromClipboard(idx)}
                      className="inline-flex items-center gap-1 px-2 py-1 bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/30 font-semibold text-[10px] rounded-md transition-colors"
                      title="Paste copied image address"
                    >
                      <ClipboardPaste className="w-3 h-3" />
                      <span>Paste URL</span>
                    </button>

                    <label className="cursor-pointer inline-flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-semibold text-[10px] rounded-md transition-colors">
                      {compressingSlots[idx] ? (
                        <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />
                      ) : (
                        <Upload className="w-3 h-3" />
                      )}
                      <span>{compressingSlots[idx] ? 'Compressing...' : 'Upload File'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={Boolean(compressingSlots[idx])}
                        onChange={(e) => void handleFileUpload(idx, e)}
                        className="hidden"
                      />
                    </label>
                    {cleanUrl.startsWith('data:image/') && (
                      <span className="text-[9.5px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 rounded">
                        {Math.max(1, Math.round(getDataUrlByteSize(cleanUrl) / 1024))} KB
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add More Slot + Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-400 mr-1">Quick HD Presets:</span>
          {HD_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() => {
                const updated = [...slots];
                // Fill slot 0 if empty, else first empty slot, else replace slot 0
                const emptyIdx = updated.findIndex((u) => !u.trim());
                const targetIdx = emptyIdx !== -1 ? emptyIdx : 0;
                updated[targetIdx] = preset.url;
                setSlotStatus((prev) => ({ ...prev, [targetIdx]: 'idle' }));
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

      {!mainUrl && (
        <p className="text-[10px] text-slate-500">
          नोट: यदि Photo 1 खाली छोड़ी गई, तो डिफ़ॉल्ट फोटो ({DEFAULT_PART_IMAGE.split('/').pop()}) उपयोग होगी।
        </p>
      )}
    </div>
  );
};
