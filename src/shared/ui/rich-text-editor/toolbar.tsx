// client: the editor toolbar reads the live Tiptap state and keeps a roving tab stop
"use client";

import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { Icon } from "@/shared/ui/icon/icon";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { ImagePopover, type UploadImage } from "./image-popover";
import { LinkPopover } from "./link-popover";
import { ToolButton, ToolSeparator } from "./tool-button";

const BLOCKS = [
  { id: "paragraph", label: "Paragraph" },
  { id: "h2", label: "Heading" },
  { id: "h3", label: "Subheading" },
] as const;
type BlockId = (typeof BLOCKS)[number]["id"];

type ToolbarProps = { editor: Editor; onUploadImage?: UploadImage };

/*
 * RTE-011, Figma Toolbar 100:5241 (668x39): `surface-subtle` fill, 1px `border` bottom, padding 6, gap 2,
 * three 1x18 `border` separators. role="toolbar" with one tab stop: ←/→ wrap, Home and End jump (WAI-ARIA
 * toolbar pattern); ↓ / Enter opens the Paragraph menu. Toggles report aria-pressed.
 */
export function Toolbar({ editor, onUploadImage }: ToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: (e.isActive("heading", { level: 2 })
        ? "h2"
        : e.isActive("heading", { level: 3 })
          ? "h3"
          : "paragraph") as BlockId,
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      link: e.isActive("link"),
      code: e.isActive("code"),
    }),
  });
  const [stop, setStop] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const chosen = useRef(false);

  const tools = () => [
    ...(root.current?.querySelectorAll<HTMLButtonElement>('[data-slot="rich-text-tool"]') ?? []),
  ];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const list = tools();
    const current = list.indexOf(document.activeElement as HTMLButtonElement);
    if (current === -1) return;
    let next: number;
    if (event.key === "ArrowRight") next = (current + 1) % list.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + list.length) % list.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = list.length - 1;
    else return;
    event.preventDefault();
    setStop(next);
    list[next]!.focus();
  };

  const roving = (index: number) => ({
    tabIndex: stop === index ? 0 : -1,
    onFocus: () => setStop(index),
  });

  const run = (fn: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => () => {
    fn(editor.chain().focus()).run();
  };

  const blockLabel = BLOCKS.find((b) => b.id === state.block)!.label;

  const setBlock = (id: BlockId) => {
    chosen.current = true;
    const chain = editor.chain().focus();
    if (id === "paragraph") chain.setParagraph().run();
    else chain.setHeading({ level: id === "h2" ? 2 : 3 }).run();
  };

  const imageButton = (
    <ToolButton
      kind="icon"
      aria-label="Image"
      {...roving(7)}
      {...(onUploadImage ? {} : { "aria-disabled": true })}
    >
      <Icon name="image-01" size={16} />
    </ToolButton>
  );

  return (
    <TooltipProvider>
      <div
        ref={root}
        role="toolbar"
        aria-label="Formatting"
        aria-orientation="horizontal"
        data-slot="rich-text-toolbar"
        onKeyDown={onKeyDown}
        className="flex w-full shrink-0 items-center gap-space-0-5 overflow-x-auto border-b border-border bg-surface-subtle p-space-1-5"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <ToolButton
              kind="text"
              className="min-w-[86px]"
              aria-label={`Text style: ${blockLabel}`}
              {...roving(0)}
            >
              {blockLabel}{" "}
              {/* Figma sets the caret smaller than the label (70 px for "Paragraph ▾"); Manrope has no ▾. */}
              <span aria-hidden="true" className="text-[8px]">
                ▾
              </span>
            </ToolButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            onCloseAutoFocus={(event) => {
              // After a choice the caret goes back to the text; Escape returns to the trigger (Radix).
              if (chosen.current) {
                event.preventDefault();
                chosen.current = false;
                editor.commands.focus();
              }
            }}
          >
            {BLOCKS.map((b) => (
              <DropdownMenuItem key={b.id} onSelect={() => setBlock(b.id)}>
                {b.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <ToolSeparator />
        <ToolButton
          kind="strong"
          aria-label="Bold"
          className="w-6 justify-center"
          aria-pressed={state.bold}
          onClick={run((c) => c.toggleBold())}
          {...roving(1)}
        >
          B
        </ToolButton>
        <ToolButton
          kind="text"
          aria-label="Italic"
          className="w-5 justify-center"
          aria-pressed={state.italic}
          onClick={run((c) => c.toggleItalic())}
          {...roving(2)}
        >
          I
        </ToolButton>
        <ToolButton
          kind="text"
          aria-label="Underline"
          className="w-[26px] justify-center"
          aria-pressed={state.underline}
          onClick={run((c) => c.toggleUnderline())}
          {...roving(3)}
        >
          U
        </ToolButton>
        <ToolSeparator />
        <ToolButton
          kind="text"
          aria-label="Bullet list"
          className="w-[50px] justify-center"
          aria-pressed={state.bulletList}
          onClick={run((c) => c.toggleBulletList())}
          {...roving(4)}
        >
          <span aria-hidden="true">•</span> List
        </ToolButton>
        <ToolButton
          kind="text"
          aria-label="Numbered list"
          className="w-[50px] justify-center"
          aria-pressed={state.orderedList}
          onClick={run((c) => c.toggleOrderedList())}
          {...roving(5)}
        >
          {/* "1." is drawn by CSS so the accessible name "Numbered list" contains all visible text (axe). */}
          <span className="before:content-['1._']">List</span>
        </ToolButton>
        <ToolSeparator />
        <LinkPopover
          editor={editor}
          active={state.link}
          trigger={
            <ToolButton
              kind="icon"
              aria-label="Link"
              data-active={state.link || undefined}
              {...roving(6)}
            >
              <Icon name="link-01" size={16} />
            </ToolButton>
          }
        />
        {onUploadImage ? (
          <ImagePopover editor={editor} onUploadImage={onUploadImage} trigger={imageButton} />
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>{imageButton}</TooltipTrigger>
            <TooltipContent>Images need storage: set it up in Settings</TooltipContent>
          </Tooltip>
        )}
        <ToolButton
          kind="icon"
          aria-label="Code"
          aria-pressed={state.code}
          onClick={run((c) => c.toggleCode())}
          {...roving(8)}
        >
          <Icon name="code" size={16} />
        </ToolButton>
      </div>
    </TooltipProvider>
  );
}
