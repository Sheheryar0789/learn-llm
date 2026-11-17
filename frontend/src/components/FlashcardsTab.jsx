import React, { useState, useEffect } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  RotateCcw, 
  Shuffle, 
  Plus, 
  Sparkles, 
  Loader2, 
  Layers, 
  X, 
  Check 
} from 'lucide-react';
import { truncateMiddle, cleanLatexAndArrows } from '../utils/formatters';

export default function FlashcardsTab({
  session,
  user,
  settings = {},
  API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000',
  onFlashcardReviewed
}) {
  const sessionDocs = session?.source_names || [];
  const defaultCount = 10; // default 10 flashcards

  const [cards, setCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Custom Flashcard Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [customQuestion, setCustomQuestion] = useState('');
  const [customAnswer, setCustomAnswer] = useState('');
  const [isSubmittingCustom, setIsSubmittingCustom] = useState(false);

  // Fetch cards on mount or session change
  useEffect(() => {
    if (session?.id) {
      fetchSessionCards(session.id);
    } else if (sessionDocs.length > 0) {
      fetchCards(sessionDocs[0]);
    } else {
      setCards([]);
    }
  }, [session?.id, sessionDocs, user?.id]);

  const fetchSessionCards = async (sessionId) => {
    if (!sessionId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/flashcards?user_id=${user?.id}`);
      const data = await res.json();
      if (data.cards && Array.isArray(data.cards) && data.cards.length > 0) {
        setCards(data.cards);
        setCurrentIndex(0);
        setIsFlipped(false);
      } else if (sessionDocs.length > 0) {
        await fetchCards(sessionDocs[0]);
      } else {
        setCards([]);
      }
    } catch (e) {
      console.error("Error fetching session flashcards:", e);
      setCards([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Space key to flip card & Arrow keys to navigate
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (cards.length === 0) return;
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)) {
        return;
      }

      if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => Math.min(cards.length - 1, i + 1));
        setIsFlipped(false);
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
        setIsFlipped(false);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cards, isFlipped]);

  const handleFlip = () => {
    const nextFlipped = !isFlipped;
    setIsFlipped(nextFlipped);

    // If flipping to reveal answer, track review metric
    if (nextFlipped) {
      fetch(`${API_BASE}/api/metrics/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id,
          event_type: 'flashcard_reviewed',
          amount: 1
        })
      })
      .then(() => {
        if (onFlashcardReviewed) onFlashcardReviewed();
      })
      .catch(() => {});
    }
  };

  const handleShuffle = () => {
    if (cards.length <= 1) return;
    const shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setCards(shuffled);
    setCurrentIndex(0);
    setIsFlipped(false);
  };

  const fetchCards = async (sourceName) => {
    if (!sourceName) return;
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/flashcards/${encodeURIComponent(sourceName)}?user_id=${user?.id}`);
      const data = await res.json();
      if (data.cards && Array.isArray(data.cards)) {
        setCards(data.cards);
        setCurrentIndex(0);
        setIsFlipped(false);
      } else {
        setCards([]);
      }
    } catch (e) {
      console.error("Error fetching flashcards:", e);
      setCards([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateAI = async () => {
    if (sessionDocs.length === 0 || isGenerating) return;
    setIsGenerating(true);
    try {
      const res = await fetch(`${API_BASE}/api/flashcards/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id,
          session_id: session?.id,
          source_names: sessionDocs,
          num_cards: defaultCount
        })
      });
      const data = await res.json();
      if (data.cards && data.cards.length > 0) {
        setCards(data.cards);
        setCurrentIndex(0);
        setIsFlipped(false);
        // Refresh dashboard metrics immediately
        if (onFlashcardReviewed) onFlashcardReviewed();
      }
    } catch (e) {
      console.error("Error generating flashcards with AI:", e);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddCustomCard = async (e) => {
    e.preventDefault();
    if (!customQuestion.trim() || !customAnswer.trim() || sessionDocs.length === 0) return;
    setIsSubmittingCustom(true);

    const newCard = {
      question: customQuestion.trim(),
      answer: customAnswer.trim()
    };

    try {
      const res = await fetch(`${API_BASE}/api/flashcards/custom`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id,
          session_id: session?.id,
          source_name: sessionDocs[0],
          question: newCard.question,
          answer: newCard.answer
        })
      });
      const data = await res.json();
      if (data.cards) {
        setCards(data.cards);
        setCurrentIndex(data.cards.length - 1);
      } else {
        setCards(prev => [...prev, newCard]);
        setCurrentIndex(cards.length);
      }
      setCustomQuestion('');
      setCustomAnswer('');
      setIsAddModalOpen(false);
      setIsFlipped(false);
      if (onFlashcardReviewed) onFlashcardReviewed();
    } catch (err) {
      console.error("Error adding custom flashcard:", err);
      setCards(prev => [...prev, newCard]);
      setCurrentIndex(cards.length);
      setIsAddModalOpen(false);
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  const sessionTitle = session?.title || sessionDocs[0] || 'Study Deck';
  const currentCard = cards[currentIndex];

  return (
    <div className="flex-1 flex flex-col font-sans-ui max-w-4xl mx-auto w-full py-6 px-4 md:px-8">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
        <div>
          <h2 className="text-xl font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
            Interactive Flashcards
          </h2>
          <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
            {truncateMiddle(sessionTitle, 36)} · {cards.length > 0 ? `${cards.length} cards in deck` : 'No cards generated'}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="h-8.5 px-3 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#1a1a1a] dark:text-[#f5f5f5] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
          >
            <Plus className="size-3.5 text-[#2b5747] dark:text-[#34d399]" />
            <span>Add Card</span>
          </button>

          {/* Button strictly says "Generate" */}
          <button
            type="button"
            onClick={handleGenerateAI}
            disabled={isGenerating || sessionDocs.length === 0}
            className="h-8.5 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" />
                <span>Generate</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Flashcard Card Scene */}
      <div className="flex flex-1 flex-col items-center justify-center py-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#2b5747] dark:text-[#34d399] mb-3" />
            <p className="text-sm font-medium text-[#1a1a1a] dark:text-[#f5f5f5]">Loading flashcards...</p>
          </div>
        ) : cards.length === 0 ? (
          <div className="max-w-md w-full bg-white dark:bg-[#1c1c1c] rounded-2xl border border-[#e4e3df] dark:border-[#2e2e2e] p-10 text-center shadow-xs">
            <div className="size-12 rounded-xl bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] flex items-center justify-center mx-auto mb-4">
              <Layers className="size-6" strokeWidth={1.8} />
            </div>
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
              No Flashcards Generated Yet
            </h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mt-2 leading-relaxed">
              Synthesize an interactive 10-card study deck from your session documents with Sensei AI, or create your own custom cards.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={isGenerating || sessionDocs.length === 0}
                className="w-full sm:w-auto h-9 px-5 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
              >
                <Sparkles className="size-3.5" />
                <span>{isGenerating ? 'Generating...' : 'Generate'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="w-full sm:w-auto h-9 px-4 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#1a1a1a] dark:text-[#f5f5f5] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-2xs"
              >
                <Plus className="size-3.5 text-[#2b5747] dark:text-[#34d399]" />
                <span>Add Card Manually</span>
              </button>
            </div>
          </div>
        ) : (
          /* Active Flashcards Deck Display */
          <div className="w-full max-w-xl">
            <div
              onClick={handleFlip}
              className={`w-full aspect-[1.5/1] rounded-2xl border p-8 md:p-10 flex flex-col justify-between shadow-2xs cursor-pointer select-none transition-all duration-200 ${
                isFlipped 
                  ? 'bg-[#f5f5f3] dark:bg-[#222222] border-[#2b5747]/40 dark:border-[#34d399]/40' 
                  : 'bg-white dark:bg-[#1c1c1c] border-[#e4e3df] dark:border-[#2e2e2e]'
              }`}
            >
              {/* Front: Question */}
              {!isFlipped ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">Question</span>
                    <span className="text-[11px] font-mono text-[#888888] dark:text-[#a3a3a3]">{currentIndex + 1} / {cards.length}</span>
                  </div>
                  <p className="my-auto text-lg md:text-xl font-medium text-[#1a1a1a] dark:text-[#f5f5f5] text-center leading-relaxed">
                    {cleanLatexAndArrows(currentCard?.question)}
                  </p>
                  <span className="text-xs text-[#888888] dark:text-[#737373] text-center">Click or press Space to reveal answer</span>
                </>
              ) : (
                /* Back: Answer */
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#2b5747] dark:text-[#34d399] uppercase tracking-wider">Answer</span>
                    <span className="text-[11px] font-mono text-[#2b5747] dark:text-[#34d399]">{currentIndex + 1} / {cards.length}</span>
                  </div>
                  <p className="my-auto text-base md:text-lg font-normal text-[#1a1a1a] dark:text-[#f5f5f5] text-center leading-relaxed">
                    {cleanLatexAndArrows(currentCard?.answer)}
                  </p>
                  <span className="text-xs text-[#888888] dark:text-[#737373] text-center">Click or press Space to flip back</span>
                </>
              )}
            </div>

            {/* Navigation Controls with Shuffle */}
            <div className="mt-6 flex flex-col items-center gap-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(Math.max(0, currentIndex - 1));
                  }}
                  disabled={currentIndex === 0}
                  className="size-9 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center justify-center disabled:opacity-30 cursor-pointer transition-colors shadow-2xs"
                  aria-label="Previous card"
                  title="Previous card (←)"
                >
                  <ChevronLeft className="size-4" strokeWidth={1.8} />
                </button>

                <span className="text-xs font-semibold text-[#5f5f5b] dark:text-[#a3a3a3] tabular-nums px-2">
                  {currentIndex + 1} of {cards.length}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(Math.min(cards.length - 1, currentIndex + 1));
                  }}
                  disabled={currentIndex === cards.length - 1}
                  className="size-9 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#1a1a1a] dark:text-[#f5f5f5] flex items-center justify-center disabled:opacity-30 cursor-pointer transition-colors shadow-2xs"
                  aria-label="Next card"
                  title="Next card (→)"
                >
                  <ChevronRight className="size-4" strokeWidth={1.8} />
                </button>

                {/* Shuffle Button */}
                <button
                  type="button"
                  onClick={handleShuffle}
                  className="size-9 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] flex items-center justify-center cursor-pointer transition-colors shadow-2xs ml-1"
                  title="Shuffle deck"
                >
                  <Shuffle className="size-3.5" strokeWidth={1.8} />
                </button>

                {/* Restart Deck Button */}
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(0);
                  }}
                  className="size-9 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                  title="Restart from first card"
                >
                  <RotateCcw className="size-3.5" strokeWidth={1.8} />
                </button>
              </div>

              <span className="text-[11px] text-[#888888] dark:text-[#737373] text-center">
                Press Space to reveal answer · ← → to navigate · Click Shuffle to randomize
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Manual Add Flashcard Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in font-sans-ui">
          <div className="bg-white dark:bg-[#1c1c1c] rounded-2xl w-full max-w-md p-6 border border-[#e4e3df] dark:border-[#2e2e2e] shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="absolute right-5 top-5 text-[#888888] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer p-1"
            >
              <X className="size-4" />
            </button>

            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] tracking-tight">
              Add Custom Flashcard
            </h3>
            <p className="mt-1 text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
              Target document: {truncateMiddle(sessionDocs[0] || 'Session', 28)}
            </p>

            <form onSubmit={handleAddCustomCard} className="mt-4 flex flex-col gap-3.5">
              <div>
                <label className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] block mb-1">
                  Question / Concept
                </label>
                <textarea
                  required
                  rows={2}
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  placeholder="e.g. What is the role of ATP synthase in oxidative phosphorylation?"
                  className="w-full p-2.5 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] resize-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] block mb-1">
                  Answer / Definition
                </label>
                <textarea
                  required
                  rows={3}
                  value={customAnswer}
                  onChange={(e) => setCustomAnswer(e.target.value)}
                  placeholder="e.g. It synthesizes ATP from ADP and inorganic phosphate driven by proton flux across the inner mitochondrial membrane."
                  className="w-full p-2.5 bg-[#fafafa] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 mt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5f5f5b] dark:text-[#a3a3a3] hover:text-[#1a1a1a] dark:hover:text-[#f5f5f5] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCustom || !customQuestion.trim() || !customAnswer.trim()}
                  className="px-4 py-1.5 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer shadow-2xs disabled:opacity-40"
                >
                  {isSubmittingCustom ? 'Saving...' : 'Save Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
