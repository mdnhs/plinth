// client: subscribes to the toast store and runs the dismiss timers
"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent } from "react";
import { Toast } from "./toast";
import { getServerToasts, getToasts, subscribe, toast, type ToastItem } from "./toast-store";

/** Figma Toast description: "bottom-right on desktop, 5s". */
export const TOAST_DURATION = 5000;

function ToasterItem({ item, paused }: { item: ToastItem; paused: boolean }) {
  const remaining = useRef(TOAST_DURATION);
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
  return (
    <li
      data-slot="toaster-item"
      className="pointer-events-auto flex justify-end motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2"
    >
      <Toast
        {...props}
        action={
          action
            ? {
                label: action.label,
                onClick: () => {
                  action.onClick();
                  toast.dismiss(id);
                },
              }
            : undefined
        }
        onDismiss={() => toast.dismiss(id)}
      />
    </li>
  );
}

/*
 * Renders the toasts of toast() bottom-right (Figma: "bottom-right on desktop"), stacked with the 16px gap
 * of the Toast frame, 24px from the viewport edges (the frame's padding); on narrow screens they span the
 * width with 16px margins. The region is always in the DOM so screen readers register the live region
 * before the first toast arrives. Hovering or focusing any toast pauses every timer (the remaining time
 * is kept). Entry animation only without reduced motion (motion-safe).
 */
export function Toaster() {
  const items = useSyncExternalStore(subscribe, getToasts, getServerToasts);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
  };
  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      aria-relevant="additions text"
      data-slot="toaster"
      className="pointer-events-none fixed right-space-6 bottom-space-6 z-50 max-sm:right-space-4 max-sm:bottom-space-4 max-sm:left-space-4"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
    >
      <ol className="flex flex-col gap-space-4">
        {items.map((item) => (
          <ToasterItem key={item.id} item={item} paused={hovered || focused} />
        ))}
      </ol>
    </section>
  );
}
