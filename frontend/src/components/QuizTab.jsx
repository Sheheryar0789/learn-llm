import React, { useState, useEffect } from 'react';
import { HelpCircle, Sparkles, Check, X, RotateCcw, ArrowRight, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function QuizTab({ session, user, API_BASE = 'http://localhost:8000', documents = [], customTitles = {} }) {
  const [selectedDoc, setSelectedDoc] = useState(
    session?.source_names?.[0] || (documents[0] ? (typeof documents[0] === 'string' ? documents[0] : documents[0].source_name || documents[0].title) : '')
  );

  const [quiz, setQuiz] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);

  useEffect(() => {
    if (!selectedDoc && session?.source_names?.[0]) {
      setSelectedDoc(session.source_names[0]);
    }
  }, [session?.source_names, selectedDoc]);

  const handleGenerateQuiz = async () => {
    if (!selectedDoc || isLoading) return;
    setIsLoading(true);
    setQuiz(null);
    setSelectedAnswers({});
    setSubmitted(false);

    try {
      const res = await fetch(`${API_BASE}/api/quiz/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user ? user.id : 'guest',
          source_name: selectedDoc,
          num_questions: 5
        })
      });
      const data = await res.json();
      if (data.questions && Array.isArray(data.questions)) {
        setQuiz(data);
      }
    } catch (e) {
      console.error("Failed to generate quiz:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectOption = (qIdx, optIdx) => {
    if (submitted) return;
    setSelectedAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleSubmitQuiz = () => {
    if (!quiz || !quiz.questions) return;
    let correctCount = 0;
    quiz.questions.forEach((q, idx) => {
      if (selectedAnswers[idx] === q.correct_option_index) {
        correctCount += 1;
      }
    });

    setScore(correctCount);
    setSubmitted(true);

    if (correctCount >= Math.ceil(quiz.questions.length / 2)) {
      try {
        confetti({
          particleCount: 60,
          spread: 55,
          origin: { y: 0.6 }
        });
      } catch (e) {}
    }
  };

  const handleResetQuiz = () => {
    setSelectedAnswers({});
    setSubmitted(false);
    setScore(0);
  };

  const defaultDocTitle = selectedDoc ? selectedDoc.replace(/\.[^/.]+$/, '') : 'Study Material';
  const docTitle = (selectedDoc && customTitles[selectedDoc]) ? customTitles[selectedDoc] : defaultDocTitle;

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-12 md:px-12 md:py-16 flex-1 bg-[#fafafa] font-reading">
      {/* Header */}
      <header className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between pb-8 border-b border-[#e4e3df]">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[#1a1a1a]">
            Quiz Maker
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#5f5f5b] font-sans-ui">
            {docTitle} · Test your comprehension with practice assessments.
          </p>
        </div>

        {/* Deck Select and Action */}
        <div className="flex items-center gap-3 flex-wrap font-sans-ui">
          {documents.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#5f5f5b]">Material:</span>
              <select
                value={selectedDoc}
                onChange={(e) => {
                  setSelectedDoc(e.target.value);
                  setQuiz(null);
                  setSubmitted(false);
                }}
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
            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={isLoading}
              className="h-9 px-4 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" />
                  <span>{quiz ? 'Generate New Quiz' : 'Start Practice Quiz'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="mt-8">
        {isLoading ? (
          <div className="p-12 text-center flex flex-col items-center justify-center">
            <Loader2 className="w-7 h-7 text-[#2b5747] animate-spin mb-3" />
            <p className="text-sm font-semibold text-[#1a1a1a]">Synthesizing practice questions...</p>
            <p className="text-xs text-[#5f5f5b] mt-1 font-sans-ui">Sensei AI is reading {docTitle} and creating multiple-choice questions.</p>
          </div>
        ) : !selectedDoc ? (
          <div className="bg-white rounded-xl border border-[#e4e3df] p-10 text-center shadow-2xs">
            <HelpCircle className="size-8 text-[#888888] mx-auto mb-2" strokeWidth={1.5} />
            <h3 className="text-sm font-semibold text-[#1a1a1a]">No study material selected</h3>
            <p className="text-xs text-[#5f5f5b] mt-1 font-sans-ui">Upload a document to generate custom self-tests.</p>
          </div>
        ) : !quiz ? (
          /* Empty / Initial State */
          <div className="bg-white rounded-xl border border-[#e4e3df] p-10 text-center shadow-2xs">
            <div className="size-11 rounded-full bg-[#f5f5f3] flex items-center justify-center mx-auto mb-3 text-[#2b5747]">
              <HelpCircle className="size-5" strokeWidth={1.7} />
            </div>
            <h3 className="text-base font-semibold text-[#1a1a1a]">
              Ready to test your knowledge on "{docTitle}"?
            </h3>
            <p className="text-xs text-[#5f5f5b] mt-1.5 max-w-md mx-auto leading-relaxed font-sans-ui">
              Sensei will create a 5-question test with explanations and immediate scoring based strictly on this material.
            </p>
            <button
              type="button"
              onClick={handleGenerateQuiz}
              className="mt-6 h-9 px-5 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-2xs font-sans-ui"
            >
              <Sparkles className="size-3.5" />
              <span>Generate 5-Question Quiz</span>
            </button>
          </div>
        ) : (
          /* Active Quiz View */
          <div className="flex flex-col gap-8">
            {/* Score Banner when submitted */}
            {submitted && (
              <div className="bg-white rounded-xl border border-[#e4e3df] p-6 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-sans-ui">
                <div>
                  <span className="text-xs font-semibold text-[#5f5f5b] uppercase tracking-wider block mb-1">
                    Quiz Completed
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#1a1a1a]">
                      {score} / {quiz.questions.length} Correct
                    </span>
                    <span className="text-xs text-[#888888]">
                      ({Math.round((score / quiz.questions.length) * 100)}%)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleResetQuiz}
                    className="h-8 px-3 rounded-lg border border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-xs font-medium text-[#1a1a1a] transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Try Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateQuiz}
                    className="h-8 px-3.5 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-xs font-medium text-white transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <Sparkles className="size-3.5" />
                    <span>New Questions</span>
                  </button>
                </div>
              </div>
            )}

            {/* Questions List */}
            <div className="flex flex-col gap-6">
              {quiz.questions.map((q, qIdx) => {
                const userAnswer = selectedAnswers[qIdx];

                return (
                  <div
                    key={qIdx}
                    className="bg-white rounded-xl border border-[#e4e3df] p-6 shadow-2xs flex flex-col gap-4"
                  >
                    <div className="flex items-center justify-between font-sans-ui">
                      <span className="text-xs font-semibold text-[#888888] uppercase tracking-wider">
                        Question {qIdx + 1} of {quiz.questions.length}
                      </span>
                      {submitted && (
                        userAnswer === q.correct_option_index ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2b5747] bg-[#e8efeb] px-2.5 py-0.5 rounded-full">
                            <Check className="size-3" strokeWidth={2.5} />
                            Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b91c1c] bg-[#fee2e2] px-2.5 py-0.5 rounded-full">
                            <X className="size-3" strokeWidth={2.5} />
                            Incorrect
                          </span>
                        )
                      )}
                    </div>

                    <h3 className="text-base md:text-lg font-medium text-[#1a1a1a] leading-relaxed">
                      {q.question}
                    </h3>

                    {/* Options Grid */}
                    <div className="grid grid-cols-1 gap-2.5 mt-1 font-sans-ui">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = userAnswer === optIdx;
                        let optionStyle = "border-[#e4e3df] bg-white hover:bg-[#f5f5f3] text-[#1a1a1a]";

                        if (submitted) {
                          if (optIdx === q.correct_option_index) {
                            optionStyle = "border-[#2b5747] bg-[#e8efeb] text-[#2b5747] font-semibold";
                          } else if (isSelected && optIdx !== q.correct_option_index) {
                            optionStyle = "border-[#b91c1c] bg-[#fee2e2] text-[#b91c1c]";
                          } else {
                            optionStyle = "border-[#f0f0ed] bg-[#fafafa] text-[#888888]";
                          }
                        } else if (isSelected) {
                          optionStyle = "border-[#2b5747] bg-[#e8efeb] text-[#2b5747] font-semibold";
                        }

                        const optionLetter = String.fromCharCode(65 + optIdx);

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => handleSelectOption(qIdx, optIdx)}
                            className={`p-3 rounded-lg border text-left text-xs sm:text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer ${optionStyle}`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span className="size-6 rounded-md bg-black/5 flex items-center justify-center shrink-0 font-semibold text-xs">
                                {optionLetter}
                              </span>
                              <span className="leading-relaxed flex-1 break-words">{opt}</span>
                            </div>

                            {submitted && (
                              optIdx === q.correct_option_index ? (
                                <Check className="size-4 text-[#2b5747] shrink-0" strokeWidth={2.5} />
                              ) : isSelected ? (
                                <X className="size-4 text-[#b91c1c] shrink-0" strokeWidth={2.5} />
                              ) : null
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Explanation box after submission */}
                    {submitted && q.explanation && (
                      <div className="mt-2 p-3.5 rounded-lg bg-[#f8f5ee] border border-[#e8dfc8] text-xs leading-relaxed text-[#5f5f5b] font-sans-ui">
                        <strong className="text-[#1a1a1a] font-semibold block mb-0.5">Explanation:</strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Submit Action */}
            {!submitted && (
              <div className="flex items-center justify-between pt-4 border-t border-[#e4e3df] font-sans-ui">
                <span className="text-xs text-[#5f5f5b]">
                  {Object.keys(selectedAnswers).length} of {quiz.questions.length} questions answered
                </span>
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  disabled={Object.keys(selectedAnswers).length === 0}
                  className="h-10 px-6 rounded-lg bg-[#2b5747] hover:bg-[#234538] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs disabled:opacity-50 inline-flex items-center gap-2"
                >
                  <span>Submit Quiz</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
