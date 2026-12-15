import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import { extractIndianMobileDigits } from '../utils/orderWebhook';
import {
  X,
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  Phone,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  LogIn,
  Loader2,
  Smartphone,
} from 'lucide-react';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialMode?: 'login' | 'signup' | 'forgot' | 'guest';
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'login',
}) => {
  const {
    signInFirebaseWithGoogle,
    signInFirebaseWithEmailPassword,
    signUpFirebaseWithEmailPassword,
    sendFirebasePasswordReset,
    loginWithEmailPassword,
    signupWithEmailPassword,
    resetCustomerPassword,
    loginCustomer,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot' | 'guest'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  if (!isOpen) return null;

  const resetFormState = (newMode: 'login' | 'signup' | 'forgot' | 'guest') => {
    setMode(newMode);
    setFeedback(null);
  };

  const finishAuth = (message: string) => {
    setFeedback({ type: 'success', message });
    setTimeout(() => {
      onClose();
      if (onSuccess) onSuccess();
    }, 450);
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setFeedback(null);
    const res = await signInFirebaseWithGoogle();
    setLoading(false);
    if (!res.success) {
      setFeedback({ type: 'error', message: res.error || 'Google Sign-In failed. Please try again.' });
      return;
    }
    finishAuth('Signed in with Google successfully!');
  };

  const handleGuestMobileCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const cleanPhone = extractIndianMobileDigits(guestPhone);
    if (!guestName.trim() || guestName.trim().length < 2) {
      setFeedback({ type: 'error', message: 'Please enter your full name (कम से कम 2 अक्षर).' });
      return;
    }
    if (cleanPhone.length !== 10) {
      setFeedback({ type: 'error', message: 'Please enter a valid 10-digit Indian mobile number.' });
      return;
    }

    const formatted = `+91 ${cleanPhone}`;
    loginCustomer({
      name: guestName.trim(),
      phone: formatted,
    });
    finishAuth('Continuing as Guest with Mobile Checkout!');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    if (!password.trim() || password.length < 6) {
      // Allow 4+ chars if matching an older local customer account
      if (password.trim().length < 4) {
        setFeedback({ type: 'error', message: 'Password must be at least 6 characters long.' });
        return;
      }
    }

    setLoading(true);
    // 1. Try Firebase Email/Password authentication first
    const fbRes = await signInFirebaseWithEmailPassword(email, password);
    if (fbRes.success) {
      setLoading(false);
      finishAuth('Logged in successfully!');
      return;
    }

    // 2. Fallback to local customer accounts if Email/Password isn't enabled in Firebase Console yet
    const localRes = loginWithEmailPassword(email, password);
    setLoading(false);
    if (localRes.success) {
      finishAuth('Logged in successfully!');
      return;
    }

    setFeedback({
      type: 'error',
      message: fbRes.error || localRes.message || 'Incorrect email or password.',
    });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    if (!password.trim() || password.length < 6) {
      setFeedback({ type: 'error', message: 'Password must be at least 6 characters long.' });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', message: 'Passwords do not match (पासवर्ड मैच नहीं हो रहे).' });
      return;
    }

    setLoading(true);
    const fbRes = await signUpFirebaseWithEmailPassword(email, password, name.trim() || undefined);
    if (fbRes.success) {
      setLoading(false);
      finishAuth('Account created successfully! Welcome to Sahaj Capital Automobile.');
      return;
    }

    // Graceful fallback when Email/Password provider is not yet enabled in Firebase Console
    if (fbRes.error?.toLowerCase().includes('not yet enabled')) {
      const localRes = signupWithEmailPassword(email, password, name.trim() || undefined);
      setLoading(false);
      if (localRes.success) {
        finishAuth('Account created successfully! Logging you in now...');
        return;
      }
      setFeedback({ type: 'error', message: localRes.message });
      return;
    }

    setLoading(false);
    setFeedback({ type: 'error', message: fbRes.error || 'Unable to create account.' });
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter your registered email address.' });
      return;
    }

    setLoading(true);
    const fbRes = await sendFirebasePasswordReset(email);
    setLoading(false);

    if (fbRes.success) {
      setFeedback({
        type: 'success',
        message: `Password reset email sent to ${email.trim()}. Please check your inbox and spam folder.`,
      });
      return;
    }

    // If user only has a local account and Firebase reset is unavailable, allow direct reset guidance
    if (password.trim().length >= 6 && password === confirmPassword) {
      const localRes = resetCustomerPassword(email, password);
      if (localRes.success) {
        setFeedback({ type: 'success', message: localRes.message });
        return;
      }
    }

    setFeedback({
      type: 'error',
      message: fbRes.error || 'Unable to send reset link. Please try Google Sign-In or Guest Mobile Checkout.',
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {mode === 'login' && 'Customer Sign In'}
                {mode === 'signup' && 'Create Customer Account'}
                {mode === 'guest' && 'Guest Mobile Checkout'}
                {mode === 'forgot' && 'Reset Password'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {mode === 'login' && 'Sign in with Google, Email/Password, or Mobile'}
                {mode === 'signup' && 'Create your account to track all bike part orders'}
                {mode === 'guest' && 'Fast checkout using only Name & Mobile Number'}
                {mode === 'forgot' && 'Get a password reset link on your email'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer sign-in dialog"
            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        {mode !== 'forgot' && (
          <div className="grid grid-cols-3 p-1.5 bg-slate-100 border-b border-slate-200 text-[11px] font-semibold gap-1">
            <button
              type="button"
              onClick={() => resetFormState('login')}
              className={`py-2 rounded-lg transition-all text-center font-bold ${
                mode === 'login'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => resetFormState('signup')}
              className={`py-2 rounded-lg transition-all text-center font-bold ${
                mode === 'signup'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => resetFormState('guest')}
              className={`py-2 rounded-lg transition-all text-center font-bold ${
                mode === 'guest'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Guest Mobile
            </button>
          </div>
        )}

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`mx-5 mt-4 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-medium'
                : 'bg-rose-50 border-rose-200 text-rose-800 font-medium'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            )}
            <div className="flex-1">{feedback.message}</div>
          </div>
        )}

        {/* Google Sign-In Quick Button (shown on Login & Signup) */}
        {(mode === 'login' || mode === 'signup') && (
          <div className="px-5 sm:px-6 pt-5 pb-1">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-900 font-extrabold text-xs rounded-xl shadow-2xs flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin text-red-600" /> : <LogIn className="w-4 h-4 text-red-600" />}
              <span>Continue with Google</span>
            </button>

            <div className="relative flex items-center pt-4">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Or with Email &amp; Password
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          </div>
        )}

        {/* VIEW 1: CUSTOMER LOGIN */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="p-5 sm:px-6 sm:pb-6 pt-3 space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Email ID (ईमेल आईडी) *</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 font-bold">Password (पासवर्ड) *</label>
                <button
                  type="button"
                  onClick={() => resetFormState('forgot')}
                  className="text-red-600 hover:text-red-700 hover:underline font-bold text-[11px]"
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
                  placeholder="Enter your password"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-800"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Log In &amp; Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="text-center pt-2 border-t border-slate-200 text-[11px] text-slate-500">
              Don&apos;t want an account?{' '}
              <button
                type="button"
                onClick={() => resetFormState('guest')}
                className="text-emerald-700 hover:text-emerald-800 font-bold hover:underline"
              >
                Continue with Guest Mobile Checkout →
              </button>
            </div>
          </form>
        )}

        {/* VIEW 2: CREATE ACCOUNT */}
        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="p-5 sm:px-6 sm:pb-6 pt-3 space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-700 font-bold mb-1">Full Name (नाम)</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Email ID (ईमेल आईडी) *</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Create Password *</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  minLength={6}
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-800"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Confirm Password *</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  minLength={6}
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-800"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Create Account &amp; Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* VIEW 3: GUEST MOBILE CHECKOUT */}
        {mode === 'guest' && (
          <form onSubmit={handleGuestMobileCheckout} className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-start gap-2 font-medium">
              <Smartphone className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Order motorcycle spare parts quickly with just your <strong>Name &amp; Mobile Number</strong> — no password required!
              </span>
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
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Mobile / WhatsApp Number *</label>
              <div className="flex items-stretch w-full bg-white border border-slate-300 rounded-xl overflow-hidden focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600">
                <span
                  aria-hidden="true"
                  className="inline-flex items-center gap-1.5 px-3 bg-slate-100 border-r border-slate-300 text-slate-800 font-mono font-bold text-xs select-none shrink-0"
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
                  required
                  className="w-full bg-white text-slate-900 px-3 py-2.5 text-xs font-mono focus:outline-none"
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-0.5">
                +91 fixed hai — sirf apna 10-digit mobile number dalein
              </p>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20"
            >
              <span>Continue as Guest</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* VIEW 4: FORGOT PASSWORD */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-900 text-[11px] font-medium">
              <KeyRound className="w-4 h-4 text-red-600 shrink-0" />
              <span>Enter your registered email address to receive a Firebase password reset link.</span>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">Registered Email ID *</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your registered email"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Send Password Reset Email</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="text-center pt-2 border-t border-slate-200 text-[11px]">
              <button
                type="button"
                onClick={() => resetFormState('login')}
                className="text-slate-500 hover:text-slate-900 font-semibold flex items-center justify-center gap-1 mx-auto"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Back to Sign In</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
