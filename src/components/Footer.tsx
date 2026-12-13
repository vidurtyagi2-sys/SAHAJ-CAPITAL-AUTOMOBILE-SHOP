import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { useLiveVisitors } from '../context/LiveVisitorsContext';
import { BrandLogo } from './BrandLogo';
import { Phone, Mail, MapPin, ShieldCheck, Lock, QrCode, X } from 'lucide-react';
import { GooglePayQrCard } from './GooglePayQrCard';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import { BUSINESS_DETAILS, PolicyTab } from '../data/policiesData';
import { CourierPartnersMarquee } from './CourierPartnersMarquee';
import type { StorePageView } from '../App';

interface FooterProps {
  onOpenAdminLogin: () => void;
  onOpenPolicies?: (tab: PolicyTab) => void;
  onNavigatePage?: (page: StorePageView, sectionId?: string) => void;
}

const POPULAR_BIKE_GROUPS: Array<{ brand: string; summary: string }> = [
  { brand: 'Hero', summary: 'Splendor Plus, HF Deluxe, Passion Pro/Xtec, Glamour, Xtreme 125R/160R, XPulse 200 4V' },
  { brand: 'Honda', summary: "Shine 100/125, SP 125, Unicorn, Hornet 2.0, CB350/H'ness CB350, Activa 6G/125, Dio" },
  { brand: 'Bajaj', summary: 'Platina 100/110, CT 110X/125X, Pulsar 125/NS125/150/N160/NS160/NS200/RS200, Avenger Street 160/Cruise 220, Dominar 250/400' },
  { brand: 'TVS', summary: 'Sport, Radeon, Star City Plus, Raider 125, Apache RTR 160/160 4V/200 4V, Ronin, Jupiter, NTORQ 125, XL100' },
  { brand: 'Royal Enfield', summary: 'Classic 350, Bullet 350, Hunter 350, Meteor 350, Himalayan 450, Continental GT 650/Interceptor 650' },
  { brand: 'Yamaha', summary: 'FZ-S Fi/FZ-X, MT-15 V2, R15 V4/R15S, Fascino 125, RayZR 125' },
  { brand: 'Suzuki', summary: 'Gixxer/Gixxer SF, Access 125, Burgman Street 125' },
  { brand: 'KTM', summary: '125/200/250/390 Duke, RC 200/390' },
  { brand: 'Triumph', summary: 'Speed 400/Scrambler 400 X' },
  { brand: 'Jawa', summary: '42/Perak' },
  { brand: 'Yezdi', summary: 'Roadster/Adventure' },
];

export const Footer: React.FC<FooterProps> = ({
  onOpenAdminLogin,
  onOpenPolicies,
  onNavigatePage,
}) => {
  const { settings } = useStore();
  const { liveCount, activeRegions } = useLiveVisitors();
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
  const warehouseAddress = settings.warehouseAddress?.trim() || BUSINESS_DETAILS.warehouseAddress;
  const gstin = settings.gstin?.trim() || BUSINESS_DETAILS.gstin;
  const rawWa = (settings.whatsapp || '').replace(/\D/g, '');
  const whatsappDigits = rawWa.length >= 10 ? rawWa : BUSINESS_DETAILS.whatsappDigits;

  return (
    <footer id="footer-section" className="bg-[#0b0f19] border-t-2 border-red-600 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Brand & Mission */}
          <div className="space-y-3">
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
              India&apos;s trusted online store for genuine OEM motorcycle spare parts. Fast 0–2 business days dispatch, 2–7 days pan-India delivery, and 7-Day Fitment Guarantee across Hero, Honda, Bajaj, TVS, Royal Enfield, Yamaha, Suzuki, KTM, Triumph, Jawa &amp; Yezdi.
            </p>
            <div className="flex items-center gap-2 text-red-400 font-semibold pt-1 text-[11px]">
              <ShieldCheck className="w-4 h-4 text-red-500" />
              <span>100% Genuine OEM · GST Verified</span>
            </div>

            {/* Real-Time All-India Live Website Viewers */}
            <div className="pt-2">
              <div className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px]">
                <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
                <div className="leading-snug">
                  <span className="font-extrabold text-white tabular-nums">
                    {liveCount.toLocaleString('en-IN')}{' '}
                    {liveCount === 1 ? 'person' : 'people'} viewing now
                  </span>
                  <span className="text-slate-400 block text-[10px]">
                    All India Live Traffic
                    {activeRegions.length > 0 ? ` · ${activeRegions.slice(0, 3).join(', ')}` : ''}
                  </span>
                </div>
              </div>
            </div>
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
                <div className="space-y-1 leading-relaxed">
                  <p>
                    <span className="text-slate-400 font-semibold">Registered GST Billing Address: </span>
                    <span>{registeredAddress}</span>
                  </p>
                  <p>
                    <span className="text-slate-400 font-semibold">Warehouse / Pickup &amp; RTO: </span>
                    <span>{warehouseAddress}</span>
                  </p>
                </div>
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
                  <span className="text-slate-400"> ({BUSINESS_DETAILS.localPhone})</span>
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

          {/* Policies & Compliance */}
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
                  onClick={() => onOpenPolicies?.('contact')}
                  className="text-slate-300 hover:text-white font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Contact Us &amp; Grievance Desk</span>
                </button>
              </li>
              <li className="pt-2 border-t border-slate-800/80">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
                  Explore SAHAJ CAPITAL
                </span>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigatePage?.('home', 'catalog-section')}
                    className="text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    All Spare Parts →
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage?.('about')}
                    className="text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    About Us →
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage?.('why-us')}
                    className="text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Why Choose Us →
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage?.('team')}
                    className="text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Our Team →
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigatePage?.('blog')}
                    className="text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Auto Care Blog →
                  </button>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* Popular Bikes — Single Compact Box */}
        <div className="mt-7 pt-5 border-t border-slate-800/80">
          <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl px-4 py-3">
            <h4 className="text-white font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5 mb-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
              <span>Popular Bikes</span>
            </h4>
            <p className="text-[10.5px] leading-relaxed text-slate-400">
              {POPULAR_BIKE_GROUPS.map((group, idx) => (
                <React.Fragment key={group.brand}>
                  <span className="text-red-400 font-bold">{group.brand}:</span>{' '}
                  <span className="text-slate-300">{group.summary}</span>
                  {idx < POPULAR_BIKE_GROUPS.length - 1 && (
                    <span className="mx-1.5 text-slate-600">|</span>
                  )}
                </React.Fragment>
              ))}
            </p>
          </div>

          {/* Our Courier Partners — Running Ultra-Lightweight Vector Logos */}
          <CourierPartnersMarquee />
        </div>

        {/* Bottom Copyright */}
        <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500 text-center sm:text-left">
          <p className="min-w-0">
            © 2019 - 2026 {BUSINESS_DETAILS.businessName} (GSTIN: {gstin}). All rights reserved. Ghaziabad, UP.
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3 sm:gap-4 max-w-full">
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="text-slate-400 hover:text-red-400 transition-colors flex items-center gap-1"
            >
              <Lock className="w-3 h-3 text-red-500" />
              <span>Store Owner Admin</span>
            </button>
            <span className="hidden sm:inline">·</span>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="text-slate-400 hover:text-white transition-colors flex items-center gap-1.5 px-2.5 py-1 bg-slate-900 border border-slate-800 rounded-lg hover:border-slate-700 max-w-full"
              title="Click to view & scan official Google Pay QR"
            >
              <QrCode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">
                UPI: <strong className="text-red-400 font-mono">{settings.upiId}</strong>
              </span>
              <span className="text-[10px] text-emerald-400 font-bold ml-1 shrink-0">Scan QR</span>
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
