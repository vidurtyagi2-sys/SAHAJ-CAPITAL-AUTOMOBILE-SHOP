import React, { useState, useMemo, useCallback } from 'react';
import { SparePart } from '../../types';
import { Package, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { PartPhotoUrlEditor, validatePhotoEditorSlots } from '../PartPhotoUrlEditor';
import { CompatibleBikesSelector } from './CompatibleBikesSelector';
import { AdminInlineCategoryPicker } from './AdminInlineCategoryPicker';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';
import {
  getStrictWebpProductImages,
  getValidProductImages,
  validateStrictWebpProductImageUrl,
  WEBP_ONLY_VALIDATION_ERROR,
} from '../../utils/imageUrl';
import { extractCompatibleBikesFromText } from '../../utils/bikeCompatibility';

export interface PartFormPayload {
  name: string;
  partNumber: string;
  category: SparePart['category'];
  brand: string;
  compatibleBikes: string[];
  isUniversal: boolean;
  isTestProduct?: boolean;
  price: number;
  mrp: number;
  stock: number;
  imageUrl: string;
  images: string[];
  description: string;
  specs: {
    material: string;
    warranty: string;
    origin: string;
    placement: string;
    boxContents: string;
  };
  isGenuineOem: boolean;
}

interface AdminPartFormModalProps {
  editingPart: SparePart | null;
  categories: string[];
  products: SparePart[];
  addCategory: (name: string) => { success: boolean; message: string };
  editCategory: (oldName: string, newName: string) => { success: boolean; message: string };
  deleteCategory: (name: string) => { success: boolean; message: string };
  onSave: (payload: PartFormPayload, editingPartId: string | null) => SparePart | void;
  onValidationError: (message: string, subText: string) => void;
  onClose: () => void;
  isExecutive?: boolean;
}

const buildInitialFormState = (part: SparePart | null): PartFormPayload => {
  if (part) {
    const rawCandidates = part.hasHeavyBase64Image
      ? []
      : getValidProductImages(part.imageUrl, part.images).filter(
          (u) => !/^data:/i.test(u.trim())
        );
    const existingImages =
      rawCandidates.length >= 4
        ? rawCandidates
        : [...rawCandidates, ...Array(4 - rawCandidates.length).fill('')];

    return {
      name: part.name,
      partNumber: part.partNumber,
      category: part.category,
      brand: part.brand,
      compatibleBikes: Array.isArray(part.compatibleBikes) ? part.compatibleBikes : [],
      isUniversal: Boolean(part.isUniversal),
      isTestProduct: Boolean(part.isTestProduct),
      price: part.price,
      mrp: part.mrp,
      stock: part.stock,
      imageUrl: rawCandidates[0] || '',
      images: existingImages,
      description: part.description,
      specs: {
        material: part.specs.material || '',
        warranty: part.specs.warranty || '',
        origin: part.specs.origin || '',
        placement: part.specs.placement || '',
        boxContents: part.specs.boxContents || '',
      },
      isGenuineOem: part.isGenuineOem,
    };
  }

  return {
    name: '',
    partNumber: `SCA-${Math.floor(1000 + Math.random() * 9000)}`,
    category: 'Brakes',
    brand: 'Sahaj OEM Genuine',
    compatibleBikes: [],
    isUniversal: false,
    isTestProduct: false,
    price: 999,
    mrp: 1299,
    stock: 15,
    imageUrl: '',
    images: ['', '', '', ''],
    description:
      'High durability precision-machined motorcycle spare part manufactured to exact OEM dimensions and factory clearance.',
    specs: {
      material: 'Aircraft grade alloy & high tensile steel',
      warranty: '12 Months Replacement Warranty',
      origin: 'India',
      placement: 'Direct Fit OE Replacement',
      boxContents: '1 Unit Complete Set with Hardware',
    },
    isGenuineOem: true,
  };
};

export const AdminPartFormModal: React.FC<AdminPartFormModalProps> = ({
  editingPart,
  categories,
  products,
  addCategory,
  editCategory,
  deleteCategory,
  onSave,
  onValidationError,
  onClose,
  isExecutive = false,
}) => {
  const effectiveEditingPart = isExecutive ? null : editingPart;
  const [newPart, setNewPart] = useState<PartFormPayload>(() =>
    buildInitialFormState(effectiveEditingPart)
  );
  const [activePartId, setActivePartId] = useState<string | null>(
    effectiveEditingPart ? effectiveEditingPart.id : null
  );
  const [isPhotoUploading, setIsPhotoUploading] = useState(false);
  const saveFeedback = useSaveFeedback();

  const photoValidation = useMemo(
    () => validatePhotoEditorSlots(newPart.images),
    [newPart.images]
  );

  const handleUploadBusyChange = useCallback((busy: boolean) => {
    setIsPhotoUploading(busy);
  }, []);

  const handleImagesChange = (nextImages: string[]) => {
    const firstValidWebp =
      nextImages
        .map((u) => validateStrictWebpProductImageUrl(u))
        .find((res) => res.valid)?.normalizedUrl || '';
    setNewPart((prev) => ({
      ...prev,
      images: nextImages,
      imageUrl: firstValidWebp,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPart.name.trim() || !newPart.partNumber.trim()) {
      onValidationError(
        'Please fill in Part Name and OEM Part Number',
        'Both Part Name and OEM Part Number are required before saving.'
      );
      return;
    }

    if (isPhotoUploading) {
      onValidationError(
        'WebP upload still in progress',
        'Please wait for the photo upload to finish before saving.'
      );
      return;
    }

    if (!photoValidation.isValid) {
      onValidationError(
        WEBP_ONLY_VALIDATION_ERROR,
        photoValidation.errorMessage ||
          'Provide a valid HTTPS .webp URL or upload an image (<= 150 KB WebP).'
      );
      return;
    }

    const strictWebpImages = getStrictWebpProductImages(newPart.imageUrl, newPart.images);
    if (strictWebpImages.length === 0) {
      onValidationError(
        WEBP_ONLY_VALIDATION_ERROR,
        'Main photo URL must be a valid .webp image (max 150 KB).'
      );
      return;
    }

    const detectedFromText = extractCompatibleBikesFromText(newPart.name, newPart.description);
    const mergedBikes = Array.from(
      new Set([...newPart.compatibleBikes, ...detectedFromText].map((b) => b.trim()).filter(Boolean))
    );
    const payload: PartFormPayload = {
      ...newPart,
      compatibleBikes: mergedBikes,
      imageUrl: strictWebpImages[0],
      images: strictWebpImages,
    };

    saveFeedback.runSave(() => {
      const saved = onSave(payload, isExecutive ? null : activePartId);
      if (isExecutive) {
        setTimeout(() => {
          onClose();
        }, 450);
        return;
      }
      if (saved && saved.id && !activePartId) {
        setActivePartId(saved.id);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="relative w-full max-w-3xl bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-4 sm:my-6">
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Package className="w-5 h-5 text-amber-500" />
            <span>
              {effectiveEditingPart ? 'Edit Motorcycle Spare Part' : 'Add New Spare Part'}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[85vh] overflow-y-auto text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Part Name / Description *
              </label>
              <input
                type="text"
                value={newPart.name}
                onChange={(e) => setNewPart({ ...newPart, name: e.target.value })}
                placeholder="Part Name"
                required
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">OEM Part Number *</label>
              <input
                type="text"
                value={newPart.partNumber}
                onChange={(e) => setNewPart({ ...newPart, partNumber: e.target.value })}
                placeholder="Part Number"
                required
                className="w-full bg-slate-900 border border-slate-700 text-white font-mono rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 uppercase"
              />
            </div>
          </div>

          {/* Category & Brand row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AdminInlineCategoryPicker
              selectedCategory={newPart.category}
              onSelectCategory={(category) => setNewPart((prev) => ({ ...prev, category }))}
              categories={categories}
              products={products}
              addCategory={addCategory}
              editCategory={editCategory}
              deleteCategory={deleteCategory}
              isExecutive={isExecutive}
            />

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Brand / OEM Manufacturer
              </label>
              <input
                type="text"
                value={newPart.brand}
                onChange={(e) => setNewPart({ ...newPart, brand: e.target.value })}
                placeholder="Brand"
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                min={0}
                value={newPart.price}
                onChange={(e) => setNewPart({ ...newPart, price: Math.max(0, Number(e.target.value)) })}
                required
                className="w-full bg-slate-900 border border-slate-700 text-amber-400 font-bold rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">MRP (₹)</label>
              <input
                type="number"
                min={0}
                value={newPart.mrp}
                onChange={(e) => setNewPart({ ...newPart, mrp: Math.max(0, Number(e.target.value)) })}
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Stock Quantity *</label>
              <input
                type="number"
                min={0}
                value={newPart.stock}
                onChange={(e) => setNewPart({ ...newPart, stock: Math.max(0, Number(e.target.value)) })}
                required
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* PARTS PHOTOS SYSTEM: STRICT WEBP URL + AUTO-CONVERTER */}
          <PartPhotoUrlEditor
            images={newPart.images}
            onChange={handleImagesChange}
            onUploadBusyChange={handleUploadBusyChange}
          />

          {/* Compatible Bikes Multi-Selector (Linked with Part Name & Description) */}
          <CompatibleBikesSelector
            selectedBikes={newPart.compatibleBikes}
            isUniversal={newPart.isUniversal}
            partName={newPart.name}
            partDescription={newPart.description}
            onChangeBikes={(bikes) => setNewPart((prev) => ({ ...prev, compatibleBikes: bikes }))}
            onChangeUniversal={(isUniversal) => setNewPart((prev) => ({ ...prev, isUniversal }))}
          />

          {/* Description */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Product Description</label>
            <textarea
              rows={2}
              value={newPart.description}
              onChange={(e) => setNewPart({ ...newPart, description: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Warranty Period</label>
              <input
                type="text"
                value={newPart.specs.warranty}
                onChange={(e) =>
                  setNewPart({
                    ...newPart,
                    specs: { ...newPart.specs, warranty: e.target.value },
                  })
                }
                placeholder="Warranty"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">In The Box</label>
              <input
                type="text"
                value={newPart.specs.boxContents}
                onChange={(e) =>
                  setNewPart({
                    ...newPart,
                    specs: { ...newPart.specs, boxContents: e.target.value },
                  })
                }
                placeholder="Box Contents"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px]">
              {!photoValidation.isValid ? (
                <span className="inline-flex items-center gap-1.5 text-rose-400 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{WEBP_ONLY_VALIDATION_ERROR}</span>
                </span>
              ) : isPhotoUploading ? (
                <span className="text-sky-400 font-semibold">
                  Converting &amp; uploading .webp photo... Save unlocks when ready.
                </span>
              ) : saveFeedback.isSaved ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Saved successfully! You can keep editing or click Close.</span>
                </span>
              ) : (
                <span className="text-slate-400">
                  {isExecutive
                    ? 'New entries are logged under your staff account upon submission.'
                    : 'Changes save directly to your store catalog.'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
              <AdminSaveButton
                type="submit"
                state={saveFeedback.state}
                disabled={!photoValidation.isValid || isPhotoUploading}
                label={activePartId ? 'Save Changes' : 'Save & Publish'}
                className="px-5 py-2.5 rounded-xl"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
