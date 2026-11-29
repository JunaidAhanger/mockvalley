const WELCOME_STORAGE_KEY = "mockvalley_welcome_seen_v1";

export function hasSeenWelcome(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) === "1";
  } catch {
    return true;
  }
}

export function markWelcomeSeen(): void {
  try {
    window.localStorage.setItem(WELCOME_STORAGE_KEY, "1");
  } catch {
    // Ignore storage quota/private-mode errors
  }
}

interface WelcomeModalProps {
  isOpen: boolean;
  onDismiss: () => void;
}

export function WelcomeModal({ isOpen, onDismiss }: WelcomeModalProps) {
  if (!isOpen) return null;

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label="Welcome to MockValley">
      <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
        <p className="eyebrow">Welcome to MockValley</p>
        <h2 className="sheet-title" style={{ fontSize: "1.25rem" }}>
          Smart JKSSB GK & Current Affairs Prep
        </h2>

        <div className="welcome-section">
          <h3>What’s Free to Try</h3>
          <p>
            Free accounts can practice <strong>is_free</strong> questions (up to{" "}
            <strong>10 distinct questions per topic</strong>, with unlimited retries on questions you
            already attempted) plus <strong>one 10-question mini-test</strong>. Paid passes unlock
            all questions, Current Affairs months, and unlimited timed exams.
          </p>
        </div>

        <div className="welcome-section">
          <h3>Install on Your Phone Home Screen</h3>
          <p>
            <strong>Android (Chrome):</strong> Tap the <strong>⋮</strong> menu and choose{" "}
            <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            <br />
            <strong>iPhone (Safari):</strong> Tap <strong>Share</strong> and choose{" "}
            <strong>Add to Home Screen</strong>.
          </p>
        </div>

        <button
          type="button"
          className="step-btn primary-step"
          style={{ width: "100%", marginTop: 14 }}
          onClick={onDismiss}
        >
          Get Started
        </button>
      </div>
    </div>
  );
}