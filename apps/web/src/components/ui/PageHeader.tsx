import type { ReactNode } from "react";

/** Top of every screen: optional eyebrow, the screen title, one line of context, actions. */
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

/** Title of a block inside a screen, with optional description and actions. */
export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-title-sm font-semibold text-ink">{title}</h2>
        {description === undefined ? null : (
          <p className="mt-0.5 text-body-sm text-ink-3">{description}</p>
        )}
      </div>
      {actions === undefined ? null : (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
