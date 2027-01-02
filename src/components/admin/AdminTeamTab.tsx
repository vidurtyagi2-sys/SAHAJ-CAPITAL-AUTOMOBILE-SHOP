import React, { useState, useRef } from 'react';
import { TeamMember } from '../../types';
import { compressImageFileToDataUrl } from '../../utils/photoCompress';
import {
  Users,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Link2,
  X,
  Check,
  User,
  Phone,
  MessageCircle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { AdminSaveButton, useSaveFeedback } from './AdminSaveButton';

interface AdminTeamTabProps {
  teamMembers: TeamMember[];
  onAddMember: (member: Omit<TeamMember, 'id' | 'createdAt' | 'order'>) => TeamMember;
  onUpdateMember: (id: string, updates: Partial<TeamMember>) => void;
  onDeleteMember: (id: string) => void;
  onReorderMember: (id: string, direction: 'up' | 'down') => void;
  onNotify: (message: string, subText?: string) => void;
}

interface TeamFormState {
  name: string;
  role: string;
  experience: string;
  specialty: string;
  phone: string;
  whatsapp: string;
  photoUrl: string;
}

const EMPTY_FORM: TeamFormState = {
  name: '',
  role: '',
  experience: '',
  specialty: '',
  phone: '',
  whatsapp: '',
  photoUrl: '',
};

export const AdminTeamTab: React.FC<AdminTeamTabProps> = ({
  teamMembers,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
  onReorderMember,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<TeamFormState>(EMPTY_FORM);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveFeedback = useSaveFeedback();

  const openAddForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setPhotoStatus(null);
    setPhotoError(null);
    saveFeedback.reset();
    setShowForm(true);
  };

  const openEditForm = (member: TeamMember) => {
    setEditingId(member.id);
    setForm({
      name: member.name,
      role: member.role,
      experience: member.experience || '',
      specialty: member.specialty || '',
      phone: member.phone || '',
      whatsapp: member.whatsapp || '',
      photoUrl: member.photoUrl || '',
    });
    setPhotoStatus(null);
    setPhotoError(null);
    setShowForm(true);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setPhotoError(null);
    setPhotoStatus(null);
    try {
      const result = await compressImageFileToDataUrl(file, {
        maxWidth: 420,
        maxHeight: 420,
        quality: 0.82,
        maxDataUrlLength: 140000,
      });
      setForm((prev) => ({ ...prev, photoUrl: result.dataUrl }));
      setPhotoStatus(
        `Photo compressed & ready (${result.sizeKb} KB · ${result.width}×${result.height}px)`
      );
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.role.trim()) {
      setPhotoError('Name and Role / Designation are required.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      role: form.role.trim(),
      experience: form.experience.trim(),
      specialty: form.specialty.trim(),
      phone: form.phone.trim() || undefined,
      whatsapp: form.whatsapp.trim() || undefined,
      photoUrl: form.photoUrl.trim(),
    };

    setPhotoError(null);

    saveFeedback.runSave(() => {
      if (editingId) {
        onUpdateMember(editingId, payload);
        onNotify(
          `Saved successfully! Team member "${payload.name}" updated`,
          'Synced to Firestore & live on the Our Team storefront section.'
        );
      } else {
        const created = onAddMember(payload);
        if (created?.id) setEditingId(created.id);
        onNotify(
          `Saved successfully! Team member "${payload.name}" added`,
          'Synced to Firestore & visible immediately in Our Team.'
        );
      }
    });
  };

  const previewInitials = (form.name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[#141822] border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-red-500" />
            <span>Our Team Manager (Photo Upload &amp; Live Storefront Sync)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Add, edit, reorder, or upload photos directly from your phone or computer. Photos are auto-compressed for fast loading &amp; saved securely in Firestore.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 shadow-md shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Team Member</span>
        </button>
      </div>

      {/* Add / Edit Form Card */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#141822] border border-slate-700 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white">
              {editingId ? 'Edit Team Member Profile & Photo' : 'Add New Team Member'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              aria-label="Close team form"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Photo Upload + Live Circular & Card Preview */}
            <div className="lg:col-span-4 space-y-3">
              <label className="block text-xs font-bold text-slate-300">
                Profile Photo (Upload or Paste URL)
              </label>

              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center text-center gap-3">
                {form.photoUrl ? (
                  <img
                    src={form.photoUrl}
                    alt={form.name || 'Preview'}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-full object-cover border-2 border-red-500/70 shadow-md bg-slate-800"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-slate-800 border-2 border-slate-700 flex flex-col items-center justify-center text-slate-300">
                    {previewInitials ? (
                      <span className="text-2xl font-black text-white">{previewInitials}</span>
                    ) : (
                      <User className="w-8 h-8 text-slate-400" />
                    )}
                    <span className="text-[9px] text-red-400 font-bold uppercase mt-0.5">
                      No Photo Yet
                    </span>
                  </div>
                )}

                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-white">{form.name || 'Team Member Name'}</p>
                  <p className="text-[11px] text-red-400 font-semibold">
                    {form.role || 'Role / Designation'}
                  </p>
                </div>

                <div className="w-full flex flex-wrap gap-2 justify-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingPhoto ? 'Compressing...' : 'Upload Photo'}</span>
                  </button>

                  {form.photoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, photoUrl: '' }));
                        setPhotoStatus(null);
                      }}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 text-xs font-bold border border-slate-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {photoStatus && (
                  <p className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{photoStatus}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 font-semibold mb-1 flex items-center gap-1">
                  <Link2 className="w-3 h-3" />
                  <span>Or Paste Direct Image URL</span>
                </label>
                <input
                  type="text"
                  value={form.photoUrl.startsWith('data:image/') ? '' : form.photoUrl}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, photoUrl: e.target.value }));
                    setPhotoStatus(null);
                    setPhotoError(null);
                  }}
                  placeholder="Photo URL"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500"
                />
                {form.photoUrl.startsWith('data:image/') && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Using compressed uploaded photo. Paste a URL above to replace it.
                  </p>
                )}
              </div>
            </div>

            {/* Right: Profile Fields */}
            <div className="lg:col-span-8 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Full Name"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Role / Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.role}
                    onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
                    placeholder="Role / Designation"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Experience / Highlight
                </label>
                <input
                  type="text"
                  value={form.experience}
                  onChange={(e) => setForm((prev) => ({ ...prev, experience: e.target.value }))}
                  placeholder="Experience"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Specialty / Short Bio
                </label>
                <textarea
                  rows={3}
                  value={form.specialty}
                  onChange={(e) => setForm((prev) => ({ ...prev, specialty: e.target.value }))}
                  placeholder="Specialty / Bio"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="Phone Number"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={form.whatsapp}
                    onChange={(e) => setForm((prev) => ({ ...prev, whatsapp: e.target.value }))}
                    placeholder="WhatsApp Number"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              {photoError && (
                <p className="text-xs text-rose-400 bg-rose-950/60 border border-rose-800 rounded-lg px-3 py-2 font-semibold">
                  {photoError}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800">
                <div className="text-[11px]">
                  {saveFeedback.isSaved ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Saved successfully!</span>
                    </span>
                  ) : (
                    <span className="text-slate-400">Saves directly to Firestore without closing.</span>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingId(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                  <AdminSaveButton
                    type="submit"
                    state={saveFeedback.state}
                    label={editingId ? 'Save Changes' : 'Save Team Member'}
                    className="px-5 py-2.5 rounded-xl"
                  />
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Existing Team Members List */}
      {teamMembers.length === 0 ? (
        <div className="p-8 text-center bg-[#141822] border border-slate-800 rounded-xl text-xs text-slate-400">
          No team members yet
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teamMembers.map((member, index) => (
          <div
            key={member.id}
            className="bg-[#141822] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-4"
          >
            <div className="flex items-start gap-4">
              {member.photoUrl ? (
                <img
                  src={member.photoUrl}
                  alt={member.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-700 shrink-0 bg-slate-900"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center text-white font-black text-lg shrink-0">
                  {member.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('')}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-white truncate">{member.name}</h4>
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                    #{index + 1}
                  </span>
                </div>
                <p className="text-xs font-semibold text-amber-400">{member.role}</p>
                {member.experience && (
                  <p className="text-[11px] text-slate-400">{member.experience}</p>
                )}
                {member.specialty && (
                  <p className="text-[11px] text-slate-300 line-clamp-2">{member.specialty}</p>
                )}
                {(member.phone || member.whatsapp) && (
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-400">
                    {member.phone && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="w-3 h-3 text-red-400" />
                        {member.phone}
                      </span>
                    )}
                    {member.whatsapp && (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp Ready
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onReorderMember(member.id, 'up')}
                  title="Move Up"
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 border border-slate-700 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={index === teamMembers.length - 1}
                  onClick={() => onReorderMember(member.id, 'down')}
                  title="Move Down"
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 border border-slate-700 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditForm(member)}
                  className="px-3 py-1.5 rounded-lg bg-sky-950/80 hover:bg-sky-900 text-sky-300 hover:text-white border border-sky-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{member.photoUrl ? 'Edit / Change Photo' : 'Attach Photo / Edit'}</span>
                </button>

                {confirmDeleteId === member.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMember(member.id);
                        setConfirmDeleteId(null);
                        onNotify(`Removed "${member.name}" from Our Team.`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(member.id)}
                    className="p-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 cursor-pointer"
                    title="Delete Team Member"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
};
