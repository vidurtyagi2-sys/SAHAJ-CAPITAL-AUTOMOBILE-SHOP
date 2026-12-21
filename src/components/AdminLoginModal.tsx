import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  LogIn,
  LogOut,
  Loader2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import { isAuthorizedAdminEmail } from '../firebase';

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
  const {
    firebaseState,
    staffSession,
    loginStaffExecutive,
    signInFirebaseWithGoogle,
    signInFirebaseWithEmailPassword,
    sendFirebasePasswordReset,
    resendFirebaseVerificationEmail,
    refreshFirebaseAuthUser,
    signOutFirebase,
  } = useStore();

  const [loginMode, setLoginMode] = useState<'executive' | 'super_admin'>('executive');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && (firebaseState.isAdmin || Boolean(staffSession))) {
      onSuccess();
      onClose();
    }
  }, [isOpen, firebaseState.isAdmin, staffSession, onSuccess, onClose]);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setInfoMsg(null);
      setPassword('');
      setStaffPassword('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExecutiveSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = staffEmail.trim().toLowerCase();
    const cleanPassword = staffPassword.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter your assigned staff email address.');
      return;
    }
    if (!cleanPassword) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    const res = await loginStaffExecutive(cleanEmail, cleanPassword);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Invalid executive credentials.');
      return;
    }
    onSuccess();
    onClose();
  };

  const handleGoogleAdminSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await signInFirebaseWithGoogle();
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Google sign-in failed. Please try again.');
    }
  };

  const handleEmailAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid admin email address.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    const res = await signInFirebaseWithEmailPassword(cleanEmail, password);
    setLoading(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Sign-in failed.');
      return;
    }

    if (res.needsEmailVerification) {
      setInfoMsg('Please verify your email link to complete Super Admin sign-in.');
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Enter your email address first to receive a password reset link.');
      return;
    }
    setLoading(true);
    const res = await sendFirebasePasswordReset(cleanEmail);
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Unable to send password reset email.');
    } else {
      setInfoMsg(`Password reset email sent to ${cleanEmail}.`);
    }
  };

  const handleResendVerification = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await resendFirebaseVerificationEmail();
    setLoading(false);
    if (!res.success) {
      setErrorMsg(res.error || 'Could not send verification email.');
    } else {
      setInfoMsg(`Verification email sent to ${firebaseState.user?.email}.`);
    }
  };

  const handleRefreshAccess = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await refreshFirebaseAuthUser();
    setLoading(false);
    if (res.isAdmin) {
      onSuccess();
      onClose();
    } else if (!res.emailVerified) {
      setErrorMsg('Email is still unverified.');
    } else {
      setErrorMsg('This account does not have Super Admin access.');
    }
  };

  const handleSwitchAccount = async () => {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    await signOutFirebase();
    setLoading(false);
  };

  const isUnverifiedOwner = Boolean(
    firebaseState.user &&
      !firebaseState.user.emailVerified &&
      isAuthorizedAdminEmail(firebaseState.user.email)
  );
  const isNonAdminSignedIn = Boolean(
    firebaseState.user && !firebaseState.isAdmin && !isUnverifiedOwner
  );

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close portal sign-in dialog"
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-4">
          <div className="flex justify-center mb-3">
            <div className="px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 shadow-xs inline-flex items-center justify-center">
              <BrandLogo size="lg" className="justify-center" />
            </div>
          </div>
          <h3 className="text-lg font-black text-slate-900 mb-1">Portal Sign In</h3>
          <p className="text-xs text-slate-500">
            Select your access role to continue
          </p>
        </div>

        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200 mb-5">
          <button
            type="button"
            onClick={() => {
              setLoginMode('executive');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              loginMode === 'executive'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Staff / Executive</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('super_admin');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              loginMode === 'super_admin'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Super Admin</span>
          </button>
        </div>

        {loginMode === 'executive' ? (
          <form onSubmit={handleExecutiveSignIn} className="space-y-3.5 text-left text-xs">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Staff Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="Email"
                  autoComplete="email"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type={showStaffPassword ? 'text' : 'password'}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowStaffPassword(!showStaffPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                  aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
                >
                  {showStaffPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Sign In as Executive</span>
            </button>

            <p className="text-[11px] text-slate-500 text-center">
              Contact Super Admin to create an account or reset your password.
            </p>
          </form>
        ) : isUnverifiedOwner ? (
          <div className="space-y-3 text-xs">
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5 text-amber-800">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Verify Email Required</span>
              </p>
              <p>
                Signed in as <strong>{firebaseState.user?.email}</strong>. Please verify your email before opening Super Admin controls.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleAdminSignIn}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-2 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Verify with Google Sign-In</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={handleResendVerification}
                className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl border border-slate-300 transition-colors"
              >
                Send Verification Link
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleRefreshAccess}
                className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Access</span>
              </button>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleSwitchAccount}
              className="w-full py-2 text-slate-500 hover:text-slate-800 font-semibold"
            >
              Sign Out &amp; Switch Account
            </button>
          </div>
        ) : isNonAdminSignedIn ? (
          <div className="space-y-4">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-left text-xs text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-800">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Super Admin Permission Required</span>
              </p>
              <p>
                Signed in as <strong className="break-all">{firebaseState.user?.email}</strong>, which does not have Super Admin access.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleSwitchAccount}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-2 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
              <span>Sign Out &amp; Switch Account</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleAdminSignIn}
              className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>Sign in with Google</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Or Email &amp; Password
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <form onSubmit={handleEmailAdminSignIn} className="space-y-3 text-left text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email"
                    required
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-700 font-bold">Password</label>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleForgotPassword}
                    className="text-[11px] font-bold text-red-600 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    required
                    className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Sign in as Super Admin</span>
              </button>
            </form>
          </div>
        )}

        {infoMsg && (
          <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 mt-3 flex items-start gap-1.5 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{infoMsg}</span>
          </p>
        )}

        {(errorMsg || (loginMode === 'super_admin' && firebaseState.authError)) && (
          <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5 mt-3 flex items-start gap-1.5 font-medium">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg || firebaseState.authError}</span>
          </p>
        )}
      </div>
    </div>
  );
};

