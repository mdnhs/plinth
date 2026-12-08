import type { ReactNode } from "react";

/**
 * Every kit component takes the owning feature's `slotPrefix` ("experience", "project"): its `data-slot` and
 * `data-testid` values are `<prefix>-…`, so each feature's tests and Figma checks keep their own names.
 */
export type SlotPrefix = { slotPrefix: string };

/**
 * The editor card shell of `2062:8518`: `card` fill, 1px `border`, radius xl, Shadow/sm; header padding 16/24 with
 * a bottom stroke (Heading/H4 title, optional Caption description, gap 2); body padding 20/24/24.
 */
export function EditorCard({
  slotPrefix,
  title,
  description,
  slot,
  bodyGap = "gap-space-5",
  children,
}: SlotPrefix & {
  title: string;
  description?: string;
  /** The section's `data-testid` and the base of its title id. */
  slot: string;
  /** Body gap: 20 (Basics, Content, Search & sharing, Visibility) or 16 (Gallery). */
  bodyGap?: "gap-space-5" | "gap-space-4";
  children: ReactNode;
}) {
  const id = `${slot}-title`;
  return (
    <section
      aria-labelledby={id}
      data-testid={slot}
      data-slot={`${slotPrefix}-card`}
      className="overflow-hidden rounded-xl border border-border bg-card lg:shadow-sm"
    >
      <div
        data-slot={`${slotPrefix}-card-header`}
        className="flex flex-col gap-space-0-5 border-b border-border px-space-4 py-space-4 lg:px-space-6"
      >
        <h2 id={id} className="text-heading-h4 leading-[19px] text-foreground">
          {title}
        </h2>
        {description ? (
          <p className="text-caption leading-4 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div
        data-slot={`${slotPrefix}-card-body`}
        className={`flex flex-col p-space-4 lg:px-space-6 lg:pt-space-5 lg:pb-space-6 ${bodyGap}`}
      >
        {children}
      </div>
    </section>
  );
}

/** A label + caption stack with a control on the right (the toggles of `100:5217`, `100:5309`): gap 16. */
export function ToggleRow({
  slotPrefix,
  title,
  description,
  descriptionId,
  children,
}: SlotPrefix & {
  title: string;
  description: string;
  /** The caption's id, for the control's `aria-describedby`. */
  descriptionId?: string;
  children: ReactNode;
}) {
  return (
    <div data-slot={`${slotPrefix}-toggle`} className="flex items-center gap-space-4">
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
          {title}
        </span>
        <span id={descriptionId} className="text-caption leading-4 text-muted-foreground">
          {description}
        </span>
      </div>
      {children}
    </div>
  );
}

/** A mobile group label (`109:4962` "BASICS"): padding 0/4, Label/Group `foreground-secondary`, uppercase. */
export function MobileGroupLabel({
  slotPrefix,
  id,
  preWrap = false,
  children,
}: SlotPrefix & {
  id: string;
  preWrap?: boolean;
  children: ReactNode;
}) {
  return (
    <div data-slot={`${slotPrefix}-mobile-label`} className="flex items-center px-space-1">
      <h2
        id={id}
        className={`min-w-px flex-1 text-label-group text-foreground-secondary uppercase ${preWrap ? "whitespace-pre-wrap" : ""}`}
      >
        {children}
      </h2>
    </div>
  );
}
