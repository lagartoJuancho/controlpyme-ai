import { Check, ChevronDown, Search, type LucideIcon } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cx, normalize } from "./internal.js";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  icon?: LucideIcon;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  /** Visible label. Renders a Field around the control and names it. */
  label?: string;
  hint?: ReactNode;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  /** "auto" turns the inline search on when there are more than 8 options. */
  searchable?: boolean | "auto";
  searchPlaceholder?: string;
  emptyMessage?: string;
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

/** Opening one Select closes any other one that is open. */
const OPEN_EVENT = "cpy:select-open";
const AUTO_SEARCH_THRESHOLD = 8;
const MENU_GAP = 6;
const VIEWPORT_MARGIN = 8;
const MENU_MAX_HEIGHT = 340;

type MenuPosition = {
  left: number;
  top?: number;
  bottom?: number;
  minWidth: number;
  maxHeight: number;
  placement: "top" | "bottom";
};

/**
 * The only dropdown of the app. There are no native select elements: this one keeps the
 * look of the system inside drawers, renders its menu in a portal so no overflow clips it,
 * and follows the WAI-ARIA select-only combobox pattern.
 */
export function Select({
  value,
  onChange,
  options,
  label,
  hint,
  id,
  name,
  placeholder = "Elegí una opción",
  disabled = false,
  required = false,
  invalid = false,
  searchable = "auto",
  searchPlaceholder = "Buscar…",
  emptyMessage = "No hay opciones.",
  size = "md",
  className = "",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: SelectProps) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}trigger`;
  const labelId = `${autoId}label`;
  const listboxId = `${autoId}listbox`;
  const hintId = `${autoId}hint`;
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const typeahead = useRef({ buffer: "", time: 0 });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const isSearchable = searchable === "auto" ? options.length > AUTO_SEARCH_THRESHOLD : searchable;
  const filtered = useMemo(() => filterOptions(options, query), [options, query]);
  const selected = options.find((option) => option.value === value);
  const active = filtered[activeIndex];
  const optionId = (option: SelectOption) => `${autoId}option-${options.indexOf(option)}`;
  const labelledBy = label === undefined ? ariaLabelledBy : labelId;
  const describedBy =
    [hint === undefined ? undefined : hintId, ariaDescribedBy].filter(Boolean).join(" ") ||
    undefined;

  function openMenu(start: "selected" | "first" | "last" = "selected") {
    if (disabled) {
      return;
    }
    let index = options.findIndex((option) => option.value === value && !option.disabled);
    if (start === "first" || index < 0) {
      index = stepEnabled(options, -1, 1);
    }
    if (start === "last") {
      index = stepEnabled(options, options.length, -1);
    }
    setQuery("");
    setActiveIndex(index);
    setPosition(null);
    setOpen(true);
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: autoId }));
  }

  function closeMenu(returnFocus: boolean) {
    setOpen(false);
    setQuery("");
    if (returnFocus) {
      trigger.current?.focus();
    }
  }

  function choose(option: SelectOption | undefined) {
    if (option === undefined || option.disabled) {
      return;
    }
    if (option.value !== value) {
      onChange(option.value);
    }
    closeMenu(true);
  }

  function matchTypeahead(char: string, from: number): number {
    const now = Date.now();
    const state = typeahead.current;
    state.buffer = now - state.time > 600 ? char : state.buffer + char;
    state.time = now;
    const needle = normalize(state.buffer);
    const start = state.buffer.length === 1 ? from + 1 : Math.max(from, 0);
    for (let offset = 0; offset < options.length; offset += 1) {
      const index = (start + offset) % options.length;
      const option = options[index];
      if (option !== undefined && !option.disabled && normalize(option.label).startsWith(needle)) {
        return index;
      }
    }
    return -1;
  }

  function onListKey(event: ReactKeyboardEvent<HTMLElement>, source: "trigger" | "search") {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((current) => stepEnabled(filtered, current, 1));
        return;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((current) => stepEnabled(filtered, current, -1));
        return;
      case "PageDown":
        event.preventDefault();
        setActiveIndex((current) => jumpEnabled(filtered, current, 8));
        return;
      case "PageUp":
        event.preventDefault();
        setActiveIndex((current) => jumpEnabled(filtered, current, -8));
        return;
      case "Home":
      case "End":
        if (source === "trigger") {
          event.preventDefault();
          setActiveIndex(
            event.key === "Home"
              ? stepEnabled(filtered, -1, 1)
              : stepEnabled(filtered, filtered.length, -1),
          );
        }
        return;
      case "Enter":
        event.preventDefault();
        if (active === undefined) {
          closeMenu(true);
        } else {
          choose(active);
        }
        return;
      case " ":
        if (source === "trigger") {
          event.preventDefault();
          choose(active);
        }
        return;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      case "Tab":
        if (source === "search") {
          event.preventDefault();
          closeMenu(true);
        } else {
          closeMenu(false);
        }
        return;
      default:
        if (source === "trigger" && isPrintable(event)) {
          event.preventDefault();
          const index = matchTypeahead(event.key, activeIndex);
          if (index >= 0) {
            setActiveIndex(index);
          }
        }
    }
  }

  function onTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) {
      return;
    }
    if (open) {
      onListKey(event, "trigger");
      return;
    }
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      openMenu("selected");
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      openMenu(event.key === "Home" ? "first" : "last");
      return;
    }
    if (isPrintable(event)) {
      event.preventDefault();
      openMenu("selected");
      if (isSearchable) {
        setQuery(event.key);
        setActiveIndex(stepEnabled(filterOptions(options, event.key), -1, 1));
      } else {
        const index = matchTypeahead(event.key, -1);
        if (index >= 0) {
          setActiveIndex(index);
        }
      }
    }
  }

  // Another Select opened: this one closes.
  useEffect(() => {
    if (!open) {
      return;
    }
    function onOtherOpen(event: Event) {
      if ((event as CustomEvent<string>).detail !== autoId) {
        setOpen(false);
        setQuery("");
      }
    }
    window.addEventListener(OPEN_EVENT, onOtherOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOtherOpen);
  }, [open, autoId]);

  // A press outside the trigger and the menu closes without choosing.
  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (
        target !== null &&
        (trigger.current?.contains(target) === true || menu.current?.contains(target) === true)
      ) {
        return;
      }
      setOpen(false);
      setQuery("");
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [open]);

  // Position from the trigger; flip above when there is no room below. Follows scroll/resize.
  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    const update = () => {
      if (trigger.current !== null) {
        setPosition(menuPosition(trigger.current, menu.current));
      }
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, filtered.length]);

  useEffect(() => {
    if (open && isSearchable) {
      search.current?.focus();
    }
  }, [open, isSearchable]);

  const activeId = open && active !== undefined ? optionId(active) : undefined;
  useEffect(() => {
    if (activeId !== undefined) {
      document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [activeId]);

  const SelectedIcon = selected?.icon;
  const control = (
    <>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-labelledby={labelledBy}
        aria-label={labelledBy === undefined ? ariaLabel : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-activedescendant={
          open && !isSearchable && active !== undefined ? optionId(active) : undefined
        }
        disabled={disabled}
        onClick={() => (open ? closeMenu(true) : openMenu("selected"))}
        onKeyDown={onTriggerKeyDown}
        className={cx(
          "group flex w-full min-w-0 items-center gap-2 rounded-lg border bg-surface px-3 text-left shadow-xs transition-[border-color,box-shadow] duration-150",
          "focus-visible:border-accent focus-visible:shadow-focus focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-4",
          size === "sm" ? "h-9 text-body-sm" : "h-10 text-body",
          open
            ? "border-accent shadow-focus"
            : invalid
              ? "border-negative"
              : "border-line-strong hover:border-line-hover",
        )}
      >
        {SelectedIcon === undefined ? null : (
          <SelectedIcon size={16} aria-hidden="true" className="shrink-0 text-ink-3" />
        )}
        <span className={cx("min-w-0 flex-1 truncate", selected ? "text-ink" : "text-ink-4")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={cx(
            "shrink-0 transition-transform duration-200 ease-out-soft",
            open ? "rotate-180 text-accent" : "text-ink-3",
          )}
        />
      </button>
      {name === undefined ? null : <input type="hidden" name={name} value={value} />}
      {open
        ? createPortal(
            <div
              ref={menu}
              data-placement={position?.placement ?? "bottom"}
              className="fixed z-[60] flex max-w-[min(30rem,calc(100vw-16px))] animate-pop-in flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
              style={menuStyle(position)}
            >
              {isSearchable ? (
                <div className="border-b border-line-soft p-2">
                  <div className="relative">
                    <Search
                      size={15}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-4"
                    />
                    <input
                      ref={search}
                      type="text"
                      aria-label="Buscar"
                      aria-controls={listboxId}
                      aria-autocomplete="list"
                      aria-activedescendant={active === undefined ? undefined : optionId(active)}
                      autoComplete="off"
                      spellCheck={false}
                      value={query}
                      placeholder={searchPlaceholder}
                      onChange={(event) => {
                        const next = event.target.value;
                        setQuery(next);
                        setActiveIndex(stepEnabled(filterOptions(options, next), -1, 1));
                      }}
                      onKeyDown={(event) => onListKey(event, "search")}
                      className="cpy-control cpy-control-sm pl-8"
                    />
                  </div>
                </div>
              ) : null}
              <ul
                id={listboxId}
                role="listbox"
                aria-labelledby={labelledBy}
                aria-label={labelledBy === undefined ? ariaLabel : undefined}
                tabIndex={-1}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1"
              >
                {filtered.length === 0 ? (
                  <li role="presentation" className="px-3 py-6 text-center text-body-sm text-ink-3">
                    {query === "" ? emptyMessage : `Sin resultados para “${query}”.`}
                  </li>
                ) : (
                  filtered.map((option, index) => {
                    const id = optionId(option);
                    const chosen = option.value === value;
                    const Icon = option.icon;
                    return (
                      <li
                        key={`${option.value}:${index}`}
                        id={id}
                        role="option"
                        aria-selected={chosen}
                        aria-disabled={option.disabled === true || undefined}
                        aria-labelledby={`${id}-label`}
                        aria-describedby={
                          option.description === undefined ? undefined : `${id}-description`
                        }
                        data-active={index === activeIndex ? "true" : undefined}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseMove={() => {
                          if (index !== activeIndex && option.disabled !== true) {
                            setActiveIndex(index);
                          }
                        }}
                        onClick={() => choose(option)}
                        className={cx(
                          "flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-body text-ink",
                          "data-[active=true]:bg-accent-tint",
                          "aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
                        )}
                      >
                        {Icon === undefined ? null : (
                          <Icon
                            size={16}
                            aria-hidden="true"
                            className="mt-0.5 shrink-0 text-ink-3"
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span
                            id={`${id}-label`}
                            className={cx("block truncate", chosen && "font-semibold")}
                          >
                            {option.label}
                          </span>
                          {option.description === undefined ? null : (
                            <span
                              id={`${id}-description`}
                              className="block truncate text-caption text-ink-3 tabular-nums"
                            >
                              {option.description}
                            </span>
                          )}
                        </span>
                        <Check
                          size={16}
                          strokeWidth={2.4}
                          aria-hidden="true"
                          className={cx("mt-0.5 shrink-0 text-accent", !chosen && "invisible")}
                        />
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </>
  );

  if (label === undefined) {
    return <div className={cx("min-w-0", className)}>{control}</div>;
  }
  return (
    <div className={cx("field", className)}>
      <label
        id={labelId}
        htmlFor={triggerId}
        className={size === "sm" ? "text-caption font-semibold text-ink-3" : "field-label"}
        onClick={(event) => {
          // Like a native select: the label focuses the control, it does not open it.
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        {label}
      </label>
      {control}
      {hint === undefined ? null : (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
    </div>
  );
}

function filterOptions(options: readonly SelectOption[], query: string): readonly SelectOption[] {
  const needle = normalize(query.trim());
  if (needle === "") {
    return options;
  }
  return options.filter((option) =>
    normalize(`${option.label} ${option.description ?? ""}`).includes(needle),
  );
}

/** Next enabled index from `from` in `direction`, wrapping around. -1 when none is enabled. */
function stepEnabled(options: readonly SelectOption[], from: number, direction: 1 | -1): number {
  const count = options.length;
  for (let step = 1; step <= count; step += 1) {
    const index = (((from + direction * step) % count) + count) % count;
    if (options[index]?.disabled !== true) {
      return index;
    }
  }
  return -1;
}

function jumpEnabled(options: readonly SelectOption[], from: number, delta: number): number {
  const target = Math.min(options.length - 1, Math.max(0, from + delta));
  for (let index = target; index >= 0 && index < options.length; index -= Math.sign(delta)) {
    if (options[index]?.disabled !== true) {
      return index;
    }
  }
  return from;
}

function isPrintable(event: ReactKeyboardEvent): boolean {
  return (
    event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey
  );
}

function menuPosition(trigger: HTMLElement, menu: HTMLElement | null): MenuPosition {
  const rect = trigger.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  const desired = Math.min(menu?.scrollHeight ?? MENU_MAX_HEIGHT, MENU_MAX_HEIGHT);
  const below = viewportHeight - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
  const above = rect.top - MENU_GAP - VIEWPORT_MARGIN;
  const placement = below < Math.min(desired, 220) && above > below ? "top" : "bottom";
  const room = placement === "top" ? above : below;
  const maxHeight = Math.max(140, Math.min(MENU_MAX_HEIGHT, room));
  const width = Math.max(rect.width, menu?.offsetWidth ?? 0);
  let left = rect.left;
  if (left + width > viewportWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, viewportWidth - VIEWPORT_MARGIN - width);
  }
  return placement === "top"
    ? {
        left,
        bottom: viewportHeight - rect.top + MENU_GAP,
        minWidth: rect.width,
        maxHeight,
        placement,
      }
    : { left, top: rect.bottom + MENU_GAP, minWidth: rect.width, maxHeight, placement };
}

function menuStyle(position: MenuPosition | null): CSSProperties {
  if (position === null) {
    // First frame: rendered off-screen so it can be measured before it is placed.
    return { left: -9999, top: 0, visibility: "hidden" };
  }
  return {
    left: position.left,
    minWidth: position.minWidth,
    maxHeight: position.maxHeight,
    ...(position.top === undefined ? {} : { top: position.top }),
    ...(position.bottom === undefined ? {} : { bottom: position.bottom }),
  };
}
