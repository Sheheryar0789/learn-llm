import React from 'react';
import { LayoutDashboard, FolderTree, Settings, PanelLeftClose, BookOpen, LogIn } from 'lucide-react';
import { truncateMiddle } from '../utils/formatters';

export default function Sidebar({
  user,
  activeSession,
  activeTab,
  onTabChange,
  onToggleCollapse,
  onOpenAuth
}) {
  const getInitials = (name) => {
    if (name && name !== 'Student') {
      const parts = name.trim().split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.slice(0, 2).toUpperCase();
    }
    return 'ST';
  };

  const displayName = user?.full_name || 'Student';
  const avatarUrl = user?.avatar_url || '';
  const initials = getInitials(displayName);

  const rawSessionTitle = activeSession?.title || activeSession?.source_names?.[0] || 'Active Study Session';
  const truncatedSessionTitle = truncateMiddle(rawSessionTitle, 22);

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-[#e4e3df] dark:border-[#2e2e2e] bg-[#fafafa] dark:bg-[#121212] select-none p-4 md:p-5 font-sans-ui transition-colors">
      {/* Brand Header & Collapse Action */}
      <div className="flex items-center justify-between px-2 pt-1 pb-6">
        <button 
          onClick={() => onTabChange('dashboard')}
          className="text-left focus:outline-none cursor-pointer flex items-center gap-2.5 group"
        >
          <img
            src="/app-icon-1x.png"
            srcSet="/app-icon-1x.png 1x, /app-icon-2x.png 2x"
            alt="Sensei"
            className="size-7 rounded-lg object-contain shadow-2xs border border-[#e4e3df]/60 dark:border-[#2e2e2e]"
          />
          <span className="text-lg font-semibold tracking-tight text-[#1a1a1a] dark:text-[#f5f5f5]">Sensei</span>
        </button>

        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1 text-[#888888] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] rounded-md transition-colors cursor-pointer"
            title="Hide sidebar"
          >
            <PanelLeftClose className="size-4" strokeWidth={1.8} />
          </button>
        )}
      </div>

      {/* Main Consolidated Navigation: Dashboard, Sessions, Settings */}
      <nav className="flex flex-col gap-1">
        <button
          onClick={() => onTabChange('dashboard')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'dashboard' || activeTab === 'home'
              ? 'bg-[#e8efeb] dark:bg-[#222222] text-[#2b5747] dark:text-[#34d399] font-semibold'
              : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
          }`}
        >
          <LayoutDashboard className="size-[18px] shrink-0" strokeWidth={1.8} />
          <span>Dashboard</span>
        </button>

        <button
          onClick={() => onTabChange('sessions')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'sessions'
              ? 'bg-[#e8efeb] dark:bg-[#222222] text-[#2b5747] dark:text-[#34d399] font-semibold'
              : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
          }`}
        >
          <FolderTree className="size-[18px] shrink-0" strokeWidth={1.8} />
          <span>Sessions</span>
        </button>

        <button
          onClick={() => onTabChange('settings')}
          className={`flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[#e8efeb] dark:bg-[#222222] text-[#2b5747] dark:text-[#34d399] font-semibold'
              : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
          }`}
        >
          <Settings className="size-[18px] shrink-0" strokeWidth={1.8} />
          <span>Settings</span>
        </button>
      </nav>

      {/* Active Session Context Bar */}
      {activeSession && (
        <div className="mt-6 flex flex-col gap-1.5 border-t border-[#e4e3df] dark:border-[#2e2e2e] pt-4">
          <span className="px-3 text-[11px] font-semibold text-[#888888] dark:text-[#737373] uppercase tracking-wider block">
            Current Workspace
          </span>

          <button
            onClick={() => onTabChange('workspace')}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer text-left ${
              activeTab === 'workspace' || activeTab === 'summary' || activeTab === 'ask' || activeTab === 'quiz' || activeTab === 'flashcards'
                ? 'bg-[#e8efeb] dark:bg-[#222222] text-[#2b5747] dark:text-[#34d399]'
                : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:bg-[#f1f1ef] dark:hover:bg-[#252525] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
            }`}
            title={rawSessionTitle}
          >
            <BookOpen className="size-4 shrink-0 text-[#2b5747] dark:text-[#34d399]" strokeWidth={1.8} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                {truncatedSessionTitle}
              </p>
              <p className="text-[10px] text-[#888888] dark:text-[#737373] truncate">
                {activeSession.folder_name || 'Default'} · {activeSession.source_names?.length || 1} doc(s)
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Footer / Profile Display: strictly drops email, displays only avatar and display name */}
      <div className="mt-auto pt-4 border-t border-[#e4e3df] dark:border-[#2e2e2e] flex flex-col gap-2">

        <button
          type="button"
          onClick={() => onTabChange('settings')}
          className="flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-[#f1f1ef] dark:hover:bg-[#252525] transition-colors cursor-pointer group text-left"
          title="Open Settings"
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="size-8 rounded-full object-cover shrink-0 border border-[#e4e3df] dark:border-[#2e2e2e]"
            />
          ) : (
            <div className="size-8 rounded-full bg-[#e4e3df] dark:bg-[#2e2e2e] group-hover:bg-[#2b5747] group-hover:text-white dark:group-hover:bg-[#2b5747] dark:group-hover:text-white transition-colors text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center justify-center shrink-0 font-semibold text-xs tracking-tight">
              {initials}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] group-hover:text-[#2b5747] dark:group-hover:text-[#34d399] transition-colors">
              {displayName}
            </p>
            <p className="text-[11px] text-[#888888] dark:text-[#737373]">Preferences</p>
          </div>
        </button>
      </div>
    </aside>
  );
}
