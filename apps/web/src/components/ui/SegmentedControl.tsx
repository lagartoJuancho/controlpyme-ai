import type { LucideIcon } from "lucide-react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./internal.js";

export interface ChoiceOption {
  value: string;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
}

export interface SegmentedControlProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly ChoiceOption[];
  /** Visible label; it also names the radiogroup. */
  label?: string;
  hint?: ReactNode;
  name?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  /** Segments share the full width of the container. */
  fullWidth?: boolean;
  /** "segmented" is a single track; "pills" are separate chips that wrap (filters). */
  variant?: "segmented" | "pills";
  className?: string;
  "aria-label"?: string;
}

/**
 * Two to five mutually exclusive choices that should all be visible at once: medio de cobro,
 * tipo de factura, moneda, período, filtro de estado. A radiogroup: arrows move and choose,
 * only the chosen option is in the Tab order. More than five options: use Select.
 */
export function SegmentedControl({
  value,
  onChange,
  options,
  label,
  hint,
  name,
  disabled = false,
  size = "md",
  fullWidth = false,
  variant = "segmented",
  className = "",
  "aria-label": ariaLabel,
}: SegmentedControlProps) {
  const labelId = useId();
  const hintId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const checkedIndex = options.findIndex(
    (option) => option.value === value && option.disabled !== true,
  );
  const tabbable =
    checkedIndex >= 0 ? checkedIndex : options.findIndex((option) => option.disabled !== true);

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = options.length;
    let direction = 0;
    let target = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      direction = 1;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      direction = -1;
    } else if (event.key === "Home") {
      target = options.findIndex((option) => option.disabled !== true);
    } else if (event.key === "End") {
      for (let i = count - 1; i >= 0; i -= 1) {
        if (options[i]?.disabled !== true) {
          target = i;
          break;
        }
      }
    } else {
      return;
    }
    if (direction !== 0) {
      for (let step = 1; step <= count; step += 1) {
        const candidate = (((index + direction * step) % count) + count) % count;
        if (options[candidate]?.disabled !== true) {
          target = candidate;
          break;
        }
      }
    }
    const option = options[target];
    if (option === undefined) {
      return;
    }
    event.preventDefault();
    refs.current[target]?.focus();
    onChange(option.value);
  }

  const pills = variant === "pills";
  return (
    <div className={cx("field", className)}>
      {label === undefined ? null : (
        <span
          id={labelId}
          className={size === "sm" ? "text-caption font-semibold text-ink-3" : "field-label"}
        >
          {label}
        </span>
      )}
      <div
        role="radiogroup"
        aria-labelledby={label === undefined ? undefined : labelId}
        aria-label={label === undefined ? ariaLabel : undefined}
        aria-describedby={hint === undefined ? undefined : hintId}
        aria-disabled={disabled || undefined}
        className={cx(
          pills
            ? "flex flex-wrap gap-2"
            : "gap-1 rounded-xl border border-line-soft bg-paper-deep p-1",
          !pills && (fullWidth ? "flex" : "inline-flex max-w-full flex-wrap"),
        )}
      >
        {options.map((option, index) => {
          const checked = index === checkedIndex;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={index === tabbable ? 0 : -1}
              disabled={disabled || option.disabled === true}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => move(event, index)}
              className={cx(
                "inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,border-color] duration-150 focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
                pills
                  ? cx(
                      "rounded-full border px-3",
                      size === "sm" ? "h-8 text-body-sm" : "h-9 text-body-sm",
                      checked
                        ? "border-accent bg-accent-soft text-accent-ink"
                        : "border-line-strong bg-surface text-ink-2 hover:border-line-hover hover:text-ink",
                    )
                  : cx(
                      "rounded-lg px-3",
                      size === "sm" ? "h-8 text-body-sm" : "h-9 text-body-sm",
                      fullWidth && "flex-1",
                      checked
                        ? "bg-surface text-ink shadow-sm ring-1 ring-line"
                        : "text-ink-3 hover:bg-surface/60 hover:text-ink",
                    ),
              )}
            >
              {Icon === undefined ? null : (
                <Icon
                  size={15}
                  strokeWidth={2}
                  aria-hidden="true"
                  className={checked ? "text-accent" : "opacity-80"}
                />
              )}
              {option.label}
            </button>
          );
        })}
      </div>
      {name === undefined ? null : <input type="hidden" name={name} value={value} />}
      {hint === undefined ? null : (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Same radiogroup, drawn as separate chips. For list filters (estado, tipo). */
export function ChoicePills(props: Omit<SegmentedControlProps, "variant">) {
  return <SegmentedControl {...props} variant="pills" />;
}
