// client: Radix Popover state, a file picker and the caller's upload, inserting into the live Tiptap document
"use client";

import type { Editor } from "@tiptap/react";
import { Popover } from "radix-ui";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { ToolPopoverContent } from "./link-popover";

export type UploadImage = (file: File) => Promise<{ key: string; width: number; height: number }>;

type ImagePopoverProps = {
  editor: Editor;
  onUploadImage: UploadImage;
} & (
  | { /** The toolbar button (a Popover trigger). */ trigger: ReactNode; anchor?: never }
  | {
      trigger?: never;
      /** Opened by the caller (the canvas "/" menu): the element the popover is placed against. */
      anchor: ReactNode;
      open: boolean;
      onOpenChange(open: boolean): void;
    }
);

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

/**
 * RTE-014: the Image tool. The file goes through `onUploadImage` (the caller's presign + process flow) and the
 * image is inserted with the alt text asked here; an image without alt text must be marked decorative (RTE-004).
 */
export function ImagePopover(props: ImagePopoverProps) {
  const { editor, onUploadImage } = props;
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = props.anchor !== undefined;
  const open = controlled ? props.open : ownOpen;
  const setOpen = controlled ? props.onOpenChange : setOwnOpen;
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState("");
  const [decorative, setDecorative] = useState(false);
  const [fileError, setFileError] = useState<string | undefined>();
  const [altError, setAltError] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileId = useId();

  const reset = () => {
    setFile(null);
    setAlt("");
    setDecorative(false);
    setFileError(undefined);
    setAltError(undefined);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = alt.trim();
    const missingFile = !file;
    const missingAlt = !decorative && text.length === 0;
    setFileError(missingFile ? "Choose an image." : undefined);
    setAltError(missingAlt ? "Describe the image, or mark it decorative." : undefined);
    if (missingFile || missingAlt) return;
    setUploading(true);
    try {
      const { key, width, height } = await onUploadImage(file);
      editor
        .chain()
        .focus()
        .insertContent({
          type: "image",
          attrs: { src: key, alt: decorative ? "" : text, width, height, decorative },
        })
        .run();
      setOpen(false);
      reset();
    } catch {
      setFileError("The upload failed. Try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        setOpen(next);
      }}
    >
      {controlled ? (
        <Popover.Anchor asChild>{props.anchor}</Popover.Anchor>
      ) : (
        <Popover.Trigger asChild>{props.trigger}</Popover.Trigger>
      )}
      <ToolPopoverContent aria-label="Image">
        <form noValidate onSubmit={submit} className="flex flex-col gap-space-3">
          <div className="flex flex-col gap-space-1-5">
            <span
              id={`${fileId}-label`}
              className="text-label-small leading-[18px] text-foreground"
            >
              Image file
            </span>
            <div className="flex items-center gap-space-2">
              <Button
                type="button"
                variant="outline"
                aria-labelledby={`${fileId}-label ${fileId}-button`}
                id={`${fileId}-button`}
                aria-describedby={fileError ? `${fileId}-error` : undefined}
                onClick={() => fileInput.current?.click()}
              >
                Choose image
              </Button>
              <span className="min-w-px flex-1 truncate text-caption leading-4 text-muted-foreground">
                {file ? file.name : "JPEG, PNG, WebP or AVIF"}
              </span>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPT}
              hidden
              data-slot="rich-text-image-file"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setFileError(undefined);
              }}
            />
            {fileError ? (
              <p
                id={`${fileId}-error`}
                role="alert"
                className="text-caption leading-4 text-destructive"
              >
                {fileError}
              </p>
            ) : null}
          </div>
          <Input
            label="Alt text"
            value={alt}
            disabled={decorative}
            error={altError}
            onChange={(e) => {
              setAlt(e.target.value);
              setAltError(undefined);
            }}
          />
          <Checkbox
            label="Decorative image (no alt text)"
            checked={decorative}
            onCheckedChange={(checked) => {
              setDecorative(checked === true);
              setAltError(undefined);
            }}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={uploading}>
              {uploading ? "Uploading…" : "Insert image"}
            </Button>
          </div>
        </form>
      </ToolPopoverContent>
    </Popover.Root>
  );
}
