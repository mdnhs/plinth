// client: follows the lg breakpoint, where the inbox switches between its desktop and mobile screens
"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 1024px)";

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
// Without matchMedia (the unit tests' DOM) the desktop screen is assumed.
const read = () =>
  typeof window.matchMedia === "function" ? window.matchMedia(QUERY).matches : true;

/** True at `lg` and up (the desktop inbox); the server render assumes desktop. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
