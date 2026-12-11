import { AlertCircle, CheckCircle2, Inbox, Info, Loader2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./internal.js";

const noticeToneClass = {
  neutral: "border-line bg-surface text-ink-2",
  info: "border-accent-line bg-accent-tint text-ink-2",
  warning: "border-pending-line bg-pending-soft text-pending",
  danger: "border-negative-line bg-negative-soft text-negative",
} as const;

/**
 * Inline status of a block: loading, read error, missing permission. A message that starts
 * with "Cargando" shows a spinner by itself.
 */
export function Notice({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: keyof typeof noticeToneClass;
}) {
  const loading = typeof children === "string" && children.startsWith("Cargando");
  const Icon: LucideIcon = loading ? Loader2 : tone === "danger" ? AlertCircle : Info;
  return (
    <div
      className={cx(
        "flex items-start gap-2.5 rounded-xl border px-4 py-3 text-body-sm",
        noticeToneClass[tone],
      )}
    >
      <Icon
        size={16}
        aria-hidden="true"
        className={cx("mt-0.5 shrink-0", loading ? "animate-spin text-accent" : "opacity-70")}
      />
      <p>{children}</p>
    </div>
  );
}

/** Nothing to show yet. Says what is missing and, when possible, how to add it. */
export function EmptyState({
  title,
  detail,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  detail?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-surface-sunken px-6 py-10 text-center">
      <span
        aria-hidden="true"
        className="mb-3 inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-3 shadow-xs"
      >
        <Icon size={18} strokeWidth={1.8} />
      </span>
      <p className="text-body font-semibold text-ink">{title}</p>
      {detail === undefined ? null : (
        <p className="mt-1 max-w-sm text-body-sm text-ink-3">{detail}</p>
      )}
      {action === undefined ? null : <div className="mt-4">{action}</div>}
    </div>
  );
}

const DANGER = /^(Revisá|No |Esa |La cotización|El archivo|La venta ya|Completá)/;
const SUCCESS =
  /(guardad[oa]|confirmad[oa]|cargad[oa]|actualizad[oa]|registrad[oa]|corregido|rechazado|vinculado|descartado|creada|Listo)/i;

/** Result of a form submit. The tone is read from the text unless it is given. */
export function FormMessage({
  children,
  tone,
}: {
  children: string;
  tone?: "neutral" | "success" | "danger";
}) {
  const resolved =
    tone ?? (DANGER.test(children) ? "danger" : SUCCESS.test(children) ? "success" : "neutral");
  const Icon = resolved === "danger" ? AlertCircle : resolved === "success" ? CheckCircle2 : Info;
  return (
    <p className="form-message" data-tone={resolved} role="status">
      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Highlighted explanation of what an operation will do (for example, cash impact). */
export function Callout({
  children,
  icon: Icon = Info,
}: {
  children: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-accent-line bg-accent-tint px-4 py-3 text-body-sm text-ink-2">
      <Icon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
      {children}
    </div>
  );
}
