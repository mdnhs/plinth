// client: subscribes to browser online/offline events for the admin offline banner
"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/shared/ui/icon/icon";

function subscribeOnline(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getOnlineSnapshot() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

/** Reactive browser connectivity flag (`true` during SSR and while online). */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnlineSnapshot, getServerOnlineSnapshot);
}

/**
 * Amber offline notice (ADM-064, Figma 101:4648) shown at the top of the admin content area whenever the
 * browser goes offline. Phase 3 keeps no local edit queue (OD-57), so copy stays honest.
 */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      data-slot="offline-banner"
      className="flex items-center gap-space-2-5 rounded-md border border-warning-border bg-warning-subtle px-space-3-5 py-space-2-5 text-label-small text-foreground"
    >
      <Icon name="alert-circle" size={16} />
      <span>You’re offline. Changes can’t be saved until your connection returns.</span>
    </div>
  );
}

