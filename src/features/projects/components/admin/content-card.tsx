// client: Summary, Impact, rich text Details, the stack chips and the slug field (PRJ-039)
"use client";

import { useId } from "react";
import { ChipInput, EditorCard } from "@/features/content-editor/client";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { RichTextEditor } from "@/shared/ui/rich-text-editor";
import { Textarea } from "@/shared/ui/textarea";
import { stackSuggestions } from "../../lib/admin";
import { PROJECT_LIMITS, PROJECT_SLUG_PATTERN } from "../../schemas/project";
import type { EditorFields } from "./basics-card";

/** Detail page URL `163:6832`: the `muted` host prefix (right stroke) and the slug with a valid check. */
function SlugField({
  siteHost,
  slug,
  error,
  onChange,
  onBlur,
}: {
  siteHost: string;
  slug: string;
  error?: string;
  onChange: (slug: string) => void;
  onBlur: () => void;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  const valid =
    slug.length > 0 && slug.length <= PROJECT_LIMITS.slug && PROJECT_SLUG_PATTERN.test(slug);
  return (
    <div data-slot="project-slug" className="flex flex-col gap-space-1-5">
      <label htmlFor={id} className="text-label-small leading-[18px] text-foreground">
        Detail page URL
      </label>
      <div
        data-slot="project-slug-box"
        data-invalid={error ? true : undefined}
        className="flex items-stretch overflow-hidden rounded-md border border-input bg-background has-[input:focus-visible]:ring-focus data-[invalid]:border-destructive"
      >
        <span className="shrink-0 border-r border-border bg-muted px-space-3 py-space-2-5 text-body-small text-muted-foreground">
          {siteHost}/projects/
        </span>
        <div className="flex min-w-px flex-1 items-center gap-space-2 px-space-3 py-space-2-5">
          <input
            id={id}
            value={slug}
            placeholder="generated-from-name"
            aria-describedby={messageId}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            className="h-[22px] min-w-px flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground"
          />
          {valid && !error ? (
            <span data-testid="project-slug-valid" className="flex shrink-0 text-success">
              <Icon name="checkmark-circle-02" size={16} />
              <span className="sr-only">Valid URL</span>
            </span>
          ) : null}
        </div>
      </div>
      <p
        id={messageId}
        className={`text-caption leading-4 ${error ? "text-destructive" : "text-muted-foreground"}`}
      >
        {error ?? "Generated from the project name. Changing it breaks old links."}
      </p>
    </div>
  );
}

/** Content card `163:6766` (PRJ-039). */
export function ContentCard({
  value,
  update,
  errors,
  validate,
  siteHost,
  stackPool,
  mediaBaseUrl,
  onUploadImage,
}: EditorFields & {
  siteHost: string;
  stackPool: readonly string[];
  mediaBaseUrl: string | null;
  onUploadImage?: (file: File) => Promise<{ key: string; width: number; height: number }>;
}) {
  return (
    <EditorCard
      slotPrefix="project"
      slot="project-content-card"
      title="Content"
      description="What visitors read on the card and on the detail page."
    >
      {/* Below lg the Summary is the mobile SUMMARY card (PRJ-052). */}
      <div className="hidden lg:contents">
        <Textarea
          label="Summary"
          value={value.summary}
          error={errors.summary}
          counter={`${value.summary.length} / ${PROJECT_LIMITS.summary}`}
          helper="Shown collapsed on the card — keep it to 2 lines (≈180 characters)."
          onChange={(e) => update({ summary: e.target.value })}
          onBlur={() => validate("summary")}
        />
      </div>
      <Input
        label="Impact"
        value={value.impact}
        error={errors.impact}
        helper="One line. Shown in the Impact column and as a green pill on the card."
        onChange={(e) => update({ impact: e.target.value })}
        onBlur={() => validate("impact")}
      />
      <RichTextEditor
        label="Details"
        hint="Shown on the detail page"
        value={value.details}
        onChange={(details) => update({ details })}
        mediaBaseUrl={mediaBaseUrl}
        onUploadImage={onUploadImage}
      />
      <ChipInput
        slot="project-stack"
        suggestionsTestId="project-stack-suggestions"
        label="Stack"
        value={value.stack}
        onChange={(stack) => update({ stack })}
        max={PROJECT_LIMITS.stack}
        maxLength={PROJECT_LIMITS.stackItem}
        suggestions={(typed) => stackSuggestions(stackPool, value.stack, typed)}
        hint="Press Enter to add, Backspace to remove"
        placeholder="Add a technology…"
        error={errors.stack}
      />
      <SlugField
        siteHost={siteHost}
        slug={value.slug}
        error={errors.slug}
        onChange={(slug) => update({ slug })}
        onBlur={() => validate("slug")}
      />
    </EditorCard>
  );
}
