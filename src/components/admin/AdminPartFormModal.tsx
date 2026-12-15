import React, { useState } from 'react';
import { SparePart } from '../../types';
import { Package, X, CheckCircle2 } from 'lucide-react';
import { PartPhotoUrlEditor } from '../PartPhotoUrlEditor';
import { CompatibleBikesSelector } from './CompatibleBikesSelector';
import { AdminInlineCategoryPicker } from './AdminInlineCategoryPicker';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';
import { getValidProductImages, normalizeImageUrl } from '../../utils/imageUrl';
import { extractCompatibleBikesFromText } from '../../utils/bikeCompatibility';
import {
  compressImageDataUrl,
  getDataUrlByteSize,
  PRODUCT_PHOTO_COMPRESS_OPTIONS,
} from '../../utils/photoCompress';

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
}

const buildInitialFormState = (part: SparePart | null): PartFormPayload => {
  if (part) {
    const currentValid = getValidProductImages(part.imageUrl, part.images);
    const existingImages =
      currentValid.length >= 4
        ? currentValid
        : [...currentValid, ...Array(4 - currentValid.length).fill('')];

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
      imageUrl: currentValid[0] || '',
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
}) => {
  const [newPart, setNewPart] = useState<PartFormPayload>(() => buildInitialFormState(editingPart));
  const [activePartId, setActivePartId] = useState<string | null>(editingPart ? editingPart.id : null);
  const saveFeedback = useSaveFeedback();

  const handleImagesChange = (nextImages: string[]) => {
    const firstValid = nextImages.map((u) => normalizeImageUrl(u)).find(Boolean) || '';
    setNewPart((prev) => ({
      ...prev,
      images: nextImages,
      imageUrl: firstValid,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPart.name.trim() || !newPart.partNumber.trim()) {
      onValidationError(
        'Please fill in Part Name and OEM Part Number',
        'Both Part Name and OEM Part Number are required before saving.'
      );
      return;
    }

    const rawCleanedImages = getValidProductImages(newPart.imageUrl, newPart.images);
    // Guarantee every uploaded Base64 image (including gallery images) is strictly compressed via photoCompress.ts
    const compressedImages = await Promise.all(
      rawCleanedImages.map(async (imgUrl) => {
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

    const detectedFromText = extractCompatibleBikesFromText(newPart.name, newPart.description);
    const mergedBikes = Array.from(
      new Set([...newPart.compatibleBikes, ...detectedFromText].map((b) => b.trim()).filter(Boolean))
    );
    const payload: PartFormPayload = {
      ...newPart,
      compatibleBikes: mergedBikes,
      imageUrl: compressedImages[0],
      images: compressedImages,
    };

    saveFeedback.runSave(() => {
      const saved = onSave(payload, activePartId);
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
              {editingPart ? 'Edit Motorcycle Spare Part' : 'Add New Spare Part (नया पार्ट जोड़ें)'}
            </span>
            <span className="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded font-mono">
              4 PHOTOS ATTACHMENT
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
                placeholder="e.g. Front Disc Brake Rotor 300mm"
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
                placeholder="e.g. SCA-BRK-9902"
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
            />

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Brand / OEM Manufacturer
              </label>
              <input
                type="text"
                value={newPart.brand}
                onChange={(e) => setNewPart({ ...newPart, brand: e.target.value })}
                placeholder="e.g. Brembo / Endurance / Rolon"
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                value={newPart.price}
                onChange={(e) => setNewPart({ ...newPart, price: Number(e.target.value) })}
                required
                className="w-full bg-slate-900 border border-slate-700 text-amber-400 font-bold rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">MRP (₹)</label>
              <input
                type="number"
                value={newPart.mrp}
                onChange={(e) => setNewPart({ ...newPart, mrp: Number(e.target.value) })}
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Stock Quantity *</label>
              <input
                type="number"
                value={newPart.stock}
                onChange={(e) => setNewPart({ ...newPart, stock: Number(e.target.value) })}
                required
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* ₹1 Live Payment Test Product Toggle */}
          <label className="flex items-start gap-3 p-3 rounded-xl bg-violet-950/35 border border-violet-500/40 cursor-pointer hover:bg-violet-950/50 transition-colors">
            <input
              type="checkbox"
              checked={Boolean(newPart.isTestProduct)}
              onChange={(e) => {
                const checked = e.target.checked;
                setNewPart((prev) => ({
                  ...prev,
                  isTestProduct: checked,
                  price: checked ? 1 : prev.price,
                  mrp: checked ? 1 : prev.mrp,
                }));
              }}
              className="mt-0.5 w-4 h-4 rounded text-violet-500 bg-slate-900 border-violet-500/60 focus:ring-violet-500 cursor-pointer"
            />
            <div className="min-w-0">
              <span className="font-bold text-violet-200 block">
                ₹1 Test Product (Free Shipping · Bypass Minimum Order)
              </span>
              <span className="text-[11px] text-violet-300/80 block">
                When enabled, automatically bypasses minimum order amount and sets delivery charge to ₹0 during checkout so you can test Razorpay, EmailJS, and SMS webhook for ₹1.
              </span>
            </div>
          </label>

          {/* PARTS PHOTOS SYSTEM: IMAGE ADDRESS (URL) + LIVE PREVIEW */}
          <PartPhotoUrlEditor images={newPart.images} onChange={handleImagesChange} />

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
                placeholder="e.g. 1 Year Replacement"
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
                placeholder="e.g. 1 Rotor + 2 Brake Pads"
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px]">
              {saveFeedback.isSaved ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Saved successfully! You can keep editing or click Close.</span>
                </span>
              ) : (
                <span className="text-slate-400">
                  Changes sync directly to Store &amp; Firestore without closing this form.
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
                label={activePartId ? 'Save Changes (पार्ट सेव करें)' : 'Save & Publish (पार्ट सेव करें)'}
                className="px-5 py-2.5 rounded-xl"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
