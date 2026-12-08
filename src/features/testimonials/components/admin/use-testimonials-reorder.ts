// client: keyboard and pointer reorder state of the testimonial rows (TST-031)
"use client";

import { useState, type KeyboardEvent } from "react";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { testimonialLabel } from "../../lib/admin";
import type { AdminTestimonial } from "../../schemas/testimonials";

export type TestimonialsReorderOptions = {
  items: AdminTestimonial[];
  onPreview: (next: AdminTestimonial[]) => void;
  onCommit: (next: AdminTestimonial[], previous: AdminTestimonial[]) => void;
};

/**
 * `useReorderList` for Testimonials (TST-031, OD-171): one handle per row, `aria-disabled` when no move can happen
 * (one testimonial); at a list end the impossible keyboard move is refused and said in the live region (again on a
 * repeated press), and the end handles are described "Can move down only" / "Can move up only". Each layout runs its
 * own instance: the pointer drag measures the elements registered with it.
 */
export function useTestimonialsReorder({ items, onPreview, onCommit }: TestimonialsReorderOptions) {
  const [edgeNote, setEdgeNote] = useState("");
  const reorderable = items.length > 1;
  const reorder = useReorderList({
    items,
    getId: (item) => item.id,
    getLabel: testimonialLabel,
    onPreview: (next) => {
      setEdgeNote("");
      onPreview(next);
    },
    onCommit,
    disabled: !reorderable,
  });

  const onHandleKeyDown = (id: string, event: KeyboardEvent<HTMLElement>) => {
    if (!reorderable) return;
    const index = items.findIndex((i) => i.id === id);
    if (reorder.keyboardId === id) {
      const up = event.key === "ArrowUp" || event.key === "ArrowLeft";
      const down = event.key === "ArrowDown" || event.key === "ArrowRight";
      if ((up && index === 0) || (down && index === items.length - 1)) {
        event.preventDefault();
        const note = `${testimonialLabel(items[index]!)} is already ${up ? "first" : "last"}, position ${index + 1} of ${items.length}.`;
        // The same refusal twice must be read twice: a live region only speaks when its text changes, so a
        // zero-width space is toggled at the end.
        setEdgeNote((prev) => (prev === note ? `${note}​` : note));
        return;
      }
    }
    setEdgeNote("");
    reorder.onHandleKeyDown(id, event);
  };

  /** The description of the handle at `index` (OD-171), or null in the middle and when nothing can move. */
  const moveHint = (index: number) =>
    !reorderable
      ? null
      : index === 0
        ? "Can move down only"
        : index === items.length - 1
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
