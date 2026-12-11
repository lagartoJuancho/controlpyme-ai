import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from "react";
import type { LucideIcon } from "lucide-react";

const buttonClass = {
  primary: "bg-[#6A4DFF] text-white hover:bg-[#5B44DA] active:bg-[#4B39B1] disabled:opacity-50",
  secondary:
    "border border-[#D6D0C8] bg-white text-[#1B1726] hover:bg-[#F6F6FF] disabled:opacity-50",
  ghost: "text-[#5B44DA] hover:bg-[#EBEAFF] disabled:opacity-50",
  danger: "border border-[#F3C2CA] bg-white text-[#C81E45] hover:bg-[#FFE9EB] disabled:opacity-50",
} as const;

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonClass }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold ${buttonClass[variant]} ${className}`}
      {...props}
    />
  );
}

const iconButtonClass = {
  default: "text-[#4E4859] hover:bg-[#EBEAFF] hover:text-[#4B39B1]",
  primary: "text-[#5B44DA] hover:bg-[#EBEAFF] hover:text-[#4B39B1]",
  danger: "text-[#4E4859] hover:bg-[#FFE9EB] hover:text-[#C81E45]",
} as const;

/** Icon-only row action. The label is both the accessible name and the tooltip. */
export function IconButton({
  label,
  icon: Icon,
  tone = "default",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "type"> & {
  label: string;
  icon: LucideIcon;
  tone?: keyof typeof iconButtonClass;
}) {
  return (
    <button
      {...props}
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-[#6A4DFF] focus-visible:outline-none disabled:opacity-50 ${iconButtonClass[tone]}`}
    >
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-end gap-1 whitespace-nowrap">{children}</div>;
}

const badgeClass = {
  success: "bg-[#E3F4EA] text-[#17603C]",
  warning: "bg-[#FFF5E6] text-[#8A5300]",
  danger: "bg-[#FFE9EB] text-[#C81E45]",
  info: "bg-[#EBEAFF] text-[#4B39B1]",
  neutral: "bg-[#EFEBE4] text-[#4E4859]",
} as const;

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof badgeClass;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${badgeClass[tone]}`}
    >
      {children}
    </span>
  );
}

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
      className={`rounded-2xl border border-[#E5E0D8] bg-white p-4 ${className}`}
    >
      {children}
    </section>
  );
}

export function KpiCard({
  label,
  value,
  detail,
  badge,
}: {
  label: string;
  value: string;
  detail?: string;
  badge?: string;
}) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-[#6B6578]">{label}</p>
        {badge === undefined ? null : <Badge tone="info">{badge}</Badge>}
      </div>
      <p className="amount mt-2 text-2xl font-semibold tracking-tight text-[#1B1726]">{value}</p>
      {detail === undefined ? null : <p className="mt-1 text-sm text-[#6B6578]">{detail}</p>}
    </Card>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-1 border-b border-[#E5E0D8]"
    >
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold ${
              selected
                ? "border-[#6A4DFF] text-[#4B39B1]"
                : "border-transparent text-[#6B6578] hover:text-[#1B1726]"
            }`}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
            {tab.count === undefined ? null : (
              <span className="ml-2 rounded-full bg-[#EBEAFF] px-1.5 py-0.5 text-xs text-[#4B39B1]">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Drawer({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) {
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close.current();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus?.();
    };
  }, [open]);
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-40">
      <button
        type="button"
        aria-label="Cerrar panel"
        className="absolute inset-0 bg-[#1B1726]/30"
        onClick={onClose}
      />
      <aside
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="absolute top-0 right-0 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-[#E5E0D8] bg-white p-5 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        </div>
        {children}
      </aside>
    </div>
  );
}

/** `compact` is for tables with many columns, so they fit next to the sidebar at 1280px. */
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
    <div className="overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
      <table
        className={`amount w-full border-collapse ${
          compact
            ? "text-[13px] [&_td]:px-1.5 [&_td]:align-middle [&_th]:px-1.5 [&_th]:tracking-normal [&_tr>*:first-child]:pl-3 [&_tr>*:last-child]:pr-3"
            : "text-sm"
        }`}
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
      className={`border-b border-[#E5E0D8] px-3 py-2.5 text-xs font-semibold tracking-wide whitespace-nowrap text-[#6B6578] uppercase ${numeric ? "text-right" : "text-left"} ${className}`}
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
      className={`border-b border-[#E5E0D8] px-3 py-2.5 align-top ${numeric ? "text-right whitespace-nowrap" : "text-left"} ${className}`}
    />
  );
}

/** One-line text cell. The full value stays available as a tooltip. */
export function Truncate({ text, className = "max-w-40" }: { text: string; className?: string }) {
  return (
    <span title={text} className={`block truncate ${className}`}>
      {text}
    </span>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-[#E5E0D8] bg-white px-4 py-3 text-sm text-[#6B6578]">
      {children}
    </p>
  );
}

export function SectionHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-base font-semibold">{title}</h2>
      {actions === undefined ? null : <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function CurrencyField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      Moneda
      <select name="currency" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="ARS">ARS · Pesos</option>
        <option value="USD">USD · Dólares</option>
        {value === "ARS" || value === "USD" ? null : <option value={value}>{value}</option>}
      </select>
    </label>
  );
}

/** Live "neto + IVA = total" summary shown before saving. */
export function Breakdown({ rows }: { rows: readonly { label: string; value: string }[] }) {
  return (
    <dl className="grid gap-1 rounded-xl bg-[#F6F6FF] px-3 py-2.5 text-sm">
      {rows.map((row, index) => (
        <div
          key={row.label}
          className={`flex justify-between gap-3 ${index === rows.length - 1 ? "border-t border-[#D6D0C8] pt-1 font-semibold" : ""}`}
        >
          <dt>{row.label}</dt>
          <dd className="amount whitespace-nowrap">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-lg border border-[#D6D0C8] bg-white px-3 py-2 text-sm ${props.className ?? ""}`}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`w-full rounded-lg border border-[#D6D0C8] bg-white px-3 py-2 text-sm ${props.className ?? ""}`}
    />
  );
}

const filterLabelClass = "grid min-w-36 gap-1 text-xs font-semibold text-[#6B6578]";
const filterControlClass =
  "h-9 w-full rounded-lg border border-[#D6D0C8] bg-white px-3 text-sm font-normal text-[#1B1726] hover:border-[#6A4DFF] focus-visible:border-[#6A4DFF] focus-visible:ring-2 focus-visible:ring-[#6A4DFF]/30 focus-visible:outline-none";

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-3">{children}</div>;
}

export function FilterSelect({
  label,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "className"> & { label: string }) {
  return (
    <label className={filterLabelClass}>
      {label}
      <select {...props} className={filterControlClass} />
    </label>
  );
}

export function FilterInput({
  label,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & { label: string }) {
  return (
    <label className={filterLabelClass}>
      {label}
      <input {...props} className={filterControlClass} />
    </label>
  );
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#D6D0C8] bg-white px-4 py-8 text-center">
      <p className="font-semibold">{title}</p>
      {detail === undefined ? null : <p className="mt-1 text-sm text-[#6B6578]">{detail}</p>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description === undefined ? null : (
          <p className="mt-1 text-sm text-[#6B6578]">{description}</p>
        )}
      </div>
      {actions === undefined ? null : <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
