import { Paperclip, Upload } from "lucide-react";
import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { Button } from "./Button.js";
import { useDrawer } from "./Drawer.js";
import { FormMessage } from "./Feedback.js";
import { cx } from "./internal.js";
import { SegmentedControl } from "./SegmentedControl.js";

/** Label above a control, optional hint below. Every form control goes inside one. */
export function Field({
  label,
  htmlFor,
  hint,
  hintId,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  hintId?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("field", className)}>
      <label htmlFor={htmlFor} className="field-label">
        {label}
      </label>
      {children}
      {hint === undefined ? null : (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: string;
  hint?: ReactNode;
  className?: string;
};

/** Single-line text. */
export function TextInput({ label, hint, className = "", id, ...props }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  return (
    <Field label={label} htmlFor={inputId} hint={hint} hintId={hintId} className={className}>
      <input
        id={inputId}
        {...props}
        aria-describedby={hint === undefined ? props["aria-describedby"] : hintId}
        className="cpy-control"
      />
    </Field>
  );
}

/** Calendar date (yyyy-mm-dd). Always tabular figures. */
export function DateInput(props: Omit<InputProps, "type">) {
  return <TextInput {...props} type="date" />;
}

/**
 * Amount typed in Argentine format (1.234,56). The prefix and the currency code are
 * decoration: the value the form sends is exactly what the user typed.
 */
export function MoneyInput({
  label,
  hint,
  className = "",
  id,
  currency = "ARS",
  ...props
}: Omit<InputProps, "type" | "inputMode"> & { currency?: string }) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const symbol = currency === "USD" ? "US$" : "$";
  return (
    <Field label={label} htmlFor={inputId} hint={hint} hintId={hintId} className={className}>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-body font-medium text-ink-3"
        >
          {symbol}
        </span>
        <input
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          {...props}
          aria-describedby={hint === undefined ? props["aria-describedby"] : hintId}
          className={cx("cpy-control pr-12 tabular-nums", symbol === "$" ? "pl-7" : "pl-11")}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-micro text-ink-4"
        >
          {currency}
        </span>
      </div>
    </Field>
  );
}

/** Raw text input for inline edits inside a table cell. Needs an aria-label. */
export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx("cpy-control cpy-control-sm", className)} />;
}

/** Native checkbox, restyled. The label is the clickable area. */
export function Checkbox({
  label,
  hint,
  id,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & {
  label: string;
  hint?: ReactNode;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className="grid gap-1">
      <label htmlFor={inputId} className="flex cursor-pointer items-center gap-2.5">
        <input
          id={inputId}
          type="checkbox"
          {...props}
          aria-describedby={hint === undefined ? undefined : `${inputId}-hint`}
          className="cpy-checkbox"
        />
        <span className="text-body font-medium text-ink-2">{label}</span>
      </label>
      {hint === undefined ? null : (
        <p id={`${inputId}-hint`} className="field-hint pl-7">
          {hint}
        </p>
      )}
    </div>
  );
}

/** File picker with a drop-zone look. The real input stays focusable for keyboards. */
export function FileInput({
  label,
  accept,
  file,
  onFile,
  hint,
}: {
  label: string;
  accept?: string;
  file: File | undefined;
  onFile: (file: File | undefined) => void;
  hint?: ReactNode;
}) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (file === undefined && input.current !== null) {
      input.current.value = "";
    }
  }, [file]);
  return (
    <Field label={label} htmlFor={inputId} hint={hint} hintId={`${inputId}-hint`}>
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={accept}
        className="peer sr-only"
        onChange={(event) => onFile(event.target.files?.[0])}
      />
      <div
        aria-hidden="true"
        onClick={() => input.current?.click()}
        className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line-hover bg-surface-sunken px-4 py-4 transition-colors hover:border-accent hover:bg-accent-tint peer-focus-visible:border-accent peer-focus-visible:shadow-focus"
      >
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-3 shadow-xs">
          {file === undefined ? <Upload size={16} /> : <Paperclip size={16} />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-body font-semibold text-ink">
            {file === undefined ? "Elegí un archivo" : file.name}
          </span>
          <span className="block text-caption text-ink-3">PDF, JPG, PNG o WEBP</span>
        </span>
      </div>
    </Field>
  );
}

/** A named group of fields inside a form (Operación, Importe, Retenciones…). */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <fieldset className="form-section">
      <legend>{title}</legend>
      {description === undefined ? null : <p className="hint -mt-1">{description}</p>}
      {children}
    </fieldset>
  );
}

/** Puts short fields side by side when there is room (dates, currency). */
export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="form-grid">{children}</div>;
}

/**
 * End of a form: optional summary of the effect, the result message and the actions.
 * Inside a Drawer it sticks to the bottom and adds "Cancelar" before the primary action.
 */
export function FormFooter({
  summary,
  message,
  children,
}: {
  summary?: ReactNode;
  message?: string | undefined;
  children: ReactNode;
}) {
  const drawer = useDrawer();
  return (
    <div className="form-footer">
      {summary}
      {message === undefined ? null : <FormMessage>{message}</FormMessage>}
      <div className="form-actions">
        {drawer === null ? null : (
          <Button variant="secondary" onClick={drawer.close}>
            Cancelar
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}

/** Live "neto + IVA = total" summary shown before saving. The last row is the total. */
export function Breakdown({ rows }: { rows: readonly { label: string; value: string }[] }) {
  return (
    <dl className="grid gap-1.5 rounded-xl border border-line-soft bg-surface-sunken px-4 py-3 text-body-sm">
      {rows.map((row, index) => {
        const total = index === rows.length - 1;
        return (
          <div
            key={row.label}
            className={cx(
              "flex items-baseline justify-between gap-3",
              total
                ? "mt-0.5 border-t border-line pt-2 text-body font-semibold text-ink"
                : "text-ink-2",
            )}
          >
            <dt>{row.label}</dt>
            <dd className="amount whitespace-nowrap tabular-nums">{row.value}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** ARS or USD. Any other stored code is kept as a third choice so it is not lost. */
export function CurrencyField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <SegmentedControl
      label="Moneda"
      name="currency"
      value={value}
      onChange={onChange}
      fullWidth
      options={[
        { value: "ARS", label: "ARS" },
        { value: "USD", label: "USD" },
        ...(value === "ARS" || value === "USD" ? [] : [{ value, label: value }]),
      ]}
    />
  );
}
