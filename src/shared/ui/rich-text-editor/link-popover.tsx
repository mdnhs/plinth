// client: Radix Popover state and a form that edits the live Tiptap selection
"use client";

import type { Editor } from "@tiptap/react";
import { Popover } from "radix-ui";
import { useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { sanitizeHref } from "@/shared/lib/rich-text/links";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

/*
 * OD-116 (not drawn): tool popovers are built from the Dropdown Menu surface (`background`, 1px `border`,
 * radius lg, Shadow/md) with padding 12 and the project Input and Buttons.
 */
export function ToolPopoverContent({
  children,
  ...props
}: ComponentProps<typeof Popover.Content> & { children: ReactNode }) {
  return (
    <Popover.Portal>
      <Popover.Content
        data-slot="rich-text-popover"
        sideOffset={4}
        align="start"
        className="z-50 flex w-[320px] flex-col gap-space-3 rounded-lg border border-border bg-background p-space-3 shadow-md outline-none"
        {...props}
      >
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}

type LinkPopoverProps = {
  editor: Editor;
  /** True while the selection is inside a link (enables Remove). */
  active: boolean;
  /** The toolbar button (a Popover trigger). */
  trigger: ReactNode;
};

const INVALID = "Enter a full URL (https://…), an email link (mailto:…) or a site path (/…).";

/** RTE-013: the Link tool. Apply sets or replaces the link; an invalid URL shows the error and applies nothing. */
export function LinkPopover({ editor, active, trigger }: LinkPopoverProps) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | undefined>();

  const onOpenChange = (next: boolean) => {
    if (next) {
      setUrl((editor.getAttributes("link").href as string | undefined) ?? "");
      setError(undefined);
    }
    setOpen(next);
  };

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const href = sanitizeHref(url);
    if (!href) {
      setError(INVALID);
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain
        .insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] })
        .run();
    } else {
      chain.extendMarkRange("link").setLink({ href }).run();
    }
    setOpen(false);
  };

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setOpen(false);
  };

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <ToolPopoverContent aria-label="Link">
        <form noValidate onSubmit={apply} className="flex flex-col gap-space-3">
          <Input
            label="Link URL"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={url}
            error={error}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(undefined);
            }}
          />
          <div className="flex justify-end gap-space-2">
            {active ? (
              <Button type="button" variant="outline" onClick={remove}>
                Remove
              </Button>
            ) : null}
            <Button type="submit">Apply</Button>
          </div>
        </form>
      </ToolPopoverContent>
    </Popover.Root>
  );
}
