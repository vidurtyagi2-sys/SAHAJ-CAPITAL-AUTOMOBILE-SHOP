import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { TeamMember } from '../types';
import { Phone, MessageCircle, Award, User } from 'lucide-react';

const TeamMemberCard: React.FC<{ member: TeamMember }> = ({ member }) => {
  const [imgError, setImgError] = useState(false);
  const showPhoto = Boolean(member.photoUrl?.trim()) && !imgError;

  const initials = member.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const cleanWa = (member.whatsapp || member.phone || '').replace(/\D/g, '');
  const waHref = cleanWa
    ? `https://wa.me/${cleanWa.length === 10 ? `91${cleanWa}` : cleanWa}?text=${encodeURIComponent(
        `Namaste ${member.name}, I visited SAHAJ CAPITAL AUTOMOBILE and need help with spare parts.`
      )}`
    : null;

  return (
    <article className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
      <div className="p-6 space-y-5">
        <div className="flex items-center gap-4">
          {showPhoto ? (
            <img
              src={member.photoUrl}
              alt={member.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setImgError(true)}
              className="w-20 h-20 rounded-2xl object-cover border border-slate-200 shrink-0 bg-slate-100 select-none"
            />
          ) : (
            <div
              aria-label={`${member.name} avatar`}
              className="w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white border border-slate-700 flex flex-col items-center justify-center shrink-0"
            >
              {initials ? (
                <span className="text-xl font-black tracking-tight">{initials}</span>
              ) : (
                <User className="w-8 h-8 text-slate-300" />
              )}
              <span className="text-[9px] font-bold tracking-wider uppercase text-red-400 mt-0.5">
                SAHAJ
              </span>
            </div>
          )}

          <div className="min-w-0">
            <h3 className="text-lg font-black text-slate-900 leading-tight truncate">
              {member.name}
            </h3>
            <p className="text-xs sm:text-sm font-bold text-red-600 mt-0.5">{member.role}</p>
            {member.experience && (
              <p className="text-xs text-slate-500 font-medium mt-1 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{member.experience}</span>
              </p>
            )}
          </div>
        </div>

        {member.specialty && (
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{member.specialty}</p>
        )}
      </div>

      {(member.phone || waHref) && (
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          {member.phone && (
            <a
              href={`tel:${member.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-red-600 transition-colors font-mono"
            >
              <Phone className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span>{member.phone}</span>
            </a>
          )}
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:text-emerald-800 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp Support</span>
            </a>
          )}
        </div>
      )}
    </article>
  );
};

export const OurTeamSection: React.FC = () => {
  const { teamMembers } = useStore();

  if (!teamMembers || teamMembers.length === 0) return null;

  return (
    <section
      id="our-team-section"
      aria-labelledby="our-team-heading"
      className="bg-white border-t border-slate-200 py-14 sm:py-18 scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-2.5 mb-10">
          <p className="text-xs font-bold tracking-wider text-red-600 uppercase">Our Team</p>
          <h2
            id="our-team-heading"
            className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 [text-wrap:balance]"
          >
            The People Behind Your Genuine Spare Parts Dispatch
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Real automotive specialists checking part numbers, inspecting OEM labels, and supporting riders and garages from Ghaziabad across India.
          </p>
        </div>

        <div
          className={`grid gap-6 ${
            teamMembers.length === 1
              ? 'grid-cols-1 max-w-xl'
              : teamMembers.length === 2
                ? 'grid-cols-1 md:grid-cols-2 max-w-4xl'
                : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {teamMembers.map((member) => (
            <TeamMemberCard key={member.id} member={member} />
          ))}
        </div>
      </div>
    </section>
  );
};
