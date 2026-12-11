import React, { useState } from 'react';
import { SparePart } from '../../types';
import { FolderPlus, Plus, Edit2, Check, Trash2, X } from 'lucide-react';

interface AdminInlineCategoryPickerProps {
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  categories: string[];
  products: SparePart[];
  addCategory: (name: string) => { success: boolean; message: string };
  editCategory: (oldName: string, newName: string) => { success: boolean; message: string };
  deleteCategory: (name: string) => { success: boolean; message: string };
}

export const AdminInlineCategoryPicker: React.FC<AdminInlineCategoryPickerProps> = ({
  selectedCategory,
  onSelectCategory,
  categories,
  products,
  addCategory,
  editCategory,
  deleteCategory,
}) => {
  const [showAddCategoryInline, setShowAddCategoryInline] = useState(false);
  const [newCategoryNameInput, setNewCategoryNameInput] = useState('');
  const [showEditCategoryInline, setShowEditCategoryInline] = useState(false);
  const [editingCategoryTarget, setEditingCategoryTarget] = useState<string | null>(null);
  const [editingCategoryNewName, setEditingCategoryNewName] = useState('');
  const [categoryActionMessage, setCategoryActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleAddNewCategory = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = newCategoryNameInput.trim();
    if (!cleanName) {
      setCategoryActionMessage({
        type: 'error',
        text: 'कृपया कैटेगरी का नाम लिखें (Please enter category name)',
      });
      return;
    }
    const res = addCategory(cleanName);
    if (res.success) {
      onSelectCategory(cleanName);
      setCategoryActionMessage({
        type: 'success',
        text: `✓ नई कैटेगरी "${cleanName}" जुड़ गई और सेलेक्ट हो गई!`,
      });
      setNewCategoryNameInput('');
      setShowAddCategoryInline(false);
      setTimeout(() => setCategoryActionMessage(null), 4000);
    } else {
      setCategoryActionMessage({ type: 'error', text: res.message });
    }
  };

  const handleStartEditCategory = (catName: string) => {
    setEditingCategoryTarget(catName);
    setEditingCategoryNewName(catName);
    setCategoryActionMessage(null);
  };

  const handleSaveEditCategory = (oldName: string) => {
    const cleanNewName = editingCategoryNewName.trim();
    if (!cleanNewName) {
      setCategoryActionMessage({
        type: 'error',
        text: 'कैटेगरी का नया नाम खाली नहीं हो सकता',
      });
      return;
    }
    const res = editCategory(oldName, cleanNewName);
    if (res.success) {
      if (selectedCategory === oldName) {
        onSelectCategory(cleanNewName);
      }
      setCategoryActionMessage({ type: 'success', text: `✓ ${res.message}` });
      setEditingCategoryTarget(null);
      setTimeout(() => setCategoryActionMessage(null), 4000);
    } else {
      setCategoryActionMessage({ type: 'error', text: res.message });
    }
  };

  const handleDeleteCategory = (catName: string) => {
    const partsCount = products.filter(
      (p) => p.category.trim().toLowerCase() === catName.trim().toLowerCase()
    ).length;
    if (partsCount > 0) {
      setCategoryActionMessage({
        type: 'error',
        text: `हटा नहीं सकते: इस कैटेगरी में ${partsCount} पार्ट्स मौजूद हैं। पहले उनके लिए दूसरी कैटेगरी चुनें।`,
      });
      return;
    }
    const res = deleteCategory(catName);
    if (res.success) {
      if (selectedCategory === catName) {
        const remaining = categories.filter((c) => c !== catName);
        onSelectCategory(remaining[0] || 'Brakes');
      }
      setCategoryActionMessage({ type: 'success', text: `✓ ${res.message}` });
      setTimeout(() => setCategoryActionMessage(null), 4000);
    } else {
      setCategoryActionMessage({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-slate-300 font-semibold flex items-center gap-1.5">
          <FolderPlus className="w-3.5 h-3.5 text-amber-500" />
          <span>Category (कैटेगरी) *</span>
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowAddCategoryInline(!showAddCategoryInline);
              setShowEditCategoryInline(false);
              setCategoryActionMessage(null);
            }}
            className={`text-[11px] font-bold flex items-center gap-1 px-2 py-0.5 rounded transition-all ${
              showAddCategoryInline
                ? 'bg-amber-500 text-black'
                : 'bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-500/30'
            }`}
            title="Add a new category"
          >
            <Plus className="w-3 h-3" />
            <span>+ Add Category</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEditCategoryInline(!showEditCategoryInline);
              setShowAddCategoryInline(false);
              setEditingCategoryTarget(null);
              setCategoryActionMessage(null);
            }}
            className={`text-[11px] font-bold flex items-center gap-1 px-2 py-0.5 rounded transition-all ${
              showEditCategoryInline
                ? 'bg-sky-500 text-black'
                : 'bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 border border-sky-500/30'
            }`}
            title="Edit or rename existing categories"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit (बदलें)</span>
          </button>
        </div>
      </div>

      {/* Category Dropdown Select */}
      <select
        value={selectedCategory}
        onChange={(e) => onSelectCategory(e.target.value)}
        className="w-full bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:border-amber-500 shadow-inner"
      >
        {categories.map((cat) => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
        {selectedCategory && !categories.includes(selectedCategory) && (
          <option value={selectedCategory}>{selectedCategory} (Custom)</option>
        )}
      </select>

      {/* Action Feedback Notice */}
      {categoryActionMessage && (
        <div
          className={`p-2 rounded-lg text-[11px] flex items-center justify-between gap-2 animate-fadeIn ${
            categoryActionMessage.type === 'success'
              ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/60 border border-rose-500/40 text-rose-300'
          }`}
        >
          <span className="font-medium">{categoryActionMessage.text}</span>
          <button
            type="button"
            onClick={() => setCategoryActionMessage(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* INLINE FORM 1: ADD NEW CATEGORY */}
      {showAddCategoryInline && (
        <div className="p-3 bg-amber-500/10 border border-amber-500/40 rounded-xl space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-400 text-xs flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Category (नई कैटेगरी बनाएं)</span>
            </span>
            <button
              type="button"
              onClick={() => setShowAddCategoryInline(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-slate-300 leading-tight">
            कैटेगरी का नाम दर्ज करें (उदा. <strong>Clutch & Cables</strong>,{' '}
            <strong>Tires & Tubes</strong>, <strong>Filters & Spark Plugs</strong>):
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newCategoryNameInput}
              onChange={(e) => setNewCategoryNameInput(e.target.value)}
              placeholder="e.g. Clutch Plates & Cables"
              className="flex-1 bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-amber-500"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddNewCategory();
                }
              }}
            />
            <button
              type="button"
              onClick={handleAddNewCategory}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-lg flex items-center gap-1 whitespace-nowrap shadow-sm shadow-amber-500/20"
            >
              <Check className="w-3.5 h-3.5" />
              <span>+ Add & Select</span>
            </button>
          </div>
        </div>
      )}

      {/* INLINE FORM 2: EDIT / RENAME EXISTING CATEGORIES */}
      {showEditCategoryInline && (
        <div className="p-3 bg-[#11151f] border border-sky-500/40 rounded-xl space-y-2.5 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-bold text-sky-400 text-xs flex items-center gap-1.5">
              <Edit2 className="w-3.5 h-3.5" />
              <span>Manage / Edit Categories (कैटेगरी एडिट करें)</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setShowEditCategoryInline(false);
                setEditingCategoryTarget(null);
              }}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[10.5px] text-slate-400 leading-tight">
            नाम बदलने पर उस कैटेगरी के सभी स्पेयर पार्ट्स में नाम अपने-आप बदल जाएगा:
          </p>

          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
            {categories.map((cat) => {
              const count = products.filter(
                (p) => p.category.trim().toLowerCase() === cat.trim().toLowerCase()
              ).length;
              const isEditingThis = editingCategoryTarget === cat;
              return (
                <div
                  key={cat}
                  className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs"
                >
                  {isEditingThis ? (
                    <div className="flex flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={editingCategoryNewName}
                        onChange={(e) => setEditingCategoryNewName(e.target.value)}
                        className="flex-1 bg-black border border-amber-500 text-white rounded px-2 py-1 text-xs focus:outline-none"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEditCategory(cat);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEditCategory(cat)}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-[11px] flex items-center gap-1 shadow-sm"
                      >
                        <Check className="w-3 h-3" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCategoryTarget(null)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className={`font-semibold ${
                            selectedCategory === cat ? 'text-amber-400' : 'text-slate-200'
                          }`}
                        >
                          {cat}
                        </span>
                        <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.2 rounded font-mono">
                          {count} {count === 1 ? 'part' : 'parts'}
                        </span>
                        {selectedCategory === cat && (
                          <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.2 rounded font-medium">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditCategory(cat)}
                          className="px-2 py-0.5 text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 rounded flex items-center gap-1 text-[11px] font-semibold"
                          title="Rename category (नाम बदलें)"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          disabled={count > 0}
                          className={`p-1 rounded ${
                            count > 0
                              ? 'text-slate-600 cursor-not-allowed opacity-50'
                              : 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/10'
                          }`}
                          title={
                            count > 0 ? `Cannot delete: contains ${count} parts` : 'Delete category'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-1 flex items-center justify-between border-t border-slate-800 text-[11px]">
            <span className="text-slate-400">Total: {categories.length} categories</span>
            <button
              type="button"
              onClick={() => {
                setShowEditCategoryInline(false);
                setEditingCategoryTarget(null);
              }}
              className="px-2.5 py-1 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded font-medium"
            >
              Done (पूर्ण)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
