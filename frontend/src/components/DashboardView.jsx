import React from 'react';
import { 
  FolderTree, 
  Folder,
  BookOpen, 
  Layers, 
  HelpCircle, 
  Plus, 
  ArrowRight, 
  Clock, 
  FileText 
} from 'lucide-react';
import { truncateMiddle, formatDate } from '../utils/formatters';

export default function DashboardView({
  metrics = { total_sessions: 0, total_folders: 1, flashcards_reviewed: 0, quizzes_completed: 0 },
  sessions = [],
  user,
  onNewSession,
  onSelectSession,
  onTabChange
}) {
  const displayName = user?.full_name?.split(' ')[0] || 'Student';
  const recentSessions = sessions.slice(0, 5);

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10 md:px-12 md:py-14 flex-1 bg-[#fafafa] dark:bg-[#121212] font-sans-ui transition-colors">
      {/* Welcome Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-8 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
            Welcome back, {displayName}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#5f5f5b] dark:text-[#a3a3a3]">
            Study assistant dashboard. Monitor your learning progress and jump back into active sessions.
          </p>
        </div>

        <div>
          <button
            type="button"
            onClick={onNewSession}
            className="h-10 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-2xs"
          >
            <Plus className="size-4" strokeWidth={2} />
            <span>New Study Session</span>
          </button>
        </div>
      </header>

      {/* 4 Overview Metrics Cards */}
      <section aria-labelledby="metrics-heading" className="mt-8">
        <h2 id="metrics-heading" className="sr-only">Learning Metrics</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Sessions */}
          <div className="p-5 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">
                Sessions
              </span>
              <BookOpen className="size-4 text-[#5f5f5b] dark:text-[#a3a3a3]" strokeWidth={1.8} />
            </div>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5]">
              {metrics.total_sessions}
            </p>
            <span className="text-[11px] text-[#888888] dark:text-[#737373]">Active workspaces</span>
          </div>

          {/* Folders */}
          <div className="p-5 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">
                Folders
              </span>
              <FolderTree className="size-4 text-[#5f5f5b] dark:text-[#a3a3a3]" strokeWidth={1.8} />
            </div>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5]">
              {metrics.total_folders}
            </p>
            <span className="text-[11px] text-[#888888] dark:text-[#737373]">Organized categories</span>
          </div>

          {/* Flashcards Count */}
          <div className="p-5 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">
                Cards Made
              </span>
              <Layers className="size-4 text-[#5f5f5b] dark:text-[#a3a3a3]" strokeWidth={1.8} />
            </div>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5]">
              {metrics.flashcards_created !== undefined ? metrics.flashcards_created : (metrics.flashcards_reviewed || 0)}
            </p>
            <span className="text-[11px] text-[#888888] dark:text-[#737373]">Flashcards created</span>
          </div>

          {/* Quizzes Completed */}
          <div className="p-5 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">
                Quizzes
              </span>
              <HelpCircle className="size-4 text-[#5f5f5b] dark:text-[#a3a3a3]" strokeWidth={1.8} />
            </div>
            <p className="mt-2 text-2xl md:text-3xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5]">
              {metrics.quizzes_completed}
            </p>
            <span className="text-[11px] text-[#888888] dark:text-[#737373]">Completed assessments</span>
          </div>
        </div>
      </section>

      {/* Quick Launch Recent Sessions Section */}
      <section aria-labelledby="recent-sessions-heading" className="mt-12">
        <div className="flex items-center justify-between mb-4">
          <h2 id="recent-sessions-heading" className="text-xs font-semibold text-[#5f5f5b] dark:text-[#a3a3a3] uppercase tracking-wider">
            Quick-Launch Recent Sessions
          </h2>
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={() => onTabChange('sessions')}
              className="text-xs font-semibold text-[#2b5747] dark:text-[#34d399] hover:underline cursor-pointer inline-flex items-center gap-1"
            >
              <span>View all sessions</span>
              <ArrowRight className="size-3.5" />
            </button>
          )}
        </div>

        {recentSessions.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {recentSessions.map((session) => {
              const docCount = session.source_names?.length || 1;
              const title = session.title || session.source_names?.[0] || 'Study Session';
              const truncatedTitle = truncateMiddle(title, 36);

              return (
                <div
                  key={session.id}
                  onClick={() => onSelectSession(session)}
                  className="p-4 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] cursor-pointer transition-colors flex items-center justify-between gap-4 shadow-2xs group"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <div className="size-9 rounded-lg bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center shrink-0">
                      <BookOpen className="size-4" strokeWidth={1.8} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] group-hover:text-[#2b5747] dark:group-hover:text-[#34d399] transition-colors truncate font-reading" title={title}>
                          {truncatedTitle}
                        </p>
                        <span className="text-[11px] font-medium text-[#5f5f5b] dark:text-[#a3a3a3] px-2 py-0.5 rounded-full bg-[#f5f5f3] dark:bg-[#252525] inline-flex items-center gap-1">
                          <Folder className="size-3 text-[#2b5747] dark:text-[#34d399]" />
                          <span>{session.folder_name || 'Default'}</span>
                        </span>
                      </div>

                      {/* Attached files summary */}
                      <p className="mt-1 text-xs text-[#888888] dark:text-[#737373] truncate">
                        {session.source_names?.map(s => truncateMiddle(s, 24)).join(' · ') || 'No attached files'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {session.updated_at && (
                      <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[#888888] dark:text-[#737373]">
                        <Clock className="size-3" />
                        <span>{formatDate(session.updated_at)}</span>
                      </span>
                    )}

                    <span className="text-xs font-semibold text-[#2b5747] dark:text-[#34d399] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                      <span>Launch</span>
                      <ArrowRight className="size-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-10 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] text-center flex flex-col items-center justify-center">
            <FileText className="size-8 text-[#888888] dark:text-[#737373] mb-3" strokeWidth={1.5} />
            <h3 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
              No study sessions yet
            </h3>
            <p className="mt-1 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] max-w-sm">
              Upload course readings, lecture PDFs, or study notes to generate your first multi-document session.
            </p>
            <button
              type="button"
              onClick={onNewSession}
              className="mt-4 h-9 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs inline-flex items-center gap-2"
            >
              <Plus className="size-3.5" />
              <span>Create first session</span>
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
