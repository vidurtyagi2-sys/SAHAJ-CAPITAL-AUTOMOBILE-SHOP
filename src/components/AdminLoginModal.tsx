import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, ShieldAlert, LogIn, LogOut, Loader2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { firebaseState, signInFirebaseWithGoogle, signOutFirebase } = useStore();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && firebaseState.isAdmin) {
      onSuccess();
      onClose();
    }
  }, [isOpen, firebaseState.isAdmin, onSuccess, onClose]);

  if (!isOpen) return null;

  const handleGoogleAdminSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await signInFirebaseWithGoogle();
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Google sign-in failed. Please try again.');
    }
  };

  const handleSwitchAccount = async () => {
    setLoading(true);
    setErrorMsg(null);
    await signOutFirebase();
    const res = await signInFirebaseWithGoogle();
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Unable to switch Google account.');
    }
  };

  const isNonAdminSignedIn = Boolean(firebaseState.user && !firebaseState.isAdmin);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden p-6 text-center">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close admin sign-in dialog"
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-12 h-12 bg-red-50 border border-red-200 rounded-full flex items-center justify-center mx-auto mb-4 text-red-600">
          <ShieldCheck className="w-6 h-6" />
        </div>

        <h3 className="text-lg font-black text-slate-900 mb-1">
          SAHAJ CAPITAL AUTOMOBILE Admin
        </h3>
        <p className="text-xs text-slate-500 mb-5 leading-relaxed">
          Sign in with your verified Firebase Store Owner Google account to manage inventory, orders, and store settings securely.
        </p>

        {isNonAdminSignedIn ? (
          <div className="space-y-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-left text-xs text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-800">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Admin Permission Required</span>
              </p>
              <p>
                Signed in as <strong className="break-all">{firebaseState.user?.email}</strong>, which does not have Store Admin access. Sign in with the authorized owner account (<strong>{BOOTSTRAPPED_ADMIN_EMAIL}</strong>).
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleSwitchAccount}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-2 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              <span>Switch to Owner Google Account</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleAdminSignIn}
              className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-2 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Sign in with Firebase Google Admin</span>
            </button>

            <p className="text-[11px] text-slate-500">
              Protected by Firebase Authentication &amp; Firestore Security Rules.
            </p>
          </div>
        )}

        {(errorMsg || firebaseState.authError) && (
          <p className="text-[11px] text-rose-600 mt-3 flex items-center justify-center gap-1 font-medium">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg || firebaseState.authError}</span>
          </p>
        )}
      </div>
    </div>
  );
};
