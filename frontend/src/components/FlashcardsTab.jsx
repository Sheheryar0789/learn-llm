import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Plus, Sparkles, Loader2, Layers, X, Check } from 'lucide-react';

export default function FlashcardsTab({ session, user, API_BASE = 'http://localhost:8000', documents = [], customTitles = {} }) {
  const [selectedDoc, setSelectedDoc] = useState(
    session?.source_names?.[0] || (documents[0] ? (typeof documents[0] === 'string' ? documents[0] : documents[0].source_name || documents[0].title) : '')
  );

  // Cards start completely empty - NO hardcoded default cards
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

  // Fetch cards whenever selected document changes
  useEffect(() => {
    if (selectedDoc) {
      fetchCards(selectedDoc);
    } else if (session?.source_names?.[0]) {
      setSelectedDoc(session.source_names[0]);
      fetchCards(session.source_names[0]);
    } else {
      setCards([]);
    }
  }, [selectedDoc, session?.source_names, user?.id]);

  // Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (cards.length === 0) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      
      if (e.key === 'ArrowRight') {
        setCurrentIndex((i) => Math.min(cards.length - 1, i + 1));
        setIsFlipped(false);
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((i) => Math.max(0, i - 1));
        setIsFlipped(false);
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setIsFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cards]);

  const fetchCards = async (sourceName) => {
    if (!sourceName) return;
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/flashcards/${encodeURIComponent(sourceName)}?user_id=${user ? user.id : 'guest'}`);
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
    if (!selectedDoc || isGenerating) return;
    setIsGenerating(true);
    try {
      const res = await fetch(`${API_BASE}/api/flashcards/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user ? user.id : 'guest',
          source_name: selectedDoc,
          num_cards: 8
        })
      });
      const data = await res.json();
      if (data.cards && data.cards.length > 0) {
        setCards(data.cards);
        setCurrentIndex(0);
        setIsFlipped(false);
      }
    } catch (e) {
      console.error("Error generating flashcards with AI:", e);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddCustomCard = async (e) => {
    e.preventDefault();
    if (!customQuestion.trim() || !customAnswer.trim() || !selectedDoc) return;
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
          user_id: user ? user.id : 'guest',
          source_name: selectedDoc,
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
    } catch (err) {
      console.error("Error adding custom flashcard:", err);
      // Optimistic fallback
      setCards(prev => [...prev, newCard]);
      setCurrentIndex(cards.length);
      setIsAddModalOpen(false);
    } finally {
      setIsSubmittingCustom(false);
    }
  };

  const defaultDocTitle = selectedDoc ? selectedDoc.replace(/\.[^/.]+$/, '') : (session?.source_names?.[0]?.replace(/\.[^/.]+$/, '') || 'Study Material');
  const docTitle = (selectedDoc && customTitles[selectedDoc]) ? customTitles[selectedDoc] : defaultDocTitle;
  const currentCard = cards[currentIndex];

  return (
    <main className="flex min-h-screen flex-col px-6 py-10 md:px-12 flex-1 bg-[#fafafa]">
      {/* Top Header & Document Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e4e3df]">
        <div>
          <h1 className="text-xl font-semibold text-[#1a1a1a] tracking-tight font-reading">
            Flashcards
          </h1>
          <p className="mt-0.5 text-xs text-[#5f5f5b]">
            {docTitle} · {cards.length > 0 ? `${cards.length} cards available` : 'No cards generated'}
          </p>
        </div>

        {/* Action Controls & Document Selector */}
        <div className="flex items-center gap-3 flex-wrap">
          {documents.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#5f5f5b]">Deck:</span>
              <select
                value={selectedDoc}
                onChange={(e) => setSelectedDoc(e.target.value)}
                className="h-9 px-3 bg-white border border-[#e4e3df] rounded-lg text-xs font-medium text-[#1a1a1a] focus:outline-none focus:border-[#2b5747] cursor-pointer"
              >
                {documents.map((doc, idx) => {
                  const name = typeof doc === 'string' ? doc : (doc.source_name || doc.title);
                  const optTitle = customTitles[name] || name.replace(/\.[^/.]+$/, '');
                  return (
                    <option key={`${name}-${idx}`} value={name}>
                      {optTitle}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {selectedDoc && (
            <>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="h-9 px-3.5 rounded-lg border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#1a1a1a] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
              >
                <Plus className="size-3.5 text-[#2b5747]" />
                <span>Add Card</span>
              </button>

              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={isGenerating}
                className="h-9 px-3.5 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="size-3.5" />
                    <span>{cards.length > 0 ? 'Generate More' : 'Generate with AI'}</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Flashcard Scene */}
      <div className="flex flex-1 flex-col items-center justify-center py-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#2b5747] mb-3" />
            <p className="text-sm font-medium text-[#1a1a1a]">Loading flashcards...</p>
          </div>
        ) : !selectedDoc ? (
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#e4e3df] p-10 text-center shadow-xs">
            <Layers className="w-10 h-10 text-[#888888] mx-auto mb-3" strokeWidth={1.5} />
            <h3 className="text-base font-semibold text-[#1a1a1a]">Select a Document Session</h3>
            <p className="text-xs text-[#5f5f5b] mt-1.5 leading-relaxed">
              Upload a study document or choose an existing document to view and generate flashcards.
            </p>
          </div>
        ) : cards.length === 0 ? (
          /* Empty State when no flashcards exist */
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#e4e3df] p-10 text-center shadow-xs animate-fade-in">
            <div className="w-12 h-12 rounded-xl bg-[#e8efeb] text-[#2b5747] flex items-center justify-center mx-auto mb-4">
              <Layers className="w-6 h-6" strokeWidth={1.7} />
            </div>
            <h3 className="text-base font-semibold text-[#1a1a1a]">
              No Flashcards Generated Yet
            </h3>
            <p className="text-xs text-[#5f5f5b] mt-2 leading-relaxed">
              There are no study cards for <span className="font-semibold text-[#1a1a1a]">"{docTitle}"</span> yet. Generate cards with Sensei AI based on the material, or manually add your own cards.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={isGenerating}
                className="w-full sm:w-auto h-10 px-5 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-2xs"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate with AI</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="w-full sm:w-auto h-10 px-4 rounded-lg border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#1a1a1a] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[#2b5747]" />
                <span>Add Card Manually</span>
              </button>
            </div>
          </div>
        ) : (
          /* Active Flashcards Deck Display */
          <div className="w-full max-w-xl">
            <div
              onClick={() => setIsFlipped(!isFlipped)}
              className={`w-full aspect-[1.5/1] rounded-2xl border p-8 md:p-10 flex flex-col justify-between shadow-xs cursor-pointer select-none transition-all duration-300 ${
                isFlipped ? 'bg-[#f8f5ee] border-[#e8dfc8]' : 'bg-white border-[#e4e3df]'
              }`}
            >
              {/* Front: Question */}
              {!isFlipped ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#888888] uppercase tracking-wider">Question</span>
                    <span className="text-[11px] font-mono text-[#888888]">{currentIndex + 1} / {cards.length}</span>
                  </div>
                  <p className="my-auto text-xl md:text-2xl font-medium text-[#1a1a1a] text-center leading-relaxed">
                    {currentCard?.question}
                  </p>
                  <span className="text-xs text-[#888888] text-center">Click or press Space to reveal answer</span>
                </>
              ) : (
                /* Back: Answer */
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#9a7434] uppercase tracking-wider">Answer</span>
                    <span className="text-[11px] font-mono text-[#9a7434]">{currentIndex + 1} / {cards.length}</span>
                  </div>
                  <p className="my-auto text-lg md:text-xl font-normal text-[#1a1a1a] text-center leading-relaxed">
                    {currentCard?.answer}
                  </p>
                  <span className="text-xs text-[#888888] text-center">Click or press Space to see question</span>
                </>
              )}
            </div>

            {/* Navigation Controls */}
            <div className="mt-8 flex flex-col items-center gap-3">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(Math.max(0, currentIndex - 1));
                  }}
                  disabled={currentIndex === 0}
                  className="size-9 rounded-lg border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#1a1a1a] flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors"
                  aria-label="Previous card"
                >
                  <ChevronLeft className="size-4" strokeWidth={1.8} />
                </button>

                <span className="text-xs font-semibold text-[#5f5f5b] tabular-nums">
                  {currentIndex + 1} of {cards.length}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(Math.min(cards.length - 1, currentIndex + 1));
                  }}
                  disabled={currentIndex === cards.length - 1}
                  className="size-9 rounded-lg border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#1a1a1a] flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors"
                  aria-label="Next card"
                >
                  <ChevronRight className="size-4" strokeWidth={1.8} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsFlipped(false);
                    setCurrentIndex(0);
                  }}
                  className="size-9 rounded-lg border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#5f5f5b] hover:text-[#1a1a1a] flex items-center justify-center cursor-pointer transition-colors ml-2"
                  title="Restart deck"
                >
                  <RotateCcw className="size-3.5" strokeWidth={1.8} />
                </button>
              </div>

              <span className="text-[11px] text-[#888888] text-center">
                Space to flip · ← → to navigate between cards
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Manual Add Flashcard Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 md:p-8 border border-[#e4e3df] shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="absolute right-6 top-6 text-[#888888] hover:text-[#1a1a1a] transition-colors cursor-pointer p-1"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-[#2b5747]" />
              <span className="text-xs font-semibold text-[#2b5747] uppercase tracking-wider">{docTitle}</span>
            </div>
            <h3 className="text-xl font-semibold text-[#1a1a1a] tracking-tight">
              Create Flashcard Manually
            </h3>
            <p className="mt-1 text-xs text-[#5f5f5b]">
              Add a custom study question and answer to this document's deck.
            </p>

            <form onSubmit={handleAddCustomCard} className="mt-6 flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-[#1a1a1a] block mb-1.5">
                  Question / Prompt
                </label>
                <textarea
                  rows={3}
                  value={customQuestion}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  placeholder="e.g. What is the role of mitochondrial ATP synthase?"
                  className="w-full px-3.5 py-2.5 bg-[#fafafa] border border-[#e4e3df] rounded-xl text-sm text-[#1a1a1a] focus:outline-none focus:border-[#2b5747] focus:bg-white resize-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#1a1a1a] block mb-1.5">
                  Answer / Key Takeaway
                </label>
                <textarea
                  rows={3}
                  value={customAnswer}
                  onChange={(e) => setCustomAnswer(e.target.value)}
                  placeholder="e.g. It utilizes the proton electrochemical gradient to synthesize ATP from ADP and inorganic phosphate."
                  className="w-full px-3.5 py-2.5 bg-[#fafafa] border border-[#e4e3df] rounded-xl text-sm text-[#1a1a1a] focus:outline-none focus:border-[#2b5747] focus:bg-white resize-none"
                  required
                />
              </div>

              <div className="mt-4 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#5f5f5b] hover:text-[#1a1a1a] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!customQuestion.trim() || !customAnswer.trim() || isSubmittingCustom}
                  className="px-5 py-2 text-xs font-semibold bg-[#2b5747] hover:bg-[#234538] text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shadow-2xs"
                >
                  {isSubmittingCustom ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Add to Deck</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
