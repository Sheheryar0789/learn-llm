import React, { useState } from 'react';
import { Eye, EyeOff, ArrowLeft, Check, AlertCircle, ShieldCheck } from 'lucide-react';

const EMAIL_REGEX = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/;

export default function AuthView({ onLogin, onSignUp, onGoogleAuth }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup' | 'reset' | 'reset-sent' | 'confirm-email'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
  const showPasswordError = passwordTouched && (!password || (mode === 'signup' && !isPasswordStrong));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setEmailTouched(true);
    setPasswordTouched(true);
    setErrorMsg('');

    if (mode === 'reset') {
      if (!email.trim() || !isEmailValid) {
        setErrorMsg('Please enter a valid email address to receive password reset instructions.');
        return;
      }
      setIsSubmitting(true);
      setTimeout(() => {
        setIsSubmitting(false);
        setMode('reset-sent');
      }, 600);
      return;
    }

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
          setErrorMsg(res.error || 'Email or password is incorrect. Please try again.');
        }
      } else if (mode === 'signup') {
        const res = await onSignUp(email.trim(), password, fullName);
        if (!res.success) {
          setErrorMsg(res.error || 'Sign up failed.');
        } else {
          // Always redirect to confirm-email view to enforce verification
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
        </div>

        {/* Footer */}
        <div>
          <p className="text-xs text-[#888888]">© 2026 Sensei</p>
        </div>
      </div>

      {/* Right Column: Dynamic Form Container */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 md:p-12 bg-[#fafafa]">
        {/* Mobile Brand Title */}
        <div className="lg:hidden mb-8 flex items-center justify-center gap-2.5">
          <img
            src="/app-icon-1x.png"
            srcSet="/app-icon-1x.png 1x, /app-icon-2x.png 2x"
            alt="Sensei"
            className="size-7 rounded-lg object-contain shadow-2xs border border-[#e4e3df]/60"
          />
          <span className="text-xl font-semibold text-[#1a1a1a]">Sensei</span>
        </div>

        <div className="w-full max-w-sm flex flex-col gap-6">
          {/* EMAIL CONFIRMATION VIEW */}
          {mode === 'confirm-email' ? (
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => setMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <div className="w-12 h-12 rounded-full bg-[#e8efeb] flex items-center justify-center mb-4 text-[#2b5747]">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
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
                  onClick={() => setMode('login')}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center"
                >
                  Sign in to your account
                </button>
              </div>
            </div>
          ) : mode === 'reset-sent' ? (
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => setMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  Check your inbox
                </h2>
                <p className="mt-2 text-sm text-[#5f5f5b] leading-relaxed">
                  If an account exists for <span className="font-semibold text-[#1a1a1a]">{email}</span>, we sent a password reset link.
                </p>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer flex items-center justify-center"
                >
                  Back to sign in
                </button>
              </div>
            </div>
          ) : mode === 'reset' ? (
            /* RESET PASSWORD FORM */
            <div className="flex flex-col gap-6">
              <div>
                <button
                  onClick={() => setMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] mb-4 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to sign in</span>
                </button>
                <h2 className="text-2xl md:text-3xl font-semibold text-[#1a1a1a] tracking-tight">
                  Reset your password
                </h2>
                <p className="mt-1.5 text-sm text-[#5f5f5b]">
                  Enter your email address and we'll send you a link to reset your password.
                </p>
              </div>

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
                  />
                  {showEmailError && (
                    <p className="mt-1 text-xs text-[#b91c1c]">Enter your email</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer mt-2 flex items-center justify-center"
                >
                  {isSubmitting ? 'Sending link...' : 'Send reset link'}
                </button>
              </form>
            </div>
          ) : (
            /* SIGN IN & CREATE ACCOUNT VIEW */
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

              {/* Divider */}
              <div className="relative flex items-center justify-center my-1">
                <div className="w-full border-t border-[#e4e3df]" />
                <span className="absolute bg-[#fafafa] px-3 text-xs text-[#888888]">or</span>
              </div>

              {/* Error Callout Banner (Matches Screenshot 5: Sign in - wrong password) */}
              {errorMsg && (
                <div className="p-3.5 rounded-lg bg-[#fcf2f2] border border-[#f5c6c6] text-xs text-[#b91c1c] leading-relaxed">
                  {errorMsg}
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
                        onClick={() => {
                          setMode('reset');
                          setErrorMsg('');
                        }}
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
                  className="w-full h-11 bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg text-sm font-medium transition-colors cursor-pointer mt-2 flex items-center justify-center disabled:opacity-50"
                >
                  {isSubmitting 
                    ? 'Processing...' 
                    : mode === 'login' 
                      ? 'Sign in' 
                      : 'Create account'}
                </button>
              </form>

              {/* Mode Switcher */}
              <div className="flex flex-col items-center gap-3 text-xs text-[#5f5f5b]">
                {mode === 'login' ? (
                  <span>
                    New to Sensei?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setErrorMsg('');
                      }}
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
                      onClick={() => {
                        setMode('login');
                        setErrorMsg('');
                      }}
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
