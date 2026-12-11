import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Small dark label shown on hover and keyboard focus. Rendered in a portal so it is never
 * clipped by a table or a drawer. It is decorative: the wrapped control must already carry
 * the same text as its accessible name (aria-label).
 */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (rect === null) {
      return;
    }
    const hide = () => setRect(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [rect]);

  const show = () => {
    const element = anchor.current?.firstElementChild ?? anchor.current;
    if (element instanceof HTMLElement) {
      setRect(element.getBoundingClientRect());
    }
  };
  const hide = () => setRect(null);
  const below = rect !== null && rect.top < 44;

  return (
    <span
      ref={anchor}
      className="inline-flex"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          hide();
        }
      }}
    >
      {children}
      {rect === null
        ? null
        : createPortal(
            <span
              aria-hidden="true"
              className="pointer-events-none fixed z-[80] max-w-56 animate-fade-in rounded-md bg-ink px-2 py-1 text-caption font-medium whitespace-nowrap text-ink-inverse shadow-md"
              style={{
                left: rect.left + rect.width / 2,
                top: below ? rect.bottom + 6 : rect.top - 6,
                transform: below ? "translateX(-50%)" : "translate(-50%, -100%)",
              }}
            >
              {label}
            </span>,
            document.body,
          )}
    </span>
  );
}
