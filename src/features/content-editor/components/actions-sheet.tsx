// client: the bottom sheet of row and photo actions (EXP-051, EXP-053): its rows close the sheet when chosen
"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";
import { SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/shared/ui/sheet";
import type { SlotPrefix } from "./editor-card";

/*
 * `· Actions (sheet)` 108:5278 (390x367): the bottom Sheet with radius 20 on the top corners (the Bottom Sheet
 * component 116:809 uses 28), padding 8/12/34. Grabber 366x17: padding 2/0/10, a 36x5 Handle in `border`, radius xs.
 * Title 366x45: padding 0/8/8, gap 2, Heading/H4 + Caption `muted-foreground`. Items 366x50: padding 14/12, gap 14,
 * radius xl, a 22px icon and Label/Nav (14/20); Delete in `destructive`. Sep 366x13: padding 6/8 around a 1px
 * `border` line.
 */

export function ActionsSheet({
  slotPrefix,
  title,
  subtitle,
  focusSheet = false,
  returnFocus,
  children,
}: SlotPrefix & {
  title: string;
  subtitle?: string;
  /** Focus the sheet itself on open instead of its first control (a text field would open the keyboard). */
  focusSheet?: boolean;
  /**
   * The control focus goes back to on close (the sheet is opened from state, not a Radix trigger, so Radix has no
   * trigger to return to); null or a removed control leaves Radix's default.
   */
  returnFocus?: () => HTMLElement | null;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  return (
    <SheetContent
      ref={contentRef}
      side="bottom"
      data-testid={`${slotPrefix}-actions-sheet`}
      className="rounded-t-[20px]!"
      onOpenAutoFocus={
        focusSheet
          ? (e) => {
              e.preventDefault();
              contentRef.current?.focus();
            }
          : undefined
      }
      onCloseAutoFocus={
        returnFocus
          ? (e) => {
              const target = returnFocus();
              if (!target?.isConnected) return;
              e.preventDefault();
              target.focus();
            }
          : undefined
      }
      {...(subtitle ? {} : { "aria-describedby": undefined })}
    >
      <div
        aria-hidden="true"
        data-slot="actions-sheet-grabber"
        className="flex shrink-0 justify-center pt-space-0-5 pb-space-2-5"
      >
        <div data-slot="actions-sheet-handle" className="h-[5px] w-9 rounded-xs bg-border" />
      </div>
      <div
        data-slot="actions-sheet-header"
        className="flex shrink-0 flex-col items-start gap-space-0-5 px-space-2 pb-space-2"
      >
        <SheetTitle>{title}</SheetTitle>
        {subtitle ? <SheetDescription>{subtitle}</SheetDescription> : null}
      </div>
      {children}
    </SheetContent>
  );
}

const ROW =
  "flex w-full shrink-0 cursor-pointer items-center gap-[14px] rounded-xl px-space-3 py-[14px] text-left text-label-nav outline-none select-none hover:bg-muted focus-visible:-m-px focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-[Highlight]";

/** One 50px row (`108:5284`): runs its action and closes the sheet; `href` makes it a link. */
export function ActionsSheetItem({
  icon,
  destructive = false,
  separated = false,
  disabled = false,
  href,
  onClick,
  children,
}: {
  icon: IconName;
  destructive?: boolean;
  /** Draws the separator (`108:5311`) above the row. */
  separated?: boolean;
  disabled?: boolean;
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const className = `${ROW} ${destructive ? "text-destructive" : "text-foreground"}`;
  const content = (
    <>
      <Icon name={icon} size={22} className="shrink-0" />
      <span className="min-w-px flex-1">{children}</span>
    </>
  );
  return (
    <>
      {separated ? (
        <div data-slot="actions-sheet-separator" className="shrink-0 px-space-2 py-space-1-5">
          <div role="separator" className="h-px w-full bg-border" />
        </div>
      ) : null}
      <SheetClose asChild>
        {href && !disabled ? (
          <Link href={href} data-slot="actions-sheet-item" className={className} onClick={onClick}>
            {content}
          </Link>
        ) : (
          <button
            type="button"
            disabled={disabled}
            data-slot="actions-sheet-item"
            className={className}
            onClick={onClick}
          >
            {content}
          </button>
        )}
      </SheetClose>
    </>
  );
}
