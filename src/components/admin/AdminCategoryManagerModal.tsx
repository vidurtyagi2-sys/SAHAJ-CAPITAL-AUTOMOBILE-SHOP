import React, { useState } from 'react';
import { SparePart } from '../../types';
import { FolderPlus, X, Plus, Check, Edit2, Trash2 } from 'lucide-react';

interface AdminCategoryManagerModalProps {
  categories: string[];
  products: SparePart[];
  addCategory: (name: string) => { success: boolean; message: string };
  editCategory: (oldName: string, newName: string) => { success: boolean; message: string };
  deleteCategory: (name: string) => { success: boolean; message: string };
  onClose: () => void;
}

export const AdminCategoryManagerModal: React.FC<AdminCategoryManagerModalProps> = ({
  categories,
  products,
  addCategory,
  editCategory,
  deleteCategory,
  onClose,
}) => {
  const [newCategoryNameInput, setNewCategoryNameInput] = useState('');
  const [editingCategoryTarget, setEditingCategoryTarget] = useState<string | null>(null);
  const [editingCategoryNewName, setEditingCategoryNewName] = useState('');
  const [categoryActionMessage, setCategoryActionMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleAddNewCategory = () => {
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
      setCategoryActionMessage({
        type: 'success',
        text: `✓ नई कैटेगरी "${cleanName}" जुड़ गई और सेलेक्ट हो गई!`,
      });
      setNewCategoryNameInput('');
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
      setCategoryActionMessage({ type: 'success', text: `✓ ${res.message}` });
      setTimeout(() => setCategoryActionMessage(null), 4000);
    } else {
      setCategoryActionMessage({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="relative w-full max-w-lg bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-6">
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Category Manager (कैटेगरी प्रबंधन)</span>
                <span className="text-[10px] bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full font-mono">
                  {categories.length} total
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                नई कैटेगरी जोड़ें या पुरानी कैटेगरी का नाम बदलें (Rename)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          {/* Action notice */}
          {categoryActionMessage && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-center justify-between gap-2 ${
                categoryActionMessage.type === 'success'
                  ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-950/70 border border-rose-500/40 text-rose-300'
              }`}
            >
              <span className="font-medium">{categoryActionMessage.text}</span>
              <button
                type="button"
                onClick={() => setCategoryActionMessage(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Add Category Section */}
          <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-2">
            <label className="block text-xs font-bold text-amber-400">
              + Add New Category (नई कैटेगरी बनाएं)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCategoryNameInput}
                onChange={(e) => setNewCategoryNameInput(e.target.value)}
                placeholder="Enter category name (उदा. Clutch Plates & Cables)"
                className="flex-1 bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-amber-500"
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
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs rounded-lg flex items-center gap-1.5 shadow-sm shadow-amber-500/20 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>जोड़ें (Add)</span>
              </button>
            </div>
          </div>

          {/* Existing Categories List */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-slate-400 font-semibold text-[11px] px-1">
              <span>मौजूदा कैटेगरी लिस्ट (Existing Categories)</span>
              <span>Parts Count & Actions</span>
            </div>

            <div className="space-y-2">
              {categories.map((cat) => {
                const count = products.filter(
                  (p) => p.category.trim().toLowerCase() === cat.trim().toLowerCase()
                ).length;
                const isEditingThis = editingCategoryTarget === cat;
                return (
                  <div
                    key={cat}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs"
                  >
                    {isEditingThis ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          value={editingCategoryNewName}
                          onChange={(e) => setEditingCategoryNewName(e.target.value)}
                          className="flex-1 bg-black border border-amber-500 text-white rounded-lg px-2.5 py-1.5 text-xs focus:outline-none"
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
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCategoryTarget(null)}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 truncate">
                          <span className="font-bold text-white text-xs">{cat}</span>
                          <span className="text-[10px] bg-slate-800 border border-slate-700 text-slate-300 px-2 py-0.5 rounded-full font-mono">
                            {count} {count === 1 ? 'part' : 'parts'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditCategory(cat)}
                            className="px-2.5 py-1 text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 border border-sky-500/20 rounded-lg flex items-center gap-1 text-[11px] font-semibold transition-colors"
                            title="Rename category"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit (बदलें)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat)}
                            disabled={count > 0}
                            className={`p-1.5 rounded-lg transition-colors ${
                              count > 0
                                ? 'text-slate-600 cursor-not-allowed opacity-40'
                                : 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-rose-500/20'
                            }`}
                            title={
                              count > 0
                                ? `Cannot delete: contains ${count} spare parts`
                                : 'Delete category'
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
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs transition-colors"
          >
            Close (बंद करें)
          </button>
        </div>
      </div>
    </div>
  );
};
