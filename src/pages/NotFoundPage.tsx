interface NotFoundPageProps {
  onGoHome: () => void;
}

export function NotFoundPage({ onGoHome }: NotFoundPageProps) {
  return (
    <main className="page-container">
      <section className="state-card" style={{ textAlign: "center", padding: "24px 16px" }}>
        <p className="eyebrow">404</p>
        <h1 className="app-title">Page Not Found</h1>
        <p style={{ marginBottom: 16 }}>
          The screen you were looking for isn’t available. Head back to Home to keep practicing.
        </p>
        <button
          type="button"
          className="step-btn primary-step"
          style={{ width: "100%" }}
          onClick={onGoHome}
        >
          Back to Home
        </button>
      </section>
    </main>
  );
}