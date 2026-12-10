// client: the page editor's cards take the editor's change handlers (PGS-033, PGS-051)
"use client";

import { useId } from "react";
import { EditorCard, ToggleRow } from "@/features/content-editor/client";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { Input } from "@/shared/ui/input";
import { RichTextEditor } from "@/shared/ui/rich-text-editor";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import { lastUpdatedLine, metaCount, type PageForm } from "../../lib/admin";
import { PAGES_LIMITS, type PageKey } from "../../schemas/pages";

export type FieldErrors = Record<string, string | undefined>;

type FieldProps = {
  value: PageForm;
  update: (patch: Partial<PageForm>) => void;
  errors: FieldErrors;
  validate: (field: string) => void;
};

const SLOT = "pages";

/** Content (PGS-033): Title, Intro (n / 240) and the shared rich text editor (RTE-001 set, lazy). */
export function ContentCard({
  value,
  update,
  errors,
  validate,
  mediaBaseUrl,
  onUploadImage,
}: FieldProps & {
  mediaBaseUrl: string | null;
  onUploadImage?: (file: File) => Promise<{ key: string; width: number; height: number }>;
}) {
  const bodyErrorId = useId();
  return (
    <EditorCard slotPrefix={SLOT} slot="pages-content-card" title="Content">
      <Input
        label="Title"
        value={value.title}
        error={errors.title}
        onChange={(e) => update({ title: e.target.value })}
        onBlur={() => validate("title")}
      />
      <Textarea
        label="Intro"
        rows={3}
        value={value.intro}
        error={errors.intro}
        helper="Shown under the title."
        counter={`${[...value.intro].length} / ${PAGES_LIMITS.intro}`}
        onChange={(e) => update({ intro: e.target.value })}
        onBlur={() => validate("intro")}
      />
      <div data-slot="pages-field-body" className="flex flex-col gap-space-1-5">
        <RichTextEditor
          label="Text"
          value={value.body}
          onChange={(body: RichTextDoc) => update({ body })}
          placeholder="Write the page…"
          mediaBaseUrl={mediaBaseUrl}
          onUploadImage={onUploadImage}
          describedBy={errors.body ? bodyErrorId : undefined}
        />
        {errors.body ? (
          <p id={bodyErrorId} role="alert" className="text-caption leading-4 text-destructive">
            {errors.body}
          </p>
        ) : null}
      </div>
    </EditorCard>
  );
}

const ABOUT_SECTIONS = [
  ["showExperience", "Experience"],
  ["showEducation", "Education"],
  ["showStack", "Tech stack"],
] as const;

/** About's "On this page" (PGS-033, PGS-080): one switch per section shown under the text. */
export function OnThisPageCard({ value, update }: Pick<FieldProps, "value" | "update">) {
  const options = value.options ?? { showExperience: true, showEducation: true, showStack: true };
  const idBase = useId();
  return (
    <EditorCard
      slotPrefix={SLOT}
      slot="pages-sections-card"
      title="On this page"
      description="Shown under your text when that section has content."
    >
      {ABOUT_SECTIONS.map(([field, label]) => (
        <ToggleRow
          key={field}
          slotPrefix={SLOT}
          title={label}
          description={`The ${label} section from your homepage.`}
          descriptionId={`${idBase}-${field}`}
        >
          <Switch
            label={label}
            labelHidden
            describedBy={`${idBase}-${field}`}
            checked={options[field]}
            onCheckedChange={(checked) => update({ options: { ...options, [field]: checked } })}
          />
        </ToggleRow>
      ))}
    </EditorCard>
  );
}

/**
 * Visibility (PGS-033, the `VisibilityCard` look `100:5305`): "Show on site" with the PGS-006 rule as its inline
 * error and, for the legal pages, "Last updated · <date>" ("Not published yet") with what changes it.
 */
export function ShowOnSiteCard({
  pageKey,
  value,
  update,
  error,
  contentUpdatedAt,
}: Pick<FieldProps, "value" | "update"> & {
  pageKey: PageKey;
  error: string | undefined;
  contentUpdatedAt: string | null;
}) {
  const errorId = useId();
  const captionId = useId();
  const dateId = useId();
  const dateHelperId = useId();
  const legal = pageKey === "privacy" || pageKey === "terms";
  return (
    <EditorCard slotPrefix={SLOT} slot="pages-visibility-card" title="Visibility">
      <ToggleRow
        slotPrefix={SLOT}
        title="Show on site"
        description="Visitors can open this page and find it in the footer."
        descriptionId={captionId}
      >
        <Switch
          label="Show on site"
          labelHidden
          checked={value.visible}
          describedBy={[
            captionId,
            error ? errorId : null,
            legal ? `${dateId} ${dateHelperId}` : null,
          ]
            .filter(Boolean)
            .join(" ")}
          invalid={Boolean(error)}
          onCheckedChange={(visible) => update({ visible })}
        />
      </ToggleRow>
      {error ? (
        <p
          id={errorId}
          role="alert"
          data-slot="pages-visible-error"
          className="-mt-space-2 text-caption leading-4 text-destructive"
        >
          {error}
        </p>
      ) : null}
      {legal ? (
        <div className="flex flex-col gap-space-0-5">
          <span
            id={dateId}
            data-slot="pages-last-updated"
            className="text-mono-small leading-4 text-foreground"
          >
            {lastUpdatedLine(contentUpdatedAt)}
          </span>
          <span id={dateHelperId} className="text-caption leading-4 text-muted-foreground">
            Changes to the title, intro or text update this date.
          </span>
        </div>
      ) : null}
    </EditorCard>
  );
}

/** A meter under a meta field (PGS-033): `success` up to the warning length, `warning` past it (never blocks). */
function SeoMeter({ value, warn, slot }: { value: string; warn: number; slot: string }) {
  const { count, over } = metaCount(value, warn);
  const ratio = Math.min(1, count / warn);
  return (
    <div
      aria-hidden="true"
      data-slot={slot}
      data-over={over || undefined}
      className="h-1 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={`h-1 rounded-full ${over ? "bg-warning" : "bg-success"}`}
        style={{ width: `${Math.round(ratio * 100)}%` }}
      />
    </div>
  );
}

/**
 * Search & sharing (PGS-033, the `SharingCard` look of `2094:16890` without the share image, OD-220): Meta title
 * (n / 60) and Meta description (n / 160) with the SEO meters, placeholders the title and the intro, and "Show in
 * Google".
 */
export function SearchSharingCard({ value, update, errors, validate }: FieldProps) {
  const googleId = useId();
  const title = metaCount(value.metaTitle, PAGES_LIMITS.metaTitleWarn);
  const description = metaCount(value.metaDescription, PAGES_LIMITS.metaDescriptionWarn);
  return (
    <EditorCard slotPrefix={SLOT} slot="pages-sharing-card" title="Search & sharing">
      <div className="flex flex-col gap-space-2">
        <Input
          label="Meta title"
          value={value.metaTitle}
          placeholder={value.title || undefined}
          error={errors.metaTitle}
          counter={title.text}
          helper={
            title.over
              ? "Longer than 60: Google may cut it off."
              : "Shown as the blue link in Google. Aim for under 60."
          }
          onChange={(e) => update({ metaTitle: e.target.value })}
          onBlur={() => validate("metaTitle")}
        />
        <SeoMeter
          value={value.metaTitle}
          warn={PAGES_LIMITS.metaTitleWarn}
          slot="pages-meter-title"
        />
      </div>
      <div className="flex flex-col gap-space-2">
        <Textarea
          label="Meta description"
          rows={3}
          value={value.metaDescription}
          placeholder={value.intro || undefined}
          error={errors.metaDescription}
          counter={description.text}
          helper={
            description.over
              ? "Longer than 160: Google may cut it off."
              : "Leave empty to use the intro."
          }
          onChange={(e) => update({ metaDescription: e.target.value })}
          onBlur={() => validate("metaDescription")}
        />
        <SeoMeter
          value={value.metaDescription}
          warn={PAGES_LIMITS.metaDescriptionWarn}
          slot="pages-meter-description"
        />
      </div>
      <ToggleRow
        slotPrefix={SLOT}
        title="Show in Google"
        description="Let search engines list this page."
        descriptionId={googleId}
      >
        <Switch
          label="Show in Google"
          labelHidden
          describedBy={googleId}
          checked={value.indexed}
          onCheckedChange={(indexed) => update({ indexed })}
        />
      </ToggleRow>
    </EditorCard>
  );
}
