import React, { useState, useEffect } from 'react';
import { HelpCircle, Sparkles, Check, X, RotateCcw, ArrowRight, Loader2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { truncateMiddle, cleanLatexAndArrows } from '../utils/formatters';

export default function QuizTab({
  session,
  user,
  settings = {},
  API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000',
  onQuizCompleted
}) {
  const sessionDocs = session?.source_names || [];
  const defaultCount = settings.quizCount || 10;
  const defaultDifficulty = settings.quizDifficulty || 'Medium';

  const [questionCount, setQuestionCount] = useState(defaultCount);
  const [difficulty, setDifficulty] = useState(defaultDifficulty);
  const [quiz, setQuiz] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState(0);

  // Sync defaults from settings if changed
  useEffect(() => {
    if (settings.quizCount) setQuestionCount(settings.quizCount);
    if (settings.quizDifficulty) setDifficulty(settings.quizDifficulty);
  }, [settings.quizCount, settings.quizDifficulty]);

  // Load saved session quiz on mount or session change
  useEffect(() => {
    if (session?.id) {
      fetchSessionQuiz(session.id);
    } else {
      setQuiz(null);
      setSelectedAnswers({});
      setSubmitted(false);
    }
  }, [session?.id, user?.id]);

  const fetchSessionQuiz = async (sessionId) => {
    if (!sessionId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/sessions/${sessionId}/quiz?user_id=${user?.id}`);
      const data = await res.json();
      if (data.quiz && data.quiz.questions) {
        setQuiz(data.quiz);
      } else {
        setQuiz(null);
      }
    } catch (e) {
      console.error("Failed to load session quiz:", e);
      setQuiz(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (sessionDocs.length === 0 || isLoading) return;
    setIsLoading(true);
    setQuiz(null);
    setSelectedAnswers({});
    setSubmitted(false);

    try {
      const res = await fetch(`${API_BASE}/api/quiz/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id,
          session_id: session?.id,
          source_names: sessionDocs,
          num_questions: questionCount,
          difficulty: difficulty.toLowerCase()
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

    // Record metric
    if (onQuizCompleted) {
      onQuizCompleted();
    } else {
      fetch(`${API_BASE}/api/metrics/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id,
          event_type: 'quiz_completed',
          amount: 1
        })
      }).catch(() => {});
    }

    if (correctCount >= Math.ceil(quiz.questions.length / 2)) {
      try {
        confetti({
          particleCount: 50,
          spread: 60,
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

  const sessionTitle = session?.title || sessionDocs[0] || 'Study Material';

  return (
    <div className="flex-1 flex flex-col font-sans-ui max-w-4xl mx-auto w-full py-6 px-4 md:px-8">
      {/* Quiz Controls Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#e4e3df] dark:border-[#2e2e2e]">
        <div>
          <h2 className="text-xl font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] font-reading">
            Practice Quiz
          </h2>
          <p className="mt-0.5 text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
            Multi-document assessment across {sessionDocs.length} attached file(s).
          </p>
        </div>

        {/* Preset Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Difficulty Preset */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#888888] dark:text-[#a3a3a3]">Diff:</span>
            <select
              value={difficulty}
              disabled={isLoading || submitted}
              onChange={(e) => setDifficulty(e.target.value)}
              className="h-8 px-2.5 bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] cursor-pointer shadow-2xs"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          {/* Question Count Preset */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#888888] dark:text-[#a3a3a3]">Count:</span>
            <select
              value={questionCount}
              disabled={isLoading || submitted}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="h-8 px-2 bg-white dark:bg-[#1c1c1c] border border-[#e4e3df] dark:border-[#2e2e2e] rounded-lg text-xs font-semibold text-[#1a1a1a] dark:text-[#f5f5f5] focus:outline-none focus:border-[#2b5747] cursor-pointer shadow-2xs"
            >
              <option value={10}>10 Qs</option>
              <option value={15}>15 Qs</option>
              <option value={20}>20 Qs</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleGenerateQuiz}
            disabled={isLoading || sessionDocs.length === 0}
            className="h-8 px-3.5 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
          >
            {isLoading ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" />
                <span>{quiz ? 'Regenerate' : 'Generate Quiz'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="mt-6">
        {isLoading ? (
          <div className="p-12 text-center flex flex-col items-center justify-center">
            <Loader2 className="w-7 h-7 text-[#2b5747] dark:text-[#34d399] animate-spin mb-3" />
            <p className="text-sm font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
              Synthesizing {questionCount} {difficulty} questions...
            </p>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mt-1">
              Analyzing concepts from {sessionDocs.map(s => truncateMiddle(s, 18)).join(', ')}.
            </p>
          </div>
        ) : !quiz ? (
          <div className="bg-white dark:bg-[#1c1c1c] rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] p-10 text-center shadow-2xs">
            <div className="size-11 rounded-full bg-[#f5f5f3] dark:bg-[#121212] flex items-center justify-center mx-auto mb-3 text-[#2b5747] dark:text-[#34d399]">
              <HelpCircle className="size-5" strokeWidth={1.8} />
            </div>
            <h3 className="text-base font-semibold text-[#1a1a1a] dark:text-[#f5f5f5]">
              Practice Assessment for "{truncateMiddle(sessionTitle, 36)}"
            </h3>
            <p className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3] mt-1.5 max-w-md mx-auto leading-relaxed">
              Generate a {questionCount}-question {difficulty} multiple-choice test based strictly on your attached documents.
            </p>
            <button
              type="button"
              onClick={handleGenerateQuiz}
              disabled={sessionDocs.length === 0}
              className="mt-6 h-9 px-5 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-2xs disabled:opacity-50"
            >
              <Sparkles className="size-3.5" />
              <span>Start {questionCount}-Question Practice Quiz</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Score Banner when submitted */}
            {submitted && (
              <div className="bg-white dark:bg-[#1c1c1c] rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] p-5 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider block mb-1">
                    Quiz Results
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-[#1a1a1a] dark:text-[#f5f5f5]">
                      {score} / {quiz.questions.length} Correct
                    </span>
                    <span className="text-xs text-[#888888] dark:text-[#737373]">
                      ({Math.round((score / quiz.questions.length) * 100)}%)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleResetQuiz}
                    className="h-8 px-3 rounded-lg border border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-xs font-medium text-[#1a1a1a] dark:text-[#f5f5f5] transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <RotateCcw className="size-3.5" />
                    <span>Try Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateQuiz}
                    className="h-8 px-3.5 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-xs font-medium text-white transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <Sparkles className="size-3.5" />
                    <span>New Questions</span>
                  </button>
                </div>
              </div>
            )}

            {/* Questions List */}
            <div className="flex flex-col gap-5">
              {quiz.questions.map((q, qIdx) => {
                const userAnswer = selectedAnswers[qIdx];

                return (
                  <div
                    key={qIdx}
                    className="bg-white dark:bg-[#1c1c1c] rounded-xl border border-[#e4e3df] dark:border-[#2e2e2e] p-5 shadow-2xs flex flex-col gap-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#888888] dark:text-[#a3a3a3] uppercase tracking-wider">
                        Question {qIdx + 1} of {quiz.questions.length}
                      </span>
                      {submitted && (
                        userAnswer === q.correct_option_index ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2b5747] dark:text-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a] px-2.5 py-0.5 rounded-full">
                            <Check className="size-3" strokeWidth={2.5} />
                            Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b91c1c] dark:text-[#ef4444] bg-[#fee2e2] dark:bg-red-950/30 px-2.5 py-0.5 rounded-full">
                            <X className="size-3" strokeWidth={2.5} />
                            Incorrect
                          </span>
                        )
                      )}
                    </div>

                    <h3 className="text-sm md:text-base font-medium text-[#1a1a1a] dark:text-[#f5f5f5] leading-relaxed">
                      {cleanLatexAndArrows(q.question)}
                    </h3>

                    {/* Options Grid */}
                    <div className="grid grid-cols-1 gap-2 mt-1">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = userAnswer === optIdx;
                        let optionStyle = "border-[#e4e3df] dark:border-[#2e2e2e] bg-white dark:bg-[#1c1c1c] hover:bg-[#f5f5f3] dark:hover:bg-[#252525] text-[#1a1a1a] dark:text-[#f5f5f5]";

                        if (submitted) {
                          if (optIdx === q.correct_option_index) {
                            optionStyle = "border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] font-semibold";
                          } else if (isSelected && optIdx !== q.correct_option_index) {
                            optionStyle = "border-[#b91c1c] dark:border-[#ef4444] bg-[#fee2e2] dark:bg-red-950/30 text-[#b91c1c] dark:text-[#ef4444]";
                          } else {
                            optionStyle = "border-[#e4e3df] dark:border-[#2e2e2e] opacity-50";
                          }
                        } else if (isSelected) {
                          optionStyle = "border-[#2b5747] dark:border-[#34d399] bg-[#e8efeb] dark:bg-[#1f362a] text-[#2b5747] dark:text-[#34d399] font-semibold";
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
                              <span className="size-6 rounded-md bg-black/5 dark:bg-white/10 flex items-center justify-center shrink-0 font-semibold text-xs">
                                {optionLetter}
                              </span>
                              <span className="leading-relaxed flex-1 break-words">{cleanLatexAndArrows(opt)}</span>
                            </div>

                            {submitted && (
                              optIdx === q.correct_option_index ? (
                                <Check className="size-4 text-[#2b5747] dark:text-[#34d399] shrink-0" strokeWidth={2.5} />
                              ) : isSelected ? (
                                <X className="size-4 text-[#b91c1c] dark:text-[#ef4444] shrink-0" strokeWidth={2.5} />
                              ) : null
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Explanation */}
                    {submitted && q.explanation && (
                      <div className="mt-1 p-3 rounded-lg bg-[#f5f5f3] dark:bg-[#121212] border border-[#e4e3df] dark:border-[#2e2e2e] text-xs leading-relaxed text-[#5f5f5b] dark:text-[#a3a3a3]">
                        <strong className="text-[#1a1a1a] dark:text-[#f5f5f5] font-semibold block mb-0.5">Explanation:</strong>
                        {cleanLatexAndArrows(q.explanation)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Submit Action */}
            {!submitted && (
              <div className="flex items-center justify-between pt-4 border-t border-[#e4e3df] dark:border-[#2e2e2e]">
                <span className="text-xs text-[#5f5f5b] dark:text-[#a3a3a3]">
                  {Object.keys(selectedAnswers).length} of {quiz.questions.length} answered
                </span>
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  disabled={Object.keys(selectedAnswers).length === 0}
                  className="h-9 px-5 rounded-lg bg-[#2b5747] hover:bg-[#234538] dark:bg-[#2b5747] dark:hover:bg-[#234538] text-white text-xs font-semibold cursor-pointer transition-colors shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <span>Submit Quiz</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
