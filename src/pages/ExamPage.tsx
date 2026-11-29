import { useCallback, useEffect, useMemo, useState } from "react";
import { ReportErrorButton } from "../components/ReportErrorModal";
import {
  fetchCurrentAffairsMonths,
  fetchTopics,
} from "../lib/practiceApi";
import {
  fetchExamOptions,
  fetchExamResult,
  fetchExamState,
  findActiveExamSessionId,
  saveExamAnswer,
  startExamSession,
  submitExamSession,
  toggleExamMark,
} from "../lib/examApi";
import type {
  CurrentAffairsMonth,
  DifficultyFilter,
  ExamResultResponse,
  ExamScopeType,
  ExamStateResponse,
  OptionKey,
  TopicSummary,
} from "../lib/types";

interface ExamPageProps {
  onOpenUpgrade: () => void;
}

type ExamStage = "setup" | "running" | "result";

const OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D"];

const DIFFICULTIES: Array<{ id: DifficultyFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "easy", label: "Easy" },
  { id: "moderate", label: "Moderate" },
  { id: "hard", label: "Hard" },
];

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ExamPage({ onOpenUpgrade }: ExamPageProps) {
  const [stage, setStage] = useState<ExamStage>("setup");
  const [loadingSetup, setLoadingSetup] = useState(true);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [isPaid, setIsPaid] = useState(false);
  const [freeExamUsed, setFreeExamUsed] = useState(false);
  const [questionCountSetting, setQuestionCountSetting] = useState(30);
  const [durationMinutesSetting, setDurationMinutesSetting] = useState(30);
  const [marksCorrect, setMarksCorrect] = useState(1);
  const [negWrong, setNegWrong] = useState(0);

  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [months, setMonths] = useState<CurrentAffairsMonth[]>([]);
  const [scopeType, setScopeType] = useState<ExamScopeType>("mixed");
  const [scopeId, setScopeId] = useState<string>("");
  const [difficulty, setDifficulty] = useState<DifficultyFilter>("all");
  const [startingExam, setStartingExam] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [examState, setExamState] = useState<ExamStateResponse | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [markingQuestion, setMarkingQuestion] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submittingExam, setSubmittingExam] = useState(false);

  const [resultData, setResultData] = useState<ExamResultResponse | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);

  const openResultForSession = useCallback(async (targetSessionId: string) => {
    setLoadingResult(true);
    setActionError(null);
    try {
      const res = await fetchExamResult(targetSessionId);
      setResultData(res);
      setStage("result");
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setLoadingResult(false);
    }
  }, []);

  const loadExamSessionState = useCallback(
    async (targetSessionId: string) => {
      const state = await fetchExamState(targetSessionId);
      const serverNowMs = new Date(state.server_now).getTime();
      const offset = serverNowMs - Date.now();
      const deadlineMs = new Date(state.deadline).getTime();
      const rem = Math.max(0, Math.floor((deadlineMs - (Date.now() + offset)) / 1000));

      setSessionId(state.session_id);
      setExamState(state);
      setClockOffsetMs(offset);
      setRemainingSeconds(rem);

      if (state.status !== "in_progress" || rem <= 0) {
        await openResultForSession(state.session_id);
      } else {
        setStage("running");
      }
    },
    [openResultForSession]
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingSetup(true);
    setSetupError(null);

    async function init() {
      try {
        const [opts, topicList, monthList, activeId] = await Promise.all([
          fetchExamOptions(),
          fetchTopics().catch(() => []),
          fetchCurrentAffairsMonths().catch(() => []),
          findActiveExamSessionId().catch(() => null),
        ]);
        if (cancelled) return;

        setIsPaid(opts.is_paid);
        setFreeExamUsed(opts.free_exam_used);
        setQuestionCountSetting(opts.default_question_count);
        setDurationMinutesSetting(opts.default_duration_minutes);
        setMarksCorrect(opts.marks_per_correct);
        setNegWrong(opts.negative_marking_per_wrong);
        setTopics(topicList);
        setMonths(monthList);

        if (topicList.length > 0) {
          setScopeId((prev) => prev || topicList[0].id);
        }

        if (activeId) {
          await loadExamSessionState(activeId);
        }
      } catch (err) {
        if (!cancelled) setSetupError((err as Error).message);
      } finally {
        if (!cancelled) setLoadingSetup(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, [loadExamSessionState]);

  useEffect(() => {
    if (stage !== "running" || !examState || !sessionId) return;

    const deadlineMs = new Date(examState.deadline).getTime();

    const tick = () => {
      const estimatedServerNow = Date.now() + clockOffsetMs;
      const secsLeft = Math.max(0, Math.floor((deadlineMs - estimatedServerNow) / 1000));
      setRemainingSeconds(secsLeft);
      if (secsLeft <= 0) {
        openResultForSession(sessionId).catch(() => {});
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [stage, examState, sessionId, clockOffsetMs, openResultForSession]);

  const handleScopeTypeChange = (nextScope: ExamScopeType) => {
    setScopeType(nextScope);
    if (nextScope === "topic") {
      setScopeId(topics[0]?.id ?? "");
    } else if (nextScope === "month") {
      const unlocked = months.find((m) => !m.is_locked) ?? months[0];
      setScopeId(unlocked?.id ?? "");
    } else {
      setScopeId("");
    }
  };

  const handleStartExam = async () => {
    setStartingExam(true);
    setSetupError(null);
    setActionError(null);

    try {
      const started = await startExamSession({
        scope_type: scopeType,
        scope_id: scopeType === "mixed" ? null : scopeId || null,
        difficulty,
      });
      setCurrentIndex(0);
      await loadExamSessionState(started.session_id);
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes("FREE_EXAM_USED")) {
        setFreeExamUsed(true);
      }
      setSetupError(msg);
    } finally {
      setStartingExam(false);
    }
  };

  const questions = examState?.questions ?? [];
  const currentQuestion = questions[currentIndex] ?? null;
  const answers = examState?.answers ?? {};
  const marked = examState?.marked ?? {};

  const unansweredCount = useMemo(() => {
    return questions.filter((q) => !answers[q.id]).length;
  }, [questions, answers]);

  const handleSelectOption = async (optionKey: OptionKey) => {
    if (!sessionId || !currentQuestion || savingAnswer) return;
    setSavingAnswer(true);
    setActionError(null);
    try {
      const res = await saveExamAnswer(sessionId, currentQuestion.id, optionKey);
      if (res.status !== "in_progress") {
        await openResultForSession(sessionId);
        return;
      }
      setExamState((prev) =>
        prev
          ? {
              ...prev,
              answers: res.answers,
              deadline: res.deadline,
            }
          : prev
      );
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes("DEADLINE_EXCEEDED")) {
        await openResultForSession(sessionId);
      } else {
        setActionError(msg);
      }
    } finally {
      setSavingAnswer(false);
    }
  };

  const handleClearAnswer = async () => {
    if (!sessionId || !currentQuestion || savingAnswer) return;
    setSavingAnswer(true);
    setActionError(null);
    try {
      const res = await saveExamAnswer(sessionId, currentQuestion.id, null);
      if (res.status !== "in_progress") {
        await openResultForSession(sessionId);
        return;
      }
      setExamState((prev) =>
        prev
          ? {
              ...prev,
              answers: res.answers,
              deadline: res.deadline,
            }
          : prev
      );
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setSavingAnswer(false);
    }
  };

  const handleToggleMark = async () => {
    if (!sessionId || !currentQuestion || markingQuestion) return;
    setMarkingQuestion(true);
    setActionError(null);
    try {
      const res = await toggleExamMark(sessionId, currentQuestion.id);
      if (res.status !== "in_progress") {
        await openResultForSession(sessionId);
        return;
      }
      setExamState((prev) =>
        prev
          ? {
              ...prev,
              marked: res.marked,
            }
          : prev
      );
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setMarkingQuestion(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!sessionId || submittingExam) return;
    setSubmittingExam(true);
    setActionError(null);
    try {
      await submitExamSession(sessionId);
      setConfirmSubmitOpen(false);
      await openResultForSession(sessionId);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setSubmittingExam(false);
    }
  };

  if (loadingSetup || loadingResult) {
    return (
      <main className="page-container">
        <div className="state-card" role="status">
          {loadingResult ? "Grading exam and preparing review..." : "Loading Exam Mode..."}
        </div>
      </main>
    );
  }

  if (stage === "setup") {
    const freeBlocked = !isPaid && freeExamUsed;

    return (
      <main className="page-container">
        <section className="controls-card" aria-label="Exam setup">
          <p className="eyebrow">
            {isPaid ? "Unlimited Timed Exams" : "Free Mini-Test • 1 Attempt"}
          </p>
          <h1 className="app-title">Exam Mode</h1>
          <p className="subtitle">
            {isPaid
              ? `Configured test: ${questionCountSetting} questions • ${durationMinutesSetting} minutes • +${marksCorrect} correct / -${Math.abs(negWrong)} wrong.`
              : "Free accounts can take one mini-test of 10 questions from free questions (10 minutes)."}
          </p>

          {setupError && (
            <div className="error-card" role="alert" style={{ marginTop: 12 }}>
              <p style={{ margin: 0 }}>{setupError}</p>
            </div>
          )}

          {freeBlocked ? (
            <div className="upgrade-card" style={{ marginTop: 14 }}>
              <p className="upgrade-title">🔒 Free Mini-Test Already Used</p>
              <p className="upgrade-desc">
                You have already taken your one free mini-test. Upgrade to a paid pass for
                unlimited timed exams across all topics and Current Affairs.
              </p>
              <button
                type="button"
                className="step-btn primary-step"
                style={{ width: "100%", marginTop: 10, minHeight: 42 }}
                onClick={onOpenUpgrade}
              >
                Upgrade for Unlimited Exams
              </button>
            </div>
          ) : (
            <>
              <div style={{ marginTop: 14 }}>
                <span className="field-label">Question Scope</span>
                <div className="segmented-group" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                  {(
                    [
                      { id: "mixed", label: "Mixed" },
                      { id: "topic", label: "By Topic" },
                      { id: "month", label: "By Month" },
                    ] as Array<{ id: ExamScopeType; label: string }>
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      className={`segment-btn ${scopeType === sc.id ? "is-selected" : ""}`}
                      onClick={() => handleScopeTypeChange(sc.id)}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>

              {scopeType === "topic" && (
                <div style={{ marginTop: 12 }}>
                  <label htmlFor="exam-topic-select" className="field-label">
                    Choose Topic
                  </label>
                  <select
                    id="exam-topic-select"
                    className="topic-select"
                    style={{ marginBottom: 0 }}
                    value={scopeId}
                    onChange={(e) => setScopeId(e.target.value)}
                  >
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {scopeType === "month" && (
                <div style={{ marginTop: 12 }}>
                  <label htmlFor="exam-month-select" className="field-label">
                    Choose Current Affairs Month
                  </label>
                  <select
                    id="exam-month-select"
                    className="topic-select"
                    style={{ marginBottom: 0 }}
                    value={scopeId}
                    onChange={(e) => setScopeId(e.target.value)}
                  >
                    {months
                      .filter((m) => isPaid || !m.is_locked)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div style={{ marginTop: 12 }}>
                <span className="field-label">Difficulty</span>
                <div className="segmented-group">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className={`segment-btn ${difficulty === d.id ? "is-selected" : ""}`}
                      onClick={() => setDifficulty(d.id)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="exam-meta-box">
                <div>
                  <span className="profile-label">Questions</span>
                  <strong>{isPaid ? questionCountSetting : 10}</strong>
                </div>
                <div>
                  <span className="profile-label">Duration</span>
                  <strong>{isPaid ? `${durationMinutesSetting} mins` : "10 mins"}</strong>
                </div>
              </div>

              <button
                type="button"
                className="step-btn primary-step"
                style={{ width: "100%", marginTop: 14 }}
                disabled={startingExam}
                onClick={handleStartExam}
              >
                {startingExam ? "Starting Exam..." : "Start Exam"}
              </button>
            </>
          )}
        </section>
      </main>
    );
  }

  if (stage === "running" && currentQuestion) {
    const selectedOpt = answers[currentQuestion.id] ?? null;
    const isMarked = Boolean(marked[currentQuestion.id]);

    return (
      <main className="page-container">
        <div className="exam-topbar">
          <div className="exam-progress-group">
            <span className="exam-q-count">
              Q <strong>{currentIndex + 1}</strong>
              <span>/{questions.length}</span>
            </span>
            <span
              className={`timer-pill ${remainingSeconds <= 60 ? "is-urgent" : ""}`}
              aria-live="polite"
            >
              {formatClock(remainingSeconds)}
            </span>
          </div>

          <button
            type="button"
            className="submit-top-btn"
            onClick={() => setConfirmSubmitOpen(true)}
          >
            Submit
          </button>
        </div>

        {actionError && (
          <div className="error-card" role="alert">
            <p style={{ margin: 0 }}>{actionError}</p>
          </div>
        )}

        <article className="question-card">
          <div className="question-meta">
            <span className={`diff-badge diff-${currentQuestion.difficulty}`}>
              {currentQuestion.difficulty}
            </span>
            <span className="status-chip">
              {selectedOpt ? `Selected ${selectedOpt}` : "Unanswered"}
              {isMarked ? " • Marked" : ""}
            </span>
          </div>

          <p className="question-text">{currentQuestion.question}</p>

          <div className="options-list" role="radiogroup" aria-label="Exam options">
            {OPTION_KEYS.map((key) => {
              const active = selectedOpt === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`exam-option-btn ${active ? "is-selected" : ""}`}
                  disabled={savingAnswer}
                  onClick={() => handleSelectOption(key)}
                  aria-pressed={active}
                >
                  <span className="option-letter">{key}</span>
                  <span className="option-text">{currentQuestion.options[key]}</span>
                </button>
              );
            })}
          </div>

          <div className="exam-tool-row">
            <button
              type="button"
              className={`mark-btn ${isMarked ? "is-marked" : ""}`}
              disabled={markingQuestion}
              onClick={handleToggleMark}
            >
              {isMarked ? "★ Marked for Review" : "☆ Mark for Review"}
            </button>
            <button
              type="button"
              className="clear-btn"
              disabled={!selectedOpt || savingAnswer}
              onClick={handleClearAnswer}
            >
              Clear Answer
            </button>
          </div>
        </article>

        <div className="nav-actions-row">
          <button
            type="button"
            className="step-btn"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
          >
            ← Previous
          </button>
          <button
            type="button"
            className="step-btn primary-step"
            disabled={currentIndex >= questions.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
          >
            Next →
          </button>
        </div>

        <section className="exam-palette-card" aria-label="Exam question palette">
          <div className="exam-palette-header">
            <span className="palette-heading">Question Palette</span>
            <span className="palette-meta">
              {questions.length - unansweredCount}/{questions.length} answered
            </span>
          </div>

          <div className="palette-legend">
            <span className="legend-item">
              <span className="legend-dot ex-unanswered" /> Unanswered
            </span>
            <span className="legend-item">
              <span className="legend-dot ex-answered" /> Answered
            </span>
            <span className="legend-item">
              <span className="legend-dot ex-marked" /> Marked
            </span>
            <span className="legend-item">
              <span className="legend-dot ex-ans-marked" /> Ans + Marked
            </span>
          </div>

          <div className="palette-grid">
            {questions.map((q, idx) => {
              const hasAns = Boolean(answers[q.id]);
              const hasMark = Boolean(marked[q.id]);
              const isCurr = idx === currentIndex;

              const stateCls =
                hasAns && hasMark
                  ? "ex-ans-marked"
                  : hasMark
                    ? "ex-marked"
                    : hasAns
                      ? "ex-answered"
                      : "ex-unanswered";

              return (
                <button
                  key={q.id}
                  type="button"
                  className={`palette-cell ${stateCls} ${isCurr ? "is-current" : ""}`}
                  onClick={() => setCurrentIndex(idx)}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </section>

        {confirmSubmitOpen && (
          <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Confirm submit">
            <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
              <h2 className="sheet-title">Submit Exam?</h2>
              <p className="sheet-subtitle" style={{ marginTop: 6, fontSize: "0.9rem" }}>
                You have <strong>{unansweredCount}</strong> unanswered{" "}
                {unansweredCount === 1 ? "question" : "questions"} out of {questions.length}. Once
                submitted, answers cannot be changed.
              </p>

              <div className="nav-actions-row" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="step-btn"
                  disabled={submittingExam}
                  onClick={() => setConfirmSubmitOpen(false)}
                >
                  Keep Practicing
                </button>
                <button
                  type="button"
                  className="step-btn primary-step"
                  disabled={submittingExam}
                  onClick={handleConfirmSubmit}
                >
                  {submittingExam ? "Submitting..." : "Confirm Submit"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  if (stage === "result" && resultData) {
    return (
      <main className="page-container">
        <section className="plan-status-card" aria-label="Exam score summary">
          <p className="eyebrow">
            {resultData.status === "expired" ? "Time Expired • Auto-Submitted" : "Exam Completed"}
          </p>
          <h1 className="app-title">Score: {resultData.score}</h1>
          <p className="subtitle">
            Accuracy: <strong>{resultData.accuracy}%</strong> • Total Questions:{" "}
            <strong>{resultData.total_questions}</strong>
          </p>

          <div className="stats-mini-grid">
            <div className="stat-box is-ok">
              <span>Correct</span>
              <strong>{resultData.correct_count}</strong>
            </div>
            <div className="stat-box is-bad">
              <span>Wrong</span>
              <strong>{resultData.wrong_count}</strong>
            </div>
            <div className="stat-box">
              <span>Unattempted</span>
              <strong>{resultData.unattempted_count}</strong>
            </div>
          </div>

          <button
            type="button"
            className="step-btn primary-step"
            style={{ width: "100%", marginTop: 14 }}
            onClick={() => {
              setResultData(null);
              setExamState(null);
              setSessionId(null);
              setStage("setup");
              fetchExamOptions()
                .then((opts) => {
                  setIsPaid(opts.is_paid);
                  setFreeExamUsed(opts.free_exam_used);
                })
                .catch(() => {});
            }}
          >
            Back to Exam Setup
          </button>
        </section>

        {resultData.by_topic.length > 0 && (
          <section className="controls-card" aria-label="Topic-wise breakdown">
            <h2 className="sheet-title" style={{ marginBottom: 10 }}>
              Topic-Wise Breakdown
            </h2>
            {resultData.by_topic.map((item) => (
              <div key={item.topic_id || item.topic_name} className="breakdown-row">
                <strong className="breakdown-name">{item.topic_name || item.topic_id}</strong>
                <span className="breakdown-metrics">
                  ✓ {item.correct} • ✕ {item.wrong} • — {item.unattempted} / {item.total}
                </span>
              </div>
            ))}
          </section>
        )}

        <section aria-label="Full question review">
          <h2 className="sheet-title" style={{ margin: "12px 0 10px" }}>
            Question Review
          </h2>
          {resultData.review.map((item) => (
            <article key={item.question_id} className="question-card">
              <div className="question-meta">
                <span className={`diff-badge diff-${item.difficulty}`}>
                  Q{item.number} • {item.difficulty}
                </span>
                <span className={`outcome-tag outcome-${item.outcome}`}>{item.outcome}</span>
                <ReportErrorButton questionId={item.question_id} />
              </div>

              <p className="question-text">{item.question}</p>

              <p className="review-choice-line">
                <strong>Your Answer:</strong> {item.selected ?? "Not attempted"} •{" "}
                <strong>Correct Answer:</strong> {item.correct}
              </p>

              <div className="options-list" style={{ marginTop: 10 }}>
                {OPTION_KEYS.map((k) => {
                  const isRight = k === item.correct;
                  const noteText = isRight
                    ? `Correct option. ${item.explanation}`
                    : item.option_notes?.[k] || "Incorrect option.";
                  return (
                    <div
                      key={k}
                      className={`option-block ${isRight ? "is-correct" : ""}`}
                    >
                      <div className="option-btn" style={{ cursor: "default" }}>
                        <span className="option-letter">{k}</span>
                        <span className="option-text">{item.options[k]}</span>
                      </div>
                      <p className="option-note">
                        <strong>{isRight ? "Why it's right:" : "Why it's wrong:"}</strong>{" "}
                        {noteText}
                      </p>
                    </div>
                  );
                })}
              </div>

              {(item.source || item.last_verified) && (
                <p className="source-meta" style={{ marginTop: 10 }}>
                  {item.source && (
                    <span>
                      <strong>Source:</strong> {item.source}
                    </span>
                  )}
                  {item.source && item.last_verified && " • "}
                  {item.last_verified && (
                    <span>
                      <strong>Last verified:</strong> {item.last_verified}
                    </span>
                  )}
                </p>
              )}
            </article>
          ))}
        </section>
      </main>
    );
  }

  return null;
}