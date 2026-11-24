// client: arrow-key roving focus and the shared selected value
"use client";

import {
  Children,
  Fragment,
  createContext,
  isValidElement,
  useContext,
  type ComponentProps,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";

type TabsContextValue = { value: string; onValueChange: (value: string) => void };
const TabsContext = createContext<TabsContextValue | null>(null);

/** True inside the one Tab that is the tab stop while no tab is selected. */
const FallbackStop = createContext(false);

/** The children as a flat list (arrays and fragments unwrapped), in render order. */
function flatten(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((c) =>
    isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment
      ? flatten(c.props.children)
      : [c],
  );
}

const isTab = (n: ReactNode): n is ReactElement<TabProps> => isValidElement(n) && n.type === Tab;

/** Misuse warnings already logged (one per kind, not per render). */
const warned = new Set<string>();

type TabsProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name of the tablist. */
  label?: string;
  children: ReactNode;
};

/*
 * The tablist (WAI-ARIA tabs, automatic activation: a tab is selected when it gets focus). Roving tabindex:
 * only the selected tab is in the tab order; Arrow Left/Right and Up/Down move to the previous/next tab
 * (wrapping), Home and End to the first and last. Figma has no tab-row node, so the 20px gap is ours.
 */
export function Tabs({ value, onValueChange, label, children }: TabsProps) {
  const items = flatten(children);
  const tabs = items.filter(isTab);
  // Roving tabindex fallback, computed in render (so the server render has a tab stop too): when no tab
  // matches `value`, the first enabled tab is the stop. A re-render with a selection flips it back to -1.
  const fallbackIndex = tabs.some((t) => t.props.value === value)
    ? -1
    : items.indexOf(tabs.find((t) => !t.props.disabled) as ReactElement);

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
    // Automatic activation through the tab's own click handler, so a tab needs no `value` to be reachable.
    next.click();
  };

  return (
    <TabsContext.Provider value={{ value, onValueChange }}>
      <div
        role="tablist"
        aria-label={label}
        data-slot="tabs"
        onKeyDown={onKeyDown}
        className="flex items-end gap-space-5"
      >
        {items.map((item, i) =>
          i === fallbackIndex ? (
            <FallbackStop.Provider key={i} value={true}>
              {item}
            </FallbackStop.Provider>
          ) : (
            item
          ),
        )}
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
export function Tab({ active, value, count, children, className, onClick, ...props }: TabProps) {
  const ctx = useContext(TabsContext);
  const fallbackStop = useContext(FallbackStop);
  if (ctx && value === undefined && !warned.has("no-value")) {
    warned.add("no-value");
    console.warn("<Tab> inside <Tabs> needs a `value`; without it the tab can never be selected.");
  }
  const selected = value !== undefined && ctx ? ctx.value === value : !!active;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      tabIndex={ctx ? (selected || fallbackStop ? 0 : -1) : undefined}
      data-slot="tab"
      data-state={selected ? "active" : "default"}
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (value !== undefined && ctx) ctx.onValueChange(value);
      }}
      className={[
        "inline-flex cursor-pointer items-center gap-space-1-5 px-space-0-5 pt-space-2-5 pb-space-3 whitespace-nowrap outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-ring",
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
        </span>
      ) : null}
    </button>
  );
}
