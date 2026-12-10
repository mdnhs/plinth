// client: a list row bound to the list's reorder state and the sheet opener (TST-030, TST-031)
"use client";

import { useId, type KeyboardEvent, type PointerEvent } from "react";
import { LogoTile } from "@/features/content-editor/client";
import { Avatar } from "@/shared/ui/avatar";
import { Icon } from "@/shared/ui/icon/icon";
import { IconButton } from "@/shared/ui/icon-button";
import { StatusBadge } from "@/shared/ui/status-badge";
import { testimonialLabel } from "../../lib/admin";
import { avatarTint, initialsFor, roleLine } from "../../lib/format";
import type { AdminTestimonial } from "../../schemas/testimonials";

/** The row's part of the list reorder (TST-031). */
export type TestimonialRowReorder = {
  /** No move can happen (one testimonial): the handle is `aria-disabled` (OD-151, OD-164). */
  disabled: boolean;
  /** At a list end, the one move that is possible ("Can move down only"), read as the handle's description. */
  moveHint: string | null;
  moving: boolean;
  pickedUp: boolean;
  bindRow: (el: HTMLElement | null) => void;
  onHandlePointerDown: (event: PointerEvent<HTMLElement>) => void;
  onHandleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

export type TestimonialRowProps = {
  item: AdminTestimonial;
  /** The display index: the initials tint cycles by it (TST-009). */
  index: number;
  onOpen: (opener: HTMLElement) => void;
  reorder: TestimonialRowReorder;
};

/**
 * One testimonial (undrawn, OD-231: the Education row `97:3153` look, 76 high): padding 16, gap 16, `surface-subtle`;
 * drag handle 18, the 40px Avatar (photo `-w128`, else the initials in the tint of its index), name (Label/Strong)
 * over the role line (Caption, left out when empty), the quote's first line truncated (Body/Small
 * `foreground-secondary`), the Status badge (Published / Draft, OD-225) and the 44px Edit icon button.
 */
export function TestimonialRow({ item, index, onOpen, reorder }: TestimonialRowProps) {
  const label = testimonialLabel(item);
  const hintId = useId();
  const role = roleLine(item);
  // Taken apart here: `bindRow` is passed as a ref, and the other fields are read during render.
  const { bindRow, disabled, moveHint, moving, pickedUp, onHandlePointerDown, onHandleKeyDown } =
    reorder;
  return (
    <li
      ref={bindRow}
      data-slot="testimonial-row"
      data-moving={moving || undefined}
      className="flex items-center gap-space-4 border-b border-border bg-surface-subtle p-space-4 last:border-b-0 data-[moving]:bg-accent"
    >
      <button
        type="button"
        aria-label={`Reorder ${label}`}
        aria-pressed={pickedUp}
        aria-disabled={disabled || undefined}
        aria-describedby={moveHint ? hintId : undefined}
        data-slot="testimonial-row-handle"
        onPointerDown={(e) => {
          if (!disabled) onHandlePointerDown(e);
        }}
        onKeyDown={(e) => {
          if (!disabled) onHandleKeyDown(e);
        }}
        className="flex size-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus active:cursor-grabbing aria-disabled:cursor-not-allowed"
      >
        <Icon name="drag-drop-vertical" size={18} />
      </button>
      {moveHint ? (
        <span id={hintId} className="sr-only">
          {moveHint}
        </span>
      ) : null}
      {/* The name is printed next to it: the avatar is hidden from assistive technology. */}
      <span aria-hidden="true" data-slot="testimonial-row-avatar" className="flex shrink-0">
        {item.avatar ? (
          // The stored `-w128` variant as is (the shared R2 loader would ask for a width that is not stored).
          <LogoTile company={item.authorName} logoUrl={item.avatar.url} size={40} shape="circle" />
        ) : (
          <Avatar
            size={40}
            name={item.authorName}
            // The site's rule (TST-009): the override, else the first and last word by grapheme.
            initials={initialsFor(item)}
            tint={avatarTint(index)}
          />
        )}
      </span>
      <div
        data-slot="testimonial-row-text"
        className="flex w-[220px] shrink-0 flex-col gap-space-0-5"
      >
        <span
          data-slot="testimonial-row-name"
          className="truncate text-label-strong leading-[19px] text-foreground"
        >
          {label}
        </span>
        {role ? (
          <span
            data-slot="testimonial-row-role"
            className="truncate text-caption leading-4 text-muted-foreground"
          >
            {role}
          </span>
        ) : null}
      </div>
      <span
        data-slot="testimonial-row-quote"
        className="min-w-px flex-1 truncate text-body-small text-foreground-secondary"
      >
        {item.quote}
      </span>
      <StatusBadge status={item.visible ? "published" : "draft"} />
      <IconButton
        icon="pencil-edit-02"
        size="lg"
        label={`Edit testimonial from ${label}`}
        data-slot="testimonial-row-edit"
        onClick={(e) => onOpen(e.currentTarget)}
      />
    </li>
  );
}
