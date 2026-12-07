// client: the auto-growing title textarea and the lazily loaded canvas editor (BLG-037, BLG-038)
"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { RichTextEditor } from "@/shared/ui/rich-text-editor";
import type { UploadImage } from "@/shared/ui/rich-text-editor/image-popover";

/** The drawn hint of `98:3522` (OD-191 decides whether callouts exist). */
export const EMPTY_LINE_HINT = "Type “/” for headings, images, code blocks and callouts";

/**
 * Writing canvas `98:3498` (BLG-037, BLG-038): `background`, padding 40/80/80, gap 20: the cover drop, the title as
 * a borderless multi-line textarea in Heading/H1 ("Post title"), and the body in the shared editor's `canvas`
 * variant (floating toolbar, "+" and the "/" menu; RTE extension set unchanged).
 */
export function WritingCanvas({
  cover,
  title,
  titleError,
  onTitleChange,
  body,
  onBodyChange,
  onUploadImage,
  mediaBaseUrl,
  editorKey,
}: {
  cover: ReactNode;
  title: string;
  titleError?: string;
  onTitleChange: (title: string) => void;
  body: RichTextDoc;
  onBodyChange: (body: RichTextDoc) => void;
  /** Without it (storage not configured, offline) the Image item is disabled. */
  onUploadImage?: UploadImage;
  mediaBaseUrl: string | null;
  /** A new key mounts a new body editor: its undo history starts empty (after a publish or a discard). */
  editorKey?: number;
}) {
  const titleRef = useRef<HTMLTextAreaElement>(null);
  // The title grows with its lines (no scrollbar), as the drawn display text.
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [title]);
  return (
    <div
      data-slot="blog-writing-canvas"
      // Below lg (BLG-052) the canvas is the page width: the shell's 16px padding, no padding of its own.
      className="flex min-w-px flex-1 flex-col gap-space-5 bg-background lg:px-space-20 lg:pt-space-10 lg:pb-space-20"
    >
      {cover}
      <div className="flex flex-col gap-space-1-5">
        <textarea
          ref={titleRef}
          rows={1}
          value={title}
          aria-label="Post title"
          name="title"
          placeholder="Post title"
          aria-invalid={titleError ? true : undefined}
          aria-describedby={titleError ? "blog-title-error" : undefined}
          data-slot="blog-title"
          onChange={(e) => onTitleChange(e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            // Enter moves on to the body instead of a line break in the title.
            if (e.key === "Enter") {
              e.preventDefault();
              document
                .querySelector<HTMLElement>('[data-slot="blog-writing-canvas"] [role="textbox"]')
                ?.focus();
            }
          }}
          // Heading/H2 below lg (undrawn, OD-198), Heading/H1 as drawn from lg up.
          className="w-full resize-none overflow-hidden bg-transparent text-heading-h2 text-foreground outline-none placeholder:text-muted-foreground lg:text-heading-h1"
        />
        {titleError ? (
          <p id="blog-title-error" className="text-caption text-destructive">
            {titleError}
          </p>
        ) : null}
      </div>
      <div data-slot="blog-body">
        <RichTextEditor
          key={editorKey}
          variant="canvas"
          label="Post body"
          value={body}
          onChange={onBodyChange}
          emptyLineHint={EMPTY_LINE_HINT}
          onUploadImage={onUploadImage}
          mediaBaseUrl={mediaBaseUrl}
        />
      </div>
    </div>
  );
}
