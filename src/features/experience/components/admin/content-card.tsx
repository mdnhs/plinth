// client: Summary, rich text Details, skills and the slug field (EXP-036)
"use client";

import { useId } from "react";
import { ChipInput, EditorCard } from "@/features/content-editor/client";
import { Icon } from "@/shared/ui/icon/icon";
import { RichTextEditor } from "@/shared/ui/rich-text-editor";
import { Textarea } from "@/shared/ui/textarea";
import { skillSuggestions } from "../../lib/admin";
import { EXPERIENCE_LIMITS, EXPERIENCE_SLUG_PATTERN } from "../../schemas/experience";
import type { EditorFields } from "./basics-card";

/** Detail page URL `100:5296`: the `muted` host prefix (right stroke) and the slug with a valid check (OD-100). */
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
    slug.length > 0 && slug.length <= EXPERIENCE_LIMITS.slug && EXPERIENCE_SLUG_PATTERN.test(slug);
  return (
    <div data-slot="experience-slug" className="flex flex-col gap-space-1-5">
      <label htmlFor={id} className="text-label-small leading-[18px] text-foreground">
        Detail page URL
      </label>
      <div
        data-slot="experience-slug-box"
        data-invalid={error ? true : undefined}
        className="flex items-stretch overflow-hidden rounded-md border border-input bg-background has-[input:focus-visible]:ring-focus data-[invalid]:border-destructive"
      >
        <span className="shrink-0 border-r border-border bg-muted px-space-3 py-space-2-5 text-body-small text-muted-foreground">
          {siteHost}/experience/
        </span>
        <div className="flex min-w-px flex-1 items-center gap-space-2 px-space-3 py-space-2-5">
          <input
            id={id}
            value={slug}
            placeholder="generated-from-company"
            aria-describedby={messageId}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            className="h-[22px] min-w-px flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground"
          />
          {valid && !error ? (
            <span data-testid="experience-slug-valid" className="flex shrink-0 text-success">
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
        {error ?? "Generated from the company name. Old links keep working."}
      </p>
    </div>
  );
}

/** Content card `100:5230` (EXP-036). */
export function ContentCard({
  value,
  update,
  errors,
  validate,
  siteHost,
  skillPool,
  mediaBaseUrl,
  onUploadImage,
}: EditorFields & {
  siteHost: string;
  skillPool: readonly string[];
  mediaBaseUrl: string | null;
  onUploadImage?: (file: File) => Promise<{ key: string; width: number; height: number }>;
}) {
  return (
    <EditorCard
      slotPrefix="experience"
      slot="experience-content-card"
      title="Content"
      description="What visitors read on the card and on the detail page."
    >
      {/* Below lg the Summary is the mobile SUMMARY card (109:5039). */}
      <div className="hidden lg:contents">
        <Textarea
          label="Summary"
          value={value.summary}
          error={errors.summary}
          counter={`${value.summary.length} / ${EXPERIENCE_LIMITS.summary}`}
          helper="Shown collapsed on the card — keep it to 2 lines (≈180 characters)."
          onChange={(e) => update({ summary: e.target.value })}
          onBlur={() => validate("summary")}
        />
      </div>
      <RichTextEditor
        label="Details"
        hint="Shown on the detail page"
        value={value.details}
        onChange={(details) => update({ details })}
        mediaBaseUrl={mediaBaseUrl}
        onUploadImage={onUploadImage}
      />
      <ChipInput
        slot="experience-skills"
        suggestionsTestId="experience-skill-suggestions"
        label="Skills & tools"
        value={value.skills}
        onChange={(skills) => update({ skills })}
        max={EXPERIENCE_LIMITS.skills}
        maxLength={EXPERIENCE_LIMITS.skill}
        suggestions={(typed) => skillSuggestions(skillPool, value.skills, typed)}
        hint="Press Enter to add, Backspace to remove"
        placeholder="Add a skill…"
        error={errors.skills}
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
