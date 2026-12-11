import { AlertTriangle, HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button.js";
import { cx, trapTab, useEscapeLayer, useRestoreFocus, useScrollLock } from "./internal.js";

/**
 * Asks before an action that cannot be undone from the screen (discard, revoke, deactivate).
 * Focus starts on "Cancelar", so Enter never destroys anything by accident. Replaces
 * window.confirm and window.alert, which the app never uses.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  tone = "danger",
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEscapeLayer(open, onCancel);
  useScrollLock(open);
  useRestoreFocus(open);
  useEffect(() => {
    if (open) {
      panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
  }, [open]);
  if (!open) {
    return null;
  }
  const Icon = tone === "danger" ? AlertTriangle : HelpCircle;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar diálogo"
        className="absolute inset-0 animate-fade-in cursor-default bg-ink/40 backdrop-blur-[2px]"
        onClick={onCancel}
      />
      <div
        ref={panel}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description === undefined ? undefined : descriptionId}
        onKeyDown={(event) => trapTab(event, panel.current)}
        className="relative w-full max-w-md animate-dialog-in rounded-2xl border border-line bg-surface p-6 shadow-lg"
      >
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className={cx(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-xl",
              tone === "danger"
                ? "bg-negative-soft text-negative"
                : "bg-accent-soft text-accent-ink",
            )}
          >
            <Icon size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 id={titleId} className="text-title-sm font-semibold text-ink">
              {title}
            </h2>
            {description === undefined ? null : (
              <div id={descriptionId} className="mt-1.5 text-body-sm text-ink-3">
                {description}
              </div>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button data-autofocus="" variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            pending={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
