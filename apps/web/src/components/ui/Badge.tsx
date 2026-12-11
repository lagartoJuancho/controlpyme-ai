import type { ReactNode } from "react";
import { cx } from "./internal.js";

const toneClass = {
  success: "border-positive-line bg-positive-soft text-positive",
  warning: "border-pending-line bg-pending-soft text-pending",
  danger: "border-negative-line bg-negative-soft text-negative",
  info: "border-accent-line bg-accent-tint text-accent-ink",
  neutral: "border-neutral-line bg-neutral-soft text-neutral",
} as const;

export type BadgeTone = keyof typeof toneClass;

/**
 * Status of a record. success = cobrado/pagado/activo, warning = pendiente/en cartera,
 * danger = anulado/rechazado/vencido, info = parcial/en proceso, neutral = borrador/inactivo.
 */
export function Badge({
  tone = "neutral",
  dot = true,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-px text-caption font-semibold whitespace-nowrap",
        toneClass[tone],
      )}
    >
      {dot ? <span aria-hidden="true" className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

/** Small count next to a tab or a nav item. */
export function CountPill({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-caption font-semibold tabular-nums",
        active ? "bg-accent text-white" : "bg-neutral-soft text-ink-3",
      )}
    >
      {children}
    </span>
  );
}
