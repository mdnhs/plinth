// client: the static instance needs its frame element as the portal container; the live one is interactive
"use client";

import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { IconButton } from "@/shared/ui/icon-button";
import type { IconName } from "@/shared/ui/icon/icons";

type Row = { label: string; icon: IconName };
const rows: Row[] = [
  { label: "Edit", icon: "pencil-edit-02" },
  { label: "View on site", icon: "view" },
  { label: "Duplicate", icon: "copy-01" },
  { label: "Move to drafts", icon: "note-edit" },
];

function Items({ deleteIcon }: { deleteIcon: IconName }) {
  return (
    <>
      {rows.map((r) => (
        <DropdownMenuItem key={r.label} icon={r.icon}>
          {r.label}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem destructive icon={deleteIcon}>
        Delete
      </DropdownMenuItem>
    </>
  );
}

// Radix moves focus into an opening menu; the static instance must not take focus on page load (it would
// keep Tab inside it for every gallery spec). `onOpenAutoFocus` is Radix's internal content prop, not in the
// public DropdownMenuContent type, so it is passed untyped here, in the gallery only.
// TODO: relies on Radix's internal MenuContentImpl prop `onOpenAutoFocus`; re-check on every radix-ui upgrade.
const keepFocus = { onOpenAutoFocus: (e: Event) => e.preventDefault() } as object;

// Figma Dropdown Menu 116:762 (210x189), render 250x229: the menu at (20, 12) on the canvas grey (`border`)
// with its Shadow/md bleed. Figma draws the second item ("View on site") in its Hover state; the spec
// hovers it. The Figma Delete row uses pencil-edit-02 in `destructive` (docs/figma-issues.md); the static
// instance follows the node, the live one uses delete-02 (as the Bottom Sheet node does). The static
// instance is an open, non-modal menu portalled into the frame; the frame takes it out of the Radix popper
// positioning (fixed + transform) so it sits where Figma draws it.
export function DropdownMenuEntry() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div className="flex flex-col items-start gap-space-4">
      {frame ? (
        <DropdownMenu open modal={false}>
          <DropdownMenuTrigger asChild>
            <IconButton icon="more-horizontal" size="sm" label="Row actions (static example)" />
          </DropdownMenuTrigger>
          <DropdownMenuContent container={frame} {...keepFocus}>
            <Items deleteIcon="pencil-edit-02" />
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <div
        ref={setFrame}
        data-figma="dropdown-menu"
        className="flex h-[229px] w-[250px] items-start bg-border pt-[12px] pl-[20px] [&_[data-radix-popper-content-wrapper]]:static! [&_[data-radix-popper-content-wrapper]]:transform-none! [&_[data-slot=dropdown-menu-content]]:max-h-none"
      />
      <div data-figma="dropdown-menu-live" className="flex">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton icon="more-horizontal" size="md" label="Row actions" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <Items deleteIcon="delete-02" />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
