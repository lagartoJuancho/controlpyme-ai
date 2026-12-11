import type { ReactNode } from "react";
import { InfoTooltip } from "./InfoTooltip.js";

/**
 * Legacy screen title. The top bar already renders the h1, so live screens use `PageActions`
 * and keep help on `InfoTooltip` instead of a second header.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {eyebrow === undefined ? null : (
          <p className="mb-1.5 text-micro tracking-[0.08em] text-ink-3 uppercase">{eyebrow}</p>
        )}
        <h1 className="text-display font-semibold text-ink">{title}</h1>
        {description === undefined ? null : (
          <p className="mt-1.5 max-w-2xl text-body text-ink-3">{description}</p>
        )}
      </div>
      {actions === undefined ? null : (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}

/** Right-aligned page actions, without a second screen title. */
export function PageActions({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-end gap-2">{children}</div>;
}

/** Title of a block inside a screen. A string description becomes an info tooltip beside the title. */
export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  const hint = typeof description === "string" && description.trim() !== "";
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <h2 className="text-title-sm font-semibold text-ink">{title}</h2>
          {hint ? <InfoTooltip text={description} /> : null}
        </div>
        {description !== undefined && !hint ? (
          <p className="mt-0.5 text-body-sm text-ink-3">{description}</p>
        ) : null}
      </div>
      {actions === undefined ? null : (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
