import { useState } from "react";
import { submitQuestionErrorReport } from "../lib/errorReportApi";

interface ReportErrorButtonProps {
  questionId: string;
}

export function ReportErrorButton({ questionId }: ReportErrorButtonProps) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const handleOpen = () => {
    setErrorMsg(null);
    setSubmittedOk(false);
    setMessage("");
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      await submitQuestionErrorReport(questionId, message);
      setSubmittedOk(true);
      setMessage("");
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="report-err-btn"
        onClick={handleOpen}
        aria-label={`Report an error for question ${questionId}`}
      >
        Report an error
      </button>

      {open && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Report an error for ${questionId}`}
          onClick={() => !submitting && setOpen(false)}
        >
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <div>
                <h2 className="sheet-title">Report an Error</h2>
                <p className="sheet-subtitle">Question ID: {questionId}</p>
              </div>
              <button
                type="button"
                className="sheet-close-btn"
                disabled={submitting}
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>

            {submittedOk ? (
              <div className="feedback-banner is-correct" role="status">
                <p className="feedback-heading">Thank you — report received</p>
                <p className="feedback-explanation">
                  Your note for <strong>{questionId}</strong> has been saved for review.
                </p>
                <button
                  type="button"
                  className="step-btn primary-step"
                  style={{ width: "100%", marginTop: 12 }}
                  onClick={() => setOpen(false)}
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit}>
                <label htmlFor={`err-msg-${questionId}`} className="field-label">
                  What looks wrong? (typo, wrong answer key, unclear explanation, etc.)
                </label>
                <textarea
                  id={`err-msg-${questionId}`}
                  className="error-textarea"
                  rows={4}
                  maxLength={1000}
                  placeholder="Example: Option B should be the correct answer according to official records..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  disabled={submitting}
                  required
                />

                {errorMsg && (
                  <div className="error-card" role="alert" style={{ marginTop: 10 }}>
                    <p style={{ margin: 0 }}>{errorMsg}</p>
                  </div>
                )}

                <div className="nav-actions-row" style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="step-btn"
                    disabled={submitting}
                    onClick={() => setOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="step-btn primary-step"
                    disabled={submitting || !message.trim()}
                  >
                    {submitting ? "Sending..." : "Send Report"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}