export type LegalDocKey = "terms" | "privacy" | "refund" | "contact";

interface LegalLinksRowProps {
  onOpenDoc: (doc: LegalDocKey) => void;
  compact?: boolean;
}

export function LegalLinksRow({ onOpenDoc, compact = false }: LegalLinksRowProps) {
  return (
    <div
      className={compact ? "inline-legal-links" : "app-footer-links"}
      aria-label="Legal and support links"
    >
      <button type="button" className="legal-text-link" onClick={() => onOpenDoc("terms")}>
        Terms
      </button>
      <span className="legal-sep" aria-hidden="true">·</span>
      <button type="button" className="legal-text-link" onClick={() => onOpenDoc("privacy")}>
        Privacy
      </button>
      <span className="legal-sep" aria-hidden="true">·</span>
      <button type="button" className="legal-text-link" onClick={() => onOpenDoc("refund")}>
        Refunds
      </button>
      <span className="legal-sep" aria-hidden="true">·</span>
      <button type="button" className="legal-text-link" onClick={() => onOpenDoc("contact")}>
        Contact
      </button>
    </div>
  );
}