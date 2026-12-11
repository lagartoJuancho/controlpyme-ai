import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { Select, type SelectOption } from "./Select.js";

/**
 * Row of filters above a list. Filters apply on change (no "Aplicar" button) and keep the
 * same height (36px) so they line up with each other.
 */
export function FilterBar({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      {children}
      {trailing === undefined ? null : (
        <div className="ml-auto flex items-center gap-2">{trailing}</div>
      )}
    </div>
  );
}

/** Select sized for a FilterBar. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  searchable,
  placeholder,
  className = "w-44",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  searchable?: boolean | "auto";
  placeholder?: string;
  className?: string;
}) {
  return (
    <Select
      label={label}
      size="sm"
      value={value}
      onChange={onChange}
      options={options}
      className={className}
      {...(searchable === undefined ? {} : { searchable })}
      {...(placeholder === undefined ? {} : { placeholder })}
    />
  );
}

/** Text or date input sized for a FilterBar. */
export function FilterInput({
  label,
  className = "w-40",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-caption font-semibold text-ink-3">
        {label}
      </label>
      <input id={id} {...props} className="cpy-control cpy-control-sm" />
    </div>
  );
}
