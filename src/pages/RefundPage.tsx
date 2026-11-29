interface LegalPageProps {
  onBack: () => void;
}

export function RefundPage({ onBack }: LegalPageProps) {
  return (
    <main className="page-container">
      <div className="review-disclaimer" role="note">
        <strong>Draft Notice:</strong> This is a working draft refund policy for digital pass
        purchases via Razorpay. Please have it reviewed before public launch.
      </div>

      <article className="legal-card">
        <p className="eyebrow">Legal</p>
        <h1 className="app-title">Refund Policy</h1>
        <p className="subtitle">Last updated: November 2026</p>

        <h2>1. Digital Time-Limited Passes</h2>
        <p>
          MockValley passes (such as 1-month and 3-month passes) provide immediate digital access to
          practice questions, Current Affairs, and Exam Mode upon payment confirmation.
        </p>

        <h2>2. Duplicate Payments & Technical Errors</h2>
        <p>
          If you are charged twice for the same pass due to a technical error or network issue, or if
          a verified payment fails to activate access after a reasonable check, contact us with your
          Razorpay payment ID and registered email so we can investigate and resolve it promptly.
        </p>

        <h2>3. General Non-Refundability After Use</h2>
        <p>
          Except where required by applicable law or where a billing/technical error occurred, active
          digital passes that have already been used are generally non-refundable once the pass
          period begins. If a refund is approved and processed, the corresponding pass access may be
          revoked.
        </p>

        <button type="button" className="step-btn" style={{ width: "100%", marginTop: 16 }} onClick={onBack}>
          ← Back
        </button>
      </article>
    </main>
  );
}