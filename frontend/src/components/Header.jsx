import React from 'react';
import { GraduationCap, Plus, User, LogOut, Sparkles, BookOpenCheck } from 'lucide-react';

export default function Header({ user, onNewSession, onOpenAuth, onLogout }) {
  return (
    <header className="h-14 border-b border-slate-800 bg-slate-900/90 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30">
      {/* Brand Logo & Title */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-teal-600/20 border border-teal-500/30 flex items-center justify-center text-teal-400">
          <BookOpenCheck className="w-4 h-4" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-slate-100 tracking-tight flex items-center gap-2">
            Learn LLM <span className="text-[11px] font-normal px-2 py-0.5 rounded bg-teal-950 border border-teal-800 text-teal-300">Academic Tutor</span>
          </h1>
        </div>
      </div>

      {/* Model Indicator & Action Controls */}
      <div className="flex items-center gap-3">
        {/* Model Status Badge */}
        <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-md bg-slate-800/80 border border-slate-700/60 text-xs text-slate-300">
          <Sparkles className="w-3.5 h-3.5 text-teal-400" />
          <span>Engine: <strong className="text-slate-100">Gemini 2.5 Flash</strong> <span className="text-slate-500">➜ Qwen Fallback</span></span>
        </div>

        {/* New Session Button */}
        <button
          onClick={onNewSession}
          className="btn-academic-primary py-1.5 px-3.5 text-xs font-semibold"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Study Session</span>
        </button>

        {/* User Account Menu */}
        {user ? (
          <div className="flex items-center gap-3 border-l border-slate-800 pl-3">
            <div className="text-right hidden md:block">
              <div className="text-xs font-medium text-slate-200">{user.full_name || 'Student'}</div>
              <div className="text-[10px] text-slate-400">{user.email}</div>
            </div>
            <button
              onClick={onLogout}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-300 border border-slate-700/50 transition-colors"
              title="Log Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={onOpenAuth}
            className="btn-academic-secondary py-1.5 px-3 text-xs"
          >
            <User className="w-3.5 h-3.5 text-teal-400" />
            <span>Sign In</span>
          </button>
        )}
      </div>
    </header>
  );
}
