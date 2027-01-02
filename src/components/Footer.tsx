import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { useLiveVisitors } from '../context/LiveVisitorsContext';
import { BrandLogo } from './BrandLogo';
import { Phone, Mail, MapPin, ShieldCheck, Lock } from 'lucide-react';
import { resolvePublicAssetUrl } from '../utils/imageUrl';
import { BUSINESS_DETAILS, PolicyTab } from '../data/policiesData';
import { CourierPartnersMarquee } from './CourierPartnersMarquee';
import type { StorePageView } from '../App';

interface FooterProps {
  onOpenAdminLogin: () => void;
  onOpenPolicies?: (tab: PolicyTab) => void;
  onNavigatePage?: (page: StorePageView, sectionId?: string) => void;
  paused?: boolean;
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

const PAYMENT_MINI_BADGES: Array<{ id: string; label: string; render: () => React.ReactNode }> = [
  {
    id: 'upi',
    label: 'UPI',
    render: () => (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-black tracking-tight text-slate-900">
        <svg viewBox="0 0 14 12" className="w-3 h-2.5 shrink-0" aria-hidden="true">
          <polygon points="1,1 7,6 1,11 4,6" fill="#097939" />
          <polygon points="6,1 12,6 6,11 9,6" fill="#ED752E" />
        </svg>
        <span>UPI</span>
      </span>
    ),
  },
  {
    id: 'gpay',
    label: 'Google Pay',
    render: () => (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-extrabold text-slate-800">
        <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 shrink-0" aria-hidden="true">
          <circle cx="6" cy="6" r="5" fill="#4285F4" />
          <path d="M6 1 A5 5 0 0 1 11 6 H6 Z" fill="#EA4335" />
          <path d="M11 6 A5 5 0 0 1 6 11 V6 Z" fill="#34A853" />
          <path d="M6 11 A5 5 0 0 1 1 6 H6 Z" fill="#FBBC05" />
          <circle cx="6" cy="6" r="2.3" fill="#FFFFFF" />
        </svg>
        <span>GPay</span>
      </span>
    ),
  },
  {
    id: 'visa',
    label: 'Visa Cards',
    render: () => (
      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-black italic tracking-tight text-[#1A1F71]">
        <svg viewBox="0 0 14 10" className="w-3 h-2.5 shrink-0" aria-hidden="true">
          <rect x="0.5" y="1" width="13" height="8" rx="1.5" fill="#1A1F71" />
          <rect x="0.5" y="1" width="13" height="2" rx="0.5" fill="#F7B600" />
          <rect x="2" y="5.5" width="4" height="1.5" rx="0.4" fill="#FFFFFF" />
        </svg>
        <span>VISA</span>
      </span>
    ),
  },
  {
    id: 'mastercard',
    label: 'Mastercard',
    render: () => (
      <span className="inline-flex items-center gap-0.5 text-[8.5px] font-extrabold text-slate-900">
        <svg viewBox="0 0 16 10" className="w-3.5 h-2.5 shrink-0" aria-hidden="true">
          <circle cx="5.5" cy="5" r="4.2" fill="#EB001B" />
          <circle cx="10.5" cy="5" r="4.2" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
        <span>Cards</span>
      </span>
    ),
  },
  {
    id: 'rupay',
    label: 'RuPay',
    render: () => (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-black italic text-[#094A8E]">
        <span>RuPay</span>
        <svg viewBox="0 0 10 10" className="w-2.5 h-2.5 shrink-0" aria-hidden="true">
          <polygon points="1,1 6,5 1,9 3.5,5" fill="#F47920" />
          <polygon points="4.5,1 9.5,5 4.5,9 7,5" fill="#008C45" />
        </svg>
      </span>
    ),
  },
  {
    id: 'netbanking',
    label: 'NetBanking',
    render: () => (
      <span className="inline-flex items-center gap-0.5 text-[8.5px] font-extrabold text-slate-800">
        <svg viewBox="0 0 14 12" className="w-3 h-2.5 shrink-0" aria-hidden="true">
          <polygon points="7,0.8 13,4 1,4" fill="#0284C7" />
          <rect x="2.2" y="4.8" width="1.5" height="4.5" fill="#0F172A" />
          <rect x="6.25" y="4.8" width="1.5" height="4.5" fill="#0F172A" />
          <rect x="10.3" y="4.8" width="1.5" height="4.5" fill="#0F172A" />
          <rect x="1" y="9.8" width="12" height="1.5" rx="0.5" fill="#0284C7" />
        </svg>
        <span>NetBanking</span>
      </span>
    ),
  },
];

// Paste your official Facebook, Instagram & YouTube links here when ready.
const SOCIAL_LINKS: Array<{
  id: 'facebook' | 'instagram' | 'youtube';
  label: string;
  url: string;
  defaultColorClass: string;
  hoverClass: string;
}> = [
  {
    id: 'facebook',
    label: 'Facebook',
    url: '',
    defaultColorClass: 'text-[#1877F2]',
    hoverClass: 'hover:bg-[#1877F2] hover:border-[#1877F2] hover:text-white',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    url: '',
    defaultColorClass: 'text-[#E1306C]',
    hoverClass:
      'hover:bg-gradient-to-tr hover:from-[#F58529] hover:via-[#DD2A7B] hover:to-[#8134AF] hover:border-[#DD2A7B] hover:text-white',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    url: '',
    defaultColorClass: 'text-[#FF0000]',
    hoverClass: 'hover:bg-[#FF0000] hover:border-[#FF0000] hover:text-white',
  },
];

function renderSocialIcon(id: 'facebook' | 'instagram' | 'youtube') {
  if (id === 'facebook') {
    return (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
        <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.5 1.55-1.5h1.65V4.6c-.3-.04-1.3-.12-2.45-.12-2.42 0-4.08 1.48-4.08 4.2v2.22H7.5V14h2.67v8h3.33Z" />
      </svg>
    );
  }
  if (id === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
      <path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9C1.9 8.9 1.9 12 1.9 12s0 3.1.5 4.8a2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9c.5-1.7.5-4.8.5-4.8s0-3.1-.5-4.8ZM10 15.2V8.8l5.2 3.2L10 15.2Z" />
    </svg>
  );
}

export const Footer: React.FC<FooterProps> = ({
  onOpenAdminLogin,
  onOpenPolicies,
  onNavigatePage,
  paused = false,
}) => {
  const { settings } = useStore();
  const { liveCount, activeRegions } = useLiveVisitors();
  const [socialNotice, setSocialNotice] = useState<string | null>(null);
  const socialNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (socialNoticeTimerRef.current !== null) {
        window.clearTimeout(socialNoticeTimerRef.current);
      }
    };
  }, []);

  const handlePendingSocialClick = (label: string) => {
    setSocialNotice(`${label} link coming soon`);
    if (socialNoticeTimerRef.current !== null) {
      window.clearTimeout(socialNoticeTimerRef.current);
    }
    socialNoticeTimerRef.current = window.setTimeout(() => {
      setSocialNotice(null);
      socialNoticeTimerRef.current = null;
    }, 2400);
  };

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
                  src={resolvePublicAssetUrl('assets/aistudio/whatsapp_bd62bb68.webp')}
                  alt="WhatsApp"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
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
                  onClick={() => onOpenPolicies?.('privacy')}
                  className="text-slate-300 hover:text-white font-semibold transition-colors text-left flex items-center gap-1.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Privacy &amp; Data Protection Policy</span>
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
                    onClick={() => onNavigatePage?.('returns')}
                    className="text-left text-red-400 hover:text-red-300 font-semibold transition-colors cursor-pointer"
                  >
                    Returns &amp; Exchanges →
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
          <CourierPartnersMarquee paused={paused} />
        </div>

        {/* Bottom Copyright */}
        <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-col lg:flex-row items-center justify-between gap-4 text-[11px] text-slate-500 text-center lg:text-left">
          <p className="min-w-0">
            © 2019 - 2026 {BUSINESS_DETAILS.businessName} (GSTIN: {gstin}). All rights reserved. Ghaziabad, UP.
          </p>
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-3 max-w-full">
            {/* Compact Social Media Connect Buttons */}
            <div className="flex items-center gap-1.5 shrink-0" aria-label="Connect on social media">
              {SOCIAL_LINKS.map((social) =>
                social.url ? (
                  <a
                    key={social.id}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Follow us on ${social.label}`}
                    title={social.label}
                    className={`w-7 h-7 rounded-lg bg-slate-900 border border-slate-700/80 flex items-center justify-center transition-colors ${social.defaultColorClass} ${social.hoverClass}`}
                  >
                    {renderSocialIcon(social.id)}
                  </a>
                ) : (
                  <button
                    key={social.id}
                    type="button"
                    onClick={() => handlePendingSocialClick(social.label)}
                    aria-label={`${social.label} (link coming soon)`}
                    title={`${social.label} — link coming soon`}
                    className={`w-7 h-7 rounded-lg bg-slate-900 border border-slate-700/80 flex items-center justify-center transition-colors cursor-pointer ${social.defaultColorClass} ${social.hoverClass}`}
                  >
                    {renderSocialIcon(social.id)}
                  </button>
                )
              )}
              {socialNotice && (
                <span className="ml-1 text-[10px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded px-1.5 py-0.5 whitespace-nowrap">
                  {socialNotice}
                </span>
              )}
            </div>

            <span className="hidden sm:inline text-slate-700">·</span>

            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="text-slate-400 hover:text-red-400 transition-colors flex items-center gap-1 shrink-0"
            >
              <Lock className="w-3 h-3 text-red-500" />
              <span>Store Owner Admin</span>
            </button>
            <span className="hidden sm:inline text-slate-700">·</span>

            {/* Razorpay Secured Badge + Ultra-Lightweight Scrolling Mini Icons */}
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 px-2.5 py-1.5 bg-slate-900/90 border border-slate-800 rounded-lg max-w-full">
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10.5px] leading-tight">
                <span className="text-slate-200 font-semibold whitespace-nowrap">
                  🔒 Payments Secured by{' '}
                  <strong className="text-sky-400 font-extrabold">Razorpay</strong>
                </span>
                <span className="text-slate-600" aria-hidden="true">|</span>
                <span className="text-slate-300 font-medium whitespace-nowrap">
                  UPI • Cards • NetBanking
                </span>
              </div>

              {/* Tiny smooth-scrolling UPI / Cards / NetBanking vector badges */}
              <div
                aria-label="Accepted payment methods: UPI, Cards, NetBanking"
                className="relative w-36 sm:w-44 h-5 overflow-x-auto no-scrollbar md:overflow-hidden rounded bg-slate-950/80 border border-slate-800/90 shrink-0 select-none"
              >
                <div
                  className="hidden md:block pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-slate-950 to-transparent z-10"
                  aria-hidden="true"
                />
                <div
                  className="hidden md:block pointer-events-none absolute inset-y-0 right-0 w-3 bg-gradient-to-l from-slate-950 to-transparent z-10"
                  aria-hidden="true"
                />
                <div
                  className={
                    paused
                      ? 'flex items-center h-full px-1 md:px-0'
                      : 'animate-payment-badges-marquee items-center h-full px-1 md:px-0'
                  }
                >
                  {(paused ? [0] : [0, 1]).map((copyIdx) => (
                    <div
                      key={copyIdx}
                      className={`${copyIdx === 1 ? 'hidden md:flex' : 'flex'} items-center gap-1.5 pr-1.5 shrink-0`}
                      aria-hidden={copyIdx === 1}
                    >
                      {PAYMENT_MINI_BADGES.map((badge) => (
                        <div
                          key={`${copyIdx}-${badge.id}`}
                          title={badge.label}
                          className="h-4 px-1.5 rounded-sm bg-white/95 flex items-center justify-center shrink-0"
                        >
                          {badge.render()}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
