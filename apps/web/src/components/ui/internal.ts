import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

/** Joins class names, skipping empty values. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Lowercase and without accents, so "credito" finds "Crédito". */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/*
 * Overlay layers (drawer, dialog). Escape only closes the topmost one, and a control that
 * already handled Escape (an open Select) calls preventDefault so no layer reacts to it.
 */
const escapeStack: number[] = [];
let nextLayerId = 1;

export function useEscapeLayer(active: boolean, onEscape: () => void): void {
  const handler = useRef(onEscape);
  handler.current = onEscape;
  useEffect(() => {
    if (!active) {
      return;
    }
    const id = nextLayerId++;
    escapeStack.push(id);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }
      if (escapeStack[escapeStack.length - 1] !== id) {
        return;
      }
      event.preventDefault();
      handler.current();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const index = escapeStack.lastIndexOf(id);
      if (index >= 0) {
        escapeStack.splice(index, 1);
      }
    };
  }, [active]);
}

let scrollLocks = 0;
let previousOverflow = "";

/** Stops the page behind an overlay from scrolling. Nested overlays share one lock. */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    if (scrollLocks === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    scrollLocks += 1;
    return () => {
      scrollLocks -= 1;
      if (scrollLocks === 0) {
        document.body.style.overflow = previousOverflow;
      }
    };
  }, [active]);
}

/** Gives focus back to whatever had it before the overlay opened. */
export function useRestoreFocus(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return;
    }
    const previous = document.activeElement as HTMLElement | null;
    return () => {
      previous?.focus?.();
    };
  }, [active]);
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]';

/** Keeps Tab inside a modal panel. Use as the panel's onKeyDown. */
export function trapTab(event: ReactKeyboardEvent<HTMLElement>, container: HTMLElement | null) {
  if (event.key !== "Tab" || container === null) {
    return;
  }
  const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.tabIndex >= 0 && !element.closest("[inert]"),
  );
  const first = items[0];
  const last = items[items.length - 1];
  if (first === undefined || last === undefined) {
    event.preventDefault();
    return;
  }
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
