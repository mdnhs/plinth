import { useSyncExternalStore } from "react";

/** The `lg` breakpoint (Tailwind's 64rem): the admin's desktop layout from here up. */
const LG_UP = "(min-width: 64rem)";

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(LG_UP);
  query.addEventListener?.("change", onChange);
  return () => query.removeEventListener?.("change", onChange);
}

/**
 * Whether the viewport is `lg` or wider, for parts that must exist in one layout only (a second editor of the same
 * fields would duplicate their ids). `null` on the server and during hydration: the caller renders both layouts then,
 * each hidden by CSS on the other side, so the first paint is right at every width. Without `matchMedia` (jsdom) it
 * reads as desktop.
 */
export function useLgUp(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => (typeof window.matchMedia === "function" ? window.matchMedia(LG_UP).matches : true),
    () => null,
  );
}
