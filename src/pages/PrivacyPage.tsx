interface LegalPageProps {
  onBack: () => void;
}

export function PrivacyPage({ onBack }: LegalPageProps) {
  return (
    <main className="page-container">
      <div className="review-disclaimer" role="note">
        <strong>Draft Notice:</strong> This is a working draft for an Indian education app (aligned
        with standard Indian data protection practices). Please have it reviewed before public launch.
      </div>

      <article className="legal-card">
        <p className="eyebrow">Legal</p>
        <h1 className="app-title">Privacy Policy</h1>
        <p className="subtitle">Last updated: November 2026</p>

        <h2>1. Information We Collect</h2>
        <p>
          When you sign in with Google, we receive your basic account identifier and email address to
          create your learner profile, track practice attempts and exam sessions, and manage pass
          validity. If you submit an error report, we store the question ID, your user ID, and your
          message.
        </p>

        <h2>2. Payments</h2>
        <p>
          Payments are processed through Razorpay. MockValley does not store your full card number,
          UPI PIN, or netbanking password on our servers.
        </p>

        <h2>3. How We Use & Protect Data</h2>
        <p>
          We use your data solely to operate MockValley, enforce free/paid access rules, and improve
          question quality. Data is stored in access-controlled cloud databases over HTTPS.
        </p>

        <h2>4. Your Choices & Contact</h2>
        <p>
          You can log out anytime from your Profile screen or contact us via the Contact page to
          request account or data assistance.
        </p>

        <button type="button" className="step-btn" style={{ width: "100%", marginTop: 16 }} onClick={onBack}>
          ← Back
        </button>
      </article>
    </main>
  );
}