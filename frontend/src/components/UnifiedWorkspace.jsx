import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, MessageSquare, FileText, ArrowUp, Sparkles, Loader2, BookOpen, Layers, RefreshCw } from 'lucide-react';

// Lightweight Markdown Formatter Component for AI outputs
function FormattedText({ content }) {
  if (!content) return null;

  const lines = content.split('\n');
  const elements = [];
  let currentList = [];

  const flushList = (keyPrefix) => {
    if (currentList.length > 0) {
      elements.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1.5 my-2">
          {currentList.map((item, idx) => (
            <li key={idx} className="text-sm md:text-[15px] leading-relaxed text-[#1a1a1a]">
              {formatInline(item)}
            </li>
          ))}
        </ul>
      );
      currentList = [];
    }
  };

  const formatInline = (text) => {
    const parts = text.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-[#1a1a1a]">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={idx} className="italic text-[#1a1a1a]">{part.slice(1, -1)}</em>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={idx} className="bg-[#f5f5f3] px-1.5 py-0.5 rounded text-xs font-mono text-[#2e5e4e]">{part.slice(1, -1)}</code>;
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
        <h2 key={index} className="text-lg md:text-xl font-semibold tracking-tight text-[#1a1a1a] mt-6 mb-2 border-b border-[#e4e3df] pb-1">
          {formatInline(trimmed.slice(2))}
        </h2>
      );
    } else if (trimmed.startsWith('## ')) {
      flushList(index);
      elements.push(
        <h3 key={index} className="text-base md:text-lg font-semibold tracking-tight text-[#1a1a1a] mt-5 mb-2">
          {formatInline(trimmed.slice(3))}
        </h3>
      );
    } else if (trimmed.startsWith('### ')) {
      flushList(index);
      elements.push(
        <h4 key={index} className="text-sm md:text-base font-semibold text-[#1a1a1a] mt-4 mb-1.5">
          {formatInline(trimmed.slice(4))}
        </h4>
      );
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || /^\d+\.\s/.test(trimmed)) {
      const listContent = trimmed.replace(/^([-*]|\d+\.)\s+/, '');
      currentList.push(listContent);
    } else {
      flushList(index);
      elements.push(
        <p key={index} className="text-sm md:text-[15px] leading-[1.7] text-[#1a1a1a] my-2">
          {formatInline(trimmed)}
        </p>
      );
    }
  });

  flushList('final');

  return <div className="space-y-1">{elements}</div>;
}

export default function UnifiedWorkspace({ 
  session, 
  onSendMessage, 
  isChatSending, 
  activeTab = 'summary', 
  onTabChange, 
  API_BASE = 'http://localhost:8000', 
  user,
  customTitles = {}
}) {
  const [inputMessage, setInputMessage] = useState('');
  const [openCitation, setOpenCitation] = useState(null);
  const [keyConcepts, setKeyConcepts] = useState([]);
  const [isLoadingConcepts, setIsLoadingConcepts] = useState(false);
  const endRef = useRef(null);

  const rawSourceName = session?.source_names?.[0] || 'Study Material';
  const defaultTitle = rawSourceName.replace(/\.[^/.]+$/, '');
  const docTitle = customTitles[rawSourceName] || defaultTitle;
  const fileExtension = rawSourceName.includes('.') ? rawSourceName.split('.').pop().toUpperCase() : 'DOC';

  // Check if current document is being actively summarized
  const isSummarizing = Boolean(
    session?.isSummarizing ||
    session?.thread_id?.startsWith('summarizing-') ||
    (session?.summaries && Object.values(session.summaries).some(s => typeof s === 'string' && s.includes('Summarizing')))
  );

  useEffect(() => {
    if (activeTab === 'ask') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [session?.chatHistory, isChatSending, activeTab]);

  // AI-generated Key Concepts: fetch only genuine concepts from the backend
  const fetchKeyConcepts = async () => {
    if (!session?.source_names?.[0] || isSummarizing) return;
    setIsLoadingConcepts(true);
    try {
      const res = await fetch(`${API_BASE}/api/key-concepts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id || 'guest',
          source_name: session.source_names[0]
        })
      });
      const data = await res.json();
      if (data.concepts && Array.isArray(data.concepts)) {
        setKeyConcepts(data.concepts);
      }
    } catch (e) {
      console.error("Error fetching AI key concepts:", e);
    } finally {
      setIsLoadingConcepts(false);
    }
  };

  useEffect(() => {
    if (!isSummarizing && session?.source_names?.[0]) {
      fetchKeyConcepts();
    } else {
      setKeyConcepts([]);
    }
  }, [session?.source_names, isSummarizing, user?.id]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!inputMessage.trim() || isChatSending) return;
    onSendMessage(inputMessage.trim());
    setInputMessage('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-screen bg-[#fafafa] overflow-hidden">
      {activeTab === 'summary' ? (
        /* SUMMARY VIEW */
        <main className="mx-auto w-full max-w-5xl px-6 py-10 md:px-12 overflow-y-auto flex-1">
          {/* Back link */}
          <button
            onClick={() => onTabChange && onTabChange('home')}
            className="inline-flex items-center gap-1.5 text-xs text-[#5f5f5b] hover:text-[#1a1a1a] transition-colors cursor-pointer"
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.8} />
            <span>All documents</span>
          </button>

          {/* Header */}
          <header className="mt-6 flex flex-col gap-6 border-b border-[#e4e3df] pb-8 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded bg-[#e8efeb] text-[#2b5747] uppercase">
                  {fileExtension}
                </span>
                <span className="text-xs text-[#888888]">Grounded Study Material</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a] font-reading">
                {docTitle}
              </h1>
              <p className="mt-1.5 text-xs text-[#888888]">
                {rawSourceName} · Vector Indexed · Instant QA Available
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => onTabChange && onTabChange('flashcards')}
                className="h-10 rounded-lg px-3.5 border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#1a1a1a] inline-flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
              >
                <Layers className="size-4 text-[#2b5747]" strokeWidth={1.8} />
                <span>Flashcards</span>
              </button>
              <button
                onClick={() => onTabChange && onTabChange('ask')}
                className="h-10 rounded-lg px-4 bg-[#2b5747] hover:bg-[#234538] text-white inline-flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
              >
                <MessageSquare className="size-4" strokeWidth={1.8} />
                <span>Ask Sensei</span>
              </button>
            </div>
          </header>

          <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_300px]">
            {/* Summary Text Column */}
            <article aria-labelledby="summary-heading" className="max-w-[65ch]">
              <div className="flex items-center justify-between mb-3">
                <h2 id="summary-heading" className="text-xs font-semibold text-[#5f5f5b] uppercase tracking-wider">
                  Document Summary
                </h2>
                {isSummarizing && (
                  <span className="text-xs font-medium text-[#2b5747] flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Processing...</span>
                  </span>
                )}
              </div>

              <div>
                {/* Dedicated Loading Animation for Document Summarization */}
                {isSummarizing ? (
                  <div className="rounded-2xl border border-[#2b5747]/20 bg-gradient-to-br from-[#f2f7f4] via-[#e8efeb]/60 to-white p-6 shadow-2xs animate-pulse">
                    <div className="flex items-start gap-4">
                      <div className="w-10 h-10 rounded-xl bg-[#2b5747]/10 flex items-center justify-center text-[#2b5747] shrink-0 mt-0.5">
                        <Sparkles className="w-5 h-5 animate-spin text-[#2b5747]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-semibold text-[#1a1a1a]">
                          Sensei AI is Summarizing Your Document
                        </h3>
                        <p className="mt-1 text-xs text-[#5f5f5b] leading-relaxed">
                          Extracting semantic chunks, synthesizing core insights, and building study notes. This takes just a few seconds...
                        </p>
                        
                        {/* Animated progress bar */}
                        <div className="mt-4 h-1.5 w-full bg-[#d6e4dc] rounded-full overflow-hidden">
                          <div className="h-full bg-[#2b5747] rounded-full w-2/3 animate-pulse" />
                        </div>
                      </div>
                    </div>
                  </div>
                ) : session?.summaries && Object.values(session.summaries).length > 0 ? (
                  Object.values(session.summaries).map((sumText, i) => (
                    <FormattedText key={i} content={sumText} />
                  ))
                ) : (
                  <div className="p-8 rounded-xl border border-dashed border-[#e4e3df] text-center">
                    <BookOpen className="w-8 h-8 text-[#888888] mx-auto mb-2" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-[#1a1a1a]">No summary available yet</p>
                    <p className="text-xs text-[#5f5f5b] mt-1">
                      Upload your material to automatically generate AI study notes.
                    </p>
                  </div>
                )}
              </div>
            </article>

            {/* Key Concepts Sidebar Column */}
            <aside aria-labelledby="concepts-heading" className="lg:sticky lg:top-8 lg:self-start">
              <div className="flex items-center justify-between">
                <h2 id="concepts-heading" className="text-xs font-semibold text-[#5f5f5b] uppercase tracking-wider">
                  Key concepts
                </h2>
                {!isSummarizing && keyConcepts.length > 0 && (
                  <button
                    onClick={fetchKeyConcepts}
                    disabled={isLoadingConcepts}
                    className="text-[#888888] hover:text-[#2b5747] p-1 rounded transition-colors cursor-pointer"
                    title="Refresh AI Key Concepts"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingConcepts ? 'animate-spin' : ''}`} />
                  </button>
                )}
              </div>

              <div className="mt-4">
                {isSummarizing ? (
                  /* Loading state during summarization */
                  <div className="p-5 rounded-xl bg-white border border-[#e4e3df] text-center">
                    <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#2b5747]">
                      <span className="w-2 h-2 rounded-full bg-[#2b5747] animate-ping" />
                      <span>Extracting concepts...</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#888888] leading-relaxed">
                      AI concepts will appear once document summarization finishes.
                    </p>
                  </div>
                ) : isLoadingConcepts ? (
                  /* Loading state when fetching concepts */
                  <div className="p-5 rounded-xl bg-white border border-[#e4e3df] text-center">
                    <Loader2 className="w-4 h-4 animate-spin text-[#2b5747] mx-auto mb-2" />
                    <p className="text-xs text-[#5f5f5b]">Generating structured concepts...</p>
                  </div>
                ) : keyConcepts.length > 0 ? (
                  /* Genuine AI Key Concepts */
                  <dl className="flex flex-col gap-5">
                    {keyConcepts.map((concept, idx) => (
                      <div key={idx} className="pb-4 border-b border-[#f0f0ed] last:border-b-0">
                        <dt className="text-sm font-semibold text-[#1a1a1a]">{concept.term}</dt>
                        <dd className="mt-1 text-xs leading-relaxed text-[#5f5f5b]">{concept.definition}</dd>
                        {concept.page && (
                          <span className="mt-2 inline-block text-[11px] text-[#2b5747] font-mono bg-[#e8efeb] px-2 py-0.5 rounded font-medium">
                            {concept.page}
                          </span>
                        )}
                      </div>
                    ))}
                  </dl>
                ) : (
                  /* Clean empty state when no concepts exist */
                  <div className="p-5 rounded-xl bg-white border border-[#e4e3df] text-center">
                    <p className="text-xs text-[#5f5f5b]">No key concepts generated yet.</p>
                    <button
                      type="button"
                      onClick={fetchKeyConcepts}
                      disabled={isLoadingConcepts}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors shadow-2xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Generate Concepts (AI)</span>
                    </button>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </main>
      ) : (
        /* ASK / CHAT VIEW */
        <main className="flex h-screen flex-col flex-1 bg-[#fafafa]">
          {/* Header */}
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#e4e3df] px-6 md:px-10 bg-[#fafafa]">
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="size-4 text-[#5f5f5b] shrink-0" strokeWidth={1.5} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[#1a1a1a]">{docTitle}</p>
                <p className="truncate text-[11px] text-[#888888]">
                  Answers grounded strictly in {rawSourceName}
                </p>
              </div>
            </div>
            <button
              onClick={() => onTabChange && onTabChange('summary')}
              className="shrink-0 text-xs font-semibold text-[#2e5e4e] hover:underline cursor-pointer"
            >
              View summary
            </button>
          </header>

          {/* Chat Messages Thread */}
          <div className="flex-1 overflow-y-auto">
            <div className="mx-auto w-full max-w-3xl px-6 py-10 md:px-10">
              <ol className="flex flex-col gap-8">
                {session?.chatHistory && session.chatHistory.length > 0 ? (
                  session.chatHistory.map((m, index) => {
                    const isUser = m.role === 'user';
                    return (
                      <li key={index} className={isUser ? 'flex justify-end' : ''}>
                        {isUser ? (
                          <div className="max-w-[80%] rounded-2xl bg-[#f5f5f3] px-5 py-3 text-sm leading-relaxed text-[#1a1a1a]">
                            {m.content}
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2">
                            <span className="text-xs font-semibold text-[#1a1a1a] flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#2b5747]" />
                              Sensei Tutor
                            </span>
                            <div className="text-sm leading-relaxed text-[#1a1a1a]">
                              <FormattedText content={m.content} />
                            </div>
                            
                            {/* Sources Pill List if citations present */}
                            {m.citations && m.citations.length > 0 && (
                              <div className="mt-3 flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-[#888888]">Sources:</span>
                                {m.citations.map((c, citeIdx) => (
                                  <span
                                    key={citeIdx}
                                    className="bg-[#f8f5ee] border border-[#e8dfc8] text-xs text-[#9a7434] px-2.5 py-1 rounded-md font-medium"
                                  >
                                    {c.label || c.source_file || `Section ${citeIdx + 1}`}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })
                ) : (
                  /* Clean starter prompts */
                  <div className="py-16 text-center flex flex-col items-center justify-center">
                    <div className="size-12 rounded-full bg-[#e8efeb] text-[#2b5747] flex items-center justify-center mb-3">
                      <MessageSquare className="size-6" strokeWidth={1.7} />
                    </div>
                    <h3 className="text-base font-semibold text-[#1a1a1a]">Ask Sensei Anything</h3>
                    <p className="mt-1 text-xs text-[#5f5f5b] max-w-sm">
                      Questions are answered strictly using context retrieved from <span className="font-semibold text-[#1a1a1a]">{docTitle}</span>.
                    </p>
                    <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-md">
                      <button
                        type="button"
                        onClick={() => onSendMessage("What are the main key concepts and definitions covered in this material?")}
                        className="text-xs bg-white border border-[#e4e3df] hover:border-[#2b5747] px-3.5 py-2 rounded-lg text-[#1a1a1a] transition-colors cursor-pointer shadow-2xs"
                      >
                        "What are the main key concepts?"
                      </button>
                      <button
                        type="button"
                        onClick={() => onSendMessage("Can you give me a summary of the most important points for exam revision?")}
                        className="text-xs bg-white border border-[#e4e3df] hover:border-[#2b5747] px-3.5 py-2 rounded-lg text-[#1a1a1a] transition-colors cursor-pointer shadow-2xs"
                      >
                        "Exam revision takeaways"
                      </button>
                    </div>
                  </div>
                )}

                {isChatSending && (
                  <li className="text-xs text-[#2b5747] font-medium flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Searching material and formulating answer...</span>
                  </li>
                )}
              </ol>
              <div ref={endRef} />
            </div>
          </div>

          {/* Chat Input Bar */}
          <div className="shrink-0 border-t border-[#e4e3df] bg-[#fafafa]">
            <div className="mx-auto w-full max-w-3xl px-6 py-4 md:px-10 flex flex-col gap-2">
              <form onSubmit={handleSend} className="flex items-center gap-2 rounded-xl border border-[#e4e3df] bg-white p-2 focus-within:border-[#2e5e4e] shadow-2xs">
                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Ask a question about ${docTitle}...`}
                  disabled={isChatSending}
                  className="flex-1 bg-transparent px-3 py-1.5 text-sm outline-none placeholder:text-[#888888]"
                />
                <button
                  type="submit"
                  disabled={!inputMessage.trim() || isChatSending}
                  className="size-8 shrink-0 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white flex items-center justify-center disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <ArrowUp className="size-4" strokeWidth={2} />
                </button>
              </form>
              <span className="text-[11px] text-[#888888] text-center">
                Press Enter to send · Shift + Enter for a new line
              </span>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
