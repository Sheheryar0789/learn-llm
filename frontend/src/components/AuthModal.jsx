import React, { useState } from 'react';
import { X, User, Lock, Mail, Sparkles, LogIn } from 'lucide-react';

export default function AuthModal({ isOpen, onClose, onLogin, onSignUp, onGoogleAuth, isDbConnected }) {
  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      if (tab === 'login') {
        const res = await onLogin(email, password);
        if (!res.success) setErrorMsg(res.error || 'Login failed.');
        else onClose();
      } else {
        const res = await onSignUp(email, password, fullName);
        if (!res.success) setErrorMsg(res.error || 'Sign up failed.');
        else onClose();
      }
    } catch (err) {
      setErrorMsg(err.message || 'An error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between bg-slate-900/80">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-indigo-400" />
            <h3 className="text-lg font-bold text-white">
              {tab === 'login' ? 'Sign In to Learn LLM' : 'Create Student Account'}
            </h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Mode Tabs */}
        <div className="flex border-b border-white/10 bg-slate-950/40 px-6 pt-3 gap-6">
          <button
            onClick={() => setTab('login')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${tab === 'login' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
          >
            Log In
          </button>
          <button
            onClick={() => setTab('signup')}
            className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${tab === 'signup' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
          >
            Sign Up
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Google OAuth Option */}
          {isDbConnected && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onGoogleAuth}
                className="w-full btn-secondary py-2.5 flex items-center justify-center gap-2 text-xs border-white/10 hover:border-indigo-500/40"
              >
                <span>🌐 Continue with Google</span>
              </button>
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-[10px] text-slate-500 uppercase tracking-wider">or with email</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>
            </div>
          )}

          {tab === 'signup' && (
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Full Name</label>
              <div className="relative">
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="John Doe"
                  className="input-field pl-10 text-xs"
                  required
                />
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs text-slate-400 mb-1 block">Email Address</label>
            <div className="relative">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="input-field pl-10 text-xs"
                required
              />
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1 block">Password</label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field pl-10 text-xs"
                required
              />
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full btn-primary py-3 text-xs justify-center font-semibold"
          >
            {isSubmitting ? 'Processing...' : tab === 'login' ? 'Log In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
