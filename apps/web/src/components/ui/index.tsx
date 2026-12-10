import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

const buttonClass = {
  primary: "bg-[#6A4DFF] text-white hover:bg-[#5B44DA] active:bg-[#4B39B1] disabled:opacity-50",
  secondary:
    "border border-[#D6D0C8] bg-white text-[#1B1726] hover:bg-[#F6F6FF] disabled:opacity-50",
  ghost: "text-[#5B44DA] hover:bg-[#EBEAFF] disabled:opacity-50",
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

export function Table({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#E5E0D8] bg-white">
      <table className="amount w-full border-collapse text-sm" aria-label={label}>
        {children}
      </table>
    </div>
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
