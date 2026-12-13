import React from 'react';
import { useStore } from '../context/StoreContext';
import { BUSINESS_DETAILS } from '../data/policiesData';
import { ShieldCheck, MapPin, Truck, Phone, Wrench, ArrowRight } from 'lucide-react';

interface AboutUsSectionProps {
  onBrowseParts?: () => void;
}

export const AboutUsSection: React.FC<AboutUsSectionProps> = ({ onBrowseParts }) => {
  const { settings } = useStore();
  const supportPhone = settings.phone?.trim() || BUSINESS_DETAILS.supportPhone;
  const whatsappDigits = (settings.whatsapp || '').replace(/\D/g, '') || BUSINESS_DETAILS.whatsappDigits;
  const gstin = settings.gstin?.trim() || BUSINESS_DETAILS.gstin;

  const trustStats = [
    {
      value: '100% Genuine',
      label: 'OEM & OES Sourced Parts',
      detail: 'Directly sourced factory-spec components for two-wheelers & four-wheelers',
    },
    {
      value: '0–2 Days',
      label: 'Pan-India Express Dispatch',
      detail: 'Packed & shipped swiftly from Crossings Republik, Ghaziabad (201016)',
    },
    {
      value: '7-Day',
      label: 'Fitment Guarantee',
      detail: 'Verified compatibility checks before shipping with hassle-free replacement',
    },
    {
      value: '+91 95489 84717',
      label: 'Mechanic & Rider Support',
      detail: 'Direct technical guidance on call & WhatsApp for every spare part order',
    },
  ];

  return (
    <section
      id="about-us-section"
      aria-labelledby="about-us-heading"
      className="bg-white border-t border-slate-200 py-14 sm:py-18 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Two-Column Editorial Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Narrative Column */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <p className="text-xs font-bold tracking-wider text-red-600 uppercase">
                About SAHAJ CAPITAL AUTOMOBILE
              </p>
              <h2
                id="about-us-heading"
                className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 leading-tight [text-wrap:balance]"
              >
                From Hands-On Ghaziabad Workshop Expertise to Nationwide Genuine Spare Parts Fulfillment
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Founded by <strong className="text-slate-900">Vidur Tyagi</strong> and operating from{' '}
                <strong className="text-slate-900">Crossings Republik, Ghaziabad, Uttar Pradesh</strong>, SAHAJ CAPITAL AUTOMOBILE was built to solve one everyday frustration faced by Indian riders and mechanics alike: finding truly authentic, right-fit spare parts without worrying about counterfeit packaging or wasted workshop hours.
              </p>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                What started with practical, ground-level automotive workshop knowledge in Ghaziabad has grown into a trusted nationwide fulfillment hub supplying{' '}
                <strong className="text-slate-900">100% genuine OEM &amp; OES two-wheeler and four-wheeler spare parts</strong> across India—backed by real pre-dispatch photo verification, GST-verified tax invoicing, and honest technical support.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (onBrowseParts) {
                    onBrowseParts();
                  } else {
                    document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold transition-colors shadow-sm cursor-pointer"
              >
                <span>Browse Genuine Parts</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href={`https://wa.me/${whatsappDigits}?text=Namaste%20SAHAJ%20CAPITAL%20AUTOMOBILE%2C%20I%20need%20help%20finding%20a%20genuine%20spare%20part.`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors"
              >
                <Phone className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp {supportPhone}</span>
              </a>
            </div>
          </div>

          {/* Right Brand Identity & Fulfillment Credentials Card */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="h-full rounded-2xl bg-[#0f1420] text-slate-100 p-6 sm:p-7 border border-slate-800 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-800">
                  <div>
                    <p className="text-xs font-semibold text-slate-400">Verified Indian Auto Parts Store</p>
                    <h3 className="text-lg font-black text-white tracking-tight mt-0.5">
                      SAHAJ CAPITAL AUTOMOBILE
                    </h3>
                  </div>
                  <ShieldCheck className="w-8 h-8 text-red-500 shrink-0" />
                </div>

                <dl className="space-y-3.5 text-xs sm:text-sm">
                  <div className="flex items-start gap-3">
                    <Wrench className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <dt className="text-slate-400 text-[11px] font-semibold">Founder &amp; Technical Lead</dt>
                      <dd className="text-white font-bold">Vidur Tyagi</dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <dt className="text-slate-400 text-[11px] font-semibold">Dispatch Hub &amp; Warehouse</dt>
                      <dd className="text-slate-200 leading-snug">
                        Crossings Republik, Ghaziabad, Uttar Pradesh 201016
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Truck className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <dt className="text-slate-400 text-[11px] font-semibold">Coverage &amp; Quality Standard</dt>
                      <dd className="text-slate-200 leading-snug">
                        Two-Wheeler &amp; Four-Wheeler Genuine OEM/OES Parts · Pan-India Courier Network
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>

              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">GST Verified Business</span>
                <span className="font-mono font-bold text-white tracking-wider">{gstin}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Trust Metrics Row */}
        <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {trustStats.map((stat) => (
            <div
              key={stat.label}
              className="p-5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-1.5"
            >
              <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight tabular-nums">
                {stat.value}
              </p>
              <p className="text-xs font-bold text-red-600">{stat.label}</p>
              <p className="text-xs text-slate-600 leading-relaxed">{stat.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
