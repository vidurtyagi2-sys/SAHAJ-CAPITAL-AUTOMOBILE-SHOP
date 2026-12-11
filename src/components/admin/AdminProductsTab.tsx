import React from 'react';
import { SparePart } from '../../types';
import { exportPartsToExcel } from '../../utils/excelExport';
import { normalizeImageUrl, handleImageErrorFallback, DEFAULT_PART_IMAGE } from '../../utils/imageUrl';
import { getEffectiveCompatibleBikes } from '../../utils/bikeCompatibility';
import {
  Search,
  FileSpreadsheet,
  Database,
  FolderPlus,
  Plus,
  Trash2,
  AlertTriangle,
  Link2,
  Edit3,
} from 'lucide-react';

interface AdminProductsTabProps {
  products: SparePart[];
  filteredProducts: SparePart[];
  categories: string[];
  adminSearch: string;
  setAdminSearch: (q: string) => void;
  adminCategory: string;
  setAdminCategory: (cat: string) => void;
  selectedProductIds: string[];
  setSelectedProductIds: React.Dispatch<React.SetStateAction<string[]>>;
  onSelectAllProducts: () => void;
  onToggleSelectProduct: (id: string) => void;
  onOpenBulkDeleteConfirm: () => void;
  onOpenStorageInfo: () => void;
  onOpenCategoryManager: () => void;
  onOpenAddPartModal: () => void;
  onOpenQuickPhotoModal: (part: SparePart) => void;
  onOpenEditModal: (part: SparePart) => void;
  onDeletePartRequest: (part: SparePart) => void;
  onUpdateStock: (id: string, delta: number) => void;
}

export const AdminProductsTab: React.FC<AdminProductsTabProps> = ({
  products,
  filteredProducts,
  categories,
  adminSearch,
  setAdminSearch,
  adminCategory,
  setAdminCategory,
  selectedProductIds,
  setSelectedProductIds,
  onSelectAllProducts,
  onToggleSelectProduct,
  onOpenBulkDeleteConfirm,
  onOpenStorageInfo,
  onOpenCategoryManager,
  onOpenAddPartModal,
  onOpenQuickPhotoModal,
  onOpenEditModal,
  onDeletePartRequest,
  onUpdateStock,
}) => {
  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[#141822] p-4 rounded-xl border border-slate-800">
        <div className="flex flex-1 items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Search spare parts or OEM code..."
              className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={adminCategory}
            onChange={(e) => setAdminCategory(e.target.value)}
            className="bg-slate-900 border border-slate-700 text-white rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-amber-500"
          >
            <option value="All">All Categories ({products.length})</option>
            {categories.map((cat) => {
              const count = products.filter(
                (p) => p.category.trim().toLowerCase() === cat.trim().toLowerCase()
              ).length;
              return (
                <option key={cat} value={cat}>
                  {cat} ({count})
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              const listToExport =
                adminCategory === 'All'
                  ? products
                  : products.filter(
                      (p) => p.category.trim().toLowerCase() === adminCategory.trim().toLowerCase()
                    );
              const titleSuffix =
                adminCategory === 'All'
                  ? 'All_Parts'
                  : adminCategory.replace(/[^a-zA-Z0-9]/g, '_');
              exportPartsToExcel(listToExport, {
                fileName: `Sahaj_Capital_Automobile_${titleSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`,
                sheetName: adminCategory === 'All' ? 'Spare Parts' : adminCategory,
              });
            }}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all hover:scale-[1.02] active:scale-95 whitespace-nowrap"
            title="पार्ट्स की Excel Sheet (.xlsx) डाउनलोड करें"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-100" />
            <span>
              Excel Sheet Download ({adminCategory === 'All' ? products.length : filteredProducts.length})
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenStorageInfo}
            className="px-3 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-sky-500 text-sky-400 hover:text-sky-300 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            title="डेटा कहाँ सेव होता है? (Storage Info)"
          >
            <Database className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden md:inline">Data Storage Info (डेटा कहाँ सेव है?)</span>
            <span className="md:hidden">Storage Info</span>
          </button>

          <button
            type="button"
            onClick={onOpenCategoryManager}
            className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-amber-500 text-slate-300 hover:text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            title="कैटेगरी जोड़ें या नाम बदलें (Manage Categories)"
          >
            <FolderPlus className="w-3.5 h-3.5 text-amber-400" />
            <span>Categories ({categories.length})</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddPartModal}
            className="flex-1 sm:flex-initial px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add New Spare Part (नया पार्ट जोड़ें)</span>
          </button>
        </div>
      </div>

      {/* Active Delete Bar for Selected Spare Parts */}
      {selectedProductIds.length > 0 && (
        <div className="bg-gradient-to-r from-rose-950/90 via-slate-900 to-rose-950/90 border-2 border-rose-500/80 p-3.5 sm:p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-xl animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xs border border-rose-500/30">
              {selectedProductIds.length}
            </div>
            <div>
              <span className="text-white font-bold text-xs sm:text-sm block">
                {selectedProductIds.length} Spare Part(s) Selected (चुने हुए पार्ट)
              </span>
              <span className="text-[11px] text-rose-300">
                Active Delete Bar: इन चुने हुए पार्ट्स को एक साथ हटाने के लिए डिलीट बटन दबाएं
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedProductIds([])}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
            >
              Deselect All (हटाएं चुनाव)
            </button>
            <button
              type="button"
              onClick={onOpenBulkDeleteConfirm}
              className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-extrabold rounded-lg text-xs flex items-center gap-1.5 shadow-md shadow-rose-600/30 transition-all hover:scale-[1.02]"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Selected ({selectedProductIds.length}) (पार्ट्स हटाएं)</span>
            </button>
          </div>
        </div>
      )}

      {/* Products Table */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={
                      selectedProductIds.length === filteredProducts.length &&
                      filteredProducts.length > 0
                    }
                    onChange={onSelectAllProducts}
                    className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                    title="Select / Deselect All Parts"
                  />
                </th>
                <th className="py-3 px-4">Part / Photos</th>
                <th className="py-3 px-4">Category &amp; OEM</th>
                <th className="py-3 px-4">Price / MRP</th>
                <th className="py-3 px-4">Warehouse Stock</th>
                <th className="py-3 px-4">Compatible Bikes</th>
                <th className="py-3 px-4 text-right">Actions (एक्शन)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredProducts.map((product) => {
                const isSelected = selectedProductIds.includes(product.id);
                return (
                  <tr
                    key={product.id}
                    className={`hover:bg-slate-900/40 transition-colors ${
                      isSelected ? 'bg-amber-500/5' : ''
                    }`}
                  >
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectProduct(product.id)}
                        className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenQuickPhotoModal(product)}
                          className="relative w-12 h-12 rounded-lg bg-white p-1 border border-slate-700 hover:border-red-500 shrink-0 overflow-hidden flex items-center justify-center group transition-colors"
                          title="Click to paste or change Image Address (URL)"
                        >
                          <img
                            src={normalizeImageUrl(product.imageUrl) || DEFAULT_PART_IMAGE}
                            alt={product.name}
                            loading="lazy"
                            decoding="async"
                            onError={handleImageErrorFallback}
                            className="w-full h-full object-contain"
                            referrerPolicy="no-referrer"
                          />
                          {product.images && product.images.length > 1 && (
                            <span className="absolute bottom-0 right-0 bg-red-600 text-[8px] text-white px-1 rounded-tl font-bold">
                              {product.images.length}P
                            </span>
                          )}
                        </button>
                        <div className="min-w-0">
                          <p className="font-semibold text-white truncate max-w-xs">{product.name}</p>
                          <span className="text-[11px] font-mono text-slate-400">{product.brand}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-sky-400 font-medium">{product.category}</span>
                      <span className="block text-[11px] font-mono text-slate-400">
                        {product.partNumber}
                      </span>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                      <span className="font-bold text-white text-sm">
                        ₹{product.price.toLocaleString('en-IN')}
                      </span>
                      {product.mrp > product.price && (
                        <span className="block text-[11px] text-slate-500 line-through">
                          ₹{product.mrp.toLocaleString('en-IN')}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateStock(product.id, -1)}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center"
                          title="Decrease stock"
                        >
                          -
                        </button>
                        <span
                          className={`font-mono font-bold px-2 py-0.5 rounded text-xs tabular-nums ${
                            product.stock <= 5
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {product.stock} units
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateStock(product.id, 1)}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center"
                          title="Increase stock"
                        >
                          +
                        </button>
                      </div>
                      {product.stock <= 5 && (
                        <span className="text-[10px] text-amber-400 flex items-center gap-1 mt-1">
                          <AlertTriangle className="w-3 h-3" /> Low stock alert
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 max-w-xs">
                      {(() => {
                        const effectiveBikes = getEffectiveCompatibleBikes(product);
                        return (
                          <div className="flex flex-wrap gap-1">
                            {product.isUniversal && (
                              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1.5 py-0.5 rounded font-bold">
                                ✓ Universal
                              </span>
                            )}
                            {effectiveBikes.slice(0, 2).map((b) => (
                              <span
                                key={b}
                                className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded"
                              >
                                {b}
                              </span>
                            ))}
                            {effectiveBikes.length > 2 && (
                              <span className="text-[10px] text-slate-500">
                                +{effectiveBikes.length - 2} more
                              </span>
                            )}
                            {!product.isUniversal && effectiveBikes.length === 0 && (
                              <span className="text-[10px] text-slate-500 italic">Not tagged</span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenQuickPhotoModal(product)}
                          className="px-2.5 py-1.5 bg-red-600/15 hover:bg-red-600 text-red-300 hover:text-white rounded-lg border border-red-500/40 flex items-center gap-1 text-[11px] font-bold transition-colors"
                          title="Paste Image Address (फोटो का Image Address डालें)"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Photo URL</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenEditModal(product)}
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 flex items-center gap-1 text-[11px] font-semibold transition-colors"
                          title="Edit Part (पार्ट एडिट करें)"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePartRequest(product)}
                          className="px-2.5 py-1.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 hover:text-white rounded-lg border border-rose-800/80 flex items-center gap-1 text-[11px] font-bold transition-colors shadow-sm"
                          title="Delete Part (पार्ट हटाएं)"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
