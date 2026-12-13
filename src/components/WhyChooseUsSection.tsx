import React from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Camera,
  Truck,
  CreditCard,
  Building2,
} from 'lucide-react';

interface PillarItem {
  number: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PILLARS: PillarItem[] = [
  {
    number: '01',
    title: '100% Genuine OEM & OES Parts',
    description:
      'Direct sourcing from trusted brands including Hero, Honda, Bajaj, TVS, Royal Enfield, Bosch, Minda, Castrol, Motul, Endurance, and Gabriel—zero counterfeit compromises.',
    icon: ShieldCheck,
  },
  {
    number: '02',
    title: 'Exact Bike & Model Fitment',
    description:
      'Verified part-number and model compatibility checks before dispatch so your motorcycle, scooter, or car receives the exact fit on the first try.',
    icon: CheckCircle2,
  },
  {
    number: '03',
    title: 'Photo Verification Before Dispatch',
    description:
      'We share real photos of the actual spare part and its OEM/OES label directly on WhatsApp before sealing and shipping your parcel.',
    icon: Camera,
  },
  {
    number: '04',
    title: 'Fast Pan-India Delivery & Live Tracking',
    description:
      'Reliable courier dispatch from Crossings Republik, Ghaziabad (201016) through leading Indian courier partners with instant AWB tracking updates.',
    icon: Truck,
  },
  {
    number: '05',
    title: 'Flexible Payment & Safe Partial COD',
    description:
      'Pay securely online via UPI, Debit/Credit Cards, Netbanking, or Wallets—or book Partial COD with a ₹150 refundable/adjustable token advance.',
    icon: CreditCard,
  },
  {
    number: '06',
    title: 'Wholesale & Workshop Support',
    description:
      'Dedicated bulk pricing, regular inventory replenishment, and fast doorstep spare-parts assistance for garages and workshops in Ghaziabad & Noida.',
    icon: Building2,
  },
];

export const WhyChooseUsSection: React.FC = () => {
  return (
    <section
      id="why-choose-us-section"
      aria-labelledby="why-choose-us-heading"
      className="bg-[#f8fafc] border-t border-slate-200 py-14 sm:py-18 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2.5 mb-10">
          <p className="text-xs font-bold tracking-wider text-red-600 uppercase">
            Why Choose Us
          </p>
          <h2
            id="why-choose-us-heading"
            className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 [text-wrap:balance]"
          >
            Built for Riders, Mechanics &amp; Workshops Who Refuse Fake Parts
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Every order at SAHAJ CAPITAL AUTOMOBILE follows a strict six-point authenticity, fitment, and dispatch standard.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.number}
                className="bg-white border border-slate-200/90 rounded-2xl p-6 flex flex-col justify-between space-y-4 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-slate-400 tabular-nums">
                      {pillar.number}
                    </span>
                  </div>

                  <h3 className="text-base font-extrabold text-slate-900 tracking-tight leading-snug">
                    {pillar.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
