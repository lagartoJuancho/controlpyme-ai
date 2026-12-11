import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconButton } from "./Button.js";
import { cx, trapTab, useEscapeLayer, useRestoreFocus, useScrollLock } from "./internal.js";

const DrawerContext = createContext<{ close: () => void } | null>(null);

/** Inside a Drawer, gives access to its close action (FormFooter uses it for "Cancelar"). */
export function useDrawer(): { close: () => void } | null {
  return useContext(DrawerContext);
}

/**
 * Side panel for creating or editing one thing without leaving the list. Header with title
 * and context, a scrolling body, and the form footer sticks to the bottom. Escape and the
 * overlay close it; focus stays inside while it is open.
 */
export function Drawer({
  open,
  title,
  description,
  onClose,
  children,
  size = "md",
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "lg";
}) {
  const panel = useRef<HTMLElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEscapeLayer(open, onClose);
  useScrollLock(open);
  useRestoreFocus(open);
  useEffect(() => {
    if (open) {
      panel.current?.focus();
    }
  }, [open]);
  if (!open) {
    return null;
  }
  return createPortal(
    <DrawerContext.Provider value={{ close: onClose }}>
      <div className="fixed inset-0 z-40 flex justify-end">
        <button
          type="button"
          tabIndex={-1}
          aria-label="Cerrar panel"
          className="absolute inset-0 animate-fade-in cursor-default bg-ink/30 backdrop-blur-[2px]"
          onClick={onClose}
        />
        <aside
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description === undefined ? undefined : descriptionId}
          onKeyDown={(event) => trapTab(event, panel.current)}
          className={cx(
            "relative flex h-full w-full animate-drawer-in flex-col border-l border-line bg-surface shadow-lg outline-none sm:rounded-l-2xl",
            size === "lg" ? "max-w-[40rem]" : "max-w-[32rem]",
          )}
        >
          <header className="flex items-start gap-4 border-b border-line px-6 pt-5 pb-4">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-title font-semibold text-ink">
                {title}
              </h2>
              {description === undefined ? null : (
                <p id={descriptionId} className="mt-1 text-body-sm text-ink-3">
                  {description}
                </p>
              )}
            </div>
            <div className="-mt-0.5 -mr-2">
              <IconButton label="Cerrar" icon={X} onClick={onClose} />
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">{children}</div>
        </aside>
      </div>
    </DrawerContext.Provider>,
    document.body,
  );
}
