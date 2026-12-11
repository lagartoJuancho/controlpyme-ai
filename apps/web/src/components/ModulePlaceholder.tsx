import { Construction } from "lucide-react";

interface ModulePlaceholderProps {
  moduleName: string;
  description: string;
}

export function ModulePlaceholder({ moduleName, description }: ModulePlaceholderProps) {
  return (
    <div className="flex justify-center py-6">
      <div className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-8 shadow-xs sm:p-10">
        <p className="mb-1.5 text-micro text-ink-3 uppercase">Próximamente</p>
        <h1 className="text-display font-semibold text-ink">{moduleName}</h1>
        <p className="mt-3 text-body text-ink-3">{description}</p>
        <div className="mt-8 flex items-start gap-3 rounded-xl border border-pending-line bg-pending-soft p-5">
          <Construction size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-pending" />
          <div>
            <p className="text-micro text-pending uppercase">Módulo en construcción</p>
            <p className="mt-1.5 text-body text-ink-2">
              Esta superficie implementará la funcionalidad definida en las especificaciones del
              producto. La navegación y el shell están operativos.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
