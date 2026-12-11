import { useRef, type KeyboardEvent } from "react";
import { CountPill } from "./Badge.js";
import { cx } from "./internal.js";

/**
 * Switches between views of the same screen (Confirmadas / Borradores / Cobros).
 * To filter a list use ChoicePills instead: tabs change what you look at, filters narrow it.
 */
export function Tabs({
  tabs,
  value,
  onChange,
  label,
  scroll = false,
}: {
  tabs: readonly { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  /** Keeps one row and scrolls sideways when the labels do not fit. */
  scroll?: boolean;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === value),
  );

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = -1;
    if (event.key === "ArrowRight") {
      next = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      next = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = tabs.length - 1;
    }
    const tab = tabs[next];
    if (tab === undefined) {
      return;
    }
    event.preventDefault();
    refs.current[next]?.focus();
    onChange(tab.id);
  }

  return (
    <div
      className={
        scroll ? "-mx-1 overflow-x-auto scroll-smooth px-1 [scrollbar-width:thin]" : undefined
      }
    >
      <div
        role="tablist"
        aria-label={label}
        className={cx(
          "flex gap-6 border-b border-line",
          scroll ? "w-max min-w-full flex-nowrap" : "flex-wrap",
        )}
      >
        {tabs.map((tab, index) => {
          const selected = index === selectedIndex;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={cx(
                "relative -mb-px inline-flex items-center gap-2 pt-1 pb-3 text-body font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none",
                scroll && "shrink-0",
                "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:transition-colors",
                "focus-visible:after:bg-accent/50",
                selected
                  ? "text-ink after:bg-accent focus-visible:after:bg-accent"
                  : "text-ink-3 after:bg-transparent hover:text-ink-2",
              )}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {tab.label}
              {tab.count === undefined ? null : (
                <CountPill active={selected}>{tab.count}</CountPill>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
