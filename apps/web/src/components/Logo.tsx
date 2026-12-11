interface LogoProps {
  withWordmark?: boolean;
  wordmark?: string;
  /** "inverse" for dark surfaces (login panel). */
  tone?: "default" | "inverse";
}

/** Geometric mark for ControlPyme. It is not the Woosh Sign logo. */
export function Logo({
  withWordmark = true,
  wordmark = "ControlPyme",
  tone = "default",
}: LogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#6A4DFF" />
        <rect x="7" y="16" width="4.2" height="9" rx="1.2" fill="#FFFFFF" />
        <rect x="13.9" y="9" width="4.2" height="16" rx="1.2" fill="#FFFFFF" />
        <rect x="20.8" y="13" width="4.2" height="12" rx="1.2" fill="#FFFFFF" />
      </svg>
      {withWordmark ? (
        <span
          className={`text-[16px] font-bold tracking-[-0.02em] ${
            tone === "inverse" ? "text-ink-inverse" : "text-ink"
          }`}
        >
          {wordmark}
        </span>
      ) : (
        <span className="sr-only">{wordmark}</span>
      )}
    </span>
  );
}
