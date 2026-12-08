// client: pointer tracking and the row offset of the swipe-to-done gesture
"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** A release past this share of the row width marks the message done (MSG-065). */
export const SWIPE_DONE_RATIO = 0.3;
/** Movement before the gesture is decided (a tap never moves the row). */
const DECIDE_PX = 8;

export type SwipeAxis = "pending" | "scroll" | "swipe";

/** Mostly vertical movement scrolls the list; mostly horizontal movement swipes the row. */
export function swipeAxis(dx: number, dy: number): SwipeAxis {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < DECIDE_PX) return "pending";
  return Math.abs(dx) > Math.abs(dy) ? "swipe" : "scroll";
}

/** The row follows the finger to the left only, at most its own width. */
export function swipeOffset(dx: number, width: number): number {
  return Math.max(-width, Math.min(0, dx));
}

/** A release past 30% of the width marks done; anything shorter snaps back. */
export function swipeReleases(dx: number, width: number): boolean {
  return -dx >= width * SWIPE_DONE_RATIO;
}

type Start = { x: number; y: number; id: number; width: number; axis: SwipeAxis };

/**
 * Swipe left on a list row to mark it done (MSG-065, the hint "Swipe left on a message to mark it done."): the row
 * follows the finger; a vertical move leaves the page scrolling (`touch-action: pan-y` lets the browser take it); a
 * release past 30% slides the row out and calls `onDone`; a shorter one snaps back. A swipe never opens the row: the
 * click that ends it is swallowed. The detail's "Mark as done" is the non-gesture alternative (WCAG 2.5.1).
 */
export function useSwipeDone({
  onDone,
  disabled,
  resetKey,
}: {
  /** Marks the message done; resolves false when the write failed (the row snaps back). */
  onDone: () => Promise<boolean>;
  disabled: boolean;
  /** The row's status and version: when they change (a row that stays listed, the All tab) it snaps back. */
  resetKey: string;
}) {
  const [offset, setOffset] = useState(0);
  // A new status or version means the write landed; a row still listed (All) comes back into place.
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setOffset(0);
  }
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [dragging, setDragging] = useState(false);
  const start = useRef<Start | null>(null);
  const swiped = useRef(false);

  const end = (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (!s || s.id !== event.pointerId || s.axis !== "swipe") return setOffset(0);
    const dx = event.clientX - s.x;
    if (!cancelled && swipeReleases(dx, s.width)) {
      setOffset(-s.width);
      // A failed write (409, 404, offline, 5xx) or a thrown one leaves the message where it was: the row snaps back.
      const snapBack = () => {
        if (mounted.current) setOffset(0);
      };
      void onDone().then((ok) => {
        if (!ok) snapBack();
      }, snapBack);
      return;
    }
    setOffset(0);
  };

  return {
    offset,
    dragging,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (disabled || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0))
          return;
        swiped.current = false;
        start.current = {
          x: event.clientX,
          y: event.clientY,
          id: event.pointerId,
          width: event.currentTarget.getBoundingClientRect().width,
          axis: "pending",
        };
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const s = start.current;
        if (!s || s.id !== event.pointerId) return;
        const dx = event.clientX - s.x;
        const dy = event.clientY - s.y;
        if (s.axis === "pending") {
          s.axis = swipeAxis(dx, dy);
          if (s.axis === "scroll") return void (start.current = null);
          if (s.axis === "swipe") {
            swiped.current = true;
            setDragging(true);
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }
        }
        if (s.axis === "swipe") setOffset(swipeOffset(dx, s.width));
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => end(event, false),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => end(event, true),
      onClickCapture: (event: MouseEvent<HTMLElement>) => {
        if (!swiped.current) return;
        swiped.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
