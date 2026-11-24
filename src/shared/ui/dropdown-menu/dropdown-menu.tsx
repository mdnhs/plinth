// client: Radix DropdownMenu keeps open state, roving focus and typeahead in the browser
"use client";

import type { ComponentProps } from "react";
import { DropdownMenu as MenuPrimitive } from "radix-ui";
import { MenuItem } from "@/shared/ui/menu-item";
import type { IconName } from "@/shared/ui/icon/icons";

/*
 * Figma Dropdown Menu 116:762 (210x189): `background`, 1px `border`, radius lg (10), Shadow/md, padding 4
 * (space-1), a column of Menu Items (200x34, 116:759) with a Separator (200x9: padding 4, a 1px `border`
 * line) before the destructive item. Description: "Row actions (⋯). Max ~6 items; destructive last. On
 * mobile use Bottom Sheet instead." The node has no label, sub-menu, checkbox or radio items: none are built.
 * Radix gives the behaviour: the trigger carries aria-haspopup="menu" and aria-expanded, arrow keys, Home,
 * End and typeahead move the highlight, Enter/Space select, Escape and an outside click close it and focus
 * returns to the trigger, Tab does not leave the open menu. The content is portalled to <body>, under
 * <html>, so it takes the theme classes there. The width is at least the Figma 210 (items 200).
 */

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;

type DropdownMenuContentProps = ComponentProps<typeof MenuPrimitive.Content> & {
  /** Portal target (default: document.body). */
  container?: HTMLElement | null;
};

export function DropdownMenuContent({
  container,
  className,
  sideOffset = 4,
  children,
  ...props
}: DropdownMenuContentProps) {
  return (
    <MenuPrimitive.Portal container={container}>
      <MenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={[
          "z-50 flex max-h-(--radix-dropdown-menu-content-available-height) min-w-[210px] flex-col overflow-y-auto rounded-lg border border-border bg-background p-space-1 shadow-md outline-none",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      >
        {children}
      </MenuPrimitive.Content>
    </MenuPrimitive.Portal>
  );
}

type DropdownMenuItemProps = Omit<ComponentProps<typeof MenuPrimitive.Item>, "asChild"> & {
  destructive?: boolean;
  icon?: IconName;
};

/** A Radix menu item drawn as the Figma Menu Item row (Hover = Radix's data-highlighted). */
export function DropdownMenuItem({
  destructive,
  icon,
  className,
  children,
  ...props
}: DropdownMenuItemProps) {
  return (
    <MenuPrimitive.Item asChild {...props}>
      <MenuItem destructive={destructive} icon={icon} className={className}>
        {children}
      </MenuItem>
    </MenuPrimitive.Item>
  );
}

/** The Figma Separator: 9px high with 4px padding around a 1px `border` line. */
export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof MenuPrimitive.Separator>) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={["h-[9px] shrink-0 bg-border bg-clip-content p-space-1", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
