import type { ToastAction, ToastType } from "./toast";

export type ToastOptions = {
  type: ToastType;
  title: string;
  description?: string;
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
