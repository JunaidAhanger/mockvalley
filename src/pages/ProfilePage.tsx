import { useState } from "react";
import { LegalLinksRow, type LegalDocKey } from "../components/LegalLinksRow";
import { signOutUser } from "../lib/practiceApi";

interface ProfilePageProps {
  email: string | null;
  isPaid: boolean;
  onOpenUpgrade: () => void;
  onOpenLegal?: (doc: LegalDocKey) => void;
}

export function ProfilePage({
  email,
  isPaid,
  onOpenUpgrade,
  onOpenLegal,
}: ProfilePageProps) {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogout = async () => {
    setSigningOut(true);
    setError(null);
    try {
      await signOutUser();
    } catch (err) {
      setError((err as Error).message);
      setSigningOut(false);
    }
  };

  return (
    <main className="page-container">
      <section className="profile-card">
        <p className="eyebrow">Account</p>
        <h1 className="app-title">Your Profile</h1>
        <p className="profile-thanks">Thank you for being a member of MockValley.</p>

        <div className="profile-details">
          <div className="profile-row">
            <span className="profile-label">Email</span>
            <strong className="profile-value">{email || "Signed-in Google User"}</strong>
          </div>

          <div className="profile-row">
            <span className="profile-label">Plan Status</span>
            <span className={`plan-pill ${isPaid ? "is-paid" : "is-free"}`}>
              {isPaid ? "Paid (Active Pass)" : "Free Plan (10 questions / topic)"}
            </span>
          </div>
        </div>

        <div className="profile-actions">
          {!isPaid && (
            <button
              type="button"
              className="step-btn primary-step"
              style={{ width: "100%" }}
              onClick={onOpenUpgrade}
            >
              View Pass Details
            </button>
          )}

          {error && (
            <div className="error-card" role="alert" style={{ margin: 0 }}>
              <p style={{ margin: 0 }}>{error}</p>
            </div>
          )}

          <button
            type="button"
            className="logout-btn"
            disabled={signingOut}
            onClick={handleLogout}
          >
            {signingOut ? "Signing out..." : "Log Out"}
          </button>
        </div>

        {onOpenLegal && (
          <div className="profile-footer-links">
            <LegalLinksRow compact onOpenDoc={onOpenLegal} />
          </div>
        )}
      </section>
    </main>
  );
}