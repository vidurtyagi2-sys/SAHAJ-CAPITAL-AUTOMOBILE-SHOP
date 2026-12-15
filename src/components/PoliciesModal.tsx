import React, { useState, useEffect } from 'react';
import {
  X,
  Truck,
  RotateCcw,
  ShieldCheck,
  PhoneCall,
  Mail,
  Phone,
  MapPin,
  Printer,
  Building2,
  Clock,
  Lock,
} from 'lucide-react';
import { ALL_POLICIES, BUSINESS_DETAILS, PolicyTab } from '../data/policiesData';

interface PoliciesModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: PolicyTab;
  onTabChange?: (tab: PolicyTab) => void;
}

const TAB_CONFIG: Array<{
  id: PolicyTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'shipping', label: 'Shipping & Delivery', icon: Truck },
  { id: 'returns', label: '7-Day Return & Refund', icon: RotateCcw },
  { id: 'privacy', label: 'Privacy Policy', icon: Lock },
  { id: 'contact', label: 'Contact Us', icon: PhoneCall },
];

export const PoliciesModal: React.FC<PoliciesModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'shipping',
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<PolicyTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const currentPolicy = ALL_POLICIES[activeTab] || ALL_POLICIES.shipping;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="relative w-full max-w-4xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <ShieldCheck className="w-5 h-5 text-red-600" />
              <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                {BUSINESS_DETAILS.businessName} — Legal &amp; Compliance Policies
              </h2>
              <span className="text-[10px] bg-red-100 text-red-700 font-bold px-2 py-0.5 rounded border border-red-200">
                GSTIN: {BUSINESS_DETAILS.gstin}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Effective Date: {BUSINESS_DETAILS.effectiveDate} · Ghaziabad, Uttar Pradesh (Billing: 201009 · Warehouse: 201016)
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
              aria-label="Close policies modal"
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 3-Tab Navigation */}
        <div className="px-4 sm:px-6 pt-3 bg-white border-b border-slate-200 flex gap-1.5 overflow-x-auto shrink-0">
          {TAB_CONFIG.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                onTabChange?.(id);
              }}
              className={`pb-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-all shrink-0 ${
                activeTab === id
                  ? 'border-red-600 text-red-600'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Policy Content Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-slate-700 text-xs sm:text-sm leading-relaxed">
          {/* Policy Title Banner */}
          <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900">
                {currentPolicy.title}
              </h3>
              <span className="text-[11px] font-bold text-red-700 bg-white px-2.5 py-0.5 rounded-lg border border-red-200">
                Effective: {currentPolicy.effectiveDate}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-700">{currentPolicy.introduction}</p>
          </div>

          {/* Verified Business Identity Card (especially prominent on Contact Us and visible across all policies) */}
          <div className="p-4 rounded-2xl bg-slate-900 text-slate-200 border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Registered Business Entity</span>
              </span>
              <p className="font-black text-white text-sm">{BUSINESS_DETAILS.businessName}</p>
              <p className="font-mono text-amber-300 font-bold text-[11px]">
                GSTIN: {BUSINESS_DETAILS.gstin}
              </p>
            </div>
            <div className="space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>Registered GST Billing &amp; Warehouse Addresses</span>
              </span>
              <p className="text-slate-200 leading-relaxed text-[11px]">
                <strong className="text-white">GST Billing:</strong> {BUSINESS_DETAILS.registeredAddress}
              </p>
              <p className="text-slate-200 leading-relaxed text-[11px]">
                <strong className="text-white">Warehouse / Pickup &amp; RTO:</strong> {BUSINESS_DETAILS.warehouseAddress}
              </p>
              <p className="text-[10px] text-slate-400 flex items-center gap-1 pt-0.5">
                <Clock className="w-3 h-3 text-emerald-400" />
                <span>{BUSINESS_DETAILS.businessHours}</span>
              </p>
            </div>
          </div>

          {/* Sections List */}
          <div className="space-y-4">
            {currentPolicy.sections.map((section, idx) => (
              <div
                key={idx}
                className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
              >
                <h4 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                  <span className="w-1.5 h-4 bg-red-600 rounded-full inline-block shrink-0" />
                  <span>{section.title}</span>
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

          {/* Official Support & Grievance Box */}
          <div className="p-5 rounded-2xl bg-red-50 border border-red-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-black text-slate-900 uppercase tracking-wider block">
                Official Customer Support &amp; Grievance Desk
              </span>
              <p className="text-xs text-slate-600 mt-0.5">
                {BUSINESS_DETAILS.businessName} · GSTIN {BUSINESS_DETAILS.gstin}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={`mailto:${BUSINESS_DETAILS.primaryEmail}`}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-300 transition-colors shadow-xs"
              >
                <Mail className="w-3.5 h-3.5 text-red-600" />
                <span>{BUSINESS_DETAILS.primaryEmail}</span>
              </a>

              <a
                href={`mailto:${BUSINESS_DETAILS.supportEmail}`}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-300 transition-colors shadow-xs"
              >
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>{BUSINESS_DETAILS.supportEmail}</span>
              </a>

              <a
                href={`https://wa.me/${BUSINESS_DETAILS.whatsappDigits}?text=${encodeURIComponent(
                  'Namaste SAHAJ CAPITAL AUTOMOBILE, I need support regarding an order or spare part.'
                )}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 bg-[#25D366] hover:bg-[#1faa4b] text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>WhatsApp: {BUSINESS_DETAILS.supportPhone}</span>
              </a>

              <a
                href={`tel:+91${BUSINESS_DETAILS.phoneDigits}`}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-slate-300 transition-colors shadow-xs"
              >
                <Phone className="w-3.5 h-3.5 text-red-600" />
                <span>Call: {BUSINESS_DETAILS.supportPhone}</span>
              </a>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500 hidden sm:inline font-medium">
            0–2 Days Dispatch · 2–7 Days Pan-India Delivery · 7-Day Fitment Guarantee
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
