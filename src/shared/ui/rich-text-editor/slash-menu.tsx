// client: the "+" and "/" block menu follow the live Tiptap caret and run editor commands
"use client";

import type { EditorState } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLgUp } from "@/shared/lib/use-lg-up";
import { BottomSheet, BottomSheetItem } from "@/shared/ui/bottom-sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Icon } from "@/shared/ui/icon/icon";
import { Sheet } from "@/shared/ui/sheet";
import { ImagePopover, type UploadImage } from "./image-popover";

/** The caret is on an empty top-level paragraph (the line the "+" and "/" act on). */
export function isEmptyLine(state: EditorState): boolean {
  const { selection } = state;
  const { $from } = selection;
  return (
    selection.empty &&
    $from.depth === 1 &&
    $from.parent.type.name === "paragraph" &&
    $from.parent.content.size === 0
  );
}

type Chain = ReturnType<Editor["chain"]>;

const BLOCKS: { label: string; run: (c: Chain) => Chain }[] = [
  { label: "Heading", run: (c) => c.setHeading({ level: 2 }) },
  { label: "Subheading", run: (c) => c.setHeading({ level: 3 }) },
  { label: "Bullet list", run: (c) => c.toggleBulletList() },
  { label: "Numbered list", run: (c) => c.toggleOrderedList() },
  { label: "Quote", run: (c) => c.toggleBlockquote() },
  { label: "Code block", run: (c) => c.toggleCodeBlock() },
];

type SlashMenuProps = {
  editor: Editor;
  /** The hint after the "+" (drawn copy supplied by the caller, so no product copy lives in `shared`). */
  hint?: string;
  onUploadImage?: UploadImage;
  /** True while focus is inside the canvas (the "+" shows only then). */
  active: boolean;
  open: boolean;
  onOpenChange(open: boolean): void;
  /** The menu closed without a choice (Escape, outside click); the caret is to go back to the text. */
  onCancel(): void;
};

/*
 * Figma Slash menu hint 98:3522 (384x24), on an empty line: Plus 98:3523 (24x24, 1px `border`, radius sm,
 * padding 4, a 14px plus-sign) then, 8 apart, the hint in Body/Small (14 / 22) `foreground-secondary`. The row
 * is laid over the empty line, centred on its 28px Body/Large line. The "+" (or typing "/" there) opens the
 * block menu in the shared Dropdown Menu look (OD-191): Heading, Subheading, Bullet list, Numbered list,
 * Quote, Code block, Image (RTE-014 upload, disabled without `onUploadImage`). A choice puts the caret back
 * in the text; closing without one calls `onCancel` (the editor types the "/" that opened it). The visible
 * hint is aria-hidden: the editor describes the textbox with the same text at all times.
 */
export function SlashMenu({
  editor,
  hint,
  onUploadImage,
  active,
  open,
  onOpenChange,
  onCancel,
}: SlashMenuProps) {
  // The empty line under the caret and where its row sits: the row (24) centred on the paragraph's line box
  // (28 for Body/Large). Measured when the editor state changes, after the view has updated the DOM.
  const line = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!isEmptyLine(e.state)) return null;
      // Before the view is mounted (a client navigation renders the editor first) Tiptap throws on `view`
      // access: no row until it is.
      let node: Node | null;
      try {
        node = e.view.nodeDOM(e.state.selection.$from.before());
      } catch {
        return null;
      }
      const top =
        node instanceof HTMLElement
          ? Math.round(node.offsetTop + e.view.dom.offsetTop + (node.offsetHeight - 24) / 2)
          : 0;
      return { top };
    },
  });
  const [imageOpen, setImageOpen] = useState(false);
  const next = useRef<"none" | "text" | "image">("none");
  // Below lg the menu is a bottom sheet (BLG-052, OD-198): a dropdown at the caret would sit under the keyboard.
  const sheet = useLgUp() === false;

  /** After the menu closed: a chosen block puts the caret back, Image hands over, no choice calls onCancel. */
  const afterClose = () => {
    const choice = next.current;
    next.current = "none";
    // The menu can close while the editor unmounts (leaving the page).
    // A chosen item never types the "/": Image hands over to its popover, and dismissing that
    // popover leaves the line empty (only a menu closed with no choice calls onCancel).
    if (choice === "image" || editor.isDestroyed) return;
    if (choice === "none") onCancel();
    // The sheet already handed the caret back inside the tap (chooseBlock): nothing to move.
    else if (!editor.view.hasFocus()) editor.commands.focus();
  };
  const chooseBlock = (block: (typeof BLOCKS)[number]) => {
    next.current = "text";
    // The sheet's focus trap would pull the caret back until its exit animation ends (text typed meanwhile is lost,
    // and on iOS a focus outside the tap can close the keyboard): close it first, synchronously, so the editor takes
    // focus inside the same tap.
    if (sheet) flushSync(() => onOpenChange(false));
    block.run(editor.chain().focus()).run();
    // Tiptap's focus command lands on the next frame; the view takes focus now, inside the tap.
    if (sheet && !editor.isDestroyed) editor.view.focus();
  };
  const chooseImage = () => {
    next.current = "image";
    setImageOpen(true);
  };

  const shown = line !== null && (active || open || imageOpen);

  if (!shown) return null;

  const plus = (
    <button
      type="button"
      aria-label="Insert block"
      data-slot="rich-text-slash-plus"
      onClick={sheet ? () => onOpenChange(true) : undefined}
      className={`pointer-events-auto inline-flex size-6 shrink-0 p-space-1 cursor-pointer items-center justify-center rounded-sm border border-border text-foreground outline-none hover:bg-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced${sheet ? " relative after:absolute after:-inset-2.5" : ""}`}
    >
      <Icon name="plus-sign" size={14} />
    </button>
  );

  const row = sheet ? (
    <div
      data-slot="rich-text-slash-hint"
      style={{ top: line.top }}
      className="pointer-events-none absolute left-0 flex items-center gap-space-2"
    >
      {plus}
      {hint ? (
        <span
          aria-hidden="true"
          data-slot="rich-text-slash-hint-text"
          className="text-body-small whitespace-nowrap text-foreground-secondary"
        >
          {hint}
        </span>
      ) : null}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <BottomSheet
          title="Insert block"
          data-slot="rich-text-slash-sheet"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            afterClose();
          }}
        >
          {/* A menu with arrow keys (BLG-085), as the dropdown: Up and Down move between the rows, Home and End. */}
          <div
            role="menu"
            aria-label="Insert block"
            aria-orientation="vertical"
            className="flex flex-col"
            onKeyDown={(event) => {
              const items = [
                ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  '[role="menuitem"]:not(:disabled)',
                ),
              ];
              const at = items.indexOf(document.activeElement as HTMLButtonElement);
              const to =
                event.key === "ArrowDown"
                  ? (at + 1) % items.length
                  : event.key === "ArrowUp"
                    ? (at - 1 + items.length) % items.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? items.length - 1
                        : -1;
              if (to === -1) return;
              event.preventDefault();
              items[to]?.focus();
            }}
          >
            {BLOCKS.map((block) => (
              <BottomSheetItem key={block.label} role="menuitem" onClick={() => chooseBlock(block)}>
                {block.label}
              </BottomSheetItem>
            ))}
            <BottomSheetItem role="menuitem" disabled={!onUploadImage} onClick={chooseImage}>
              Image
            </BottomSheetItem>
          </div>
        </BottomSheet>
      </Sheet>
    </div>
  ) : (
    <div
      data-slot="rich-text-slash-hint"
      style={{ top: line.top }}
      className="pointer-events-none absolute left-0 flex items-center gap-space-2"
    >
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger asChild>{plus}</DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            afterClose();
          }}
        >
          {BLOCKS.map((block) => (
            <DropdownMenuItem key={block.label} onSelect={() => chooseBlock(block)}>
              {block.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem disabled={!onUploadImage} onSelect={chooseImage}>
            Image
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {hint ? (
        <span
          aria-hidden="true"
          data-slot="rich-text-slash-hint-text"
          className="text-body-small whitespace-nowrap text-foreground-secondary"
        >
          {hint}
        </span>
      ) : null}
    </div>
  );

  return onUploadImage ? (
    <ImagePopover
      editor={editor}
      onUploadImage={onUploadImage}
      anchor={row}
      open={imageOpen}
      onOpenChange={setImageOpen}
    />
  ) : (
    row
  );
}
