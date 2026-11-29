interface LegalPageProps {
  onBack: () => void;
}

export function ContactPage({ onBack }: LegalPageProps) {
  return (
    <main className="page-container">
      <div className="review-disclaimer" role="note">
        <strong>Draft Notice:</strong> Replace the placeholder support email and address below with
        your verified launch contact details and have this page reviewed before going live.
      </div>

      <article className="legal-card">
        <p className="eyebrow">Support</p>
        <h1 className="app-title">Contact MockValley</h1>
        <p className="subtitle">
          Questions about your pass, a payment ID, account help, or JKSSB study feedback?
        </p>

        <div className="profile-row">
          <span className="profile-label">Support Email</span>
          <strong className="profile-value">support@mockvalley.in</strong>
        </div>

        <div className="profile-row">
          <span className="profile-label">Region</span>
          <strong className="profile-value">Jammu & Kashmir, India</strong>
        </div>

        <div className="profile-row" style={{ borderBottom: 0 }}>
          <span className="profile-label">Helpful Details to Include</span>
          <span className="profile-value">
            Your Google sign-in email, screen name, and (for payment queries) your Razorpay payment
            ID.
          </span>
        </div>

        <button type="button" className="step-btn" style={{ width: "100%", marginTop: 16 }} onClick={onBack}>
          ← Back
        </button>
      </article>
    </main>
  );
}