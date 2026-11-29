import { useEffect, useState } from "react";
import { QuestionPaletteSheet } from "../components/QuestionPaletteSheet";
import {
  fetchCurrentAffairsMonths,
  fetchCurrentAffairsQuestionIds,
  fetchQuestionById,
  submitPracticeAnswer,
} from "../lib/practiceApi";
import {
  QuotaReachedError,
  type AnswerReview,
  type CurrentAffairsMonth,
  type DifficultyFilter,
  type OptionKey,
  type PracticeQuestion,
} from "../lib/types";

interface CurrentAffairsPageProps {
  onOpenUpgrade: () => void;
}

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

const DIFFICULTY_FILTERS: Array<{ id: DifficultyFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "easy", label: "Easy" },
  { id: "moderate", label: "Moderate" },
  { id: "hard", label: "Hard" },
];

export function CurrentAffairsPage({ onOpenUpgrade }: CurrentAffairsPageProps) {
  const [months, setMonths] = useState<CurrentAffairsMonth[]>([]);
  const [loadingMonths, setLoadingMonths] = useState(true);
  const [monthsError, setMonthsError] = useState<string | null>(null);

  const [selectedMonthId, setSelectedMonthId] = useState<string>("");
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("all");

  const [questionIds, setQuestionIds] = useState<string[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [questionCache, setQuestionCache] = useState<Record<string, PracticeQuestion>>({});
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [questionError, setQuestionError] = useState<string | null>(null);

  const [answersById, setAnswersById] = useState<Record<string, AnswerReview>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // 1. Load active months (newest first) from database
  useEffect(() => {
    let cancelled = false;
    setLoadingMonths(true);
    setMonthsError(null);

    fetchCurrentAffairsMonths()
      .then((list) => {
        if (cancelled) return;
        setMonths(list);
        if (list.length > 0) {
          // Default to first unlocked month (latest free sample for unpaid users, or newest overall)
          const firstUnlocked = list.find((m) => !m.is_locked) ?? list[0];
          setSelectedMonthId(firstUnlocked.id);
        }
      })
      .catch((err) => {
        if (!cancelled) setMonthsError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoadingMonths(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedMonth = months.find((m) => m.id === selectedMonthId) ?? null;
  const isMonthLocked = Boolean(selectedMonth?.is_locked);

  // 2. Load question IDs for selected month_id and difficulty
  useEffect(() => {
    if (!selectedMonthId || isMonthLocked) {
      setQuestionIds([]);
      setCurrentIndex(0);
      setListError(null);
      return;
    }

    let cancelled = false;
    setLoadingList(true);
    setListError(null);
    setQuestionIds([]);
    setCurrentIndex(0);
    setSubmitError(null);

    fetchCurrentAffairsQuestionIds(selectedMonthId, difficulty)
      .then((ids) => {
        if (!cancelled) setQuestionIds(ids);
      })
      .catch((err) => {
        if (!cancelled) setListError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMonthId, difficulty, isMonthLocked]);

  const currentQuestionId = questionIds[currentIndex] ?? null;
  const currentQuestion = currentQuestionId ? questionCache[currentQuestionId] ?? null : null;
  const currentReview = currentQuestionId ? answersById[currentQuestionId] ?? null : null;

  // 3. Fetch active question details
  useEffect(() => {
    if (!currentQuestionId || questionCache[currentQuestionId]) {
      setQuestionError(null);
      return;
    }

    let cancelled = false;
    setLoadingQuestion(true);
    setQuestionError(null);

    fetchQuestionById(currentQuestionId)
      .then((q) => {
        if (!cancelled) setQuestionCache((prev) => ({ ...prev, [q.id]: q }));
      })
      .catch((err) => {
        if (!cancelled) setQuestionError((err as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoadingQuestion(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentQuestionId, questionCache]);

  const handleSelectMonth = (monthId: string) => {
    setSelectedMonthId(monthId);
    setDifficulty("all");
  };

  const handleChooseOption = async (optionKey: OptionKey) => {
    if (!currentQuestionId || submitting) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      const review = await submitPracticeAnswer(currentQuestionId, optionKey);
      setAnswersById((prev) => ({
        ...prev,
        [currentQuestionId]: review,
      }));
    } catch (err) {
      if (err instanceof QuotaReachedError) {
        onOpenUpgrade();
        return;
      }
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryCurrentQuestion = () => {
    if (!currentQuestionId) return;
    setAnswersById((prev) => {
      const next = { ...prev };
      delete next[currentQuestionId];
      return next;
    });
    setSubmitError(null);
  };

  const getOptionNote = (optKey: OptionKey): string => {
    if (!currentReview) return "";
    if (optKey === currentReview.correct) {
      return `Correct answer. ${currentReview.explanation}`;
    }
    return currentReview.option_notes?.[optKey] || "Incorrect option.";
  };

  if (loadingMonths) {
    return (
      <main className="page-container">
        <div className="state-card" role="status">
          Loading current affairs months...
        </div>
      </main>
    );
  }

  if (monthsError) {
    return (
      <main className="page-container">
        <div className="error-card" role="alert">
          <strong>Could not load current affairs months</strong>
          <p>{monthsError}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="page-container">
      <section className="controls-card" aria-label="Current affairs month and difficulty">
        <div className="topic-header-row">
          <span className="field-label" style={{ marginBottom: 0 }}>
            Current Affairs Month
          </span>
          {selectedMonth && !selectedMonth.is_locked && (
            <span className="count-badge">{selectedMonth.question_count} questions</span>
          )}
        </div>

        <div className="month-picker-list" role="tablist" aria-label="Select month">
          {months.map((m) => {
            const isSelected = m.id === selectedMonthId;
            return (
              <button
                key={m.id}
                type="button"
                className={`month-chip ${isSelected ? "is-selected" : ""} ${
                  m.is_locked ? "is-locked" : ""
                }`}
                onClick={() => handleSelectMonth(m.id)}
                aria-pressed={isSelected}
              >
                <span className="month-chip-label">
                  {m.is_locked && <span aria-hidden="true">🔒 </span>}
                  {m.label}
                </span>
                <span className="month-chip-badge">
                  {m.is_locked ? "Paid" : `${m.question_count} Qs`}
                </span>
              </button>
            );
          })}
        </div>

        {!isMonthLocked && (
          <div className="segmented-group" role="group" aria-label="Difficulty filter">
            {DIFFICULTY_FILTERS.map((item) => {
              const isSelected = difficulty === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`segment-btn ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setDifficulty(item.id)}
                  aria-pressed={isSelected}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {isMonthLocked && selectedMonth && (
          <div className="upgrade-card" role="region" aria-label="Locked month prompt">
            <p className="upgrade-title">🔒 {selectedMonth.label} Requires a Pass</p>
            <p className="upgrade-desc">
              Free access includes only the free sample questions in the latest month. Upgrade to a
              1-month or 3-month pass to access all Current Affairs months.
            </p>
            <button
              type="button"
              className="step-btn primary-step"
              style={{ width: "100%", marginTop: 10, minHeight: 42 }}
              onClick={onOpenUpgrade}
            >
              Upgrade to Unlock All Months
            </button>
          </div>
        )}
      </section>

      {!isMonthLocked && loadingList && (
        <div className="state-card" role="status">
          Loading month questions...
        </div>
      )}

      {!isMonthLocked && listError && (
        <div className="error-card" role="alert">
          <strong>Could not load questions</strong>
          <p>{listError}</p>
        </div>
      )}

      {!isMonthLocked && !loadingList && !listError && questionIds.length === 0 && (
        <div className="state-card">
          <strong>No questions for this selection yet</strong>
          <p>
            There are no active questions in {selectedMonth?.label || "this month"} for the{" "}
            {difficulty === "all" ? "selected month" : `${difficulty} difficulty`} filter.
          </p>
        </div>
      )}

      {!isMonthLocked && !loadingList && questionIds.length > 0 && (
        <>
          <div className="progress-bar-row">
            <span className="progress-text">
              Question <strong>{currentIndex + 1}</strong> of <strong>{questionIds.length}</strong>
            </span>
            <button
              type="button"
              className="palette-trigger-btn"
              onClick={() => setPaletteOpen(true)}
            >
              Palette ({Object.keys(answersById).filter((id) => questionIds.includes(id)).length}/
              {questionIds.length})
            </button>
          </div>

          {loadingQuestion && (
            <div className="state-card" role="status">
              Loading question...
            </div>
          )}

          {questionError && (
            <div className="error-card" role="alert">
              <strong>Could not open question</strong>
              <p>{questionError}</p>
            </div>
          )}

          {!loadingQuestion && currentQuestion && (
            <article className="question-card">
              <div className="question-meta">
                <span className={`diff-badge diff-${currentQuestion.difficulty}`}>
                  {currentQuestion.difficulty}
                </span>
                <span className="qid-label">{currentQuestion.id}</span>
              </div>

              <p className="question-text">{currentQuestion.question}</p>

              <div className="options-list" role="radiogroup" aria-label="Answer options">
                {OPTION_KEYS.map((key) => {
                  const isAnswered = Boolean(currentReview);
                  const isChosen = currentReview?.selected === key;
                  const isCorrectOption = currentReview?.correct === key;

                  let stateClass = "";
                  if (isAnswered) {
                    if (isCorrectOption) stateClass = "is-correct";
                    else if (isChosen) stateClass = "is-wrong";
                  }

                  return (
                    <div key={key} className={`option-block ${stateClass}`}>
                      <button
                        type="button"
                        className="option-btn"
                        disabled={isAnswered || submitting}
                        onClick={() => handleChooseOption(key)}
                      >
                        <span className="option-letter">{key}</span>
                        <span className="option-text">{currentQuestion.options[key]}</span>
                      </button>

                      {isAnswered && (
                        <p className="option-note">
                          <strong>{isCorrectOption ? "Why it's right:" : "Why it's wrong:"}</strong>{" "}
                          {getOptionNote(key)}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {submitting && (
                <p className="submitting-note" role="status">
                  Checking answer...
                </p>
              )}

              {submitError && (
                <div className="error-card" role="alert">
                  <p>{submitError}</p>
                </div>
              )}

              {currentReview && (
                <div
                  className={`feedback-banner ${
                    currentReview.is_correct ? "is-correct" : "is-wrong"
                  }`}
                  role="status"
                >
                  <p className="feedback-heading">
                    {currentReview.is_correct
                      ? `Correct! Answer: ${currentReview.correct}`
                      : `Wrong — Correct Answer: ${currentReview.correct}`}
                  </p>
                  <p className="feedback-explanation">{currentReview.explanation}</p>

                  {(currentQuestion.source || currentQuestion.last_verified) && (
                    <p className="source-meta">
                      {currentQuestion.source && (
                        <span>
                          <strong>Source:</strong> {currentQuestion.source}
                        </span>
                      )}
                      {currentQuestion.source && currentQuestion.last_verified && " • "}
                      {currentQuestion.last_verified && (
                        <span>
                          <strong>Last verified:</strong> {currentQuestion.last_verified}
                        </span>
                      )}
                    </p>
                  )}

                  <button
                    type="button"
                    className="retry-btn"
                    onClick={handleRetryCurrentQuestion}
                  >
                    Try Question Again
                  </button>
                </div>
              )}
            </article>
          )}

          <div className="nav-actions-row">
            <button
              type="button"
              className="step-btn"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
            >
              ← Previous
            </button>
            <button
              type="button"
              className="step-btn primary-step"
              disabled={currentIndex >= questionIds.length - 1}
              onClick={() =>
                setCurrentIndex((prev) => Math.min(questionIds.length - 1, prev + 1))
              }
            >
              Next →
            </button>
          </div>
        </>
      )}

      <QuestionPaletteSheet
        isOpen={paletteOpen}
        questionIds={questionIds}
        currentIndex={currentIndex}
        answersById={answersById}
        onSelectIndex={setCurrentIndex}
        onClose={() => setPaletteOpen(false)}
      />
    </main>
  );
}