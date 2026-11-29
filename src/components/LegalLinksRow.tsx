export type LegalDocKey = "terms" | "privacy" | "refund" | "contact";

interface LegalLinksRowProps {
  onOpenDoc: (doc: LegalDocKey) => void;
  compact?: boolean;
}

export function LegalLinksRow({ onOpenDoc, compact = false }: LegalLinksRowProps) {
  return (
    <div className={compact ? "inline-legal-links" : "app-footer-links"} aria-label="Legal and support links">
      <button type="button" className="link-pill-btn" onClick={() => onOpenDoc("terms")}>
        Terms of Use
      </button>
      <button type="button" className="link-pill-btn" onClick={() => onOpenDoc("privacy")}>
        Privacy Policy
      </button>
      <button type="button" className="link-pill-btn" onClick={() => onOpenDoc("refund")}>
        Refund Policy
      </button>
      <button type="button" className="link-pill-btn" onClick={() => onOpenDoc("contact")}>
        Contact
      </button>
    </div>
  );
}