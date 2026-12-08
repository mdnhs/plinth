// client: reads the browser clock and time zone after hydration for the inbox times
"use client";

import { useSyncExternalStore } from "react";

export type InboxClock = { now: Date; timeZone: string };

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

let current: InboxClock | null = null;
const read = (): InboxClock => {
  current ??= { now: new Date(), timeZone: zone() };
  return current;
};

/** The clock moves once a minute, so "10:24" becomes "Yesterday" at midnight without a reload. */
function subscribe(onChange: () => void) {
  const timer = setInterval(() => {
    current = { now: new Date(), timeZone: zone() };
    onChange();
  }, 60_000);
  return () => clearInterval(timer);
}

/**
 * The owner's clock and time zone for `inboxTime` / `receivedLabel` (MSG-009). Null during the server render and
 * hydration (the server does not know the owner's time zone), so the times appear after hydration without a
 * mismatch.
 */
export function useInboxClock(): InboxClock | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
