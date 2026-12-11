import { CheckCircle2 } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Notify = (message: string) => void;

const ToastContext = createContext<Notify>(() => {});

/** Outside a ToastProvider this is a no-op, so panels can render on their own. */
export function useToast(): Notify {
  return useContext(ToastContext);
}

/** Confirms that something was saved. Bottom right, 5 seconds, never blocks the screen. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);
  const next = useRef(0);
  const notify = useCallback<Notify>((message) => {
    next.current += 1;
    const id = next.current;
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 5000);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-5 bottom-5 z-[70] flex w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            role="status"
            className="flex animate-toast-in items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-body font-medium text-ink shadow-lg"
          >
            <CheckCircle2 size={18} aria-hidden="true" className="mt-px shrink-0 text-positive" />
            <span>{toast.message}</span>
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
