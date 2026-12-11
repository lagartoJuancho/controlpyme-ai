import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "./Badge.js";
import { cx } from "./internal.js";

/** Plain white surface. Prefer SectionCard when the block has a title. */
export function Card({
  children,
  className = "",
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className={cx("rounded-2xl border border-line bg-surface p-5 shadow-xs", className)}
    >
      {children}
    </section>
  );
}

/** Titled block of the page: header with title, optional description and actions. */
export function SectionCard({
  title,
  description,
  actions,
  children,
  footer,
  className = "",
  bodyClassName = "",
  label,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className={cx(
        "flex min-w-0 flex-col rounded-2xl border border-line bg-surface shadow-xs",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h2 className="text-title-sm font-semibold text-ink">{title}</h2>
          {description === undefined ? null : (
            <p className="mt-0.5 text-body-sm text-ink-3">{description}</p>
          )}
        </div>
        {actions === undefined ? null : (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        )}
      </header>
      <div className={cx("min-w-0 flex-1 px-5 pb-5", bodyClassName)}>{children}</div>
      {footer === undefined ? null : (
        <footer className="border-t border-line-soft px-5 py-3 text-body-sm">{footer}</footer>
      )}
    </section>
  );
}

const kpiToneClass = {
  default: "bg-neutral-soft text-ink-2",
  positive: "bg-positive-soft text-positive",
  pending: "bg-pending-soft text-pending",
  negative: "bg-negative-soft text-negative",
  accent: "bg-accent-soft text-accent-ink",
} as const;

export type KpiTone = keyof typeof kpiToneClass;

/**
 * One headline figure. `hero` is reserved for the single most important number of a screen
 * (Caja total on Inicio); every other figure uses the default variant.
 */
export function KpiCard({
  label,
  value,
  detail,
  badge,
  icon: Icon,
  tone = "default",
  variant = "default",
  footer,
  className = "",
}: {
  label: string;
  value: string;
  detail?: ReactNode;
  badge?: string;
  icon?: LucideIcon;
  tone?: KpiTone;
  variant?: "default" | "hero";
  footer?: ReactNode;
  className?: string;
}) {
  const hero = variant === "hero";
  return (
    <section
      aria-label={label}
      className={cx(
        "relative flex min-w-0 flex-col overflow-hidden rounded-2xl border p-5",
        hero ? "border-ink bg-ink text-ink-inverse shadow-md" : "border-line bg-surface shadow-xs",
        className,
      )}
    >
      {hero ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-accent/35 blur-3xl"
        />
      ) : null}
      <div className="relative flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-micro tracking-[0.08em] uppercase">
          {Icon === undefined ? null : (
            <span
              aria-hidden="true"
              className={cx(
                "inline-flex size-6 items-center justify-center rounded-md",
                hero ? "bg-white/10 text-white" : kpiToneClass[tone],
              )}
            >
              <Icon size={14} strokeWidth={2} />
            </span>
          )}
          <span className={hero ? "text-ink-inverse/70" : "text-ink-3"}>{label}</span>
        </p>
        {badge === undefined ? null : (
          <Badge tone="info" dot={false}>
            {badge}
          </Badge>
        )}
      </div>
      <p
        className={cx(
          "amount relative mt-3 font-semibold whitespace-nowrap tabular-nums",
          hero ? "text-figure-lg text-white" : "text-figure text-ink",
        )}
      >
        {value}
      </p>
      {detail === undefined ? null : (
        <p
          className={cx("relative mt-1 text-body-sm", hero ? "text-ink-inverse/65" : "text-ink-3")}
        >
          {detail}
        </p>
      )}
      {footer === undefined ? null : <div className="relative mt-auto pt-4">{footer}</div>}
    </section>
  );
}
