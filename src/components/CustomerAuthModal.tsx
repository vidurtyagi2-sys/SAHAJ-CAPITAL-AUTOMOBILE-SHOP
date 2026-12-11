import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { BrandLogo } from './BrandLogo';
import {
  X,
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Sparkles
} from 'lucide-react';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialMode?: 'login' | 'signup' | 'forgot';
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'login',
}) => {
  const {
    loginWithEmailPassword,
    signupWithEmailPassword,
    resetCustomerPassword,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot password flow states
  const [forgotStep, setForgotStep] = useState<'request' | 'verify' | 'new_password'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('7492');

  // Alert message
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  if (!isOpen) return null;

  const resetFormState = (newMode: 'login' | 'signup' | 'forgot') => {
    setMode(newMode);
    setFeedback(null);
    setForgotStep('request');
    setOtpCode('');
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    if (!password.trim() || password.length < 4) {
      setFeedback({ type: 'error', message: 'Password must be at least 4 characters long.' });
      return;
    }

    const res = loginWithEmailPassword(email, password);
    if (!res.success) {
      setFeedback({ type: 'error', message: res.message });
      return;
    }

    setFeedback({ type: 'success', message: 'Logged in successfully!' });
    setTimeout(() => {
      onClose();
      if (onSuccess) onSuccess();
    }, 600);
  };

  const handleSignup = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    if (!password.trim() || password.length < 4) {
      setFeedback({ type: 'error', message: 'Password must be at least 4 characters long.' });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', message: 'Passwords do not match (पासवर्ड मैच नहीं हो रहे).' });
      return;
    }

    const res = signupWithEmailPassword(email, password, name.trim() || undefined);
    if (!res.success) {
      setFeedback({ type: 'error', message: res.message });
      return;
    }

    setFeedback({
      type: 'success',
      message: 'Account created successfully! Logging you in now...'
    });

    setTimeout(() => {
      onClose();
      if (onSuccess) onSuccess();
    }, 800);
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!email.trim() || !email.includes('@')) {
      setFeedback({ type: 'error', message: 'Please enter your registered email address.' });
      return;
    }

    const code = Math.floor(1000 + Math.random() * 9000).toString();
    setGeneratedOtp(code);
    setForgotStep('verify');
    setFeedback({
      type: 'success',
      message: `Verification code sent to ${email}! Test OTP code is: ${code}`
    });
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (otpCode.trim() !== generatedOtp) {
      setFeedback({ type: 'error', message: 'Invalid OTP code. Please enter the correct code.' });
      return;
    }

    setFeedback({ type: 'success', message: 'Code verified! Now choose a new password.' });
    setForgotStep('new_password');
    setPassword('');
    setConfirmPassword('');
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!password.trim() || password.length < 4) {
      setFeedback({ type: 'error', message: 'New password must be at least 4 characters.' });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'error', message: 'Passwords do not match (पासवर्ड मैच नहीं हो रहे).' });
      return;
    }

    const res = resetCustomerPassword(email, password);
    if (!res.success) {
      setFeedback({ type: 'error', message: res.message });
      return;
    }

    setFeedback({
      type: 'success',
      message: 'Password successfully changed! Logging you in now...'
    });

    // Auto login
    setTimeout(() => {
      loginWithEmailPassword(email, password);
      onClose();
      if (onSuccess) onSuccess();
    }, 900);
  };

  // Quick 1-click login
  const handleQuickDemoLogin = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    const res = loginWithEmailPassword(demoEmail, demoPass);
    if (res.success) {
      setFeedback({ type: 'success', message: `Logged in as ${demoEmail}!` });
      setTimeout(() => {
        onClose();
        if (onSuccess) onSuccess();
      }, 500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-6">
        
        {/* Top Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <span>
                  {mode === 'login' && 'Customer Login'}
                  {mode === 'signup' && 'Create Customer Account'}
                  {mode === 'forgot' && 'Reset / Forget Password'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-500">
                {mode === 'login' && 'Log in with your Email ID & Password'}
                {mode === 'signup' && 'Sign up with only Email ID & Password'}
                {mode === 'forgot' && 'Reset your password with your Email ID'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher (Login vs Sign Up) */}
        {mode !== 'forgot' && (
          <div className="grid grid-cols-2 p-1.5 bg-slate-100 border-b border-slate-200 text-xs font-semibold">
            <button
              type="button"
              onClick={() => resetFormState('login')}
              className={`py-2 rounded-lg transition-all text-center font-bold ${
                mode === 'login'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Log In (लॉग इन)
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
              Create Account (नया खाता बनाएं)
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

        {/* VIEW 1: CUSTOMER LOGIN */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="p-5 sm:p-6 space-y-4 text-xs">
            {/* Email Field */}
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Email ID (ईमेल आईडी) *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-colors"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-700 font-bold">
                  Password (पासवर्ड) *
                </label>
                <button
                  type="button"
                  onClick={() => resetFormState('forgot')}
                  className="text-red-600 hover:text-red-700 hover:underline font-bold text-[11px] transition-colors"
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
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-colors"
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

            {/* Submit Button */}
            <button
              type="submit"
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20 active:scale-[0.99]"
            >
              <span>Log In & Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Switch to Signup */}
            <div className="text-center pt-2 border-t border-slate-200 text-[11px] text-slate-500">
              New to Sahaj Capital Automobile?{' '}
              <button
                type="button"
                onClick={() => resetFormState('signup')}
                className="text-red-600 hover:text-red-700 font-bold ml-1 hover:underline"
              >
                Create Account with Email & Password →
              </button>
            </div>
          </form>
        )}

        {/* VIEW 2: CREATE ACCOUNT */}
        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-900 flex items-center gap-2 font-medium">
              <Sparkles className="w-4 h-4 text-red-600 shrink-0" />
              <span>Khali Email ID aur Password create karke turant account banayein aur parts order karein!</span>
            </div>

            {/* Email Field */}
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Email ID (ईमेल आईडी) *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-colors"
                />
              </div>
            </div>

            {/* Create Password */}
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Create Password (नया पासवर्ड बनाएं) *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 4 characters password"
                  required
                  minLength={4}
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-colors"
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

            {/* Confirm Password */}
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                Confirm Password (पासवर्ड दोबारा दर्ज करें) *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  minLength={4}
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 transition-colors"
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

            {/* Optional Name */}
            <div>
              <label className="block text-slate-600 font-medium mb-1">
                Full Name / नाम <span className="text-[10px] text-slate-400">(Optional / ऐच्छिक)</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rahul Sharma / Vidur Tyagi"
                  className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-red-600 transition-colors"
                />
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20 active:scale-[0.99]"
            >
              <span>Create Account & Log In</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Switch to Login */}
            <div className="text-center pt-2 border-t border-slate-200 text-[11px] text-slate-500">
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => resetFormState('login')}
                className="text-red-600 hover:text-red-700 font-bold ml-1 hover:underline"
              >
                Log In (लॉगिन करें) →
              </button>
            </div>
          </form>
        )}

        {/* VIEW 3: FORGET PASSWORD FLOW */}
        {mode === 'forgot' && (
          <div className="p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-900 text-[11px] font-medium">
              <KeyRound className="w-4 h-4 text-red-600 shrink-0" />
              <span>Password Recovery: Enter your registered email to reset your password.</span>
            </div>

            {/* STEP 1: Enter Email & Request OTP */}
            {forgotStep === 'request' && (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Registered Email ID (रजिस्टर्ड ईमेल आईडी) *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="e.g. vidurtyagi2@gmail.com"
                      required
                      className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:border-red-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow"
                >
                  <span>Send Verification Code (OTP भेजें)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {/* STEP 2: Enter Verification Code */}
            {forgotStep === 'verify' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-700 font-bold">
                      Enter 4-Digit OTP Code *
                    </label>
                    <span className="text-[10px] bg-red-50 text-red-700 px-2 py-0.5 rounded font-mono font-bold border border-red-200">
                      Test OTP: {generatedOtp}
                    </span>
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder={`Enter code (e.g. ${generatedOtp})`}
                      maxLength={6}
                      required
                      className="w-full bg-white border border-slate-300 text-slate-900 font-mono text-center tracking-widest text-base rounded-xl py-2 focus:outline-none focus:border-red-600"
                    />
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    We sent a verification code to <span className="text-slate-900 font-mono font-bold">{email}</span>. You can click &apos;Auto-fill&apos; or type the code.
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpCode(generatedOtp)}
                    className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl border border-slate-300"
                  >
                    Auto-Fill Code ({generatedOtp})
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow"
                  >
                    Verify & Continue
                  </button>
                </div>
              </form>
            )}

            {/* STEP 3: Enter New Password */}
            {forgotStep === 'new_password' && (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    New Password (नया पासवर्ड) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter new password (min 4 chars)"
                      required
                      minLength={4}
                      className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600"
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
                  <label className="block text-slate-700 font-bold mb-1">
                    Confirm New Password (नया पासवर्ड दोबारा लिखें) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      required
                      minLength={4}
                      className="w-full bg-white border border-slate-300 text-slate-900 rounded-xl pl-9 pr-10 py-2.5 text-xs focus:outline-none focus:border-red-600"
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
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 shadow"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Update Password & Log In</span>
                </button>
              </form>
            )}

            {/* Back to Login Link */}
            <div className="text-center pt-2 border-t border-slate-200 text-[11px]">
              <button
                type="button"
                onClick={() => resetFormState('login')}
                className="text-slate-500 hover:text-slate-900 font-semibold flex items-center justify-center gap-1 mx-auto"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Back to Login (लॉगिन पर वापस जाएं)</span>
              </button>
            </div>
          </div>
        )}

        {/* 1-Click Demo Accounts for Easy Testing */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 text-center">
          <p className="text-[11px] text-slate-500 mb-2 font-semibold">⚡ 1-Click Fast Customer Login for Testing:</p>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              type="button"
              onClick={() => handleQuickDemoLogin('vidurtyagi2@gmail.com', 'password123')}
              className="px-2.5 py-1.5 bg-white hover:bg-red-50 text-red-700 rounded-lg text-[10px] border border-red-200 font-mono font-bold transition-colors shadow-2xs"
            >
              🔑 vidurtyagi2@gmail.com
            </button>
            <button
              type="button"
              onClick={() => handleQuickDemoLogin('rahul@customer.in', 'password123')}
              className="px-2.5 py-1.5 bg-white hover:bg-red-50 text-red-700 rounded-lg text-[10px] border border-red-200 font-mono font-bold transition-colors shadow-2xs"
            >
              🔑 rahul@customer.in
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
