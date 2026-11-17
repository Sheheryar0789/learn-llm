import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Sparkles, 
  Copy, 
  Check, 
  Edit3, 
  Download, 
  RotateCcw, 
  Loader2, 
  BookOpen, 
  Layers, 
  Bookmark,
  CheckCircle2,
  X,
  FileCheck
} from 'lucide-react';
import { truncateMiddle, cleanLatexAndArrows } from '../utils/formatters';

// Inline Markdown & Typography Formatter
function formatInline(text) {
  if (!text) return '';
  const cleaned = cleanLatexAndArrows(text);
  const parts = cleaned.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`|\$[^\$]+?\$|[←→↔⇐⇒↑↓])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic text-[#2b5747] dark:text-[#34d399]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="font-mono text-xs bg-[#f5f5f3] dark:bg-[#252525] px-1.5 py-0.5 rounded border border-[#e4e3df] dark:border-[#2e2e2e] text-[#2b5747] dark:text-[#34d399]">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^[←→↔⇐⇒↑↓]$/.test(part)) {
      return (
        <span key={idx} className="inline-flex items-center justify-center font-bold text-xs sm:text-sm px-1.5 py-0.5 mx-0.5 rounded bg-[#e8efeb] dark:bg-[#142920] text-[#2b5747] dark:text-[#34d399] select-none align-middle" title="Arrow">
          {part}
        </span>
      );
    }
    if (part.startsWith('$') && part.endsWith('$')) {
      return (
        <span key={idx} className="font-mono text-xs font-semibold bg-[#e8efeb] dark:bg-[#142920] px-1.5 py-0.5 rounded text-[#2b5747] dark:text-[#34d399]">
          {part.slice(1, -1)}
        </span>
      );
    }
    return part;
  });
}

// Rich Document Markdown Block Renderer for Notes
function RichNotesContent({ content }) {
  if (!content) return null;

  const cleanedContent = cleanLatexAndArrows(content);
  const rawBlocks = cleanedContent.split(/\n\n+/);
  const elements = [];

  rawBlocks.forEach((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return;

    // H1 Heading: Section Banner
    if (trimmed.startsWith('# ')) {
      const headingText = trimmed.replace(/^#\s+/, '');
      elements.push(
        <div key={bIdx} className="pt-6 pb-2.5 border-b-2 border-[#2b5747] dark:border-[#34d399] mt-6 mb-4">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[#2b5747] dark:text-[#34d399] font-sans-ui mb-1">
            <Bookmark className="size-3.5" />
            <span>Section</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading tracking-tight">
            {formatInline(headingText)}
          </h1>
        </div>
      );
      return;
    }

    // H2 Heading: Subsection
    if (trimmed.startsWith('## ')) {
      const headingText = trimmed.replace(/^##\s+/, '');
      elements.push(
        <h2 key={bIdx} className="text-lg md:text-xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading mt-6 mb-2.5 pb-1.5 border-b border-[#f0f0ed] dark:border-[#2e2e2e]">
          {formatInline(headingText)}
        </h2>
      );
      return;
    }

    // H3 Heading: Sub-topic
    if (trimmed.startsWith('### ')) {
      const headingText = trimmed.replace(/^###\s+/, '');
      elements.push(
        <h3 key={bIdx} className="text-sm md:text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading mt-5 mb-2">
          {formatInline(headingText)}
        </h3>
      );
      return;
    }

    // Horizontal Rule
    if (trimmed === '---' || trimmed === '***') {
      elements.push(
        <hr key={bIdx} className="my-6 border-[#e4e3df] dark:border-[#2e2e2e]" />
      );
      return;
    }

    // Definition List or Key Concept Items (* **Term:** Definition)
    const lines = trimmed.split('\n');
    const isBulletList = lines.every((l) => /^\s*([*+-]|\d+\.)\s+/.test(l));

    if (isBulletList) {
      const hasDefinitions = lines.some((l) => /\*\*[^*]+?\*\*:\s*/.test(l));

      if (hasDefinitions) {
        elements.push(
          <div key={bIdx} className="my-3 grid grid-cols-1 gap-2">
            {lines.map((l, lIdx) => {
              const clean = l.replace(/^\s*([*+-]|\d+\.)\s+/, '');
              const defMatch = clean.match(/^\*\*([^*]+?)\*\*:\s*(.*)$/);

              if (defMatch) {
                const term = defMatch[1];
                const definition = defMatch[2];
                return (
                  <div key={lIdx} className="p-3 rounded-xl bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 transition-colors">
                    <span className="font-semibold text-xs sm:text-sm text-[#2b5747] dark:text-[#34d399] font-sans-ui shrink-0 min-w-32">
                      {term}
                    </span>
                    <span className="text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed">
                      {formatInline(definition)}
                    </span>
                  </div>
                );
              }

              return (
                <div key={lIdx} className="pl-3.5 py-1 border-l-2 border-[#2b5747] dark:border-[#34d399] text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed">
                  {formatInline(clean)}
                </div>
              );
            })}
          </div>
        );
      } else {
        elements.push(
          <ul key={bIdx} className="my-2 space-y-1.5 pl-5 list-disc text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed">
            {lines.map((l, lIdx) => {
              const clean = l.replace(/^\s*([*+-]|\d+\.)\s+/, '');
              return (
                <li key={lIdx} className="pl-1">
                  {formatInline(clean)}
                </li>
              );
            })}
          </ul>
        );
      }
      return;
    }

    // Callout Quote Block (> Text)
    if (trimmed.startsWith('>')) {
      const quoteContent = trimmed.replace(/^>\s*/gm, '');
      elements.push(
        <blockquote key={bIdx} className="my-4 border-l-3 border-[#2b5747] dark:border-[#34d399] bg-[#f5f8f6] dark:bg-[#15231c] px-4 py-3 rounded-r-xl text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] italic font-reading">
          {formatInline(quoteContent)}
        </blockquote>
      );
      return;
    }

    // Standard Prose Paragraph
    elements.push(
      <p key={bIdx} className="text-xs sm:text-sm leading-[1.75] text-[#2c2c2a] dark:text-[#e4e4e7] font-reading my-2.5">
        {formatInline(trimmed)}
      </p>
    );
  });

  return <div className="space-y-1">{elements}</div>;
}

export default function NotesTab({
  session,
  user,
  settings = {},
  API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
}) {
  const sessionDocs = (
    (session?.source_names && session.source_names.length > 0)
      ? session.source_names
      : (session?.source_name
          ? [session.source_name]
          : (session?.sources && session.sources.length > 0
              ? session.sources
              : (session?.summaries ? Object.keys(session.summaries) : [])))
  ).filter(Boolean);

  const sessionId = session?.id || session?.session_id || session?._id;
  const userId = user?.id || user?.user_id || user?._id;

  const [notesData, setNotesData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState('comprehensive'); // 'comprehensive' | 'cornell' | 'outline' | 'revision'
  const [selectedSource, setSelectedSource] = useState('all');
  const [customFocus, setCustomFocus] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editedText, setEditedText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const styleOptions = [
    {
      id: 'comprehensive',
      name: 'Comprehensive',
      icon: '📚',
      desc: 'Objectives, deep mechanisms, formulas, and high-yield review'
    },
    {
      id: 'cornell',
      name: 'Cornell Notes',
      icon: '📝',
      desc: 'Recall cue questions, structured notes column, and bottom synthesis'
    },
    {
      id: 'outline',
      name: 'Structured Outline',
      icon: '📑',
      desc: 'Hierarchical nested bullet points for rapid structured revision'
    },
    {
      id: 'revision',
      name: 'Quick Revision',
      icon: '⚡',
      desc: 'High-yield cheat sheet with formulas, rules, and exam traps'
    }
  ];

  // Fetch saved notes on mount or when session changes
  useEffect(() => {
    let isMounted = true;
    const fetchSessionNotes = async () => {
      if (!sessionId || !userId) {
        setNotesData(null);
        return;
      }
      setIsLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/notes?user_id=${userId}`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted) {
            if (data && data.notes) {
              setNotesData(data);
              if (data.style) setSelectedStyle(data.style);
            } else {
              setNotesData(null);
            }
          }
        }
      } catch (err) {
        console.warn("Could not fetch session notes:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchSessionNotes();
    return () => { isMounted = false; };
  }, [sessionId, userId, API_BASE]);

  // Handle AI Note Generation
  const handleGenerateNotes = async () => {
    if (isGenerating) return;
    if (!userId) {
      triggerToast('Please sign in to generate study notes.', 'error');
      return;
    }
    if (!sessionId && sessionDocs.length === 0) {
      triggerToast('No documents found in this session. Please upload study material.', 'error');
      return;
    }

    setIsGenerating(true);
    try {
      const chosenSource = (!selectedSource || selectedSource === 'all') ? null : selectedSource;
      const res = await fetch(`${API_BASE}/api/notes/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          session_id: sessionId,
          source_name: chosenSource,
          source_names: sessionDocs,
          style: selectedStyle,
          focus: customFocus.trim() || null
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Failed to generate study notes');
      }

      const data = await res.json();
      setNotesData(data);
      setIsEditing(false);
      triggerToast('Study notes successfully generated!');
    } catch (err) {
      console.error("Error generating notes:", err);
      triggerToast(err.message || 'Error generating notes', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  // Handle Manual Save of Edited Notes
  const handleSaveEdit = async () => {
    if (!sessionId || !userId || isSaving) return;
    setIsSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/notes/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          session_id: sessionId,
          notes: editedText,
          style: notesData?.style || selectedStyle
        })
      });

      if (res.ok) {
        setNotesData(prev => ({
          ...(prev || {}),
          notes: editedText,
          style: prev?.style || selectedStyle
        }));
        setIsEditing(false);
        triggerToast('Notes saved successfully!');
      } else {
        throw new Error('Could not save notes');
      }
    } catch (err) {
      console.error("Error saving notes:", err);
      triggerToast('Failed to save edited notes', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = () => {
    setEditedText(currentNotesText || '');
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditedText('');
  };

  const handleCopy = () => {
    if (!currentNotesText) return;
    navigator.clipboard.writeText(currentNotesText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      triggerToast('Notes copied to clipboard!');
    }).catch(() => {});
  };

  const handleDownload = () => {
    if (!currentNotesText) return;
    const blob = new Blob([currentNotesText], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeTitle = (session?.title || 'study_notes').replace(/[^a-zA-Z0-9_-]/g, '_');
    link.href = url;
    link.download = `${safeTitle}_notes.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    triggerToast('Notes downloaded as Markdown!');
  };

  const triggerToast = (msg, type = 'success') => {
    setToastMessage({ msg, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const currentNotesText = typeof notesData?.notes === 'string'
    ? notesData.notes
    : (notesData?.notes?.notes || (typeof notesData === 'string' ? notesData : ''));

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-[#fafafa] dark:bg-[#121212] font-sans-ui overflow-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div className={`fixed top-18 right-6 z-50 flex items-center gap-2 text-white px-3.5 py-2.5 rounded-xl shadow-xl text-xs font-medium animate-fade-in border ${
          toastMessage.type === 'error' 
            ? 'bg-[#b91c1c] border-red-400/30' 
            : 'bg-[#1a1a1a] dark:bg-[#252525] border-white/10'
        }`}>
          {toastMessage.type === 'error' ? (
            <X className="size-4 text-white" />
          ) : (
            <CheckCircle2 className="size-4 text-[#4ade80]" />
          )}
          <span>{toastMessage.msg}</span>
        </div>
      )}

      {/* Top Header Controls Bar */}
      <div className="shrink-0 bg-white dark:bg-[#1c1c1c] border-b border-[#e4e3df] dark:border-[#2e2e2e] px-4 md:px-8 py-3 flex items-center justify-between gap-3 shadow-2xs z-10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-8 rounded-lg bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center shrink-0">
            <FileText className="size-4.5" strokeWidth={1.8} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading flex items-center gap-2">
              <span>Study Notes</span>
              {notesData?.style && (
                <span className="capitalize text-[10px] px-2 py-0.5 rounded-full bg-[#f1f1ef] dark:bg-[#282828] text-[#5f5f5b] dark:text-[#a3a3a3] font-sans-ui font-medium">
                  {notesData.style}
                </span>
              )}
            </h2>
            <p className="text-[11px] text-[#5f5f5b] dark:text-[#a3a3a3] truncate">
              {sessionDocs.length > 1
                ? `Structured notes synthesized across ${sessionDocs.length} attached documents`
                : sessionDocs[0] || 'Session study guide'}
            </p>
          </div>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex items-center gap-2">
          {currentNotesText && !isEditing && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#f5f5f3] dark:bg-[#262626] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#eaeaec] dark:hover:bg-[#333333] transition-colors cursor-pointer shadow-2xs"
                title="Copy notes to clipboard"
              >
                {copied ? <Check className="size-3.5 text-[#2b5747] dark:text-[#34d399]" /> : <Copy className="size-3.5" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#f5f5f3] dark:bg-[#262626] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#eaeaec] dark:hover:bg-[#333333] transition-colors cursor-pointer shadow-2xs"
                title="Download notes (.md)"
              >
                <Download className="size-3.5" />
                <span className="hidden sm:inline">Export</span>
              </button>

              <button
                type="button"
                onClick={handleStartEdit}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#f5f5f3] dark:bg-[#262626] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] hover:bg-[#eaeaec] dark:hover:bg-[#333333] transition-colors cursor-pointer shadow-2xs"
                title="Edit notes manually"
              >
                <Edit3 className="size-3.5" />
                <span className="hidden sm:inline">Edit</span>
              </button>
            </>
          )}

          {/* Regenerate / Generate Button */}
          <button
            type="button"
            onClick={handleGenerateNotes}
            disabled={isGenerating}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2b5747] hover:bg-[#23473a] text-white transition-colors cursor-pointer shadow-xs disabled:opacity-50"
            title="Generate or update notes with AI"
          >
            {isGenerating ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            <span>{currentNotesText ? 'Regenerate Notes' : 'Generate Notes'}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
        <div className="max-w-4xl mx-auto w-full">
          {/* Initial Loading Skeleton */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-in">
              <Loader2 className="size-7 text-[#2b5747] dark:text-[#34d399] animate-spin mb-3" />
              <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
                Loading session study notes...
              </p>
            </div>
          )}

          {/* AI Generating Animation */}
          {!isLoading && isGenerating && (
            <div className="bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-2xl p-8 md:p-12 text-center shadow-sm animate-fade-in flex flex-col items-center justify-center">
              <div className="size-14 rounded-2xl bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center mb-4 shadow-sm animate-pulse">
                <Sparkles className="size-7" />
              </div>
              <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
                Synthesizing Study Notes
              </h3>
              <p className="mt-2 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] max-w-md leading-relaxed">
                Analyzing document content, extracting structured takeaways, mechanisms, and formatting your {selectedStyle} notes...
              </p>
              <div className="mt-5 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#f5f5f3] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] text-xs font-semibold text-[#2b5747] dark:text-[#34d399]">
                <Loader2 className="size-3.5 animate-spin" />
                <span>Processing with Gemini AI...</span>
              </div>
            </div>
          )}

          {/* Empty State: Notes Generator Wizard */}
          {!isLoading && !isGenerating && !currentNotesText && (
            <div className="bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-2xl p-6 md:p-10 shadow-sm animate-fade-in">
              <div className="text-center max-w-lg mx-auto mb-8">
                <div className="size-12 rounded-2xl bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center mx-auto mb-3 shadow-xs">
                  <FileText className="size-6" strokeWidth={1.8} />
                </div>
                <h3 className="text-lg font-bold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
                  Generate Study & Revision Notes
                </h3>
                <p className="mt-1 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] leading-relaxed">
                  Turn your documents into structured academic notes optimized for revision, active recall, and exams.
                </p>
              </div>

              {/* Step 1: Note Style Selection */}
              <div className="mb-6">
                <label className="block text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] uppercase tracking-wider mb-2.5">
                  1. Choose Note Style
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {styleOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedStyle(opt.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                        selectedStyle === opt.id
                          ? 'border-[#2b5747] dark:border-[#34d399] bg-[#f5f8f6] dark:bg-[#15231c] shadow-xs'
                          : 'border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:border-[#c5c4bf]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center gap-1.5">
                          <span>{opt.icon}</span>
                          <span>{opt.name}</span>
                        </span>
                        {selectedStyle === opt.id && (
                          <Check className="size-3.5 text-[#2b5747] dark:text-[#34d399]" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#5f5f5b] dark:text-[#a3a3a3] leading-normal">
                        {opt.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Source Scope (if multi-doc session) */}
              {sessionDocs.length > 1 && (
                <div className="mb-6">
                  <label className="block text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] uppercase tracking-wider mb-2">
                    2. Document Scope
                  </label>
                  <select
                    value={selectedSource}
                    onChange={(e) => setSelectedSource(e.target.value)}
                    className="w-full h-9 px-3 bg-[#fafafa] dark:bg-[#161616] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-xl text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747]"
                  >
                    <option value="all">Synthesize Across All Attached Documents ({sessionDocs.length})</option>
                    {sessionDocs.map((doc, idx) => (
                      <option key={idx} value={doc}>{doc}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Step 3: Custom Focus (Optional) */}
              <div className="mb-8">
                <label className="block text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] uppercase tracking-wider mb-2">
                  {sessionDocs.length > 1 ? '3.' : '2.'} Custom Focus / Priorities (Optional)
                </label>
                <input
                  type="text"
                  value={customFocus}
                  onChange={(e) => setCustomFocus(e.target.value)}
                  placeholder="e.g., Focus heavily on formulas, step-by-step algorithms, or key definitions"
                  className="w-full h-9 px-3.5 bg-[#fafafa] dark:bg-[#161616] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-xl text-xs text-[#1a1a1a] dark:text-[#f5f5f5] placeholder-[#888888] focus:outline-none focus:border-[#2b5747]"
                />
              </div>

              {/* Submit Button */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleGenerateNotes}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#2b5747] hover:bg-[#23473a] text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-sm"
                >
                  <Sparkles className="size-4" />
                  <span>Generate {styleOptions.find(o => o.id === selectedStyle)?.name || 'Study'} Notes</span>
                </button>
              </div>
            </div>
          )}

          {/* Edit Mode: Textarea Editor */}
          {!isLoading && !isGenerating && currentNotesText && isEditing && (
            <div className="bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-2xl p-5 md:p-6 shadow-sm animate-fade-in flex flex-col gap-3">
              <div className="flex items-center justify-between pb-3 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
                <span className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                  Markdown Notes Editor
                </span>
                <span className="text-[11px] text-[#5f5f5b] dark:text-[#a3a3a3]">
                  Format with standard Markdown (# headings, - bullets, **bold**)
                </span>
              </div>

              <textarea
                value={editedText}
                onChange={(e) => setEditedText(e.target.value)}
                rows={22}
                className="w-full p-4 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-xl text-xs md:text-sm font-mono text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed focus:outline-none focus:border-[#2b5747] resize-y"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#f5f5f3] dark:bg-[#262626] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#2b5747] hover:bg-[#23473a] text-white transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </div>
          )}

          {/* Rendered Notes View */}
          {!isLoading && !isGenerating && currentNotesText && !isEditing && (
            <div className="bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-2xl p-6 md:p-10 shadow-sm animate-fade-in">
              {/* Optional Style Switcher Pill Bar */}
              <div className="flex items-center justify-between gap-3 pb-6 border-b border-[#e4e3df] dark:border-[#2e2e2e] mb-6 flex-wrap">
                <div className="flex items-center gap-1.5 bg-[#f5f5f3] dark:bg-[#161616] p-1 rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e]">
                  {styleOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedStyle(opt.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
                        selectedStyle === opt.id
                          ? 'bg-white dark:bg-[#262626] text-[#2b5747] dark:text-[#34d399] shadow-2xs'
                          : 'text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5]'
                      }`}
                      title={opt.desc}
                    >
                      <span>{opt.icon}</span>
                      <span>{opt.name}</span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
                  <span>Scope:</span>
                  <span className="font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
                    {notesData.source_name || (sessionDocs.length > 1 ? 'All Documents' : sessionDocs[0] || 'Session')}
                  </span>
                </div>
              </div>

              {/* Rich Formatted Markdown Content */}
              <RichNotesContent content={currentNotesText} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
