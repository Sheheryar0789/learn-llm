import React, { useState, useEffect, useRef } from 'react';
import { 
  ArrowLeft, 
  MessageSquare, 
  HelpCircle, 
  Layers, 
  ArrowUp, 
  Loader2, 
  Folder, 
  Edit3, 
  ExternalLink,
  BookOpen,
  FileText
} from 'lucide-react';
import SummaryView from './SummaryView';
import QuizTab from './QuizTab';
import FlashcardsTab from './FlashcardsTab';
import NotesTab from './NotesTab';
import { truncateMiddle, cleanLatexAndArrows } from '../utils/formatters';

// Lightweight Markdown Formatter for AI answers
function FormattedText({ content }) {
  if (!content) return null;

  const cleanedContent = cleanLatexAndArrows(content);
  const lines = cleanedContent.split('\n');
  const elements = [];
  let currentList = [];

  const flushList = (keyPrefix) => {
    if (currentList.length > 0) {
      elements.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1 my-2">
          {currentList.map((item, idx) => (
            <li key={idx} className="text-xs sm:text-sm leading-relaxed text-[#1a1a1a] dark:text-[#f8fafc]">
              {formatInline(item)}
            </li>
          ))}
        </ul>
      );
      currentList = [];
    }
  };

  const formatInline = (text) => {
    const cleaned = cleanLatexAndArrows(text);
    const parts = cleaned.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`|[←→↔⇐⇒↑↓])/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-[#1a1a1a] dark:text-[#f8fafc]">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={idx} className="italic text-[#1a1a1a] dark:text-[#f8fafc]">{part.slice(1, -1)}</em>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={idx} className="bg-[#f5f5f3] dark:bg-[#334155] px-1 py-0.5 rounded text-[11px] font-mono text-[#2b5747] dark:text-[#34d399]">{part.slice(1, -1)}</code>;
      }
      if (/^[←→↔⇐⇒↑↓]$/.test(part)) {
        return (
          <span key={idx} className="inline-flex items-center justify-center font-bold text-xs sm:text-sm px-1.5 py-0.5 mx-0.5 rounded bg-[#e8efeb] dark:bg-[#142920] text-[#2b5747] dark:text-[#34d399] select-none align-middle" title="Arrow">
            {part}
          </span>
        );
      }
      return part;
    });
  };


  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (!trimmed) {
      flushList(index);
      return;
    }

    if (trimmed.startsWith('# ')) {
      flushList(index);
      elements.push(
        <h2 key={index} className="text-base md:text-lg font-semibold tracking-tight text-[#1a1a1a] dark:text-[#f8fafc] mt-4 mb-2 border-b border-[#e4e3df] dark:border-[#334155] pb-1 font-reading">
          {formatInline(trimmed.slice(2))}
        </h2>
      );
    } else if (trimmed.startsWith('## ')) {
      flushList(index);
      elements.push(
        <h3 key={index} className="text-sm md:text-base font-semibold tracking-tight text-[#1a1a1a] dark:text-[#f8fafc] mt-3.5 mb-1.5 font-reading">
          {formatInline(trimmed.slice(3))}
        </h3>
      );
    } else if (trimmed.startsWith('### ')) {
      flushList(index);
      elements.push(
        <h4 key={index} className="text-xs md:text-sm font-semibold text-[#1a1a1a] dark:text-[#f8fafc] mt-3 mb-1">
          {formatInline(trimmed.slice(4))}
        </h4>
      );
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || /^\d+\.\s/.test(trimmed)) {
      const listContent = trimmed.replace(/^([-*]|\d+\.)\s+/, '');
      currentList.push(listContent);
    } else {
      flushList(index);
      elements.push(
        <p key={index} className="text-xs sm:text-sm leading-[1.65] text-[#1a1a1a] dark:text-[#f8fafc] my-1.5 font-reading">
          {formatInline(trimmed)}
        </p>
      );
    }
  });

  flushList('final');
  return <div className="space-y-0.5">{elements}</div>;
}

export default function UnifiedWorkspace({
  session,
  user,
  settings = {},
  folders = [],
  onSendMessage,
  isChatSending,
  onBack,
  onMoveSession,
  onRenameSession,
  API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000',
  onMetricRecorded
}) {
  // 4 Primary Unified Sub-tabs: 'summary' | 'chat' | 'quiz' | 'flashcards'
  const [activeSubTab, setActiveSubTab] = useState('chat');
  
  // Chat input state
  const [inputMessage, setInputMessage] = useState('');
  const textareaRef = useRef(null);
  
  // Move to folder & rename state
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [targetFolderId, setTargetFolderId] = useState(session?.folder_id || 'default');
  const [isRenameOpen, setIsRenameOpen] = useState(false);
  const [newTitle, setNewTitle] = useState(session?.title || '');

  const chatEndRef = useRef(null);

  const sessionDocs = (
    (session?.source_names && session.source_names.length > 0)
      ? session.source_names
      : (session?.source_name
          ? [session.source_name]
          : (session?.sources && session.sources.length > 0
              ? session.sources
              : (session?.summaries ? Object.keys(session.summaries) : [])))
  ).filter(Boolean);
  const rawTitle = session?.title || sessionDocs[0] || 'Study Workspace';
  const truncatedTitle = truncateMiddle(rawTitle, 30);
  const folderName = session?.folder_name || 'Default';

  // Scroll to bottom when messages update
  useEffect(() => {
    if (activeSubTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session?.chatHistory, isChatSending, activeSubTab]);

  const handleInputChange = (e) => {
    setInputMessage(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 176)}px`;
    }
  };

  const handleSend = (e) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim() || isChatSending) return;
    const msg = inputMessage.trim();
    setInputMessage('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    onSendMessage(msg);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      if (e.shiftKey) {
        // Shift + Enter: allow natural newline, adjust height
        setTimeout(() => {
          if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 176)}px`;
          }
        }, 0);
        return;
      }
      // Enter without Shift: submit message
      e.preventDefault();
      handleSend(e);
    }
  };

  const handleSaveMove = (e) => {
    e.preventDefault();
    if (onMoveSession && session?.id) {
      onMoveSession(session.id, targetFolderId);
      setIsMoveOpen(false);
    }
  };

  const handleSaveRename = (e) => {
    e.preventDefault();
    if (onRenameSession && session?.id && newTitle.trim()) {
      onRenameSession(session.id, newTitle.trim());
      setIsRenameOpen(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-[#fafafa] dark:bg-[#121212] font-sans-ui transition-colors">
      {/* Workspace Header Toolbar */}
      <header className="shrink-0 bg-white dark:bg-[#1c1c1c] border-b border-[#e4e3df] dark:border-[#2e2e2e] px-4 md:px-6 py-3 flex items-center justify-between gap-3 shadow-2xs z-20">
        {/* Left: Back button & Session Context Title */}
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#f1f1ef] dark:hover:bg-[#282828] transition-colors cursor-pointer"
            title="Back to Sessions"
          >
            <ArrowLeft className="size-4" strokeWidth={1.8} />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] truncate font-reading" title={rawTitle}>
              {truncatedTitle}
            </h1>

            <button
              type="button"
              onClick={() => {
                setNewTitle(session?.title || '');
                setIsRenameOpen(true);
              }}
              className="p-1 text-[#888888] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] rounded cursor-pointer"
              title="Rename session"
            >
              <Edit3 className="size-3" />
            </button>
          </div>

          {/* Folder Tag with Quick Move Trigger */}
          <button
            type="button"
            onClick={() => {
              setTargetFolderId(session?.folder_id || 'default');
              setIsMoveOpen(true);
            }}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] bg-[#f5f5f3] dark:bg-[#121212] hover:bg-[#ebebea] dark:hover:bg-[#2e2e2e] px-2.5 py-1 rounded-md border border-[#e4e3df] dark:border-[#2e2e2e] cursor-pointer transition-colors shrink-0"
            title="Click to move folder"
          >
            <Folder className="size-3 text-[#2b5747] dark:text-[#34d399]" />
            <span>{truncateMiddle(folderName, 16)}</span>
          </button>

          {/* Document count badge */}
          <span className="hidden md:inline-flex text-[11px] font-medium text-[#2b5747] dark:text-[#34d399] bg-[#e8efeb] dark:bg-[#142920] px-2 py-0.5 rounded-full shrink-0">
            {sessionDocs.length} {sessionDocs.length === 1 ? 'doc' : 'docs'}
          </span>
        </div>

        {/* 4 Unified Sub-Tabs: Summary, Q&A / Chat, Quiz Maker, Flashcards */}
        <div className="flex items-center bg-[#f5f5f3] dark:bg-[#121212] p-1 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab('summary')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'summary'
                ? 'bg-white dark:bg-[#1c1c1c] text-[#2b5747] dark:text-[#34d399] shadow-2xs'
                : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
            }`}
          >
            <BookOpen className="size-3.5" strokeWidth={1.8} />
            <span>Summary</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('chat')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'chat'
                ? 'bg-white dark:bg-[#1c1c1c] text-[#2b5747] dark:text-[#34d399] shadow-2xs'
                : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
            }`}
          >
            <MessageSquare className="size-3.5" strokeWidth={1.8} />
            <span>Q&A / Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('notes')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'notes'
                ? 'bg-white dark:bg-[#1c1c1c] text-[#2b5747] dark:text-[#34d399] shadow-2xs'
                : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
            }`}
          >
            <FileText className="size-3.5" strokeWidth={1.8} />
            <span>Notes</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('quiz')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'quiz'
                ? 'bg-white dark:bg-[#1c1c1c] text-[#2b5747] dark:text-[#34d399] shadow-2xs'
                : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
            }`}
          >
            <HelpCircle className="size-3.5" strokeWidth={1.8} />
            <span>Quiz Maker</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('flashcards')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === 'flashcards'
                ? 'bg-white dark:bg-[#1c1c1c] text-[#2b5747] dark:text-[#34d399] shadow-2xs'
                : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
            }`}
          >
            <Layers className="size-3.5" strokeWidth={1.8} />
            <span>Flashcards</span>
          </button>
        </div>
      </header>

      {/* ALL 4 SUB-TABS MOUNTED CONTINUOUSLY (Never destroys in-progress quiz or flashcards!) */}

      {/* SUB-TAB 1: DEDICATED SUMMARY SCREEN */}
      <div 
        style={{ display: activeSubTab === 'summary' ? 'flex' : 'none' }}
        className="flex-1 flex flex-col h-full min-h-0 bg-[#fafafa] dark:bg-[#121212]"
      >
        <SummaryView
          session={session}
          user={user}
          settings={settings}
          API_BASE={API_BASE}
        />
      </div>

      {/* SUB-TAB 2: Q&A / CHAT */}
      <div 
        style={{ display: activeSubTab === 'chat' ? 'flex' : 'none' }}
        className="flex-1 flex flex-col h-full min-h-0 bg-[#fafafa] dark:bg-[#121212]"
      >
        {/* Subtle helper banner to switch to full summary */}
        <div className="bg-[#f5f5f3] dark:bg-[#1c1c1c] border-b border-[#e4e3df] dark:border-[#2e2e2e] px-4 md:px-8 py-2 flex items-center justify-between text-xs">
          <span className="text-[#5f5f5b] dark:text-[#a3a3a3]">
            Study guide available for {sessionDocs.length} attached document(s).
          </span>
          <button
            type="button"
            onClick={() => setActiveSubTab('summary')}
            className="text-[#2b5747] dark:text-[#34d399] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>Open Focused Summary</span>
            <ExternalLink className="size-3" />
          </button>
        </div>

        {/* Scrollable Chat Area */}
        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
          <div className="mx-auto w-full max-w-3xl flex flex-col gap-6">
            <div className="flex flex-col gap-6 pt-2">
              {/* Display Entire Summary First before questions */}
              {(!session?.chatHistory || session.chatHistory.length === 0) && (
                <div className="flex flex-col gap-1.5 max-w-full">
                  <span className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#2b5747] dark:bg-[#34d399]" />
                    Sensei Tutor
                  </span>

                  <div className="p-5 rounded-xl bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] text-xs sm:text-sm leading-relaxed shadow-2xs">
                    {(() => {
                      const sessionSummaries = session?.summaries || {};
                      const hasSessionSummaries = Object.keys(sessionSummaries).length > 0;
                      const initialSummaryText = hasSessionSummaries
                        ? Object.entries(sessionSummaries).map(([src, text]) => `## ${src}\n\n${text}`).join('\n\n---\n\n')
                        : session?.summary_text || '';

                      return initialSummaryText ? (
                        <div>
                          <div className="text-xs font-semibold text-[#2b5747] dark:text-[#34d399] mb-3 flex items-center gap-1.5">
                            <BookOpen className="size-3.5" />
                            <span>Document Study Summary</span>
                          </div>
                          <FormattedText content={initialSummaryText} />
                          <div className="mt-4 pt-3 border-t border-[#e4e3df] dark:border-[#2e2e2e] text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3]">
                            Here is the entire study summary of your document(s). Ask any question below to begin studying!
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
                          Welcome to your study session! Ask any question about your documents below to begin.
                        </p>
                      );
                    })()}
                  </div>
                </div>
              )}

              {session?.chatHistory && session.chatHistory.length > 0 ? (
                session.chatHistory.map((m, index) => {
                  const isUser = m.role === 'user';

                  return (
                    <div key={index} className={isUser ? 'flex justify-end' : 'flex flex-col gap-2'}>
                      {isUser ? (
                        <div className="max-w-[85%] rounded-2xl bg-[#f5f5f3] dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] px-4 py-2.5 text-xs sm:text-sm leading-relaxed text-[#1a1a1a] dark:text-[#f5f5f5] shadow-2xs whitespace-pre-wrap">
                          {m.content}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1.5 max-w-full">
                          <span className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center gap-1.5">
                            <span className="size-2 rounded-full bg-[#2b5747] dark:bg-[#34d399]" />
                            Sensei Tutor
                          </span>

                          <div className="p-4 rounded-xl bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] text-xs sm:text-sm leading-relaxed shadow-2xs">
                            <FormattedText content={m.content} />

                            {/* Clean Citations Badge List (Source Title Only, No Links) */}
                            {m.citations && m.citations.length > 0 && (
                              <div className="mt-3.5 pt-3 border-t border-[#f0f0ed] dark:border-[#2e2e2e] flex items-center gap-2 flex-wrap font-sans-ui">
                                <span className="text-[11px] font-semibold text-[#888888] dark:text-[#a3a3a3]">Sources:</span>
                                {m.citations.map((c, cIdx) => (
                                  <span
                                    key={cIdx}
                                    className="text-[11px] px-2.5 py-1 rounded-md font-medium inline-flex items-center gap-1.5 bg-[#f5f5f3] dark:bg-[#121212] text-[#5f5f5b] dark:text-[#a3a3a3] border border-[#e4e3df] dark:border-[#2e2e2e]"
                                    title={c.label || c.source_file || 'Document'}
                                  >
                                    <FileText className="size-3 text-[#2b5747] dark:text-[#34d399] shrink-0" />
                                    <span>{truncateMiddle(c.label || c.source_file || 'Document', 28)}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : null}

              {/* Loading indicator */}
              {isChatSending && (
                <div className="flex items-center gap-2 text-xs font-medium text-[#2b5747] dark:text-[#34d399]">
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Analyzing documents and formulating answer...</span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          </div>
        </div>

        {/* Instantly Interactive Chat Input Bar with Expanding Multi-Line Textarea */}
        <div className="shrink-0 border-t border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] p-3 md:p-4">
          <div className="mx-auto w-full max-w-3xl flex flex-col gap-1.5">
            <form onSubmit={handleSend} className="flex items-end gap-2 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] bg-[#fafafa] dark:bg-[#121212] p-2 focus-within:border-[#2b5747] dark:focus-within:border-[#34d399] shadow-2xs">
              <textarea
                ref={textareaRef}
                rows={1}
                value={inputMessage}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Ask any question about your session documents (Shift + Enter for new line)..."
                disabled={isChatSending}
                className="flex-1 bg-transparent px-2.5 py-1 text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] placeholder-[#888888] dark:placeholder-[#737373] focus:outline-none resize-none max-h-44 overflow-y-auto leading-relaxed"
              />

              <button
                type="submit"
                disabled={!inputMessage.trim() || isChatSending}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#10b981] dark:hover:bg-[#059669] text-white dark:text-slate-900 transition-colors cursor-pointer disabled:opacity-40 mb-0.5"
                title="Send question (Enter)"
              >
                <ArrowUp className="size-4" strokeWidth={2} />
              </button>
            </form>
            <div className="flex items-center justify-between text-[11px] text-[#888888] dark:text-[#737373] px-1">
              <span>Grounded academic answers · Shift + Enter for new line</span>
              <span>Mode: {settings.aiPersonality || 'Direct'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* SUB-TAB 3: STUDY NOTES */}
      <div 
        style={{ display: activeSubTab === 'notes' ? 'flex' : 'none' }}
        className="flex-1 flex flex-col h-full min-h-0 bg-[#fafafa] dark:bg-[#121212]"
      >
        <NotesTab
          session={session}
          user={user}
          settings={settings}
          API_BASE={API_BASE}
        />
      </div>

      {/* SUB-TAB 4: QUIZ MAKER */}
      <div 
        style={{ display: activeSubTab === 'quiz' ? 'block' : 'none' }}
        className="flex-1 overflow-y-auto"
      >
        <QuizTab
          session={session}
          user={user}
          settings={settings}
          API_BASE={API_BASE}
          onQuizCompleted={onMetricRecorded}
        />
      </div>

      {/* SUB-TAB 4: FLASHCARDS */}
      <div 
        style={{ display: activeSubTab === 'flashcards' ? 'block' : 'none' }}
        className="flex-1 overflow-y-auto"
      >
        <FlashcardsTab
          session={session}
          user={user}
          settings={settings}
          API_BASE={API_BASE}
          onFlashcardReviewed={onMetricRecorded}
        />
      </div>

      {/* MODAL: Move Session to Folder */}
      {isMoveOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] mb-1">Move Session to Folder</h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mb-4">
              Select destination folder for this workspace.
            </p>
            <form onSubmit={handleSaveMove}>
              <select
                value={targetFolderId}
                onChange={(e) => setTargetFolderId(e.target.value)}
                className="w-full h-10 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] mb-4 cursor-pointer"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} {f.is_default ? '(Default)' : ''}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsMoveOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#10b981] dark:hover:bg-[#059669] text-white dark:text-slate-900 rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Move Session
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Rename Session */}
      {isRenameOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl p-6 max-w-md w-full border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl">
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] mb-1">Rename Study Workspace</h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mb-4">
              Enter a custom title for this session.
            </p>
            <form onSubmit={handleSaveRename}>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full h-10 px-3 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] mb-4"
                autoFocus
                required
              />
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsRenameOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#10b981] dark:hover:bg-[#059669] text-white dark:text-slate-900 rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Save Title
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
