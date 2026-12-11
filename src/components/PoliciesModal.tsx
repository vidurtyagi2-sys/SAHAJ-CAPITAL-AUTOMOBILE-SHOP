import React, { useState, useEffect } from 'react';
import { X, Truck, RotateCcw, ShieldCheck, Mail, Phone, ExternalLink, Printer } from 'lucide-react';
import { SHIPPING_POLICY, RETURN_REFUND_POLICY } from '../data/policiesData';

interface PoliciesModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'shipping' | 'returns';
}

export const PoliciesModal: React.FC<PoliciesModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'shipping',
}) => {
  const [activeTab, setActiveTab] = useState<'shipping' | 'returns'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const currentPolicy = activeTab === 'shipping' ? SHIPPING_POLICY : RETURN_REFUND_POLICY;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="relative w-full max-w-4xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-red-600" />
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                Sahaj Capital Automobile Policies
              </h2>
              <span className="text-[10px] bg-red-100 text-red-700 font-bold px-2 py-0.5 rounded border border-red-200">
                Official
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Effective Date: 18 October 2026 · Ghaziabad, Uttar Pradesh
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors"
              title="Print Policy"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-4 sm:px-6 pt-3 bg-white border-b border-slate-200 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('shipping')}
            className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'shipping'
                ? 'border-red-600 text-red-600'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Shipping Policy (शिपिंग नीति)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('returns')}
            className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 flex items-center gap-2 transition-all ${
              activeTab === 'returns'
                ? 'border-red-600 text-red-600'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>Return, Replacement & Refund Policy (वापसी व रिफंड नीति)</span>
          </button>
        </div>

        {/* Policy Content Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-slate-700 text-xs sm:text-sm leading-relaxed">
          {/* Policy Title Banner */}
          <div className="p-4 rounded-2xl bg-red-50/60 border border-red-200">
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              {currentPolicy.title}
            </h3>
            <p className="text-xs text-red-700 mt-1 font-bold">
              Effective Date: {currentPolicy.effectiveDate}
            </p>
            <p className="text-xs sm:text-sm text-slate-700 mt-2">
              {currentPolicy.introduction}
            </p>
          </div>

          {/* Sections List */}
          <div className="space-y-4">
            {currentPolicy.sections.map((section, idx) => (
              <div
                key={idx}
                className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
              >
                <h4 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-red-600 rounded-full inline-block" />
                  {section.title}
                </h4>
                <div className="space-y-1.5 text-slate-600 pl-3.5">
                  {section.content.map((line, lineIdx) => (
                    <p key={lineIdx} className="leading-relaxed">
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Official Contact Box */}
          <div className="p-5 rounded-2xl bg-red-50 border border-red-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider block">
                Official Support & Grievance Desk
              </span>
              <p className="text-xs text-slate-600 mt-0.5">
                Sahaj Capital Automobile · Ghaziabad UP 201009
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`mailto:${currentPolicy.email}`}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-300 transition-colors shadow-xs"
              >
                <Mail className="w-3.5 h-3.5 text-red-600" />
                <span>{currentPolicy.email}</span>
              </a>

              <a
                href={`https://wa.me/919548984717`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 bg-[#25D366] hover:bg-[#1faa4b] text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>WhatsApp: +91 9548984717</span>
              </a>

              <a
                href="tel:+919540356260"
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-300 transition-colors shadow-xs"
              >
                <Phone className="w-3.5 h-3.5 text-red-600" />
                <span>Call: +91 9540356260</span>
              </a>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500 hidden sm:inline font-medium">
            100% Genuine Motorcycle Spare Parts & OEM Warranty
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
          >
            Close (बंद करें)
          </button>
        </div>
      </div>
    </div>
  );
};
