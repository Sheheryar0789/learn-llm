import React, { useState } from 'react';
import { BookOpen, Copy, Check, FileText, Sparkles, Clock, Layers, Bookmark } from 'lucide-react';
import { truncateMiddle, formatDate, cleanLatexAndArrows } from '../utils/formatters';

// Inline Markdown & Typography Formatter
function formatInline(text) {
  if (!text) return '';
  const cleaned = cleanLatexAndArrows(text);
  // Match bold, italic, inline code, arrows, and remaining LaTeX math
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

// Rich Document Markdown Block Renderer
function RichSummaryContent({ content }) {
  if (!content) return null;

  const cleanedContent = cleanLatexAndArrows(content);
  // Split into logical blocks
  const rawBlocks = cleanedContent.split(/\n\n+/);
  const elements = [];


  rawBlocks.forEach((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return;

    // H1 Heading: Section Banner
    if (trimmed.startsWith('# ')) {
      const headingText = trimmed.replace(/^#\s+/, '');
      elements.push(
        <div key={bIdx} className="pt-8 pb-3 border-b-2 border-[#2b5747] dark:border-[#34d399] mt-6 mb-4">
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-semibold text-[#2b5747] dark:text-[#34d399] font-sans-ui mb-1">
            <Bookmark className="size-3.5" />
            <span>Section</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading tracking-tight">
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
        <h2 key={bIdx} className="text-xl md:text-2xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading mt-8 mb-3 pb-2 border-b border-[#f0f0ed] dark:border-[#2e2e2e]">
          {formatInline(headingText)}
        </h2>
      );
      return;
    }

    // H3 Heading: Sub-topic
    if (trimmed.startsWith('### ')) {
      const headingText = trimmed.replace(/^###\s+/, '');
      elements.push(
        <h3 key={bIdx} className="text-base md:text-lg font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading mt-6 mb-2">
          {formatInline(headingText)}
        </h3>
      );
      return;
    }

    // Horizontal Rule
    if (trimmed === '---' || trimmed === '***') {
      elements.push(
        <hr key={bIdx} className="my-8 border-[#e4e3df] dark:border-[#2e2e2e]" />
      );
      return;
    }

    // Definition List or Key Concept Items (* **Term:** Definition)
    const lines = trimmed.split('\n');
    const isBulletList = lines.every((l) => /^\s*([*+-]|\d+\.)\s+/.test(l));

    if (isBulletList) {
      const hasDefinitions = lines.some((l) => /\*\*[^*]+?\*\*:\s*/.test(l));

      if (hasDefinitions) {
        // Render as highlighted concept cards
        elements.push(
          <div key={bIdx} className="my-4 grid grid-cols-1 gap-2.5">
            {lines.map((l, lIdx) => {
              const clean = l.replace(/^\s*([*+-]|\d+\.)\s+/, '');
              const defMatch = clean.match(/^\*\*([^*]+?)\*\*:\s*(.*)$/);

              if (defMatch) {
                const term = defMatch[1];
                const definition = defMatch[2];
                return (
                  <div key={lIdx} className="p-3.5 rounded-xl bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-3 transition-colors">
                    <span className="font-semibold text-xs sm:text-sm text-[#2b5747] dark:text-[#34d399] font-sans-ui shrink-0 min-w-36">
                      {term}
                    </span>
                    <span className="text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed">
                      {formatInline(definition)}
                    </span>
                  </div>
                );
              }

              return (
                <div key={lIdx} className="pl-4 py-1 border-l-2 border-[#2b5747] dark:border-[#34d399] text-xs sm:text-sm text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed">
                  {formatInline(clean)}
                </div>
              );
            })}
          </div>
        );
      } else {
        // Standard styled bullet list
        elements.push(
          <ul key={bIdx} className="list-disc pl-6 space-y-2 my-4 text-[#1a1a1a] dark:text-[#f5f5f5]">
            {lines.map((l, lIdx) => {
              const clean = l.replace(/^\s*([*+-]|\d+\.)\s+/, '');
              return (
                <li key={lIdx} className="text-sm md:text-base leading-relaxed pl-1">
                  {formatInline(clean)}
                </li>
              );
            })}
          </ul>
        );
      }
      return;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteText = trimmed.replace(/^>\s*/gm, '');
      elements.push(
        <blockquote key={bIdx} className="my-4 pl-4 py-2 border-l-4 border-[#2b5747] dark:border-[#34d399] bg-[#f5f5f3] dark:bg-[#142920] rounded-r-lg text-xs sm:text-sm italic text-[#5f5f5b] dark:text-[#a3a3a3]">
          {formatInline(quoteText)}
        </blockquote>
      );
      return;
    }

    // Standard Analytical Paragraph
    elements.push(
      <p key={bIdx} className="text-sm md:text-base text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed font-reading my-4">
        {formatInline(trimmed)}
      </p>
    );
  });

  return <div className="space-y-1">{elements}</div>;
}

export default function SummaryView({
  session,
  user,
  settings = {},
  API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000',
  onGenerateSummary
}) {
  const [copied, setCopied] = useState(false);
  const [selectedDocIndex, setSelectedDocIndex] = useState(-1); // -1 = merged all docs

  const sessionDocs = session?.source_names || [];
  const rawTitle = session?.title || sessionDocs[0] || 'Study Material';
  const summariesMap = session?.summaries || {};

  // Compute text to display
  let currentSummaryText = '';
  if (selectedDocIndex === -1) {
    if (Object.keys(summariesMap).length > 0) {
      currentSummaryText = Object.entries(summariesMap)
        .map(([docName, s]) => `# Source Material: ${docName}\n\n${s}`)
        .join('\n\n---\n\n');
    } else if (session?.summary) {
      currentSummaryText = session.summary;
    }
  } else {
    const docName = sessionDocs[selectedDocIndex];
    currentSummaryText = summariesMap[docName] || 'No summary generated yet for this individual document.';
  }

  const wordCount = currentSummaryText.trim() ? currentSummaryText.trim().split(/\s+/).length : 0;
  const readTimeMin = Math.max(1, Math.ceil(wordCount / 200));

  const handleCopy = () => {
    if (!currentSummaryText) return;
    navigator.clipboard.writeText(currentSummaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col font-sans-ui overflow-y-auto bg-[#fafafa] dark:bg-[#121212] transition-colors">
      {/* Focused Top Header Toolbar */}
      <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#1c1c1c]/95 backdrop-blur-xs border-b border-[#e4e3df] dark:border-[#2e2e2e] px-4 md:px-12 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-9 rounded-lg bg-[#e8efeb] dark:bg-[#142920] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center shrink-0">
            <BookOpen className="size-4" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] truncate font-reading" title={rawTitle}>
              {truncateMiddle(rawTitle, 45)}
            </h2>
            <div className="flex items-center gap-3 text-[11px] text-[#888888] dark:text-[#a3a3a3]">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" />
                <span>{readTimeMin} min read · {wordCount} words</span>
              </span>
              <span>·</span>
              <span>{sessionDocs.length} {sessionDocs.length === 1 ? 'document' : 'documents'}</span>
            </div>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!currentSummaryText}
            className="h-8 px-3 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#282828] text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs disabled:opacity-40"
            title="Copy summary to clipboard"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-[#2b5747] dark:text-[#34d399]" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" />
                <span>Copy Summary</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Multi-Document Filter Pills (if more than 1 document) */}
      {sessionDocs.length > 1 && (
        <div className="bg-[#f5f5f3] dark:bg-[#1c1c1c] border-b border-[#e4e3df] dark:border-[#2e2e2e] px-4 md:px-12 py-2.5 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs text-[#888888] dark:text-[#a3a3a3] shrink-0 font-medium">View Source:</span>
          <button
            type="button"
            onClick={() => setSelectedDocIndex(-1)}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
              selectedDocIndex === -1
                ? 'bg-[#2b5747] dark:bg-[#10b981] text-white dark:text-slate-900 shadow-2xs'
                : 'bg-white dark:bg-[#121212] text-[#5f5f5b] dark:text-[#a3a3a3] border border-[#e4e3df] dark:border-[#2e2e2e]'
            }`}
          >
            All Documents (Merged)
          </button>
          {sessionDocs.map((doc, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSelectedDocIndex(idx)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                selectedDocIndex === idx
                  ? 'bg-[#2b5747] dark:bg-[#10b981] text-white dark:text-slate-900 shadow-2xs'
                  : 'bg-white dark:bg-[#121212] text-[#5f5f5b] dark:text-[#a3a3a3] border border-[#e4e3df] dark:border-[#2e2e2e]'
              }`}
              title={doc}
            >
              <FileText className="size-3 text-[#2b5747] dark:text-[#34d399]" />
              <span>{truncateMiddle(doc, 24)}</span>
            </button>
          ))}
        </div>
      )}

      {/* Main Focused Reading Body - Expansive Wide Container (max-w-5xl/6xl) */}
      <div className="flex-1 w-full max-w-5xl xl:max-w-6xl mx-auto py-8 md:py-12 px-6 sm:px-8 md:px-12">
        {currentSummaryText ? (
          <article className="font-reading leading-relaxed">
            <div className="bg-white dark:bg-[#1c1c1c] p-8 md:p-14 rounded-2xl border border-[#e4e3df] dark:border-[#2e2e2e] shadow-xs">
              <div className="border-b border-[#eeede9] dark:border-[#2e2e2e] pb-6 mb-8">
                <span className="text-xs font-semibold tracking-wider uppercase text-[#2b5747] dark:text-[#34d399] font-sans-ui block mb-1">
                  Synthesized Study Guide
                </span>
                <h1 className="text-2xl md:text-4xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading tracking-tight leading-tight">
                  {selectedDocIndex === -1 ? rawTitle : sessionDocs[selectedDocIndex]}
                </h1>
                <div className="mt-3 flex items-center gap-3 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] font-sans-ui">
                  <span>Synthesized with Sensei AI</span>
                  <span>·</span>
                  <span className="capitalize">{settings.summaryStyle || 'detailed'} Review Mode</span>
                </div>
              </div>

              {/* Rich Formatted Markdown Content */}
              <RichSummaryContent content={currentSummaryText} />
            </div>
          </article>
        ) : (
          <div className="bg-white dark:bg-[#1c1c1c] p-14 rounded-2xl border border-[#e4e3df] dark:border-[#2e2e2e] text-center shadow-xs">
            <div className="size-12 rounded-xl bg-[#e8efeb] dark:bg-[#142920] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center mx-auto mb-4">
              <Sparkles className="size-6" strokeWidth={1.8} />
            </div>
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
              No Summary Generated Yet
            </h3>
            <p className="mt-2 text-xs text-[#5f5f5b] dark:text-[#a3a3a3] max-w-sm mx-auto leading-relaxed">
              Sensei automatically generates deep, analytical study summaries when documents are uploaded to a workspace.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
