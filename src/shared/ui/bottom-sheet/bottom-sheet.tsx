// client: built on the Radix Dialog sheet (open state, focus trap, scroll lock in the browser)
"use client";

import type { ComponentProps, ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";
import { menuItemClasses } from "@/shared/ui/menu-item";
import { SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/shared/ui/sheet";

/*
 * Figma Bottom Sheet 116:809 (390x286): the bottom Sheet container (radius 3xl top corners, Shadow/top,
 * padding 8/12/34) holding:
 * - Grabber 366x15: a 36x5 Handle in `border-strong`, radius 3, centred, 10px below it (space-2-5). It is
 *   drawn only (aria-hidden): Figma shows no drag behaviour, so the sheet closes with Escape, the scrim and
 *   its rows, not by dragging (docs/figma-issues.md).
 * - Title 366x45: padding 0/8/8 (space-2), gap 2 (space-0-5): Heading/H4 title and Caption subtitle in
 *   `muted-foreground` (SheetTitle / SheetDescription).
 * - Menu Items 366x46: the Menu Item row with its padding overridden to 14/10 (no Figma variant for it).
 * Description: "Mobile replacement for menus and pickers. Always include a title so people know what they
 * are acting on." so `title` is required. Wrap it in `Sheet` with a `SheetTrigger`.
 */

type BottomSheetProps = Omit<ComponentProps<typeof SheetContent>, "side" | "title"> & {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
};

export function BottomSheet({ title, subtitle, children, ...props }: BottomSheetProps) {
  return (
    <SheetContent side="bottom" {...(subtitle ? {} : { "aria-describedby": undefined })} {...props}>
      <div
        data-slot="bottom-sheet-grabber"
        aria-hidden="true"
        className="flex shrink-0 justify-center pb-space-2-5"
      >
        <div
          data-slot="bottom-sheet-handle"
          className="h-[5px] w-9 rounded-[3px] bg-border-strong"
        />
      </div>
      <div
        data-slot="bottom-sheet-header"
        className="flex shrink-0 flex-col items-start gap-space-0-5 px-space-2 pb-space-2"
      >
        <SheetTitle>{title}</SheetTitle>
        {subtitle ? <SheetDescription>{subtitle}</SheetDescription> : null}
      </div>
      {children}
    </SheetContent>
  );
}

type BottomSheetItemProps = Omit<ComponentProps<"button">, "children"> & {
  destructive?: boolean;
  icon?: IconName;
  children: ReactNode;
};

/*
 * The rows are plain buttons reached with Tab (no Radix highlight), so keyboard focus shows the project
 * ring: the 3px accent shadow plus the 1px `ring` border, which the -1px margin absorbs (the label, the icon
 * and the next row do not move; the Nav Link pattern). Forced colors drop the shadow, so a 2px Highlight
 * outline marks focus there.
 */
const sheetRowFocus =
  "shrink-0 cursor-pointer focus-visible:-m-px focus-visible:ring-focus forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-[Highlight]";

/** A row of the Bottom Sheet: the Menu Item look (46 high) as a button that runs and closes the sheet. */
export function BottomSheetItem({
  destructive = false,
  icon,
  className,
  children,
  type = "button",
  ...props
}: BottomSheetItemProps) {
  return (
    <SheetClose asChild>
      <button
        type={type}
        data-slot="menu-item"
        data-destructive={destructive ? "" : undefined}
        className={[menuItemClasses(destructive, "sheet"), sheetRowFocus, className]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {icon ? <Icon name={icon} size={16} /> : null}
        <span data-slot="menu-item-label" className="min-w-px flex-1">
          {children}
        </span>
      </button>
    </SheetClose>
  );
}
