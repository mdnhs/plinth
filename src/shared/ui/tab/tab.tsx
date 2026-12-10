// client: arrow-key roving focus and the shared selected value
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from "react";

type TabsContextValue = { value: string; onValueChange: (value: string) => void };
const TabsContext = createContext<TabsContextValue | null>(null);

/** Misuse warnings already logged (one per kind, not per render). */
const warned = new Set<string>();
const warnOnce = (kind: string, message: string) => {
  if (warned.has(kind)) return;
  warned.add(kind);
  console.warn(message);
};
/** Test hook: forget the logged warnings. */
export const __resetTabsWarningsForTests = () => warned.clear();

type TabsProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name of the tablist. */
  label?: string;
  /** The gap between tabs: 20 (ours, no Figma row) or 24 (the Messages toolbar `95:2325`). */
  gap?: 20 | 24;
  children: ReactNode;
};

/*
 * The tablist (WAI-ARIA tabs, automatic activation: a tab is selected when it gets focus). `value` must match
 * one of the tabs' `value`s and every tab needs a `value` (a dev warning says so, once); an unselected tablist
 * has no tab stop by design. Roving tabindex: only the selected tab is in the tab order; Arrow Left/Right and Up/Down move to the previous/next tab
 * (wrapping), Home and End to the first and last. Figma has no tab-row node, so the 20px gap is ours.
 */
export function Tabs({ value, onValueChange, label, gap = 20, children }: TabsProps) {
  const list = useRef<HTMLDivElement>(null);
  // Dev diagnostic only (no DOM writes): after every render check the tablist's own tabs.
  useEffect(() => {
    const tabs = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []);
    if (tabs.some((t) => t.dataset.value === undefined))
      warnOnce(
        "no-value",
        "<Tab> inside <Tabs> needs a `value`; without it the tab can never be selected.",
      );
    if (tabs.length && !tabs.some((t) => t.getAttribute("aria-selected") === "true"))
      warnOnce(
        "no-match",
        `<Tabs value="${value}"> matches no <Tab value>; the tablist has no selected tab and no tab stop.`,
      );
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])'),
    );
    const index = tabs.findIndex((t) => t === document.activeElement);
    if (index === -1) return;
    const targets: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    const next = tabs[(targets[event.key]! + tabs.length) % tabs.length]!;
    next.focus();
    // Automatic activation through the tab's own click handler, so any tab is reachable.
    next.click();
  };

  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        data-slot="tabs"
        onKeyDown={onKeyDown}
        className={`flex items-end ${gap === 24 ? "gap-space-6" : "gap-space-5"}`}
      >
        {children}
      </div>
    </TabsContext.Provider>
  );
}

type TabProps = Omit<ComponentProps<"button">, "value" | "children"> & {
  /** The visual state (Figma State=Active). Inside `Tabs` it follows `value` instead. */
  active?: boolean;
  /** The tab's id inside `Tabs`. */
  value?: string;
  /** Figma "Count pill" (shown when given). */
  count?: string | number;
  /** Visually hidden words after the count, for the tab's name ("New, 2 messages", MSG-096). */
  countLabel?: string;
  children: ReactNode;
};

/*
 * Figma Tab 85:688 (Default 85:680 51x42, Active 85:684 51x43): padding 10 / 2 / 12, gap 6. Default:
 * Label/Nav (14 Medium, 20 line) in `muted-foreground`; Active: Label/Strong (14 SemiBold, pinned to the
 * 19px Figma line box) in `foreground` with a 2px `foreground` bottom border (hence 43 high, as drawn).
 * The Count pill: `muted` fill, radius-full, padding 1 / 6, Label/XSmall (16 line), `muted-foreground`
 * (`foreground` when active). Hover and focus have no node. Focus is the ring-focus look (3px accent glow
 * + 1px `ring` outline) built from `box-shadow` and `outline` ON PURPOSE: do not swap in the `ring-focus`
 * utility, it sets `border-width: 1px` on all sides, which replaces the Active tab's 2px underline (and adds
 * 2px to a Default tab) while focused. Hover keeps the state colours. Plain strings, not cn: tailwind-merge would drop a text style next to a colour.
 */
export function Tab({
  active,
  value,
  count,
  countLabel,
  children,
  className,
  onClick,
  ...props
}: TabProps) {
  const ctx = useContext(TabsContext);
  const selected = value !== undefined && ctx ? ctx.value === value : !!active;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      tabIndex={ctx ? (selected ? 0 : -1) : undefined}
      data-slot="tab"
      data-state={selected ? "active" : "default"}
      data-value={value}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (value !== undefined && ctx) ctx.onValueChange(value);
      }}
      className={[
        "inline-flex cursor-pointer items-center gap-space-1-5 px-space-0-5 pt-space-2-5 pb-space-3 whitespace-nowrap outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring",
        selected
          ? "border-b-2 border-foreground text-label-strong leading-[19px] text-foreground"
          : "text-label-nav text-muted-foreground",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
      {count !== undefined ? (
        <span
          data-slot="tab-count"
          className={`rounded-full bg-muted px-space-1-5 py-px text-label-xsmall leading-4 ${
            selected ? "text-foreground" : "text-muted-foreground"
          }`}
        >
          {count}
          {countLabel ? <span className="sr-only"> {countLabel}</span> : null}
        </span>
      ) : null}
    </button>
  );
}
