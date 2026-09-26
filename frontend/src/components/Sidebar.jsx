import React from 'react';
import { Home, Settings, BookOpen, MessageSquare, Layers, HelpCircle, LogIn, PanelLeftClose } from 'lucide-react';

export default function Sidebar({ user, activeSession, activeTab, onTabChange, onOpenAuth, onToggleCollapse, customTitles = {} }) {
  const getInitials = (name, email) => {
    if (name && name !== 'Guest User') {
      const parts = name.trim().split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    if (email) return email.slice(0, 2).toUpperCase();
    return 'GU';
  };

  const userName = user?.full_name || 'Guest User';
  const userEmail = user?.email || '';
  const initials = getInitials(user?.full_name, user?.email);
  const isGuest = !user?.email || user?.id === 'guest';

  const rawSource = activeSession?.source_names?.[0];
  const defaultDocTitle = rawSource?.replace(/\.[^/.]+$/, '') || 'Study Document';
  const activeDocTitle = (rawSource && customTitles[rawSource]) ? customTitles[rawSource] : defaultDocTitle;

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-[#e4e3df] bg-[#fafafa] select-none p-4 md:p-5 font-sans-ui transition-all">
      {/* Brand Header & Collapse Action */}
      <div className="flex items-center justify-between px-2 pt-1 pb-6">
        <button 
          onClick={() => onTabChange('home')}
          className="text-left focus:outline-none cursor-pointer"
        >
          <span className="text-lg font-semibold tracking-tight text-[#1a1a1a]">Sensei</span>
        </button>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1 text-[#888888] hover:text-[#1a1a1a] hover:bg-[#f1f1ef] rounded-md transition-colors cursor-pointer"
            title="Hide sidebar"
          >
            <PanelLeftClose className="size-4" strokeWidth={1.7} />
          </button>
        )}
      </div>

      {/* Main Navigation */}
      <nav className="flex flex-col gap-1">
        <button
          onClick={() => onTabChange('home')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'home'
              ? 'bg-[#e8efeb] text-[#2b5747]'
              : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
          }`}
        >
          <Home className="size-[18px] shrink-0" strokeWidth={1.7} />
          <span>Home</span>
        </button>

        <button
          onClick={() => onTabChange('sessions')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'sessions'
              ? 'bg-[#e8efeb] text-[#2e5e4e]'
              : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
          }`}
        >
          <BookOpen className="size-[18px] shrink-0" strokeWidth={1.7} />
          <span>Sessions</span>
        </button>

        <button
          onClick={() => onTabChange('flashcards')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'flashcards'
              ? 'bg-[#e8efeb] text-[#2e5e4e]'
              : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
          }`}
        >
          <Layers className="size-[18px] shrink-0" strokeWidth={1.7} />
          <span>Flashcards</span>
        </button>

        <button
          onClick={() => onTabChange('quiz')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'quiz'
              ? 'bg-[#e8efeb] text-[#2e5e4e]'
              : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
          }`}
        >
          <HelpCircle className="size-[18px] shrink-0" strokeWidth={1.7} />
          <span>Quiz Maker</span>
        </button>

        <button
          onClick={() => onTabChange('settings')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[#e8efeb] text-[#2e5e4e]'
              : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
          }`}
        >
          <Settings className="size-[18px] shrink-0" strokeWidth={1.7} />
          <span>Settings</span>
        </button>
      </nav>

      {/* Contextual Studying Nav */}
      {activeSession && (
        <div className="mt-6 flex flex-col gap-1 border-t border-[#e4e3df] pt-4">
          <span className="px-3 text-[11px] font-medium text-[#888888] uppercase tracking-wider block">
            Studying
          </span>
          <p className="px-3 text-xs font-semibold text-[#1a1a1a] truncate mt-1 mb-2">
            {activeDocTitle}
          </p>

          <button
            onClick={() => onTabChange('summary')}
            className={`flex h-9 items-center gap-3 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'summary'
                ? 'bg-[#e8efeb] text-[#2e5e4e]'
                : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
            }`}
          >
            <BookOpen className="size-4 shrink-0" strokeWidth={1.7} />
            <span>Summary</span>
          </button>

          <button
            onClick={() => onTabChange('ask')}
            className={`flex h-9 items-center gap-3 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'ask'
                ? 'bg-[#e8efeb] text-[#2e5e4e]'
                : 'text-[#5f5f5b] hover:bg-[#f1f1ef] hover:text-[#1a1a1a]'
            }`}
          >
            <MessageSquare className="size-4 shrink-0" strokeWidth={1.7} />
            <span>Ask</span>
          </button>
        </div>
      )}

      {/* Footer / Profile & Sign In */}
      <div className="mt-auto pt-4 flex flex-col gap-2">
        {isGuest && (
          <button
            onClick={onOpenAuth}
            className="flex h-9 items-center justify-center gap-2 rounded-lg border border-[#e4e3df] bg-white text-[#1a1a1a] hover:bg-[#f1f1ef] hover:border-[#dcdbd6] text-xs font-semibold transition-all cursor-pointer w-full shadow-2xs"
          >
            <LogIn className="size-3.5" strokeWidth={1.8} />
            <span>Sign in</span>
          </button>
        )}

        <div
          onClick={() => onTabChange('settings')}
          className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-[#f1f1ef] transition-colors cursor-pointer group"
          title="Click to open Settings"
        >
          <div className="size-8 rounded-full bg-[#e4e3df] group-hover:bg-[#2e5e4e] group-hover:text-white transition-colors text-[#1a1a1a] flex items-center justify-center shrink-0 font-semibold text-xs tracking-tight">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#1a1a1a] group-hover:text-[#2e5e4e] transition-colors">
              {userName}
            </p>
            {userEmail ? (
              <p className="truncate text-[11px] text-[#5f5f5b]">{userEmail}</p>
            ) : (
              <p className="truncate text-[11px] text-[#888888]">Guest Mode</p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
