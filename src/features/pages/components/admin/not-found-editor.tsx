// client: the Not found editor's fields and live preview follow the editor's state (PGS-036)
"use client";

import { EditorCard } from "@/features/content-editor/client";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import type { PageForm } from "../../lib/admin";
import type { NotFoundCopy } from "../../schemas/pages";
import type { FieldErrors } from "./page-editor-cards";

/**
 * The Not found editor's one card (PGS-036; undrawn): Title and Message with the drawn copy as placeholders (an empty
 * field shows it), and a live preview of the 404 row (`63:1069`: numeral, title, message, the buttons visitors see) at
 * 50% scale.
 */
export function NotFoundContentCard({
  value,
  update,
  errors,
  validate,
  defaults,
  contactHref,
}: {
  value: PageForm;
  update: (patch: Partial<PageForm>) => void;
  errors: FieldErrors;
  validate: (field: string) => void;
  defaults: NotFoundCopy;
  contactHref: string | null;
}) {
  const title = value.title.trim() || defaults.title;
  const message = value.intro.trim() || defaults.message;
  return (
    <div className="max-w-[720px]">
      <EditorCard
        slotPrefix="pages"
        slot="pages-content-card"
        title="Content"
        description="Leave a field empty to use the text shown as its placeholder."
      >
        <Input
          label="Title"
          value={value.title}
          placeholder={defaults.title}
          error={errors.title}
          onChange={(e) => update({ title: e.target.value })}
          onBlur={() => validate("title")}
        />
        <Textarea
          label="Message"
          rows={2}
          value={value.intro}
          placeholder={defaults.message}
          error={errors.intro}
          onChange={(e) => update({ intro: e.target.value })}
          onBlur={() => validate("intro")}
        />
        <div className="flex flex-col gap-space-1-5">
          <span className="text-label-small leading-[18px] text-foreground">Preview</span>
          <figure
            data-slot="pages-not-found-preview"
            aria-label="Preview of the page visitors see"
            className="overflow-hidden rounded-lg border border-border bg-background"
          >
            {/* The 404 row at 1440 (896x562: padding 96/32/112) at half size (36% below lg, so it fits at 390). */}
            <div className="h-[203px] overflow-hidden lg:h-[281px]">
              <div
                aria-hidden="true"
                className="flex w-[896px] origin-top-left scale-[0.36] lg:scale-50 flex-col items-center gap-space-4 px-space-8 pt-24 pb-28 text-center"
              >
                <p className="bg-linear-to-b from-foreground via-[color-mix(in_oklab,var(--foreground)_85%,transparent)] via-40% to-[color-mix(in_oklab,var(--foreground)_0%,transparent)] bg-clip-text text-display-404-desktop whitespace-nowrap text-transparent [line-height:round(0.88em,1px)]!">
                  404
                </p>
                <p
                  data-slot="pages-preview-title"
                  className="text-heading-h2 leading-9 text-foreground"
                >
                  {title}
                </p>
                <p
                  data-slot="pages-preview-message"
                  className="text-body-default text-foreground-secondary"
                >
                  {message}
                </p>
                <div className="flex flex-wrap justify-center gap-space-2 pt-space-3">
                  <span className="inline-flex h-10 items-center gap-space-2 rounded-md bg-primary px-space-4 text-label-small text-primary-foreground">
                    Back home
                    <Icon name="arrow-right-02" size={16} />
                  </span>
                  {contactHref ? (
                    <span className="inline-flex h-10 items-center gap-space-2 rounded-md border border-input bg-background px-space-4 text-label-small text-foreground">
                      Contact me
                      <Icon name="arrow-right-02" size={16} />
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
            <figcaption className="sr-only">
              {title} {message}
            </figcaption>
          </figure>
        </div>
      </EditorCard>
    </div>
  );
}
