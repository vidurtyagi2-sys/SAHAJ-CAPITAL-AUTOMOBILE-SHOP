import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import { Phone, Mail, MapPin, ShieldCheck, Lock, QrCode, X } from 'lucide-react';
import { GooglePayQrCard } from './GooglePayQrCard';
import { resolvePublicAssetUrl } from '../utils/imageUrl';

interface FooterProps {
  onOpenAdminLogin: () => void;
  onOpenPolicies?: (tab: 'shipping' | 'returns') => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenAdminLogin, onOpenPolicies }) => {
  const { settings } = useStore();
  const [showQrModal, setShowQrModal] = useState(false);

  return (
    <footer id="footer-section" className="bg-[#0b0f19] border-t-2 border-red-600 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand & Mission with User's Uploaded Logo */}
          <div className="space-y-3 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="bg-white rounded-lg px-1.5 py-0.5 shrink-0 shadow-xs">
                <BrandLogo size="sm" />
              </div>
              <div>
                <span className="text-base font-black text-white tracking-tight leading-tight block">
                  SAHAJ CAPITAL <span className="text-red-500">AUTOMOBILE</span>
                </span>
                <span className="text-[10px] text-slate-400 uppercase font-semibold">
                  Ghaziabad, Uttar Pradesh
                </span>
              </div>
            </div>
            <p className="leading-relaxed text-slate-400 text-[11px]">
              India's premier online store for authentic OEM motorcycle spare parts. Direct factory fitment guaranteed for Royal Enfield, Hero, Bajaj, Yamaha, KTM, TVS & Honda.
            </p>
            <div className="flex items-center gap-2 text-red-400 font-semibold pt-1 text-[11px]">
              <ShieldCheck className="w-4 h-4 text-red-500" />
              <span>100% Genuine OEM Certified</span>
            </div>
          </div>

          {/* Supported Motorcycles */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Popular Bikes</span>
            </h4>
            <ul className="space-y-1.5 text-slate-400 text-[11px]">
              <li>Royal Enfield Classic & Bullet 350</li>
              <li>Hero Splendor Plus & HF Deluxe</li>
              <li>Bajaj Pulsar 150 / 220F / NS200</li>
              <li>Yamaha R15 V4 & MT-15 V2</li>
              <li>KTM Duke 200 & Duke 390</li>
              <li>Honda Activa 6G & Shine 125</li>
              <li>TVS Apache RTR 160 & 200 4V</li>
            </ul>
          </div>

          {/* Customer Support & Exact Updated Address */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Store Contact & Address</span>
            </h4>
            <ul className="space-y-2 text-slate-300 text-[11px]">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{settings.address}</span>
              </li>
              <li className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>
                  Phone:{' '}
                  <a href={`tel:${settings.phone.replace(/\s+/g, '')}`} className="text-white font-mono font-bold hover:text-red-400 transition-colors">
                    {settings.phone}
                  </a>
                  {settings.secondaryPhone && (
                    <>
                      {' / '}
                      <a href={`tel:${settings.secondaryPhone.replace(/\s+/g, '')}`} className="text-white font-mono font-bold hover:text-red-400 transition-colors">
                        {settings.secondaryPhone}
                      </a>
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-red-500 shrink-0" />
                <a href={`mailto:${settings.email}`} className="hover:text-white transition-colors break-all">
                  {settings.email}
                </a>
              </li>
            </ul>

            <div className="pt-2">
              <a
                href={`https://wa.me/${settings.whatsapp}?text=Hi%20Sahaj%20Capital%20Automobile,%20mujhe%20bike%20spare%20parts%20chahiye`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#25D366]/20 text-[#25D366] border border-[#25D366]/30 rounded-lg hover:bg-[#25D366] hover:text-white transition-colors text-xs font-semibold"
              >
                <img
                  src={resolvePublicAssetUrl('/assets/aistudio/whatsapp_bd62bb68.png')}
                  alt="WhatsApp"
                  loading="lazy"
                  decoding="async"
                  className="w-4 h-4 object-contain shrink-0"
                />
                <span>WhatsApp: {settings.phone}</span>
              </a>
            </div>

            {/* GSTIN directly below WhatsApp number */}
            <div className="pt-1">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-900/90 border border-slate-700/80 rounded-lg text-xs font-mono">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 bg-red-500/20 text-red-400 rounded border border-red-500/40">
                  GSTIN
                </span>
                <span className="font-bold text-white tracking-wider">
                  {settings.gstin || '09BJDPT6746B1Z0'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Official Policies & Help</span>
            </h4>
            <ul className="space-y-2 text-[11px]">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('shipping')}
                  className="text-red-400 hover:text-red-300 font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  <span>Shipping Policy (शिपिंग नीति)</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('returns')}
                  className="text-red-400 hover:text-red-300 font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  <span>Return & Refund Policy (वापसी नीति)</span>
                </button>
              </li>
              <li>
                <a href="#catalog-section" className="hover:text-white transition-colors block">
                  All Spare Parts Catalog
                </a>
              </li>
              <li>
                <a href="#why-genuine-section" className="hover:text-white transition-colors block">
                  7-Day Fitment Guarantee
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <p>© 2019 - 2026 Sahaj Capital Automobile. All rights reserved. Ghaziabad</p>
          <div className="flex items-center gap-4">
            <button
              onClick={onOpenAdminLogin}
              className="text-slate-400 hover:text-red-400 transition-colors flex items-center gap-1"
            >
              <Lock className="w-3 h-3 text-red-500" />
              <span>Store Owner Admin</span>
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="text-slate-400 hover:text-white transition-colors flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 border border-slate-800 rounded-lg hover:border-slate-700"
              title="Click to view & scan official Google Pay QR"
            >
              <QrCode className="w-3.5 h-3.5 text-emerald-400" />
              <span>UPI: <strong className="text-red-400 font-mono">{settings.upiId}</strong></span>
              <span className="text-[10px] text-emerald-400 font-bold ml-1">📱 Scan QR</span>
            </button>
          </div>
        </div>
      </div>

      {/* Instant QR Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative bg-white text-slate-900 p-6 rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 text-center">
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Scan & Pay via Any UPI App</h3>
            <div className="flex justify-center my-3">
              <GooglePayQrCard />
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              Google Pay · PhonePe · Paytm · BHIM · Any Banking App
            </p>
          </div>
        </div>
      )}
    </footer>
  );
};
