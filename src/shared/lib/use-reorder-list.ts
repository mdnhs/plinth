// client: pointer and keyboard reordering state for sortable admin lists (EXP-032, EXP-038)
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

/** How long a press must be held before the item lifts (EXP-050, EXP-053). */
export const LONG_PRESS_MS = 500;

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  if (item === undefined) return next;
  next.splice(to, 0, item);
  return next;
}

export type ReorderListOptions<T> = {
  items: readonly T[];
  getId: (item: T) => string;
  /** The name read in the live region, e.g. the role ("Software Engineer, position 2 of 3"). */
  getLabel: (item: T) => string;
  /** Called with the new order when a move ends (drop by pointer or Space). */
  onCommit: (next: T[], previous: T[]) => void;
  /** Local reorder while moving (the caller owns the list state). */
  onPreview: (next: T[]) => void;
  disabled?: boolean;
  /**
   * `vertical` (default): Space picks up, ↑/↓ move, Space drops. `grid` (tiles in a wrapping grid): Alt+←/→/↑/↓
   * moves the focused item one place in reading order and saves at once; plain arrows, Enter and Space are left to
   * the focused control (TEC-035). The pointer drop is the nearest item centre in two dimensions in both modes.
   */
  orientation?: "vertical" | "grid";
  /** Grid mode: the container named at the end of each position text ("Ana, position 3 of 7 in Frontend"). */
  positionContext?: string;
};

/**
 * The sections reorder pattern (SEC-021/SEC-022) for any list: Space picks up and drops, ↑/↓ (or ←/→ in a grid)
 * move, Escape cancels; a pointer drag on the handle moves the item to the slot nearest the pointer. A polite live
 * region text is returned for the caller to render.
 */
export function useReorderList<T>({
  items,
  getId,
  getLabel,
  onCommit,
  onPreview,
  disabled,
  orientation = "vertical",
  positionContext,
}: ReorderListOptions<T>) {
  const [keyboardId, setKeyboardId] = useState<string | null>(null);
  const [pointerId, setPointerId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const beforeRef = useRef<T[] | null>(null);
  const elements = useRef(new Map<string, HTMLElement>());
  /** Removes the listeners of a running pointer drag or long press (also on unmount). */
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);
  /** A pointer drag is running: the list's touchmove listener keeps the page from scrolling (EXP-050, EXP-053). */
  const draggingRef = useRef(false);
  /** A long press is being held or its drag runs: a touch context menu would cover it (EXP-050). */
  const pressingRef = useRef(false);

  // Several moves can happen before React re-renders with the new order (fast pointer events, key repeat), so
  // the latest order is written to the ref at once instead of waiting for the effect above.
  const preview = useCallback(
    (next: T[]) => {
      itemsRef.current = next;
      onPreview(next);
    },
    [onPreview],
  );

  const register = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) elements.current.set(id, el);
      else elements.current.delete(id);
    },
    [],
  );

  const onHandleKeyDown = useCallback(
    (id: string, event: KeyboardEvent<HTMLElement>) => {
      if (disabled) return;
      const list = itemsRef.current.slice();
      const index = list.findIndex((item) => getId(item) === id);
      if (index === -1) return;
      const label = getLabel(list[index]!);
      if (orientation === "grid") {
        const inContext = positionContext ? ` in ${positionContext}` : "";
        // TEC-035: only Alt+arrows act; every other key keeps its button meaning.
        if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const step =
          event.key === "ArrowUp" || event.key === "ArrowLeft"
            ? -1
            : event.key === "ArrowDown" || event.key === "ArrowRight"
              ? 1
              : 0;
        if (step === 0) return;
        event.preventDefault();
        const to = index + step;
        if (to < 0 || to >= list.length) {
          setAnnouncement(
            `${label} is already ${step < 0 ? "first" : "last"}, position ${index + 1} of ${list.length}${inContext}.`,
          );
          return;
        }
        preview(moveItem(list, index, to));
        setAnnouncement(`${label}, position ${to + 1} of ${list.length}${inContext}`);
        onCommit(itemsRef.current.slice(), list);
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (keyboardId === null) {
          beforeRef.current = list;
          setKeyboardId(id);
          setAnnouncement(
            `Picked up ${label}, position ${index + 1} of ${list.length}. Use the arrow keys to move, Space to drop, Escape to cancel.`,
          );
        } else if (keyboardId === id) {
          const before = beforeRef.current ?? list;
          beforeRef.current = null;
          setKeyboardId(null);
          setAnnouncement(`Dropped ${label}, position ${index + 1} of ${list.length}.`);
          if (before.some((item, i) => getId(item) !== getId(list[i]!))) onCommit(list, before);
        }
        return;
      }
      if (keyboardId !== id) return;
      if (event.key === "Escape") {
        event.preventDefault();
        const before = beforeRef.current;
        beforeRef.current = null;
        setKeyboardId(null);
        if (before) preview(before);
        setAnnouncement(`Reordering ${label} cancelled.`);
        return;
      }
      const delta =
        event.key === "ArrowUp" || event.key === "ArrowLeft"
          ? -1
          : event.key === "ArrowDown" || event.key === "ArrowRight"
            ? 1
            : 0;
      if (delta === 0) return;
      event.preventDefault();
      const target = index + delta;
      if (target < 0 || target >= list.length) return;
      preview(moveItem(list, index, target));
      setAnnouncement(`${label}, position ${target + 1} of ${list.length}`);
    },
    [disabled, getId, getLabel, keyboardId, onCommit, orientation, positionContext, preview],
  );

  /**
   * Starts a pointer move of `id`; the item follows the pointer until it is released. Escape or a pointercancel
   * (the browser took the gesture over) puts the list back and saves nothing.
   */
  const beginPointerDrag = useCallback(
    (id: string) => {
      cleanupRef.current?.();
      const before = itemsRef.current.slice();
      setPointerId(id);
      setKeyboardId(null);

      const move = (e: PointerEvent) => {
        const list = itemsRef.current;
        const from = list.findIndex((item) => getId(item) === id);
        if (from === -1) return;
        let best = from;
        let bestDistance = Number.POSITIVE_INFINITY;
        list.forEach((item, i) => {
          const el = elements.current.get(getId(item));
          if (!el) return;
          const r = el.getBoundingClientRect();
          const d = Math.hypot(
            e.clientX - (r.left + r.width / 2),
            e.clientY - (r.top + r.height / 2),
          );
          if (d < bestDistance) {
            bestDistance = d;
            best = i;
          }
        });
        if (best !== from) preview(moveItem(list, from, best));
      };
      const detach = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", cancel);
        window.removeEventListener("keydown", onKey);
        draggingRef.current = false;
        pressingRef.current = false;
        if (cleanupRef.current === detach) cleanupRef.current = null;
      };
      const cancel = () => {
        detach();
        setPointerId(null);
        const moved = before.findIndex((item) => getId(item) === id);
        if (before.some((item, i) => getId(item) !== getId(itemsRef.current[i]!))) preview(before);
        if (moved !== -1) setAnnouncement(`Reordering ${getLabel(before[moved]!)} cancelled.`);
      };
      const onKey = (e: globalThis.KeyboardEvent) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        cancel();
      };
      const end = () => {
        detach();
        setPointerId(null);
        const after = itemsRef.current.slice();
        if (before.some((item, i) => getId(item) !== getId(after[i]!))) {
          const index = after.findIndex((item) => getId(item) === id);
          const moved = after[index];
          if (moved)
            setAnnouncement(`${getLabel(moved)}, position ${index + 1} of ${after.length}`);
          onCommit(after, before);
        }
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", cancel);
      window.addEventListener("keydown", onKey);
      draggingRef.current = true;
      cleanupRef.current = detach;
    },
    [getId, getLabel, onCommit, preview],
  );

  /** Starts a drag from the handle; returns false (and does nothing) when reordering is off or not the main button. */
  const onHandlePointerDown = useCallback(
    (id: string, event: ReactPointerEvent<HTMLElement>): boolean => {
      if (disabled) return false;
      if (event.pointerType === "mouse" && event.button !== 0) return false;
      event.preventDefault();
      beginPointerDrag(id);
      return true;
    },
    [beginPointerDrag, disabled],
  );

  /**
   * Long press (EXP-050, EXP-053): holding the pointer still for `delay` ms on an item starts the pointer move;
   * moving more than 8px first (a scroll) or releasing cancels it. The click that follows a drag is swallowed so
   * a card link does not open. `onStart` runs when the item lifts (for a pointer-following preview).
   */
  const onLongPressPointerDown = useCallback(
    (
      id: string,
      event: ReactPointerEvent<HTMLElement>,
      onStart?: (point: { x: number; y: number }) => void,
      delay = LONG_PRESS_MS,
    ) => {
      if (disabled) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const start = { x: event.clientX, y: event.clientY };
      let last = start;
      const track = (e: PointerEvent) => {
        last = { x: e.clientX, y: e.clientY };
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) cancel();
      };
      const cancel = () => {
        window.clearTimeout(timer);
        window.removeEventListener("pointermove", track);
        window.removeEventListener("pointerup", cancel);
        window.removeEventListener("pointercancel", cancel);
        pressingRef.current = false;
        if (cleanupRef.current === cancel) cleanupRef.current = null;
      };
      const timer = window.setTimeout(() => {
        cancel();
        const swallow = (e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
        };
        const release = () => {
          window.removeEventListener("pointerup", release);
          window.removeEventListener("pointercancel", release);
          window.addEventListener("click", swallow, { capture: true, once: true });
          window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
        };
        window.addEventListener("pointerup", release);
        window.addEventListener("pointercancel", release);
        beginPointerDrag(id);
        pressingRef.current = true;
        onStart?.(last);
      }, delay);
      window.addEventListener("pointermove", track);
      window.addEventListener("pointerup", cancel);
      window.addEventListener("pointercancel", cancel);
      cleanupRef.current?.();
      cleanupRef.current = cancel;
      pressingRef.current = true;
    },
    [beginPointerDrag, disabled],
  );

  /**
   * Ref for the list or grid element. Its touchstart/touchmove listeners are attached when it mounts and are not
   * passive, so the browser waits for them; a touchmove is cancelled only while a drag runs (a ref, not state), so
   * a swipe still scrolls the page and a lifted item follows the finger without scrolling it (EXP-050, EXP-053).
   */
  const bindTouchArea = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const onTouchStart = () => {};
    const onTouchMove = (e: TouchEvent) => {
      if (draggingRef.current && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  /** Keeps a touch long press from opening the browser's context menu while it is held or dragging (EXP-050). */
  const onContextMenu = useCallback((event: { preventDefault: () => void }) => {
    if (pressingRef.current || draggingRef.current) event.preventDefault();
  }, []);

  return {
    /** The id being moved (keyboard or pointer). */
    movingId: pointerId ?? keyboardId,
    keyboardId,
    pointerId,
    announcement,
    register,
    onHandleKeyDown,
    onHandlePointerDown,
    onLongPressPointerDown,
    bindTouchArea,
    onContextMenu,
  };
}
