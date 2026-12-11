import React, { useState } from 'react';
import { Mail, Lock, ArrowRight } from 'lucide-react';

interface CheckoutAuthStepProps {
  onQuickCustomerLogin: () => void;
  loginWithEmailPassword: (email: string, password: string) => { success: boolean; message: string };
  signupWithEmailPassword: (email: string, password: string) => { success: boolean; message: string };
  onSuccess: () => void;
  onOpenCustomerAuth?: () => void;
}

export const CheckoutAuthStep: React.FC<CheckoutAuthStepProps> = ({
  onQuickCustomerLogin,
  loginWithEmailPassword,
  signupWithEmailPassword,
  onSuccess,
  onOpenCustomerAuth,
}) => {
  const [authEmail, setAuthEmail] = useState('vidurtyagi2@gmail.com');
  const [authPassword, setAuthPassword] = useState('password123');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authError, setAuthError] = useState('');

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!authEmail.trim() || !authEmail.includes('@')) {
      setAuthError('Valid email address required (सही ईमेल आईडी डालें)');
      return;
    }
    if (!authPassword.trim() || authPassword.length < 4) {
      setAuthError('Password must be at least 4 characters');
      return;
    }

    if (authMode === 'login') {
      const res = loginWithEmailPassword(authEmail, authPassword);
      if (!res.success) {
        setAuthError(res.message);
        return;
      }
      onSuccess();
    } else {
      const res = signupWithEmailPassword(authEmail, authPassword);
      if (!res.success) {
        setAuthError(res.message);
        return;
      }
      onSuccess();
    }
  };

  return (
    <div className="p-6 space-y-4 text-xs">
      {/* Quick 1-Click Login Card */}
      <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between">
        <div>
          <span className="font-extrabold text-red-900 text-xs block">⚡ 1-Click Fast Customer Login</span>
          <span className="text-slate-600 text-[11px]">Continue as Vidur Tyagi (095489 84717)</span>
        </div>
        <button
          type="button"
          onClick={onQuickCustomerLogin}
          className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs rounded-lg shadow-sm transition-colors"
        >
          1-Click Login
        </button>
      </div>

      {/* Mode switch */}
      <div className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold">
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
          Log In (लॉग इन)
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
          Create Account (खाता बनाएं)
        </button>
      </div>

      {authError && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
          {authError}
        </div>
      )}

      <form onSubmit={handleAuthSubmit} className="space-y-3.5">
        <div>
          <label className="block text-slate-700 font-bold mb-1">Email ID (ईमेल आईडी) *</label>
          <div className="relative">
            <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="name@example.com"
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
              placeholder="Enter password (min 4 chars)"
              className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-slate-900 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl shadow-md shadow-red-600/20 flex items-center justify-center gap-1.5 transition-all"
        >
          <span>{authMode === 'login' ? 'Log In & Proceed to Booking' : 'Create Account & Proceed'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
