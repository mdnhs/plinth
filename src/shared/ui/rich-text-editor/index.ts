// client: next/dynamic with ssr: false is only allowed in a client module; Tiptap loads on demand (RTE-010)
"use client";

import dynamic from "next/dynamic";
import { createElement } from "react";

export type { RichTextEditorProps } from "./rich-text-editor";

/** Same footprint as the Figma field (204 high) while the editor chunk loads, so nothing jumps. */
function EditorLoading() {
  return createElement("div", {
    "data-slot": "rich-text-loading",
    "aria-hidden": true,
    className: "h-[204px] w-full animate-pulse rounded-md bg-muted",
  });
}

/** RTE-010: the editor, loaded lazily in the browser only. */
export const RichTextEditor = dynamic(
  () => import("./rich-text-editor").then((m) => m.RichTextEditor),
  { ssr: false, loading: EditorLoading },
);
