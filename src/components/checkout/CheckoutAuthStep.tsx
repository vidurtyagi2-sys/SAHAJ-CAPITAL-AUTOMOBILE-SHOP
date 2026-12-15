import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, User, Phone, LogIn, Loader2, Smartphone } from 'lucide-react';
import { extractIndianMobileDigits } from '../../utils/orderWebhook';

interface CheckoutAuthStepProps {
  onGoogleLogin: () => Promise<{ success: boolean; error?: string }>;
  onGuestMobileLogin: (name: string, phone: string) => void;
  onEmailLogin: (email: string, password: string) => Promise<{ success: boolean; message: string }>;
  onEmailSignup: (email: string, password: string, name?: string) => Promise<{ success: boolean; message: string }>;
  onSuccess: () => void;
  onOpenCustomerAuth?: () => void;
}

export const CheckoutAuthStep: React.FC<CheckoutAuthStepProps> = ({
  onGoogleLogin,
  onGuestMobileLogin,
  onEmailLogin,
  onEmailSignup,
  onSuccess,
  onOpenCustomerAuth,
}) => {
  const [authMode, setAuthMode] = useState<'guest' | 'login' | 'signup'>('guest');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGoogleClick = async () => {
    setLoading(true);
    setAuthError('');
    const res = await onGoogleLogin();
    setLoading(false);
    if (!res.success) {
      setAuthError(res.error || 'Google Sign-In failed.');
      return;
    }
    onSuccess();
  };

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const digits = extractIndianMobileDigits(guestPhone);
    if (guestName.trim().length < 2) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (digits.length !== 10) {
      setAuthError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    onGuestMobileLogin(guestName.trim(), `+91 ${digits}`);
    onSuccess();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!authEmail.trim() || !authEmail.includes('@')) {
      setAuthError('Valid email address required (सही ईमेल आईडी डालें)');
      return;
    }
    if (!authPassword.trim() || authPassword.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    if (authMode === 'login') {
      const res = await onEmailLogin(authEmail, authPassword);
      setLoading(false);
      if (!res.success) {
        setAuthError(res.message);
        return;
      }
      onSuccess();
    } else {
      const res = await onEmailSignup(authEmail, authPassword, authName.trim() || undefined);
      setLoading(false);
      if (!res.success) {
        setAuthError(res.message);
        return;
      }
      onSuccess();
    }
  };

  return (
    <div className="p-6 space-y-4 text-xs">
      {/* Google Sign-In Option */}
      <button
        type="button"
        disabled={loading}
        onClick={handleGoogleClick}
        className="w-full py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-900 font-extrabold text-xs rounded-xl shadow-2xs flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin text-red-600" /> : <LogIn className="w-4 h-4 text-red-600" />}
        <span>Continue with Google Sign-In</span>
      </button>

      {/* Mode switch */}
      <div className="grid grid-cols-3 p-1 bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-semibold gap-1">
        <button
          type="button"
          onClick={() => {
            setAuthMode('guest');
            setAuthError('');
          }}
          className={`py-1.5 rounded-md transition-all font-bold ${
            authMode === 'guest' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Guest Mobile
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('login');
            setAuthError('');
          }}
          className={`py-1.5 rounded-md transition-all font-bold ${
            authMode === 'login' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Email Log In
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('signup');
            setAuthError('');
          }}
          className={`py-1.5 rounded-md transition-all font-bold ${
            authMode === 'signup' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Create Account
        </button>
      </div>

      {authError && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
          {authError}
        </div>
      )}

      {authMode === 'guest' ? (
        <form onSubmit={handleGuestSubmit} className="space-y-3.5">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-center gap-2 font-medium">
            <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Quick Guest Checkout — enter Name &amp; 10-digit Mobile to book your parts immediately.</span>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Full Name (आपका नाम) *</label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 text-xs focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">Mobile / WhatsApp Number *</label>
            <div className="flex items-stretch w-full bg-white border border-slate-300 rounded-lg overflow-hidden focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600">
              <span
                aria-hidden="true"
                className="inline-flex items-center gap-1.5 px-2.5 bg-slate-100 border-r border-slate-300 text-slate-800 font-mono font-bold text-xs select-none shrink-0"
              >
                <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>+91</span>
              </span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                value={guestPhone}
                onChange={(e) => setGuestPhone(extractIndianMobileDigits(e.target.value))}
                placeholder="10-digit mobile number"
                maxLength={14}
                className="w-full bg-white px-3 py-2 text-slate-900 text-xs font-mono focus:outline-none"
                required
              />
            </div>
            <p className="text-[10px] text-slate-500 mt-0.5">
              +91 fixed hai — sirf apna 10-digit mobile number dalein
            </p>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 transition-all"
          >
            <span>Continue to Delivery Details</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleAuthSubmit} className="space-y-3.5">
          {authMode === 'signup' && (
            <div>
              <label className="block text-slate-700 font-bold mb-1">Full Name (नाम)</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 text-xs focus:outline-none focus:border-red-600"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-slate-700 font-bold mb-1">Email ID (ईमेल आईडी) *</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                required
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-slate-700 font-bold">Password (पासवर्ड) *</label>
              {onOpenCustomerAuth && (
                <button
                  type="button"
                  onClick={onOpenCustomerAuth}
                  className="text-red-600 hover:text-red-700 hover:underline font-bold text-[11px]"
                >
                  Forgot Password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-black text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-1.5 transition-all"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{authMode === 'login' ? 'Log In & Proceed to Booking' : 'Create Account & Proceed'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}
    </div>
  );
};
