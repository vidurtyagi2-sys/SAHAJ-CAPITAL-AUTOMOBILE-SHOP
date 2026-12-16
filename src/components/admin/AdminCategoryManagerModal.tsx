import React, { useState } from 'react';
import { SparePart } from '../../types';
import { FolderPlus, X, Plus, Check, Edit2, Trash2, AlertTriangle } from 'lucide-react';

interface AdminCategoryManagerModalProps {
  categories: string[];
  products: SparePart[];
  addCategory: (name: string) => { success: boolean; message: string };
  editCategory: (oldName: string, newName: string) => { success: boolean; message: string };
  deleteCategory: (
    name: string,
    moveProductsToCategory?: string
  ) => { success: boolean; message: string };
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
  const [deletingCategoryTarget, setDeletingCategoryTarget] = useState<string | null>(null);
  const [moveTargetCategory, setMoveTargetCategory] = useState<string>('');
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
    setDeletingCategoryTarget(null);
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

  const handleStartDeleteCategory = (catName: string) => {
    if (categories.length <= 1) {
      setCategoryActionMessage({
        type: 'error',
        text: 'कम से कम 1 कैटेगरी रहना ज़रूरी है (At least one category must exist).',
      });
      return;
    }
    setEditingCategoryTarget(null);
    setDeletingCategoryTarget(catName);
    const otherCategories = categories.filter(
      (c) => c.trim().toLowerCase() !== catName.trim().toLowerCase()
    );
    setMoveTargetCategory(otherCategories[0] || '');
    setCategoryActionMessage(null);
  };

  const handleConfirmDeleteCategory = (catName: string) => {
    const res = deleteCategory(catName, moveTargetCategory || undefined);
    if (res.success) {
      setDeletingCategoryTarget(null);
      setCategoryActionMessage({ type: 'success', text: `✓ ${res.message}` });
      setTimeout(() => setCategoryActionMessage(null), 5000);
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
                नई कैटेगरी जोड़ें, नाम बदलें (Rename) या पुरानी कैटेगरी हटाएं (Delete)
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
                const isDeletingThis = deletingCategoryTarget === cat;
                const otherCategories = categories.filter(
                  (c) => c.trim().toLowerCase() !== cat.trim().toLowerCase()
                );

                return (
                  <div
                    key={cat}
                    className={`rounded-xl border text-xs transition-colors ${
                      isDeletingThis
                        ? 'bg-rose-950/35 border-rose-500/50 p-3 space-y-2.5'
                        : 'bg-slate-900/80 border-slate-800 p-2.5'
                    }`}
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
                    ) : isDeletingThis ? (
                      <div className="space-y-2.5">
                        <div className="flex items-start gap-2 text-rose-200">
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="font-bold text-white">
                              Delete category &quot;{cat}&quot;?
                            </p>
                            {count > 0 ? (
                              <p className="text-[11px] text-rose-200/90 mt-0.5">
                                इस कैटेगरी में <strong>{count}</strong> पार्ट्स हैं। कोई भी पार्ट delete नहीं होगा — सभी पार्ट्स नीचे चुनी गई कैटेगरी में move हो जाएंगे:
                              </p>
                            ) : (
                              <p className="text-[11px] text-slate-300 mt-0.5">
                                इस कैटेगरी में कोई पार्ट नहीं है। इसे तुरंत हटा दिया जाएगा।
                              </p>
                            )}
                          </div>
                        </div>

                        {count > 0 && otherCategories.length > 0 && (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                            <label className="text-[11px] font-semibold text-slate-300 shrink-0">
                              Move {count} part{count === 1 ? '' : 's'} to:
                            </label>
                            <select
                              value={moveTargetCategory}
                              onChange={(e) => setMoveTargetCategory(e.target.value)}
                              className="flex-1 bg-slate-950 border border-slate-700 text-white rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-amber-500"
                            >
                              {otherCategories.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDeletingCategoryTarget(null)}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-lg text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmDeleteCategory(cat)}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>
                              {count > 0 ? 'Move Parts & Delete' : 'Confirm Delete'}
                            </span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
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
                            className="px-2.5 py-1 text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 border border-sky-500/20 rounded-lg flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer"
                            title="Rename category"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit (बदलें)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartDeleteCategory(cat)}
                            disabled={categories.length <= 1}
                            className={`px-2.5 py-1 rounded-lg flex items-center gap-1 text-[11px] font-semibold transition-colors ${
                              categories.length <= 1
                                ? 'text-slate-600 cursor-not-allowed opacity-40 border border-slate-800'
                                : 'text-rose-400 hover:text-white hover:bg-rose-600 border border-rose-500/30 cursor-pointer'
                            }`}
                            title={
                              categories.length <= 1
                                ? 'At least one category must exist'
                                : count > 0
                                  ? `Delete category (safely move ${count} part${count === 1 ? '' : 's'} to another category)`
                                  : 'Delete category'
                            }
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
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
