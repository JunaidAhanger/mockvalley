interface LegalPageProps {
  onBack: () => void;
}

export function TermsPage({ onBack }: LegalPageProps) {
  return (
    <main className="page-container">
      <div className="review-disclaimer" role="note">
        <strong>Draft Notice:</strong> This is a working draft for an Indian education app. Please
        have it reviewed by a qualified legal advisor before public launch.
      </div>

      <article className="legal-card">
        <p className="eyebrow">Legal</p>
        <h1 className="app-title">Terms of Use</h1>
        <p className="subtitle">Last updated: November 2026 • Governed by the laws of India</p>

        <h2>1. Educational Purpose</h2>
        <p>
          MockValley provides practice multiple-choice questions and study tools for aspirants
          preparing for JKSSB and related examinations. MockValley is an independent study aid and
          is not affiliated with or endorsed by JKSSB or any government body.
        </p>

        <h2>2. Accounts & Acceptable Use</h2>
        <p>
          You sign in using Google authentication. You agree to use MockValley only for personal
          exam preparation and not to copy, scrape, redistribute, or resell question banks or test
          content.
        </p>

        <h2>3. Passes & Access</h2>
        <p>
          Free access provides a limited set of sample questions and one mini-test. Paid passes grant
          time-limited access (such as 1-month or 3-month passes) for the duration specified at
          purchase.
        </p>

        <h2>4. No Guarantee of Exam Results</h2>
        <p>
          While we verify questions carefully, exam syllabi, notifications, and answer keys can
          change. Always cross-check official notifications and authoritative sources.
        </p>

        <button type="button" className="step-btn" style={{ width: "100%", marginTop: 16 }} onClick={onBack}>
          ← Back
        </button>
      </article>
    </main>
  );
}