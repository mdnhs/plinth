import type { ComponentProps } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

/*
 * Figma Menu Item 116:759 (200x34): State Default 116:740, Hover 116:746, Destructive 116:752.
 * Padding 8/10 (space-2 / space-2-5), gap 10, radius sm (6), items centred. 16px icon (pencil-edit-02 in
 * the node), label Label/Small 13 Medium, flex-1, in `foreground` (Destructive: label and icon in
 * `destructive`). Figma's label box is 18 high (auto line height rounded to whole pixels; Chrome's
 * `normal` is 17.76), so the line box is pinned. Hover fills `muted`; in a Radix menu the pointer and the
 * arrow keys highlight an item (`data-highlighted`), which shows the same fill. A hidden Shortcut text
 * (Caption `muted-foreground`, ⌘E) exists in the node; it is off in every instance, so it is not built.
 * Description: "Row inside Dropdown Menu or Bottom Sheet. Destructive items go last, after a separator."
 * Keyboard focus: Figma has no Focus node. In a Radix menu the focused row is the highlighted row (Radix
 * also focuses the row under the pointer, and opens the menu without focusing the trigger), so a menu row
 * shows focus as the Hover fill, not the project ring, which would also appear under the mouse
 * (docs/figma-issues.md). Rows that are plain Tab-navigated buttons (BottomSheetItem) add the ring
 * themselves. Forced colors: the highlight uses Highlight.
 * Plain strings, not cn: tailwind-merge would drop text-label-small next to a text colour.
 */
/** `sheet`: the taller row of the Bottom Sheet (116:809 overrides the padding to 14/10: 46 high). */
export const menuItemClasses = (destructive: boolean, size: "menu" | "sheet" = "menu") =>
  [
    "flex cursor-default items-center gap-space-2-5 rounded-sm px-space-2-5 text-left text-label-small leading-[18px] outline-none select-none",
    size === "sheet" ? "py-space-3-5" : "py-space-2",
    "hover:bg-muted data-[highlighted]:bg-muted",
    "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
    "forced-colors:data-[highlighted]:bg-[Highlight] forced-colors:data-[highlighted]:text-[HighlightText]",
    destructive ? "text-destructive" : "text-foreground",
  ].join(" ");

type MenuItemProps = ComponentProps<"div"> & {
  destructive?: boolean;
  icon?: IconName;
};

/** The visual row of a menu (Dropdown Menu, Bottom Sheet). Extra props (role, tabIndex, handlers) pass through. */
export function MenuItem({
  destructive = false,
  icon,
  className,
  children,
  ...props
}: MenuItemProps) {
  return (
    <div
      data-slot="menu-item"
      data-destructive={destructive ? "" : undefined}
      className={[menuItemClasses(destructive), className].filter(Boolean).join(" ")}
      {...props}
    >
      {icon ? <Icon name={icon} size={16} /> : null}
      <span data-slot="menu-item-label" className="min-w-px flex-1">
        {children}
      </span>
    </div>
  );
}
