import React, { useState } from 'react';
import { FirebaseCloudState } from '../context/StoreContext';
import {
  Database,
  CloudUpload,
  CheckCircle2,
  LogIn,
  LogOut,
  Loader2,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';

interface AdminFirebaseBarProps {
  firebaseState: FirebaseCloudState;
  onSignInGoogle: () => Promise<{ success: boolean; error?: string }>;
  onSignOut: () => Promise<void>;
  onSyncAllToFirebase: () => Promise<{
    success: boolean;
    syncedProducts: number;
    syncedOrders: number;
    error?: string;
  }>;
  compact?: boolean;
}

export const AdminFirebaseBar: React.FC<AdminFirebaseBarProps> = ({
  firebaseState,
  onSignInGoogle,
  onSignOut,
  onSyncAllToFirebase,
  compact = true,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setFeedback(null);
    const res = await onSignInGoogle();
    if (!res.success && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
    setSigningIn(false);
  };

  const handleSync = async () => {
    setFeedback(null);
    const res = await onSyncAllToFirebase();
    if (res.success) {
      setFeedback({
        type: 'success',
        text: `Firebase Sync Complete: ${res.syncedProducts} Parts + ${res.syncedOrders} Orders + Store Settings uploaded to "${firebaseState.projectId}"!`,
      });
    } else if (res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
  };

  return (
    <div
      className={`rounded-2xl border bg-[#141822] ${
        firebaseState.isAdmin
          ? 'border-emerald-800/70'
          : 'border-amber-700/60'
      } ${compact ? 'p-3.5 sm:p-4' : 'p-5'} space-y-3 shadow-md`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Firebase Project & Live Cloud Stats */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              firebaseState.connected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-400'
            }`}
          >
            <Database className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-white">
                Firebase Cloud Database
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[10px] font-bold text-amber-300">
                {firebaseState.projectId}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  firebaseState.connected
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                {firebaseState.connected ? '✓ FIREBASE CONNECTED' : 'CONNECTING...'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 mt-0.5">
              <span>
                Cloud Parts: <strong className="text-white">{firebaseState.cloudProductsCount}</strong>
              </span>
              <span>·</span>
              <span>
                Cloud Orders: <strong className="text-white">{firebaseState.cloudOrdersCount}</strong>
              </span>
              <span>·</span>
              <span>
                Settings: <strong className="text-white">{firebaseState.settingsSynced ? 'Synced' : 'Local'}</strong>
              </span>
              {firebaseState.lastSyncedAt && (
                <>
                  <span>·</span>
                  <span className="text-emerald-400">Updated {firebaseState.lastSyncedAt}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: Google Admin Sign-In & Cloud Sync Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!firebaseState.user ? (
            <button
              type="button"
              onClick={handleSignIn}
              disabled={signingIn}
              className="px-3.5 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md transition"
            >
              {signingIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogIn className="w-3.5 h-3.5" />
              )}
              <span>Sign in with Google Admin (Firebase लिखने के लिए)</span>
            </button>
          ) : (
            <>
              <div className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] flex items-center gap-1.5">
                <ShieldCheck
                  className={`w-3.5 h-3.5 ${
                    firebaseState.isAdmin ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <span className="text-slate-200 font-semibold max-w-[180px] truncate">
                  {firebaseState.user.email}
                </span>
                {firebaseState.isAdmin && (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black uppercase">
                    ADMIN
                  </span>
                )}
              </div>

              {firebaseState.isAdmin && (
                <button
                  type="button"
                  onClick={handleSync}
                  disabled={firebaseState.syncing}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md transition"
                >
                  {firebaseState.syncing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {firebaseState.syncing ? 'Syncing to Firebase...' : 'Sync All Data to Firebase'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onSignOut}
                className="px-2.5 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-1 transition"
                title="Sign out from Firebase Google account"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Notice when recovered custom categories or pending local edits need Admin Google Sign-In to persist to Cloud */}
      {!firebaseState.isAdmin &&
        (firebaseState.recoveredCategoriesCount > 0 || firebaseState.pendingLocalChangesCount > 0) && (
          <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-700/80 text-[11px] text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {firebaseState.recoveredCategoriesCount > 0 && (
                <>
                  <strong>{firebaseState.recoveredCategoriesCount} custom categories</strong> aapke spare parts se recover kar li gayi hain.{' '}
                </>
              )}
              {firebaseState.pendingLocalChangesCount > 0 && (
                <>
                  <strong>{firebaseState.pendingLocalChangesCount} local change(s)</strong> safely saved hain.{' '}
                </>
              )}
              Firebase Cloud mein permanently save karne ke liye upar <strong>Sign in with Google Admin (vidurtyagi2@gmail.com)</strong> par click karein.
            </span>
          </div>
        )}

      {/* Pending local changes ready to sync once signed in as Admin */}
      {firebaseState.isAdmin && firebaseState.pendingLocalChangesCount > 0 && (
        <div className="p-2.5 rounded-xl bg-sky-950/60 border border-sky-700/80 text-[11px] text-sky-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudUpload className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              <strong>{firebaseState.pendingLocalChangesCount} pending local change(s)</strong> ready to upload — click <strong>Sync All Data to Firebase</strong> to save them to cloud.
            </span>
          </div>
        </div>
      )}

      {/* Warning if signed in with a non-admin Google account */}
      {firebaseState.user && !firebaseState.isAdmin && (
        <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-800 text-[11px] text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Signed in as <strong>{firebaseState.user.email}</strong> (Customer view). To save Parts, Orders &amp; Settings to Firebase Cloud, sign in with your Store Owner Google account (<strong>vidurtyagi2@gmail.com</strong>).
          </span>
        </div>
      )}

      {/* Sync / Auth Feedback Banner */}
      {(feedback || firebaseState.authError) && (
        <div
          className={`p-2.5 rounded-xl text-[11px] border flex items-center gap-2 ${
            feedback?.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/60 border-rose-800 text-rose-200'
          }`}
        >
          {feedback?.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback?.text || firebaseState.authError}</span>
        </div>
      )}
    </div>
  );
};
