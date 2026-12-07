// client: keyboard and pointer reorder state of the group cards and of the tiles inside one group (TEC-034, TEC-035)
"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import type { AdminGroup, AdminTechnology } from "../../schemas/tech-stack";

/** The same refusal twice must be read twice: a live region speaks only when its text changes. */
const again = (prev: string, note: string) => (prev === note ? `${note}​` : note);

export type GroupReorderOptions = {
  groups: AdminGroup[];
  onPreview: (next: AdminGroup[]) => void;
  onCommit: (next: AdminGroup[], previous: AdminGroup[]) => void;
};

/**
 * Group order (TEC-034, OD-171): the header handle picks up with Space, ↑/↓ move, Space drops, Esc cancels; the
 * impossible move at an end is refused and said; the end handles are described "Can move down only" / "Can move up
 * only"; with one group the handle is `aria-disabled`.
 */
export function useGroupReorder({ groups, onPreview, onCommit }: GroupReorderOptions) {
  const [edgeNote, setEdgeNote] = useState("");
  const reorderable = groups.length > 1;
  const reorder = useReorderList({
    items: groups,
    getId: (g) => g.id,
    getLabel: (g) => g.name,
    onPreview: (next) => {
      setEdgeNote("");
      onPreview(next);
    },
    onCommit,
    disabled: !reorderable,
  });

  const onHandleKeyDown = (id: string, event: KeyboardEvent<HTMLElement>) => {
    if (!reorderable) return;
    const index = groups.findIndex((g) => g.id === id);
    if (reorder.keyboardId === id) {
      const up = event.key === "ArrowUp" || event.key === "ArrowLeft";
      const down = event.key === "ArrowDown" || event.key === "ArrowRight";
      if ((up && index === 0) || (down && index === groups.length - 1)) {
        event.preventDefault();
        const note = `${groups[index]!.name} is already ${up ? "first" : "last"}, position ${index + 1} of ${groups.length}.`;
        setEdgeNote((prev) => again(prev, note));
        return;
      }
    }
    setEdgeNote("");
    reorder.onHandleKeyDown(id, event);
  };

  const moveHint = (index: number) =>
    !reorderable
      ? null
      : index === 0
        ? "Can move down only"
        : index === groups.length - 1
          ? "Can move up only"
          : null;

  return {
    reorder,
    reorderable,
    announcement: edgeNote || reorder.announcement,
    onHandleKeyDown,
    moveHint,
  };
}

export type TileReorderOptions = {
  group: AdminGroup;
  onPreview: (next: AdminTechnology[]) => void;
  onCommit: (next: AdminTechnology[], previous: AdminTechnology[]) => void;
  disabled?: boolean;
};

/**
 * Tile order inside one group (TEC-035): Alt+←/→/↑/↓ on a focused tile moves it one place in reading order and saves
 * at once (plain arrows and Enter keep their button meaning); a pointer drag drops on the nearest tile centre. The
 * live region reads "<Name>, position 3 of 7 in <Group>"; a refused end is said again on a repeated press.
 */
export function useTileReorder({ group, onPreview, onCommit, disabled }: TileReorderOptions) {
  const [edgeNote, setEdgeNote] = useState("");
  const reorder = useReorderList({
    items: group.technologies,
    getId: (t) => t.id,
    getLabel: (t) => t.name,
    onPreview: (next) => {
      setEdgeNote("");
      onPreview(next);
    },
    onCommit,
    disabled: disabled || group.technologies.length < 2,
    orientation: "grid",
    positionContext: group.name,
  });

  const onTileKeyDown = (id: string, event: KeyboardEvent<HTMLElement>) => {
    // Offline (as the group handles): no move, the arrows keep their meaning.
    if (disabled) return;
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const list = group.technologies;
    const index = list.findIndex((t) => t.id === id);
    const back = event.key === "ArrowUp" || event.key === "ArrowLeft";
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    if (index === -1 || (!back && !forward)) return;
    if ((back && index === 0) || (forward && index === list.length - 1)) {
      event.preventDefault();
      const note = `${list[index]!.name} is already ${back ? "first" : "last"}, position ${index + 1} of ${list.length} in ${group.name}.`;
      setEdgeNote((prev) => again(prev, note));
      return;
    }
    setEdgeNote("");
    reorder.onHandleKeyDown(id, event);
  };

  // The tile buttons, so a keyboard move keeps the focus on the moved tile (its node is re-inserted; Safari drops it).
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const { register } = reorder;
  const registerTile = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      register(id)(el);
      const button = el?.querySelector("button");
      if (button) buttons.current.set(id, button);
      else buttons.current.delete(id);
    },
    [register],
  );
  const keepFocus = useCallback((id: string) => {
    requestAnimationFrame(() => {
      const el = buttons.current.get(id);
      if (el && document.activeElement !== el) el.focus();
    });
  }, []);

  return {
    movingId: reorder.movingId,
    bindTouchArea: reorder.bindTouchArea,
    onTilePointerDown: reorder.onHandlePointerDown,
    /** A touch press: the tile lifts after a long press (TEC-050); a swipe before that scrolls the page. */
    onTileLongPress: reorder.onLongPressPointerDown,
    onContextMenu: reorder.onContextMenu,
    announcement: edgeNote || reorder.announcement,
    onTileKeyDown,
    registerTile,
    keepFocus,
  };
}
