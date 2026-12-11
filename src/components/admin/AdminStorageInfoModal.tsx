import React from 'react';
import { SparePart, Order } from '../../types';
import { Database, X, FileSpreadsheet, Download, ShoppingCart } from 'lucide-react';
import { exportPartsToExcel, exportOrdersToExcel } from '../../utils/excelExport';

interface AdminStorageInfoModalProps {
  products: SparePart[];
  categories: string[];
  orders: Order[];
  onClose: () => void;
}

export const AdminStorageInfoModal: React.FC<AdminStorageInfoModalProps> = ({
  products,
  categories,
  orders,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-2xl bg-[#141822] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-6">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-sky-950/40 via-slate-900 to-emerald-950/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                डेटा कहाँ सेव होता है? (Data Storage & Backup)
              </h3>
              <p className="text-xs text-slate-400">
                Sahaj Capital Automobile - ऑटोमोबाइल डेटा व एक्सेल बैकअप प्रणाली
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

        <div className="p-6 space-y-5 text-xs max-h-[75vh] overflow-y-auto">
          {/* Point 1: Browser Storage */}
          <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sky-400 font-bold text-sm">
              <Database className="w-4 h-4" />
              <span>1. ब्राउज़र लोकल स्टोरेज (Browser LocalStorage) में रियल-टाइम सेव</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              आप एडमिन पैनल में जो भी नया स्पेयर पार्ट जोड़ते हैं, कैटेगरी बनाते हैं, स्टॉक बदलते हैं या नया आर्डर आता है — वह{' '}
              <strong className="text-amber-400">
                तुरंत रियल-टाइम में आपके ब्राउज़र के स्थायी स्टोरेज (LocalStorage)
              </strong>{' '}
              में सुरक्षित सेव हो जाता है।
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-400 pl-1">
              <li>
                <strong className="text-slate-200">पेज रिफ्रेश करने पर डेटा कभी नहीं हटता</strong>।
              </li>
              <li>
                कंप्यूटर या मोबाइल बंद करके दोबारा खोलने पर भी सारा डेटा वैसा का वैसा लोड होता है।
              </li>
              <li>
                वर्तमान में आपके पास{' '}
                <span className="text-amber-400 font-bold">{products.length} स्पेयर पार्ट्स</span>,{' '}
                <span className="text-sky-400 font-bold">{categories.length} कैटेगरीज़</span> और{' '}
                <span className="text-emerald-400 font-bold">{orders.length} ऑर्डर्स</span> सुरक्षित सेव हैं।
              </li>
            </ul>
          </div>

          {/* Point 2: Excel Export */}
          <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-800/40 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <FileSpreadsheet className="w-4 h-4" />
              <span>2. एक्सेल शीट (.xlsx) में ऑफलाइन बैकअप व रिकॉर्ड</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              जब भी आप नया पार्ट जोड़ते हैं,{' '}
              <strong className="text-emerald-400">Excel Sheet (.xlsx)</strong> तुरंत जनरेट होकर आपके कंप्यूटर/फ़ोन के डाउनलोड फोल्डर में सेव हो जाती है।
            </p>
            <ul className="list-disc list-inside space-y-1 text-slate-400 pl-1">
              <li>
                इस एक्सेल शीट में पार्ट का नाम, OEM पार्ट नंबर, कैटेगरी, ब्रांड, सेलिंग प्राइस, MRP, स्टॉक और कम्पैटिबल बाइक्स का पूरा ब्योरा रहता है।
              </li>
              <li>
                इसे आप <strong>Microsoft Excel, Google Sheets, WPS Office या LibreOffice</strong> में कभी भी खोल सकते हैं।
              </li>
              <li>
                आप इस एक्सेल शीट को WhatsApp या ईमेल पर सप्लायर्स और ग्राहकों के साथ भी शेयर कर सकते हैं।
              </li>
              <li>
                Tally या अकाउंटिंग सॉफ्टवेयर में इन्वेंट्री मिलान के लिए यह बहुत उपयोगी है।
              </li>
            </ul>
          </div>

          {/* Point 3: Live Quick Actions */}
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-3">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
              <Download className="w-4 h-4" />
              <span>तुरंत डाउनलोड करें (Instant Download Options)</span>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  exportPartsToExcel(products, {
                    fileName: `Sahaj_Capital_Automobile_All_Parts_${new Date().toISOString().slice(0, 10)}.xlsx`,
                    sheetName: 'All Spare Parts',
                  });
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center gap-2 shadow-sm transition-all hover:scale-[1.02]"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>पार्ट्स की एक्सेल शीट डाउनलोड करें ({products.length} Parts)</span>
              </button>

              <button
                type="button"
                onClick={() => exportOrdersToExcel(orders)}
                disabled={orders.length === 0}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold rounded-xl flex items-center gap-2 border border-slate-700 transition-all hover:scale-[1.02]"
              >
                <ShoppingCart className="w-4 h-4 text-amber-400" />
                <span>ऑर्डर्स की एक्सेल शीट ({orders.length} Orders)</span>
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-900/60 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Sahaj Capital Automobile | GSTIN: 09BJDPT6746B1Z0
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-xs transition-colors"
          >
            Close (समझ गया / बंद करें)
          </button>
        </div>
      </div>
    </div>
  );
};
