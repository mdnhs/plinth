// client: the gallery editors hold their documents in state and fake the image upload.
"use client";

import { useState } from "react";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { RichTextEditor } from "@/shared/ui/rich-text-editor";

/*
 * Figma Field / Details 100:5236 (670x204) in the Edit experience card (`card` fill behind it). The node's
 * document is a Heading ("Key contributions") and three bullet lines; its toolbar shows Bold and • List
 * pressed (the caret in a list item with Bold on: the e2e test puts it there). The idle instance starts with
 * a paragraph and is never focused. The empty one has the placeholder, a fake upload (the gallery image in
 * public/design-system/rich-text) and prints its stored JSON for the tests.
 */
const MEDIA_BASE = "/design-system/rich-text";
const GALLERY_KEY = "uploads/2026/6f1c2a7e-4b3d-4c8e-9a1f-2d5e8b7c9a10.webp";
const item = (text: string) => ({
  type: "listItem" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});
const drawn: RichTextDoc = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Key contributions" }],
    },
    {
      type: "bulletList",
      content: [
        item("Design frontend architectures and reusable component systems."),
        item("Build AI workflows with coding agents, MCP, and external tools."),
        item("Improve code quality through code reviews and technical guidance."),
      ],
    },
  ],
};
const idle: RichTextDoc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Own features end-to-end." }] }],
};
const empty: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };

async function fakeUpload(file: File) {
  if (file.name.startsWith("fail")) throw new Error("upload failed");
  return { key: GALLERY_KEY, width: 1316, height: 480 };
}

function Instance({
  name,
  initial,
  upload,
  placeholder,
}: {
  name: string;
  initial: RichTextDoc;
  upload: boolean;
  placeholder?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex flex-col gap-space-2">
      <div data-figma={name} className="w-[670px] bg-card">
        <RichTextEditor
          value={value}
          onChange={setValue}
          label="Details"
          hint="Shown on the detail page"
          placeholder={placeholder}
          onUploadImage={upload ? fakeUpload : undefined}
          mediaBaseUrl={MEDIA_BASE}
        />
      </div>
      <pre
        data-testid={`${name}-json`}
        className="max-w-[670px] overflow-auto text-mono-xsmall whitespace-pre-wrap text-muted-foreground"
      >
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

export function RichTextEditorEntry() {
  return (
    <div className="flex flex-col items-start gap-space-6">
      <Instance name="rich-text-editor" initial={drawn} upload />
      <Instance name="rich-text-editor-idle" initial={idle} upload={false} />
      <Instance
        name="rich-text-editor-empty"
        initial={empty}
        upload
        placeholder="Write the details: what you did, with what, and the result."
      />
    </div>
  );
}
