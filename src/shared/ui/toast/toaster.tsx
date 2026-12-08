// client: subscribes to the toast store and runs the dismiss timers
"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type PointerEvent,
} from "react";
import { Toast } from "./toast";
import {
  getClearance,
  getServerClearance,
  getServerToasts,
  getToasts,
  subscribe,
  subscribeClearance,
  toast,
  type ToastItem,
} from "./toast-store";

/** Figma Toast description: "bottom-right on desktop, 5s". */
export const TOAST_DURATION = 5000;

type ItemProps = {
  item: ToastItem;
  paused: boolean;
  /** Removes the toast; if the focus was inside it, gives the focus back (see Toaster). */
  onRemove: (id: string, hadFocus: boolean) => void;
};

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}
const readOnline = () => navigator.onLine;
const serverOnline = () => true;

function ToasterItem({ item, paused, onRemove }: ItemProps) {
  // An action that needs the server (offlineDisabled) is disabled while the browser is offline.
  const online = useSyncExternalStore(subscribeOnline, readOnline, serverOnline);
  const remaining = useRef(TOAST_DURATION);
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (paused) return;
    const start = Date.now();
    const timer = setTimeout(() => toast.dismiss(item.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - start;
    };
  }, [paused, item.id]);
  const { id, action, ...props } = item;
  const remove = () => onRemove(id, !!ref.current?.contains(document.activeElement));
  return (
    <li
      ref={ref}
      data-slot="toaster-item"
      className="pointer-events-auto flex justify-end motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
    >
      <Toast
        {...props}
        action={
          action
            ? {
                label: action.label,
                disabled: Boolean(action.offlineDisabled) && !online,
                onClick: () => {
                  action.onClick();
                  remove();
                },
              }
            : undefined
        }
        onDismiss={remove}
      />
    </li>
  );
}

/*
 * Renders the toasts of toast() bottom-right (Figma: "bottom-right on desktop"), stacked with the 16px gap
 * of the Toast frame, 24px from the viewport edges (the frame's padding); on narrow screens they span the
 * width with 16px margins. Each offset adds the iOS safe-area inset of its edge (env(), 0 on desktop; the root
 * layout sets viewport-fit=cover). It shares the bottom-right corner with Back to Top (z-40): a toast (z-50)
 * covers the button while shown (component guide, "Layering and fixed positioning"). The region is always in the DOM so screen readers register the live region
 * before the first toast arrives. Hovering or focusing any toast pauses every timer (the remaining time
 * is kept). Entry animation only without reduced motion (motion-safe).
 * A removed node sends no blur or pointerleave, so after every change of the list the pause state is
 * recomputed from the DOM: focus from document.activeElement, hover from the element under the last
 * pointer position (the region and list are pointer-events: none, so empty space is not "inside").
 * Removing the toast that holds the focus returns it to where it was before it entered the toasts.
 * While a fixed bottom bar is shown (the admin SaveBar or mobile action bar, useToastClearance) the region sits
 * 16px above that bar instead, so a toast never covers Publish.
 */
export function Toaster() {
  const items = useSyncExternalStore(subscribe, getToasts, getServerToasts);
  // A fixed bottom bar (SaveBar, mobile action bar) is shown: the toasts sit above it (useToastClearance).
  const clearance = useSyncExternalStore(subscribeClearance, getClearance, getServerClearance);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const region = ref.current;
    if (!region) return;
    const p = pointer.current;
    const under = p ? (document.elementFromPoint?.(p.x, p.y) ?? null) : null;
    setHovered(!!under && region.contains(under));
    setFocused(region.contains(document.activeElement));
  }, [items]);

  // The pointer position is tracked on the whole page (a toast may appear under a stale position), and
  // any pointer movement outside the toasts ends the hover, even if React sees no leave.
  useEffect(() => {
    const onMove = (e: globalThis.PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY };
      if (!ref.current?.contains(e.target as Node)) setHovered(false);
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerdown", onMove, { passive: true });
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onMove);
    };
  }, []);

  const track = (e: PointerEvent<HTMLElement>) => {
    pointer.current = { x: e.clientX, y: e.clientY };
  };
  const onFocus = (e: FocusEvent<HTMLElement>) => {
    setFocused(true);
    const from = e.relatedTarget as HTMLElement | null;
    if (from && !e.currentTarget.contains(from)) returnFocus.current = from;
  };
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
  };
  const onRemove = (id: string, hadFocus: boolean) => {
    toast.dismiss(id);
    const target = returnFocus.current;
    if (hadFocus && target?.isConnected) target.focus();
  };

  return (
    <section
      ref={ref}
      aria-label="Notifications"
      aria-live="polite"
      aria-relevant="additions text"
      data-slot="toaster"
      style={clearance > 0 ? { bottom: `${clearance}px` } : undefined}
      className="pointer-events-none fixed right-[calc(var(--spacing-space-6)_+_env(safe-area-inset-right,0px))] bottom-[calc(var(--spacing-space-6)_+_env(safe-area-inset-bottom,0px))] z-50 max-sm:right-[calc(var(--spacing-space-4)_+_env(safe-area-inset-right,0px))] max-sm:bottom-[calc(var(--spacing-space-4)_+_env(safe-area-inset-bottom,0px))] max-sm:left-[calc(var(--spacing-space-4)_+_env(safe-area-inset-left,0px))]"
      onPointerEnter={(e) => {
        track(e);
        setHovered(true);
      }}
      onPointerLeave={(e) => {
        track(e);
        setHovered(false);
      }}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <ol className="flex flex-col gap-space-4">
        {items.map((item) => (
          <ToasterItem key={item.id} item={item} paused={hovered || focused} onRemove={onRemove} />
        ))}
      </ol>
    </section>
  );
}
