import React from 'react';
import { SparePart } from '../../types';
import { FileSpreadsheet, Download, X } from 'lucide-react';
import { exportPartsToExcel } from '../../utils/excelExport';

export interface AdminToastData {
  message: string;
  subText?: string;
  partName?: string;
}

interface AdminToastProps {
  toast: AdminToastData;
  products: SparePart[];
  onDismiss: () => void;
}

export const AdminToast: React.FC<AdminToastProps> = ({ toast, products, onDismiss }) => (
  <div className="fixed bottom-5 right-5 z-50 max-w-md bg-[#182030] border-2 border-emerald-500/80 text-white p-4 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-300">
    <div className="flex items-start gap-3">
      <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0 mt-0.5">
        <FileSpreadsheet className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold text-emerald-400">{toast.message}</p>
        {toast.subText && <p className="text-[11px] text-slate-300 mt-0.5">{toast.subText}</p>}
        <div className="flex items-center gap-2 mt-2.5">
          <button
            type="button"
            onClick={() => {
              exportPartsToExcel(products, {
                fileName: `Sahaj_Capital_Automobile_Parts_${new Date().toISOString().slice(0, 10)}.xlsx`,
                sheetName: 'All Spare Parts',
              });
            }}
            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] rounded-lg flex items-center gap-1 shadow-sm"
          >
            <Download className="w-3 h-3" />
            <span>Download Excel File (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] rounded-lg"
          >
            Dismiss
          </button>
        </div>
      </div>
      <button type="button" onClick={onDismiss} className="text-slate-400 hover:text-white p-1">
        <X className="w-4 h-4" />
      </button>
    </div>
  </div>
);
