import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cx } from "./internal.js";

/**
 * Data table. The header sticks while the body scrolls, rows breathe, amounts go right.
 * `compact` is for tables with many columns, so they fit next to the sidebar at 1280px.
 */
export function Table({
  children,
  label,
  compact = false,
}: {
  children: ReactNode;
  label: string;
  compact?: boolean;
}) {
  return (
    <div className="max-h-[min(72vh,52rem)] overflow-auto rounded-2xl border border-line bg-surface shadow-xs">
      <table
        className={cx(
          "amount w-full border-separate border-spacing-0 tabular-nums",
          "[&_tbody_tr:hover>td]:bg-surface-hover [&_tbody_tr:last-child>td]:border-b-0",
          "[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4",
          compact
            ? "text-body-sm [&_td]:px-2 [&_td]:py-2.5 [&_th]:px-2"
            : "text-body [&_td]:px-3 [&_td]:py-3 [&_th]:px-3",
        )}
        aria-label={label}
      >
        {children}
      </table>
    </div>
  );
}

export function Th({
  numeric = false,
  className = "",
  ...props
}: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      scope="col"
      {...props}
      className={cx(
        "sticky top-0 z-[1] border-b border-line bg-surface-sunken py-2.5 text-micro font-semibold tracking-[0.06em] whitespace-nowrap text-ink-3 uppercase",
        numeric ? "text-right" : "text-left",
        className,
      )}
    />
  );
}

/** Numeric cells never wrap, so "$" stays on the same line as the figure. */
export function Td({
  numeric = false,
  className = "",
  ...props
}: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <td
      {...props}
      className={cx(
        "border-b border-line-soft align-middle text-ink transition-colors duration-100",
        numeric ? "text-right whitespace-nowrap tabular-nums" : "text-left",
        className,
      )}
    />
  );
}

/** One-line text cell. The full value stays available as a tooltip. */
export function Truncate({ text, className = "max-w-40" }: { text: string; className?: string }) {
  return (
    <span title={text} className={cx("block truncate", className)}>
      {text}
    </span>
  );
}

/** Secondary line under the main text of a cell (email under a name, client under a sale). */
export function CellStack({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="font-medium text-ink">{primary}</div>
      {secondary === undefined ? null : <div className="text-body-sm text-ink-3">{secondary}</div>}
    </div>
  );
}
