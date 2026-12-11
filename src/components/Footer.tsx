import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import { Phone, Mail, MapPin, ShieldCheck, Lock, QrCode, X } from 'lucide-react';
import { GooglePayQrCard } from './GooglePayQrCard';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import { BUSINESS_DETAILS, PolicyTab } from '../data/policiesData';

interface FooterProps {
  onOpenAdminLogin: () => void;
  onOpenPolicies?: (tab: PolicyTab) => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenAdminLogin, onOpenPolicies }) => {
  const { settings } = useStore();
  const [showQrModal, setShowQrModal] = useState(false);

  const supportPhone = settings.phone?.trim() || BUSINESS_DETAILS.supportPhone;
  const telDigits = supportPhone.replace(/\D/g, '').slice(-10) || BUSINESS_DETAILS.phoneDigits;

  const rawSettingsEmail = (settings.email || '').trim();
  const primaryEmail = rawSettingsEmail || BUSINESS_DETAILS.primaryEmail;
  const secondaryEmail =
    primaryEmail.toLowerCase() === BUSINESS_DETAILS.supportEmail.toLowerCase()
      ? BUSINESS_DETAILS.primaryEmail
      : BUSINESS_DETAILS.supportEmail;

  const registeredAddress = settings.address?.trim() || BUSINESS_DETAILS.registeredAddress;
  const gstin = settings.gstin?.trim() || BUSINESS_DETAILS.gstin;
  const rawWa = (settings.whatsapp || '').replace(/\D/g, '');
  const whatsappDigits = rawWa.length >= 10 ? rawWa : BUSINESS_DETAILS.whatsappDigits;

  return (
    <footer id="footer-section" className="bg-[#0b0f19] border-t-2 border-red-600 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand & Mission */}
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
              India&apos;s trusted online store for genuine OEM motorcycle spare parts. Fast 0–2 business days dispatch, 2–7 days pan-India delivery, and 7-Day Fitment Guarantee across Royal Enfield, Hero, Bajaj, Yamaha, KTM, TVS &amp; Honda.
            </p>
            <div className="flex items-center gap-2 text-red-400 font-semibold pt-1 text-[11px]">
              <ShieldCheck className="w-4 h-4 text-red-500" />
              <span>100% Genuine OEM · GST Verified</span>
            </div>
          </div>

          {/* Supported Motorcycles */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Popular Bikes</span>
            </h4>
            <ul className="space-y-1.5 text-slate-400 text-[11px]">
              <li>Royal Enfield Classic &amp; Bullet 350</li>
              <li>Hero Splendor Plus &amp; HF Deluxe</li>
              <li>Bajaj Pulsar 150 / 220F / NS200</li>
              <li>Yamaha R15 V4 &amp; MT-15 V2</li>
              <li>KTM Duke 200 &amp; Duke 390</li>
              <li>Honda Activa 6G &amp; Shine 125</li>
              <li>TVS Apache RTR 160 &amp; 200 4V</li>
            </ul>
          </div>

          {/* Verified Business Contact, GSTIN & Registered Address */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Business Contact &amp; Address</span>
            </h4>
            <ul className="space-y-2 text-slate-300 text-[11px]">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{registeredAddress}</span>
              </li>
              <li className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <span>
                  Phone / WhatsApp:{' '}
                  <a
                    href={`tel:+91${telDigits}`}
                    className="text-white font-mono font-bold hover:text-red-400 transition-colors"
                  >
                    {supportPhone}
                  </a>
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Mail className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5 break-all">
                  <div>
                    <span className="text-slate-400">Primary: </span>
                    <a href={`mailto:${primaryEmail}`} className="text-white hover:text-red-400 transition-colors">
                      {primaryEmail}
                    </a>
                  </div>
                  <div>
                    <span className="text-slate-400">Support: </span>
                    <a href={`mailto:${secondaryEmail}`} className="hover:text-white transition-colors">
                      {secondaryEmail}
                    </a>
                  </div>
                </div>
              </li>
            </ul>

            <div className="pt-2">
              <a
                href={`https://wa.me/${whatsappDigits}?text=Hi%20SAHAJ%20CAPITAL%20AUTOMOBILE,%20mujhe%20bike%20spare%20parts%20chahiye`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#25D366]/20 text-[#25D366] border border-[#25D366]/30 rounded-lg hover:bg-[#25D366] hover:text-white transition-colors text-xs font-semibold"
              >
                <img
                  src={resolvePublicAssetUrl('assets/aistudio/whatsapp_bd62bb68.png')}
                  alt="WhatsApp"
                  loading="lazy"
                  decoding="async"
                  className="w-4 h-4 object-contain shrink-0"
                />
                <span>WhatsApp: {supportPhone}</span>
              </a>
            </div>

            {/* GSTIN Badge */}
            <div className="pt-1">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-900/90 border border-slate-700/80 rounded-lg text-xs font-mono">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 bg-red-500/20 text-red-400 rounded border border-red-500/40">
                  GSTIN
                </span>
                <span className="font-bold text-white tracking-wider">{gstin}</span>
              </div>
            </div>
          </div>

          {/* Mandatory E-Commerce Policies (Razorpay & Fship Verification Ready) */}
          <div className="space-y-2">
            <h4 className="text-white font-bold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Policies &amp; Compliance</span>
            </h4>
            <ul className="space-y-2 text-[11px]">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('shipping')}
                  className="text-red-400 hover:text-red-300 font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  <span>Shipping &amp; Delivery Policy (0–2 Days Dispatch)</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('returns')}
                  className="text-red-400 hover:text-red-300 font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                  <span>7-Day Fitment / Return &amp; Refund Policy</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('privacy')}
                  className="text-slate-300 hover:text-white font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Privacy Policy (गोपनीयता नीति)</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('terms')}
                  className="text-slate-300 hover:text-white font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Terms &amp; Conditions (नियम एवं शर्तें)</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicies?.('contact')}
                  className="text-slate-300 hover:text-white font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Contact Us &amp; Grievance Desk</span>
                </button>
              </li>
              <li className="pt-1">
                <a href="#catalog-section" className="text-slate-400 hover:text-white transition-colors block">
                  All Spare Parts Catalog →
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <p>
            © 2019 - 2026 {BUSINESS_DETAILS.businessName} (GSTIN: {gstin}). All rights reserved. Ghaziabad, UP.
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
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
              <span>
                UPI: <strong className="text-red-400 font-mono">{settings.upiId}</strong>
              </span>
              <span className="text-[10px] text-emerald-400 font-bold ml-1">Scan QR</span>
            </button>
          </div>
        </div>
      </div>

      {/* Instant QR Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative bg-white text-slate-900 p-6 rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 text-center">
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="Close UPI QR dialog"
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-900 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold text-slate-900 mb-2">Scan &amp; Pay via Any UPI App</h3>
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
