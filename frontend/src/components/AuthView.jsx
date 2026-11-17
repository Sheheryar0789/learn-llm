import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, ArrowLeft, Check, AlertCircle, ShieldCheck, KeyRound, Loader2 } from 'lucide-react';
import { resetPasswordForEmail } from '../utils/supabase';

const EMAIL_REGEX = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/;

export default function AuthView({ 
  onLogin, 
  onSignUp, 
  onGoogleAuth,
  API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000',
  initialMode = 'login',
  initialResetToken = '',
  initialEmail = ''
}) {
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup' | 'reset' | 'reset-sent' | 'reset-password' | 'confirm-email'
  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken || '');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [isGoogleError, setIsGoogleError] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [confirmPasswordTouched, setConfirmPasswordTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
    if (initialResetToken) setResetToken(initialResetToken);
    if (initialEmail) setEmail(initialEmail);
  }, [initialMode, initialResetToken, initialEmail]);

  // Email format validation
  const isEmailValid = EMAIL_REGEX.test(email.trim());
  const showEmailError = emailTouched && (!email.trim() || !isEmailValid);
  const emailErrorText = !email.trim() ? 'Enter your email' : 'Please enter a valid email address (e.g. name@domain.com)';

  // Password attribute validation
  const passCriteria = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[!@#$%^&*(),.?":{}|<>\-_=+~`[\]/\\]/.test(password)
  };
  const isPasswordStrong = Object.values(passCriteria).every(Boolean);
  const showPasswordError = passwordTouched && (!password || ((mode === 'signup' || mode === 'reset-password') && !isPasswordStrong));

  const handleModeSwitch = (newMode) => {
    setMode(newMode);
    setErrorMsg('');
    setSuccessNotice('');
    setIsGoogleError(false);
    setEmailTouched(false);
    setPasswordTouched(false);
    setConfirmPasswordTouched(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setEmailTouched(true);
    setPasswordTouched(true);
    setErrorMsg('');
    setSuccessNotice('');
    setIsGoogleError(false);

    // 1. FORGOT PASSWORD REQUEST
    if (mode === 'reset') {
      if (!email.trim() || !isEmailValid) {
        setErrorMsg('Please enter a valid email address to receive password reset instructions.');
        return;
      }
      setIsSubmitting(true);
      setErrorMsg('');
      setIsGoogleError(false);

      try {
        // Step 1: Check if the email exists on the server BEFORE sending any reset email
        const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() })
        });
        const data = await res.json();
        if (!res.ok) {
          const detail = data.detail || 'Could not process password recovery.';
          setErrorMsg(detail);
          if (detail.includes('Google') || data.is_google_user) {
            setIsGoogleError(true);
          }
          return;
        }

        // Step 2: Account exists! Now trigger password reset email via Supabase
        try {
          await resetPasswordForEmail(email.trim());
        } catch (suErr) {
          console.warn("Supabase client reset notice:", suErr?.message);
        }

        if (data.reset_token) {
          setResetToken(data.reset_token);
        }
        setMode('reset-sent');
      } catch (err) {
        setErrorMsg('Network error: Could not reach authentication server.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // 2. RESET PASSWORD CONFIRMATION
    if (mode === 'reset-password') {
      setConfirmPasswordTouched(true);
      if (!isPasswordStrong) {
        setErrorMsg('Please ensure your new password satisfies all 5 security attributes below.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please verify both fields.');
        return;
      }
      if (!resetToken) {
        setErrorMsg('Recovery token is missing or expired. Please request a new reset link.');
        return;
      }

      setIsSubmitting(true);
      try {
        // If Supabase session is active (e.g. from password recovery email), update Supabase password
        try {
          const { error: suErr } = await supabase.auth.updateUser({ password });
          if (suErr) console.warn("Supabase updateUser notice:", suErr.message);
        } catch (e) {}

        // Also update local DataStore password if token is a standard backend token
        if (resetToken && resetToken !== 'supabase-recovery') {
          const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: email.trim(),
              token: resetToken,
              new_password: password
            })
          });
          const data = await res.json();
          if (!res.ok) {
            setErrorMsg(data.detail || 'Failed to update password.');
            return;
          }
        }

        setSuccessNotice('Your password has been successfully reset! Redirecting to sign in...');
        setTimeout(() => {
          setMode('login');
          setPassword('');
          setConfirmPassword('');
          setErrorMsg('');
          setSuccessNotice('');
        }, 1800);
      } catch (err) {
        setErrorMsg('Network error: Could not reset password.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // 3. LOGIN & SIGNUP
    if (!email.trim() || !password) return;

    if (!isEmailValid) {
      setErrorMsg('Please provide a valid email address (e.g. name@domain.com).');
      return;
    }

    if (mode === 'signup' && !isPasswordStrong) {
      setErrorMsg('Please ensure your password satisfies all 5 security attributes below.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await onLogin(email.trim(), password);
        if (!res.success) {
          const err = res.error || 'Email or password is incorrect. Please try again.';
          setErrorMsg(err);
          if (err.includes('Google') || res.is_google_user) {
            setIsGoogleError(true);
          }
        }
      } else if (mode === 'signup') {
        const res = await onSignUp(email.trim(), password, fullName);
        if (!res.success) {
          setErrorMsg(res.error || 'Sign up failed.');
        } else {
          setMode('confirm-email');
        }
      }
    } catch (err) {
      setErrorMsg('Email or password is incorrect. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white flex flex-col lg:flex-row font-sans">
      {/* Left Column: Hero Showcase */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 lg:p-16 border-r border-[#e4e3df] bg-white select-none">
        {/* Brand Header */}
        <div className="flex items-center gap-2.5">
          <img
            src="/app-icon-1x.png"
            srcSet="/app-icon-1x.png 1x, /app-icon-2x.png 2x"
            alt="Sensei"
            className="size-7 rounded-lg object-contain shadow-2xs border border-[#e4e3df]/60"
          />
          <span className="text-lg font-semibold text-[#1a1a1a] tracking-tight">Sensei</span>
        </div>

        {/* Hero Center Text */}
        <div className="max-w-md my-auto">
          <h1 className="text-4xl lg:text-[44px] font-semibold text-[#1a1a1a] tracking-tight leading-[1.15]">
            Study from your own material.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#5f5f5b]">
            Upload a reading, get a clear summary, ask questions answered only from its pages, and review with flashcards.
          </p>

          <div className="mt-12 flex flex-col gap-4 text-sm text-[#5f5f5b]">
            <div className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-[#2b5747]" />
              <span>Multi-document synthesized summarization</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-[#2b5747]" />
              <span>Grounded QA tutor with verbatim citations</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="size-2 rounded-full bg-[#2b5747]" />
              <span>Instant flashcards & interactive adaptive quizzes</span>
            </div>
          </div>
        </div>

        {/* Footer Note */}
        <div className="text-xs text-[#888888]">
          Grounded strictly in retrieved context.
        </div>
      </div>

      {/* Right Column: Authentication Card Forms */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-[#fafafa]">
        <div className="w-full max-w-[400px]">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-2.5 mb-8 lg:hidden">
            <img
              src="/app-icon-1x.png"
              srcSet="/app-icon-1x.png 1x, /app-icon-2x.png 2x"
              alt="Sensei"
              className="size-7 rounded-lg object-contain shadow-2xs border border-[#e4e3df]/60"
            />
            <span className="text-lg font-semibold text-[#1a1a1a] tracking-tight">Sensei</span>
          </div>

          {/* MODE: CONFIRM EMAIL */}
          {mode === 'confirm-email' ? (
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => handleModeSwitch('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <div className="size-12 rounded-xl bg-[#e8efeb] border border-[#2b5747]/20 flex items-center justify-center text-[#2b5747] mb-3">
                  <ShieldCheck className="size-6 text-[#2b5747]" />
                </div>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  Confirm your email
                </h2>
                <p className="mt-2 text-sm text-[#5f5f5b] leading-relaxed">
                  We've sent a verification link to <span className="font-semibold text-[#1a1a1a]">{email}</span>. Please check your inbox and click the link to activate your account.
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('login')}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center"
                >
                  Sign in to your account
                </button>
              </div>
            </div>
          ) : mode === 'reset-sent' ? (
            /* MODE: RESET LINK READY / SENT */
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => handleModeSwitch('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <div className="size-12 rounded-xl bg-[#e8efeb] border border-[#2b5747]/20 flex items-center justify-center text-[#2b5747] mb-3">
                  <KeyRound className="size-6 text-[#2b5747]" />
                </div>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  Reset link ready
                </h2>
                <p className="mt-2 text-sm text-[#5f5f5b] leading-relaxed">
                  We verified your account for <span className="font-semibold text-[#1a1a1a]">{email}</span>. You can now set your new password directly below.
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('reset-password')}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                >
                  <span>Set New Password Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('login')}
                  className="w-full h-10 border border-[#e4e3df] hover:bg-[#f5f5f3] text-[#1a1a1a] rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center"
                >
                  Back to sign in
                </button>
              </div>
            </div>
          ) : mode === 'reset-password' ? (
            /* MODE: SET NEW PASSWORD */
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => handleModeSwitch('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  Set new password
                </h2>
                <p className="mt-1.5 text-sm text-[#5f5f5b]">
                  Create a new password for <span className="font-semibold text-[#1a1a1a]">{email || 'your account'}</span>.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-lg bg-[#fcf2f2] border border-[#f5c6c6] text-xs text-[#b91c1c] leading-relaxed flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b91c1c]" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successNotice && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 leading-relaxed flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successNotice}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {/* New Password Field */}
                <div>
                  <label className="text-xs font-semibold text-[#1a1a1a] mb-1.5 block">
                    New password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onBlur={() => setPasswordTouched(true)}
                      placeholder="••••••••"
                      className={`w-full h-10 pl-3 pr-10 bg-white border rounded-lg text-sm text-[#1a1a1a] focus:outline-none transition-colors ${
                        showPasswordError 
                          ? 'border-[#b91c1c] focus:border-[#b91c1c]' 
                          : 'border-[#e4e3df] focus:border-[#2e5e4e]'
                      }`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-[#888888] hover:text-[#1a1a1a] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password Field */}
                <div>
                  <label className="text-xs font-semibold text-[#1a1a1a] mb-1.5 block">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      onBlur={() => setConfirmPasswordTouched(true)}
                      placeholder="••••••••"
                      className={`w-full h-10 pl-3 pr-10 bg-white border rounded-lg text-sm text-[#1a1a1a] focus:outline-none transition-colors ${
                        confirmPasswordTouched && password !== confirmPassword
                          ? 'border-[#b91c1c] focus:border-[#b91c1c]' 
                          : 'border-[#e4e3df] focus:border-[#2e5e4e]'
                      }`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-2.5 text-[#888888] hover:text-[#1a1a1a] transition-colors cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPasswordTouched && confirmPassword && (
                    <p className={`mt-1 text-xs ${password === confirmPassword ? 'text-[#2b5747]' : 'text-[#b91c1c]'}`}>
                      {password === confirmPassword ? '✓ Passwords match' : 'Passwords do not match'}
                    </p>
                  )}
                </div>

                {/* 5-Attribute Password Requirements Checklist */}
                <div className="p-3 rounded-lg bg-[#f5f5f3] border border-[#e4e3df] text-[11px] space-y-1.5">
                  <div className="font-semibold text-[#1a1a1a] flex items-center gap-1.5 mb-1 text-xs">
                    <ShieldCheck className="size-3.5 text-[#2b5747]" />
                    <span>Password Requirements:</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[#5f5f5b]">
                    <span className={`flex items-center gap-1.5 ${passCriteria.length ? 'text-[#2b5747] font-semibold' : ''}`}>
                      <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.length ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                      <span>At least 8 characters</span>
                    </span>
                    <span className={`flex items-center gap-1.5 ${passCriteria.uppercase ? 'text-[#2b5747] font-semibold' : ''}`}>
                      <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.uppercase ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                      <span>1 uppercase letter (A-Z)</span>
                    </span>
                    <span className={`flex items-center gap-1.5 ${passCriteria.lowercase ? 'text-[#2b5747] font-semibold' : ''}`}>
                      <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.lowercase ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                      <span>1 lowercase letter (a-z)</span>
                    </span>
                    <span className={`flex items-center gap-1.5 ${passCriteria.number ? 'text-[#2b5747] font-semibold' : ''}`}>
                      <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.number ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                      <span>1 numeric digit (0-9)</span>
                    </span>
                    <span className={`flex items-center gap-1.5 ${passCriteria.special ? 'text-[#2b5747] font-semibold' : ''} sm:col-span-2`}>
                      <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.special ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                      <span>1 special symbol (!@#$%^&*...)</span>
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !isPasswordStrong || password !== confirmPassword}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors cursor-pointer mt-2 flex items-center justify-center gap-2 shadow-xs"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Updating password...</span>
                    </>
                  ) : (
                    <span>Save New Password</span>
                  )}
                </button>
              </form>
            </div>
          ) : mode === 'reset' ? (
            /* MODE: FORGOT PASSWORD (REQUEST RESET LINK) */
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => handleModeSwitch('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  Reset your password
                </h2>
                <p className="mt-1.5 text-sm text-[#5f5f5b]">
                  Enter your email address and we'll verify your account to send recovery instructions.
                </p>
              </div>

              {/* Error Callout Banner */}
              {errorMsg && (
                <div className="p-3.5 rounded-lg bg-[#fcf2f2] border border-[#f5c6c6] text-xs text-[#b91c1c] leading-relaxed flex flex-col gap-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b91c1c]" />
                    <span>{errorMsg}</span>
                  </div>
                  {isGoogleError && (
                    <button
                      type="button"
                      onClick={onGoogleAuth}
                      className="h-8 px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white font-medium rounded-md flex items-center justify-center gap-2 self-start cursor-pointer shadow-xs transition-colors text-xs"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                        <path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                      <span>Sign in with Google</span>
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div>
                  <label className="text-xs font-semibold text-[#1a1a1a] mb-1.5 block">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setEmailTouched(true)}
                    placeholder="maya.okafor@university.edu"
                    className={`w-full h-10 px-3 bg-white border rounded-lg text-sm text-[#1a1a1a] focus:outline-none transition-colors ${
                      showEmailError 
                        ? 'border-[#b91c1c] focus:border-[#b91c1c]' 
                        : 'border-[#e4e3df] focus:border-[#2e5e4e]'
                    }`}
                    required
                  />
                  {showEmailError && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{emailErrorText}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !email.trim() || !isEmailValid}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors cursor-pointer mt-2 flex items-center justify-center gap-2 shadow-xs"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying account...</span>
                    </>
                  ) : (
                    <span>Send Reset Link</span>
                  )}
                </button>
              </form>
            </div>
          ) : (
            /* MODE: SIGN IN & CREATE ACCOUNT VIEW */
            <>
              {/* Header */}
              <div>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  {mode === 'login' ? 'Sign in' : 'Create an account'}
                </h2>
                <p className="mt-1.5 text-sm text-[#5f5f5b]">
                  {mode === 'login' 
                    ? 'Welcome back. Pick up where you left off.' 
                    : 'Start studying from your own material.'}
                </p>
              </div>

              {/* Google OAuth Button */}
              <div className="mt-6">
                <button
                  type="button"
                  onClick={onGoogleAuth}
                  className="w-full h-11 bg-white border border-[#e4e3df] rounded-lg flex items-center justify-center gap-3 text-sm font-medium text-[#1a1a1a] hover:bg-[#f5f5f3] transition-colors shadow-xs cursor-pointer"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </div>

              {/* Divider */}
              <div className="relative flex items-center justify-center my-4">
                <div className="w-full border-t border-[#e4e3df]" />
                <span className="absolute bg-[#fafafa] px-3 text-xs text-[#888888]">or</span>
              </div>

              {/* Error Callout Banner */}
              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-lg bg-[#fcf2f2] border border-[#f5c6c6] text-xs text-[#b91c1c] leading-relaxed flex flex-col gap-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#b91c1c]" />
                    <span>{errorMsg}</span>
                  </div>
                  {isGoogleError && (
                    <button
                      type="button"
                      onClick={onGoogleAuth}
                      className="h-8 px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white font-medium rounded-md flex items-center justify-center gap-2 self-start cursor-pointer shadow-xs transition-colors text-xs"
                    >
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                        <path fill="#ffffff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#ffffff" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#ffffff" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#ffffff" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                      <span>Sign in with Google instead</span>
                    </button>
                  )}
                </div>
              )}

              {/* Form */}
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {mode === 'signup' && (
                  <div>
                    <label className="text-xs font-semibold text-[#1a1a1a] mb-1.5 block">
                      Full name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Maya Okafor"
                      className="w-full h-10 px-3 bg-white border border-[#e4e3df] rounded-lg text-sm text-[#1a1a1a] focus:outline-none focus:border-[#2e5e4e]"
                      required
                    />
                  </div>
                )}

                {/* Email Field */}
                <div>
                  <label className="text-xs font-semibold text-[#1a1a1a] mb-1.5 block">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setEmailTouched(true)}
                    placeholder="maya.okafor@university.edu"
                    className={`w-full h-10 px-3 bg-white border rounded-lg text-sm text-[#1a1a1a] focus:outline-none transition-colors ${
                      showEmailError 
                        ? 'border-[#b91c1c] focus:border-[#b91c1c]' 
                        : 'border-[#e4e3df] focus:border-[#2e5e4e]'
                    }`}
                  />
                  {showEmailError && (
                    <p className="mt-1 text-xs text-[#b91c1c]">{emailErrorText}</p>
                  )}
                </div>

                {/* Password Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#1a1a1a]">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => handleModeSwitch('reset')}
                        className="text-xs font-medium text-[#2e5e4e] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onBlur={() => setPasswordTouched(true)}
                      className={`w-full h-10 pl-3 pr-10 bg-white border rounded-lg text-sm text-[#1a1a1a] focus:outline-none transition-colors ${
                        showPasswordError 
                          ? 'border-[#b91c1c] focus:border-[#b91c1c]' 
                          : 'border-[#e4e3df] focus:border-[#2e5e4e]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-[#888888] hover:text-[#1a1a1a] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {showPasswordError && (
                    <p className="mt-1 text-xs text-[#b91c1c]">
                      {mode === 'signup' ? 'Password must satisfy all security requirements below' : 'Enter your password'}
                    </p>
                  )}

                  {/* Strong Password Criteria Checklist (Sign Up Mode) */}
                  {mode === 'signup' && (
                    <div className="mt-2.5 p-3 rounded-lg bg-[#f5f5f3] border border-[#e4e3df] text-[11px] space-y-1.5">
                      <div className="font-semibold text-[#1a1a1a] flex items-center gap-1.5 mb-1 text-xs">
                        <ShieldCheck className="size-3.5 text-[#2b5747]" />
                        <span>Password Requirements:</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[#5f5f5b]">
                        <span className={`flex items-center gap-1.5 ${passCriteria.length ? 'text-[#2b5747] font-semibold' : ''}`}>
                          <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.length ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                          <span>At least 8 characters</span>
                        </span>
                        <span className={`flex items-center gap-1.5 ${passCriteria.uppercase ? 'text-[#2b5747] font-semibold' : ''}`}>
                          <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.uppercase ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                          <span>1 uppercase letter (A-Z)</span>
                        </span>
                        <span className={`flex items-center gap-1.5 ${passCriteria.lowercase ? 'text-[#2b5747] font-semibold' : ''}`}>
                          <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.lowercase ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                          <span>1 lowercase letter (a-z)</span>
                        </span>
                        <span className={`flex items-center gap-1.5 ${passCriteria.number ? 'text-[#2b5747] font-semibold' : ''}`}>
                          <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.number ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                          <span>1 numeric digit (0-9)</span>
                        </span>
                        <span className={`flex items-center gap-1.5 ${passCriteria.special ? 'text-[#2b5747] font-semibold' : ''} sm:col-span-2`}>
                          <span className={`size-3.5 rounded-full flex items-center justify-center text-[9px] ${passCriteria.special ? 'bg-[#2b5747] text-white' : 'bg-[#e4e3df] text-[#888888]'}`}>✓</span>
                          <span>1 special symbol (!@#$%^&*...)</span>
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting || (mode === 'signup' && (!isEmailValid || !isPasswordStrong))}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer mt-2 flex items-center justify-center disabled:opacity-50 gap-2 shadow-xs"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : mode === 'login' ? (
                    'Sign in'
                  ) : (
                    'Create account'
                  )}
                </button>
              </form>

              {/* Mode Switcher */}
              <div className="flex flex-col items-center gap-3 text-xs text-[#5f5f5b] mt-5">
                {mode === 'login' ? (
                  <span>
                    New to Sensei?{' '}
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('signup')}
                      className="font-medium text-[#2e5e4e] hover:underline cursor-pointer"
                    >
                      Create an account
                    </button>
                  </span>
                ) : (
                  <span>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('login')}
                      className="font-medium text-[#2e5e4e] hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
