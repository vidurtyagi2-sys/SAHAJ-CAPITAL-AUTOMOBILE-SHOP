import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  KeyRound,
  Trash2,
  ShieldCheck,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Power,
  X,
  Copy,
  Check,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { StaffAccount, StaffStatus } from '../../types';
import { auth } from '../../firebase';
import { apiUrl } from '../../utils/apiBase';

export const AdminStaffTab: React.FC = () => {
  const { isSuperAdmin } = useStore();
  const [staffList, setStaffList] = useState<StaffAccount[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Executive Form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<StaffStatus>('Active');
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Reset Password Inline Target
  const [resetTarget, setResetTarget] = useState<StaffAccount | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  // Delete Confirmation Target
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Ephemeral in-memory credentials banner shown right after account creation (never persisted)
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    firestoreSynced: boolean;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [firestoreSyncWarning, setFirestoreSyncWarning] = useState(false);

  const getToken = async () => (await auth.currentUser?.getIdToken().catch(() => '')) || '';

  const loadStaff = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const resp = await fetch(apiUrl('/api/rbac/staff'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json().catch(() => ({}))) as {
        staff?: StaffAccount[];
        firestoreSynced?: boolean;
        error?: string;
      };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Failed to load executive accounts.');
      } else {
        setStaffList(Array.isArray(data.staff) ? data.staff : []);
        setFirestoreSyncWarning(data.firestoreSynced === false);
      }
    } catch {
      setErrorMsg('Unable to reach server to fetch executive accounts.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-[#141822] border border-rose-500/40 rounded-2xl p-8 text-center text-rose-300 text-xs">
        Restricted: Only Super Admin can manage executive accounts.
      </div>
    );
  }

  const handleCreateExecutive = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setCreatedCredentials(null);
    setCopiedCreds(false);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    if (!cleanName || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid full name and email address.');
      return;
    }
    if (cleanPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters (without leading/trailing spaces).');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      const resp = await fetch(apiUrl('/api/rbac/staff'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          password: cleanPassword,
          status,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        staff?: StaffAccount;
        firestoreSynced?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.staff) {
        setErrorMsg(data.error || 'Unable to create executive account.');
        return;
      }
      const synced = data.firestoreSynced !== false;
      setFirestoreSyncWarning(!synced);
      setStaffList((prev) => [data.staff!, ...prev]);
      setCreatedCredentials({
        name: data.staff.name,
        email: data.staff.email,
        password: cleanPassword,
        firestoreSynced: synced,
      });
      setName('');
      setEmail('');
      setPassword('');
      setStatus('Active');
      setSuccessMsg(
        synced
          ? `Executive account created and synced to cloud for ${data.staff.email}.`
          : `Executive account created for ${data.staff.email}, but cloud sync is pending.`
      );
    } catch {
      setErrorMsg('Unable to create executive account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const text = `Executive Login Details\nName: ${createdCredentials.name}\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      setErrorMsg('Could not copy automatically. Please select and copy the details manually.');
    }
  };

  const handleToggleStatus = async (staff: StaffAccount) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextStatus: StaffStatus = staff.status === 'Active' ? 'Inactive' : 'Active';
    try {
      const token = await getToken();
      const resp = await fetch(apiUrl(`/api/rbac/staff/${staff.id}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        staff?: StaffAccount;
        error?: string;
      };
      if (!resp.ok || !data.staff) {
        setErrorMsg(data.error || 'Unable to update status.');
        return;
      }
      setStaffList((prev) => prev.map((s) => (s.id === staff.id ? data.staff! : s)));
      setSuccessMsg(`${staff.name} is now ${nextStatus}.`);
    } catch {
      setErrorMsg('Failed to update executive status.');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleanNewPassword = resetPasswordInput.trim();
    if (cleanNewPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters (without leading/trailing spaces).');
      return;
    }
    setSubmitting(true);
    try {
      const token = await getToken();
      const resp = await fetch(apiUrl(`/api/rbac/staff/${resetTarget.id}`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ newPassword: cleanNewPassword }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        staff?: StaffAccount;
        firestoreSynced?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.staff) {
        setErrorMsg(data.error || 'Password reset failed.');
        return;
      }
      setFirestoreSyncWarning(data.firestoreSynced === false);
      setStaffList((prev) => prev.map((s) => (s.id === resetTarget.id ? data.staff! : s)));
      setSuccessMsg(`Password updated for ${resetTarget.email}.`);
      setResetTarget(null);
      setResetPasswordInput('');
    } catch {
      setErrorMsg('Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const token = await getToken();
      const resp = await fetch(apiUrl(`/api/rbac/staff/${id}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(data.error || 'Failed to delete executive account.');
        return;
      }
      setStaffList((prev) => prev.filter((s) => s.id !== id));
      setDeleteTargetId(null);
      setSuccessMsg('Executive account removed.');
    } catch {
      setErrorMsg('Unable to delete executive account.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#141822] border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-white">Team / Staff Management</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Create Executive accounts with View + Add New permissions. Edit, Delete, Exports, Settings, and Financial Analytics remain restricted to Super Admin.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadStaff()}
          disabled={loading}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 inline-flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/50 border border-rose-500/50 rounded-xl text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {firestoreSyncWarning && (
        <div className="p-3 bg-amber-950/50 border border-amber-500/50 rounded-xl text-amber-200 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Cloud backup sync is pending for staff accounts. Accounts work on this server right now, and clicking Refresh after Firestore rules finish deploying will sync them permanently.
          </span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-950/50 border border-emerald-500/50 rounded-xl text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {createdCredentials && (
        <div className="p-4 bg-emerald-950/40 border border-emerald-500/50 rounded-2xl text-xs space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-300 font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Executive Account Ready — Copy Login Details</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatedCredentials(null);
                setCopiedCreds(false);
              }}
              aria-label="Dismiss login details"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-950/60 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-200">
            <div>
              <div className="text-[10px] font-sans font-semibold text-slate-400 uppercase">Name</div>
              <div className="truncate">{createdCredentials.name}</div>
            </div>
            <div>
              <div className="text-[10px] font-sans font-semibold text-slate-400 uppercase">Email</div>
              <div className="truncate">{createdCredentials.email}</div>
            </div>
            <div>
              <div className="text-[10px] font-sans font-semibold text-slate-400 uppercase">Password</div>
              <div className="truncate">{createdCredentials.password}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Shown once right after creation. Closing this banner clears the password from screen.
            </span>
            <button
              type="button"
              onClick={() => void handleCopyCredentials()}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCreds ? 'Copied!' : 'Copy Login Details'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Create Executive Form */}
      <form
        onSubmit={handleCreateExecutive}
        className="bg-[#141822] border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <UserPlus className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-bold text-white">Create Executive Account</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Full Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              required
              className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Email Address *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              required
              className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Password *</label>
            <div className="relative">
              <input
                type={showCreatePassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                minLength={6}
                required
                className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl pl-3 pr-9 py-2 focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowCreatePassword(!showCreatePassword)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
              >
                {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">Account Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StaffStatus)}
              className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>Create Executive</span>
          </button>
        </div>
      </form>

      {/* Executive List */}
      <div className="bg-[#141822] border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Executive Accounts ({staffList.length})</span>
          </h3>
        </div>

        {loading ? (
          <div className="p-10 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading staff accounts...</span>
          </div>
        ) : staffList.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-xs">
            No executive accounts created yet
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {staffList.map((staff) => (
              <div
                key={staff.id}
                className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-900/50 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{staff.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        staff.status === 'Active'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      }`}
                    >
                      {staff.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                    <span className="font-mono text-slate-300">{staff.email}</span>
                    <span>
                      Created:{' '}
                      {new Date(staff.createdAt).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        dateStyle: 'medium',
                      })}
                    </span>
                    <span>
                      Last Login:{' '}
                      {staff.lastLoginAt
                        ? new Date(staff.lastLoginAt).toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })
                        : 'Never'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(staff)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                      staff.status === 'Active'
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{staff.status === 'Active' ? 'Disable' : 'Activate'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget(staff);
                      setResetPasswordInput('');
                    }}
                    className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Reset Password</span>
                  </button>

                  {deleteTargetId === staff.id ? (
                    <div className="inline-flex items-center gap-1.5 bg-rose-950/60 border border-rose-500/40 rounded-lg px-2 py-1">
                      <span className="text-[10px] font-bold text-rose-200">Delete?</span>
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete(staff.id)}
                        className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold rounded cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(null)}
                        className="px-1.5 py-0.5 bg-slate-800 text-slate-300 text-[10px] rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(staff.id)}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPasswordSubmit}
            className="w-full max-w-sm bg-[#141822] border border-slate-700 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <KeyRound className="w-4 h-4 text-sky-400" />
                <span>Reset Executive Password</span>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-300">
              Account: <strong className="text-white">{resetTarget.name}</strong> ({resetTarget.email})
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                New Password *
              </label>
              <div className="relative">
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  value={resetPasswordInput}
                  onChange={(e) => setResetPasswordInput(e.target.value)}
                  placeholder="Password"
                  minLength={6}
                  required
                  className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl pl-3 pr-9 py-2 text-xs focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword(!showResetPassword)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-white"
                >
                  {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                {submitting ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
