import React, { useState } from 'react';
import { SparePart } from '../../types';
import { Link2, X, CheckCircle2 } from 'lucide-react';
import { PartPhotoUrlEditor } from '../PartPhotoUrlEditor';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';
import { getValidProductImages } from '../../utils/imageUrl';
import {
  compressImageDataUrl,
  getDataUrlByteSize,
  PRODUCT_PHOTO_COMPRESS_OPTIONS,
} from '../../utils/photoCompress';

interface AdminQuickPhotoModalProps {
  part: SparePart;
  onSave: (partId: string, partName: string, cleanedImages: string[]) => void;
  onClose: () => void;
}

export const AdminQuickPhotoModal: React.FC<AdminQuickPhotoModalProps> = ({
  part,
  onSave,
  onClose,
}) => {
  const [quickPhotoUrls, setQuickPhotoUrls] = useState<string[]>(() => {
    const currentList = getValidProductImages(part.imageUrl, part.images);
    return currentList.length >= 4
      ? [...currentList]
      : [...currentList, ...Array(4 - currentList.length).fill('')];
  });
  const saveFeedback = useSaveFeedback();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawCleaned = getValidProductImages(quickPhotoUrls[0], quickPhotoUrls);
    const compressedImages = await Promise.all(
      rawCleaned.map(async (imgUrl) => {
        if (imgUrl.startsWith('data:image/') && getDataUrlByteSize(imgUrl) > 45 * 1024) {
          try {
            const compressed = await compressImageDataUrl(imgUrl, PRODUCT_PHOTO_COMPRESS_OPTIONS);
            return compressed.dataUrl;
          } catch {
            return imgUrl;
          }
        }
        return imgUrl;
      })
    );
    saveFeedback.runSave(() => {
      onSave(part.id, part.name, compressedImages);
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-3xl bg-[#141822] border border-red-500/50 rounded-2xl shadow-2xl overflow-hidden my-4 sm:my-6">
        <div className="p-4 sm:p-5 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-red-500 shrink-0" />
              <span className="truncate">Update Photos via Image Address — {part.name}</span>
            </h3>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              OEM: {part.partNumber} · {part.category}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <PartPhotoUrlEditor images={quickPhotoUrls} onChange={setQuickPhotoUrls} />

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-800">
            <div className="text-[11px]">
              {saveFeedback.isSaved ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Photos saved &amp; live on storefront!</span>
                </span>
              ) : (
                <span className="text-slate-400">Saves directly without closing this window.</span>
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
                label="Save Photos"
                className="px-5 py-2.5 rounded-xl"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
