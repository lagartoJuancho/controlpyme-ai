import { Info } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Help next to a title. The button's accessible name is the explanation, so it is available
 * without opening the popover. The popover is a portal so tables and the top bar do not clip it.
 */
export function InfoTooltip({ text }: { text: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const id = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const place = () => {
      const rect = button.current?.getBoundingClientRect();
      if (!rect) {
        return;
      }
      const below = rect.top < 72;
      const width = 288;
      const left = Math.min(
        Math.max(8, rect.left + rect.width / 2 - width / 2),
        window.innerWidth - width - 8,
      );
      setBox({ top: below ? rect.bottom + 8 : rect.top - 8, left, below });
    };
    place();
    const hide = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", hide);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("keydown", hide);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={text}
        aria-describedby={open ? id : undefined}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface-hover hover:text-ink focus-visible:shadow-focus focus-visible:outline-none"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <Info size={15} aria-hidden="true" />
      </button>
      {open && box
        ? createPortal(
            <span
              id={id}
              role="tooltip"
              aria-hidden="true"
              className="pointer-events-none fixed z-[80] w-72 animate-fade-in rounded-lg bg-ink px-3 py-2 text-caption font-medium whitespace-normal text-ink-inverse shadow-md"
              style={{
                top: box.top,
                left: box.left,
                transform: box.below ? undefined : "translateY(-100%)",
              }}
            >
              {text}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}
