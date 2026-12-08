import type { ReactNode } from "react";
import type { ToastAction, ToastType } from "./toast";

export type ToastOptions = {
  type: ToastType;
  title: string;
  description?: ReactNode;
  action?: ToastAction;
};
export type ToastItem = ToastOptions & { id: string };

/*
 * A small in-repo toast manager (no dependency): toast() adds an item and returns its id, the <Toaster />
 * renders the items. Module state, so any client code can call toast() without a provider.
 */
let items: readonly ToastItem[] = [];
let count = 0;
const listeners = new Set<() => void>();
const empty: readonly ToastItem[] = [];

function set(next: readonly ToastItem[]) {
  items = next;
  for (const l of listeners) l();
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const getToasts = () => items;
export const getServerToasts = () => empty;

/** Shows a toast; returns its id (for toast.dismiss). */
export function toast(options: ToastOptions): string {
  const id = `toast-${++count}`;
  set([...items, { ...options, id }]);
  return id;
}
toast.dismiss = (id: string) => set(items.filter((t) => t.id !== id));
toast.dismissAll = () => set(empty);

/*
 * Space a fixed bar at the bottom of the viewport takes (the admin SaveBar, the mobile action bar): while one is
 * shown the Toaster sits above it instead of covering its buttons. Each bar reports its own clearance; the largest
 * wins.
 */
const clearances = new Map<string, number>();
let clearance = 0;
const clearanceListeners = new Set<() => void>();

export function setBottomClearance(id: string, px: number) {
  if (px > 0) clearances.set(id, px);
  else clearances.delete(id);
  const next = Math.max(0, ...clearances.values());
  if (next === clearance) return;
  clearance = next;
  for (const l of clearanceListeners) l();
}
export function subscribeClearance(listener: () => void) {
  clearanceListeners.add(listener);
  return () => void clearanceListeners.delete(listener);
}
export const getClearance = () => clearance;
export const getServerClearance = () => 0;
