// client: the floating toolbar follows the live Tiptap selection (BubbleMenu) and keeps a roving tab stop
"use client";

import { isTextSelection } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type Ref,
} from "react";
import { LinkPopover } from "./link-popover";

/*
 * The tools carry the node widths (Chrome's text boxes are fractional, Figma's whole pixels).
 * Figma Floating toolbar 98:3506 (214x34): `primary` fill, radius md, Shadow/md, padding 4, gap 2. Tools
 * (Tool / H2, I, Link, Code, “ ”): padding 4/8, radius sm, Label/Small 13 Medium `primary-foreground` on an
 * 18px line (26 high); Tool / B is Label/Badge 12 Bold on 16 (24x24). Pressed (B in the node) = a 15% white
 * fill, the node's `background` binding resolved over `primary` (rgba(255,255,255,0.15)), drawn here as 15% of
 * `primary-foreground` so it also reads in Dark. Hover and focus are not drawn: hover the pressed fill, focus
 * the project accent glow (a shadow, so nothing moves) plus the forced-colors outline.
 *
 * Tiptap's BubbleMenu is a UI plugin (registered on the view, not an extension of the schema set, RTE-001): it
 * shows the toolbar above a non-empty text selection while the editor (or the toolbar) has focus.
 */
const TOOL =
  "inline-flex shrink-0 cursor-pointer items-center rounded-sm px-space-2 py-space-1 text-primary-foreground outline-none select-none hover:bg-primary-foreground/15 aria-pressed:bg-primary-foreground/15 aria-expanded:bg-primary-foreground/15 data-active:bg-primary-foreground/15 focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced";
const TEXT = "justify-center text-label-small leading-[18px] whitespace-nowrap";
const STRONG = "w-6 justify-center text-label-badge leading-4";

type FloatToolProps = ComponentProps<"button"> & { ref?: Ref<HTMLButtonElement> };

function FloatTool({ className, ...props }: FloatToolProps) {
  return (
    <button
      type="button"
      data-slot="rich-text-float-tool"
      className={`${TOOL} ${className ?? TEXT}`}
      {...props}
    />
  );
}

type ShouldShowProps = Parameters<NonNullable<ComponentProps<typeof BubbleMenu>["shouldShow"]>>[0];

type FloatingToolbarProps = {
  editor: Editor;
  /** The toolbar element, so the editor can move focus into it (Alt+F10, Mod-K). */
  toolbarRef: Ref<HTMLDivElement>;
};

export function FloatingToolbar({ editor, toolbarRef }: FloatingToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      link: e.isActive("link"),
      code: e.isActive("code"),
      quote: e.isActive("blockquote"),
    }),
  });
  const [stop, setStop] = useState(0);
  // While the Link popover is open, focus is in the popover, not in the editor or the toolbar: the toolbar
  // (the popover's trigger) stays. The popover is portalled next to the toolbar, inside the element BubbleMenu
  // treats as its own, so moving focus there is not an editor blur that hides the menu.
  const linkOpen = useRef(false);
  const [shouldShow] = useState(
    () =>
      ({ editor: e, element, view, state, from, to }: ShouldShowProps): boolean => {
        if (linkOpen.current) return true;
        const { selection, doc } = state;
        if (selection.empty || !e.isEditable) return false;
        if (!doc.textBetween(from, to).length && isTextSelection(selection)) return false;
        return view.hasFocus() || element.contains(document.activeElement);
      },
  );

  // The on-screen keyboard (BLG-052): Floating UI's viewport boundary is the visual viewport, so the toolbar flips
  // and shifts inside the band the keyboard leaves. That band changes without a selection change (the keyboard
  // opening, the page or an inner scroller moving), so the position is recomputed then too.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (editor.isDestroyed || editor.state.selection.empty) return;
        editor.view.dispatch(editor.state.tr.setMeta("bubbleMenu", "updatePosition"));
      });
    };
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    document.addEventListener("scroll", update, { capture: true, passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      document.removeEventListener("scroll", update, { capture: true });
    };
  }, [editor]);

  const tools = (root: HTMLElement) => [
    ...root.querySelectorAll<HTMLButtonElement>('[data-slot="rich-text-float-tool"]'),
  ];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      editor.commands.focus();
      return;
    }
    const list = tools(event.currentTarget);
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

  return (
    <BubbleMenu
      editor={editor}
      tabIndex={-1}
      shouldShow={shouldShow}
      options={{
        placement: "top",
        offset: 8,
        // Inside the visible band (the visual viewport): above the selection, below it when there is no room above,
        // never under the on-screen keyboard.
        flip: { padding: 8, fallbackPlacements: ["bottom"] },
        shift: { padding: 8 },
      }}
    >
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Formatting"
        aria-orientation="horizontal"
        data-slot="rich-text-floating-toolbar"
        onKeyDown={onKeyDown}
        className="flex items-center gap-space-0-5 rounded-md bg-primary p-space-1 shadow-md"
      >
        <FloatTool
          aria-label="Heading"
          className={`${TEXT} w-[33px]`}
          aria-pressed={state.h2}
          onClick={run((c) => c.toggleHeading({ level: 2 }))}
          {...roving(0)}
        >
          {/* "H2" is drawn by CSS so the accessible name "Heading" contains all visible text (axe). */}
          <span data-slot="rich-text-float-h2" className="before:content-['H2']" />
        </FloatTool>
        <FloatTool
          aria-label="Bold"
          className={STRONG}
          aria-pressed={state.bold}
          onClick={run((c) => c.toggleBold())}
          {...roving(1)}
        >
          B
        </FloatTool>
        <FloatTool
          aria-label="Italic"
          className={`${TEXT} w-5`}
          aria-pressed={state.italic}
          onClick={run((c) => c.toggleItalic())}
          {...roving(2)}
        >
          I
        </FloatTool>
        <LinkPopover
          editor={editor}
          active={state.link}
          container={editor.view.dom.parentElement}
          onOpenChange={(open) => {
            linkOpen.current = open;
          }}
          trigger={
            <FloatTool
              aria-label="Link"
              className={`${TEXT} w-[41px]`}
              data-active={state.link || undefined}
              {...roving(3)}
            >
              Link
            </FloatTool>
          }
        />
        <FloatTool
          aria-label="Code"
          className={`${TEXT} w-[49px]`}
          aria-pressed={state.code}
          onClick={run((c) => c.toggleCode())}
          {...roving(4)}
        >
          Code
        </FloatTool>
        <FloatTool
          aria-label="Quote"
          className={`${TEXT} w-[29px]`}
          aria-pressed={state.quote}
          onClick={run((c) => c.toggleBlockquote())}
          {...roving(5)}
        >
          “ ”
        </FloatTool>
      </div>
    </BubbleMenu>
  );
}
