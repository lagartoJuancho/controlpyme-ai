import { Loader2, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./internal.js";
import { Tooltip } from "./Tooltip.js";

const variantClass = {
  primary:
    "bg-accent text-white shadow-sm hover:bg-accent-hover active:bg-accent-pressed disabled:bg-accent/45 disabled:shadow-none",
  secondary:
    "border border-line-strong bg-surface text-ink shadow-xs hover:border-line-hover hover:bg-surface-hover active:bg-paper-deep disabled:text-ink-4",
  ghost: "text-ink-2 hover:bg-paper-deep hover:text-ink active:bg-line-soft disabled:text-ink-4",
  danger:
    "bg-negative text-white shadow-sm hover:bg-negative-hover active:bg-negative-pressed disabled:bg-negative/45 disabled:shadow-none",
  "danger-ghost":
    "border border-line-strong bg-surface text-negative shadow-xs hover:border-negative-line hover:bg-negative-soft disabled:text-ink-4",
} as const;

const sizeClass = {
  sm: "h-8 gap-1.5 rounded-md px-3 text-body-sm",
  md: "h-10 gap-2 rounded-lg px-4 text-body",
} as const;

export type ButtonVariant = keyof typeof variantClass;

/**
 * One primary button per view or form. Secondary for the alternative path, ghost for low
 * emphasis, danger only for the final confirmation of a destructive action.
 */
export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  pending = false,
  className = "",
  type = "button",
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: keyof typeof sizeClass;
  icon?: LucideIcon;
  pending?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled === true || pending}
      aria-busy={pending || undefined}
      className={cx(
        "inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-colors duration-150 select-none focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed",
        sizeClass[size],
        variantClass[variant],
        className,
      )}
      {...props}
    >
      {pending ? (
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
      ) : Icon === undefined ? null : (
        <Icon size={16} strokeWidth={2} aria-hidden="true" />
      )}
      {children}
    </button>
  );
}

const iconToneClass = {
  default: "text-ink-3 hover:bg-paper-deep hover:text-ink",
  primary: "text-accent-ink hover:bg-accent-soft hover:text-accent-pressed",
  danger: "text-ink-3 hover:bg-negative-soft hover:text-negative",
} as const;

/**
 * Icon-only action. The label is the accessible name and the tooltip, so it is always
 * required. Use it for row actions and panel chrome, never for the main action of a view.
 */
export function IconButton({
  label,
  icon: Icon,
  tone = "default",
  size = "md",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "type"> & {
  label: string;
  icon: LucideIcon;
  tone?: keyof typeof iconToneClass;
  size?: "sm" | "md";
}) {
  return (
    <Tooltip label={label}>
      <button
        {...props}
        type="button"
        aria-label={label}
        className={cx(
          "inline-flex shrink-0 items-center justify-center rounded-lg transition-colors duration-150 focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40",
          size === "sm" ? "size-7" : "size-8",
          iconToneClass[tone],
        )}
      >
        <Icon size={size === "sm" ? 15 : 16} strokeWidth={1.9} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

/** Right-aligned group of IconButtons at the end of a table row. */
export function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-0.5 whitespace-nowrap">{children}</div>;
}

/** A non-interactive icon that explains a state (for example, a locked row). */
export function StatusIcon({ label, icon: Icon }: { label: string; icon: LucideIcon }) {
  return (
    <Tooltip label={label}>
      <span
        role="img"
        aria-label={label}
        tabIndex={0}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-4 focus-visible:shadow-focus focus-visible:outline-none"
      >
        <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}
