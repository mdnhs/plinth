// client: long-press and keyboard reorder of the mobile cards and the card that opens the editor sheet (TST-050)
"use client";

import { useId } from "react";
import { LogoTile } from "@/features/content-editor/client";
import { Avatar } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { testimonialLabel } from "../../lib/admin";
import { avatarTint, initialsFor, roleLine } from "../../lib/format";
import type { AdminTestimonial } from "../../schemas/testimonials";
import { useTestimonialsReorder } from "./use-testimonials-reorder";

export type MobileTestimonialsListProps = {
  /** Every testimonial, in order. */
  items: AdminTestimonial[];
  onPreview: (next: AdminTestimonial[]) => void;
  onCommit: (next: AdminTestimonial[], previous: AdminTestimonial[]) => void;
  /** A card was pressed: open its editor (`?edit=<id>`); focus returns to `opener` on close. */
  onEdit: (id: string, opener: HTMLElement) => void;
  /** The first-run empty state's Add testimonial (`?edit=new`). */
  onAdd: (opener: HTMLElement) => void;
};

/**
 * Mobile — Testimonials (TST-050; undrawn, OD-232: the Education mobile card look, OD-166 / OD-172, after the
 * Experience card `108:5173` without the filter and the ⋯): one card per testimonial (`card`, 1px `border`, radius
 * xl, padding 14, gap 12): the 44px Avatar (the stored `-w128` photo, else the initials in the tint of its index) that
 * is also the keyboard handle ("Reorder <Name>"), the name (Label/Strong) over the role line (Caption
 * `muted-foreground`, gap 2; left out when empty) and the Status badge. The whole card opens the editor sheet; a long
 * press lifts it for dragging (no context menu, no page scroll while dragging). The hint "Long-press a card to
 * reorder" (`108:5218` look) shows with two or more. The app bar "+" is the shell's, handled by the list
 * (`useMobileAppBar` override).
 */
export function MobileTestimonialsList({
  items,
  onPreview,
  onCommit,
  onEdit,
  onAdd,
}: MobileTestimonialsListProps) {
  const hintBase = useId();
  const { reorder, reorderable, announcement, onHandleKeyDown, moveHint } = useTestimonialsReorder({
    items,
    onPreview,
    onCommit,
  });
  const { bindTouchArea, register, onLongPressPointerDown, onContextMenu, movingId, keyboardId } =
    reorder;

  return (
    <div data-testid="testimonials-mobile-list" className="flex flex-col gap-space-4">
      <h1 className="sr-only">Testimonials</h1>
      <p className="sr-only" aria-live="polite" data-slot="testimonials-mobile-live-region">
        {announcement}
      </p>

      {items.length === 0 ? (
        <div
          data-slot="testimonials-mobile-empty"
          className="overflow-hidden rounded-xl border border-border bg-card"
        >
          <EmptyState
            icon="quote-down"
            title="No testimonials yet"
            description="Add a quote from a teammate or client. It appears in the Testimonials section of your homepage."
            action={
              <Button leadingIcon="plus-sign" onClick={(e) => onAdd(e.currentTarget)}>
                Add testimonial
              </Button>
            }
          />
        </div>
      ) : (
        <ul aria-label="Testimonials" ref={bindTouchArea} className="flex flex-col gap-space-4">
          {items.map((item, index) => {
            const label = testimonialLabel(item);
            const role = roleLine(item);
            const hint = moveHint(index);
            const hintId = `${hintBase}-${item.id}`;
            return (
              <li
                key={item.id}
                ref={register(item.id)}
                data-testid="testimonials-mobile-card"
                data-moving={movingId === item.id || undefined}
                onPointerDown={(e) => onLongPressPointerDown(item.id, e)}
                // A button's text selection or an image would start the browser's own drag and cancel the move.
                onDragStart={(e) => e.preventDefault()}
                // Android's long-press menu would cover a held or lifted card.
                onContextMenu={(e) => onContextMenu(e)}
                className="relative flex items-center gap-space-3 rounded-xl border border-border bg-card p-[14px] select-none [-webkit-touch-callout:none] has-[[data-slot=testimonials-mobile-card-edit]:focus-visible]:ring-focus data-[moving]:z-10 data-[moving]:border-accent-500 data-[moving]:shadow-lg"
              >
                {/* The avatar is the keyboard handle: a transparent button over it, above the card's press area. */}
                <div className="relative flex shrink-0">
                  {/* The name is printed next to it: the avatar is hidden from assistive technology. */}
                  <span
                    aria-hidden="true"
                    data-slot="testimonials-mobile-card-avatar"
                    className="flex shrink-0"
                  >
                    {item.avatar ? (
                      // The stored `-w128` variant as is (the shared R2 loader would ask for a width not stored).
                      <LogoTile
                        company={item.authorName}
                        logoUrl={item.avatar.url}
                        size={44}
                        shape="circle"
                      />
                    ) : (
                      <Avatar
                        size={44}
                        name={item.authorName}
                        initials={initialsFor(item)}
                        tint={avatarTint(index)}
                      />
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={`Reorder ${label}`}
                    aria-pressed={keyboardId === item.id}
                    aria-disabled={!reorderable || undefined}
                    aria-describedby={hint ? hintId : undefined}
                    data-slot="testimonials-mobile-card-handle"
                    onKeyDown={(e) => onHandleKeyDown(item.id, e)}
                    className="absolute inset-0 z-10 cursor-grab rounded-full outline-none focus-visible:ring-focus aria-disabled:cursor-default"
                  />
                  {hint ? (
                    <span id={hintId} className="sr-only">
                      {hint}
                    </span>
                  ) : null}
                </div>
                <div
                  data-slot="testimonials-mobile-card-text"
                  className="flex min-w-px flex-1 flex-col gap-space-0-5"
                >
                  <button
                    type="button"
                    aria-label={`Edit testimonial from ${label}`}
                    data-slot="testimonials-mobile-card-edit"
                    onClick={(e) => onEdit(item.id, e.currentTarget)}
                    className="cursor-pointer truncate text-left text-label-strong leading-[19px] text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
                  >
                    {label}
                  </button>
                  {role ? (
                    <span
                      data-slot="testimonials-mobile-card-line"
                      className="truncate text-caption leading-4 text-muted-foreground"
                    >
                      {role}
                    </span>
                  ) : null}
                </div>
                <StatusBadge status={item.visible ? "published" : "draft"} />
              </li>
            );
          })}
        </ul>
      )}

      {reorderable ? (
        <p
          data-slot="testimonials-mobile-hint"
          className="flex items-center gap-space-1-5 pl-space-1 text-caption leading-4 text-muted-foreground"
        >
          <Icon name="drag-drop-vertical" size={16} className="shrink-0" />
          Long-press a card to reorder
        </p>
      ) : null}
    </div>
  );
}
