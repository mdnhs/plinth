// client: the post settings fields, the tag chips and the share image picker (BLG-039, BLG-040, BLG-045)
"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { ChipInput } from "@/features/content-editor/client";
import type { BlogPostStatus } from "@/server/db/schema";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import type { EditorValue } from "../../lib/admin";
import { BLOG_LIMITS, codePointLength, type PublishCheck } from "../../schemas/post";
import { BeforePublishing } from "./before-publishing";
import { PublishDateField } from "./publish-date-field";

export type SettingsColumnProps = {
  value: EditorValue;
  update: (patch: Partial<EditorValue>) => void;
  /** A settings field lost focus: validate it and save (BLG-041). */
  onFieldBlur: (field: keyof EditorValue) => void;
  errors: Record<string, string>;
  status: BlogPostStatus;
  /** "Unpublished changes" under the badge of a public post with a draft. */
  statusCaption: string | null;
  /** The ⋯ menu after the badge (BLG-046); none before the post exists. */
  menu: ReactNode;
  siteHost: string;
  ownerName: string;
  zone: string;
  /** Up to 3 tag suggestions for the typed text. */
  tagSuggestions: (typed: string) => readonly string[];
  /** "Replaces “<title>” as the pinned post." (BLG-039). */
  pinHelper: string | null;
  ogImageUrl: string | null;
  ogFileName: string | null;
  ogUploading: boolean;
  uploadsDisabled: boolean;
  storageMissing: boolean;
  onPickOg: (file: File) => void;
  checks: readonly PublishCheck[];
  checksHighlighted: boolean;
  disabled: boolean;
  /**
   * `column` (default): the desktop column. `sheet`: the same fields in the mobile settings sheet (BLG-052), which
   * carries the title, the width and the padding.
   */
  variant?: "column" | "sheet";
};

/** The column's frame (`98:3527`), or a plain stack inside the mobile sheet. */
function Root({ variant, children }: { variant: "column" | "sheet"; children: ReactNode }) {
  if (variant === "sheet") {
    return (
      <div data-slot="blog-settings" data-variant="sheet" className="flex flex-col gap-space-5">
        {children}
      </div>
    );
  }
  return (
    <aside
      aria-label="Post settings"
      data-slot="blog-settings"
      className="flex w-[340px] shrink-0 flex-col gap-space-5 self-stretch border-l border-border bg-surface-subtle p-space-6 max-lg:hidden"
    >
      <h2 className="text-heading-h4 text-foreground">Post settings</h2>
      {children}
    </aside>
  );
}

const count = (text: string, max: number) => `${codePointLength(text)} / ${max}`;

/**
 * Post settings `98:3527` (BLG-039, BLG-040, BLG-045): 340 wide, `surface-subtle`, left stroke, padding 24, gap 20:
 * "Post settings" (Heading/H4), Status with the badge and ⋯, URL slug, Publish date, Excerpt, Tags, Options (Pin,
 * Show on homepage), Search & sharing (`2094:16890`) and Before publishing (`98:3597`).
 */
export function SettingsColumn(props: SettingsColumnProps) {
  const {
    value,
    update,
    onFieldBlur,
    errors,
    status,
    statusCaption,
    menu,
    siteHost,
    ownerName,
    zone,
    tagSuggestions,
    pinHelper,
    ogImageUrl,
    ogFileName,
    ogUploading,
    uploadsDisabled,
    storageMissing,
    onPickOg,
    checks,
    checksHighlighted,
    disabled,
    variant = "column",
  } = props;
  const ogInput = useRef<HTMLInputElement>(null);
  const titleForOg = value.title.trim() || "Post title";
  return (
    <Root variant={variant}>
      <div data-slot="blog-settings-status" className="flex w-full items-center gap-space-2">
        <span className="min-w-px flex-1 text-label-small text-foreground">Status</span>
        <div className="flex flex-col items-end gap-space-1">
          <StatusBadge status={status} />
          {statusCaption ? (
            <span className="text-caption text-muted-foreground">{statusCaption}</span>
          ) : null}
        </div>
        {menu}
      </div>

      {/* Field / URL slug 98:3534: no valid check is drawn (the spec's check icon is left out; Figma wins). */}
      <div data-slot="blog-slug" className="w-full">
        <Input
          label="URL slug"
          name="slug"
          leadingIcon="link-01"
          value={value.slug}
          disabled={disabled}
          error={errors.slug}
          helper={`${siteHost}/blog/${value.slug}`}
          onChange={(e) => update({ slug: e.target.value.toLowerCase() })}
          onBlur={() => onFieldBlur("slug")}
        />
      </div>

      <PublishDateField
        value={value.publishDate}
        zone={zone}
        disabled={disabled}
        onChange={(publishDate) => update({ publishDate })}
      />

      <Textarea
        label="Excerpt"
        name="excerpt"
        value={value.excerpt}
        disabled={disabled}
        placeholder="Write 1–2 sentences for the blog list and link previews…"
        counter={count(value.excerpt, BLOG_LIMITS.excerpt)}
        helper="Required before publishing."
        error={errors.excerpt}
        onChange={(e) => update({ excerpt: e.target.value })}
        onBlur={() => onFieldBlur("excerpt")}
      />

      <div className="w-full">
        <ChipInput
          slot="blog-tags"
          label="Tags"
          value={value.tags}
          onChange={(tags) => {
            update({ tags });
            onFieldBlur("tags");
          }}
          max={BLOG_LIMITS.tags}
          maxLength={BLOG_LIMITS.tag}
          suggestions={tagSuggestions}
          hint="Press Enter to add. The first tag is the post's topic."
          compact
          error={errors.tags}
        />
      </div>

      <div data-slot="blog-options" className="flex w-full flex-col gap-space-3-5">
        <div className="flex flex-col gap-space-1 [&_[data-slot=switch-field]]:w-full [&_[data-slot=switch-label]]:flex-1">
          <Switch
            labelStart
            label="Pin to top of Blog"
            checked={value.pinned}
            disabled={disabled}
            describedBy={pinHelper ? "blog-pin-helper" : undefined}
            onCheckedChange={(pinned) => {
              update({ pinned });
              onFieldBlur("pinned");
            }}
          />
          {pinHelper ? (
            <p id="blog-pin-helper" className="text-caption text-muted-foreground">
              {pinHelper}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col [&_[data-slot=switch-field]]:w-full [&_[data-slot=switch-label]]:flex-1">
          <Switch
            labelStart
            label="Show on homepage"
            checked={value.showOnHomepage}
            disabled={disabled}
            onCheckedChange={(showOnHomepage) => {
              update({ showOnHomepage });
              onFieldBlur("showOnHomepage");
            }}
          />
        </div>
      </div>

      <section
        aria-labelledby="blog-sharing-title"
        data-slot="blog-sharing"
        className="flex w-full flex-col gap-space-4 border-t border-border pt-space-5"
      >
        <div className="flex flex-col gap-space-0-5">
          <h3 id="blog-sharing-title" className="text-label-strong leading-[19px] text-foreground">
            Search &amp; sharing
          </h3>
          <p className="text-caption leading-4 text-muted-foreground">
            How this post looks in Google and link previews.
          </p>
        </div>
        {/* A one-line field that wraps like the drawn 2-line value (`2094:16894`); Enter never adds a line. */}
        <Textarea
          id="blog-meta-title"
          label="Meta title"
          name="metaTitle"
          rows={1}
          value={value.metaTitle}
          disabled={disabled}
          placeholder={`${titleForOg} · ${ownerName}`}
          counter={count(value.metaTitle, BLOG_LIMITS.metaTitle)}
          error={errors.metaTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          onChange={(e) => update({ metaTitle: e.target.value.replace(/\n/g, " ") })}
          onBlur={() => onFieldBlur("metaTitle")}
          className="min-h-0!"
        />
        <Textarea
          label="Meta description"
          name="metaDescription"
          value={value.metaDescription}
          disabled={disabled}
          placeholder={value.excerpt || undefined}
          counter={count(value.metaDescription, BLOG_LIMITS.metaDescription)}
          helper="Leave empty to use the excerpt."
          error={errors.metaDescription}
          onChange={(e) => update({ metaDescription: e.target.value })}
          onBlur={() => onFieldBlur("metaDescription")}
        />
        <div data-slot="blog-og" className="flex w-full flex-col gap-space-2">
          <div className="flex items-start justify-between">
            <span className="text-label-small leading-[18px] text-foreground">OG image</span>
            <span className="text-mono-small text-muted-foreground">1200 × 630</span>
          </div>
          <div
            data-slot="blog-og-card"
            className="relative flex h-[153px] w-full flex-col justify-end gap-space-0-5 overflow-hidden rounded-[10px] bg-app-background p-space-4"
          >
            {ogImageUrl ? (
              <Image
                src={ogImageUrl}
                alt=""
                fill
                unoptimized
                sizes="291px"
                className="object-cover"
              />
            ) : (
              <>
                <span className="relative text-heading-h3 text-foreground">{titleForOg}</span>
                <span className="relative truncate text-caption text-muted-foreground">
                  {siteHost}/blog
                </span>
              </>
            )}
          </div>
          <div data-slot="blog-og-source" className="flex items-center justify-between gap-space-2">
            <span className="min-w-px truncate text-caption text-muted-foreground">
              {value.ogImageKey
                ? (ogFileName ?? "Uploaded image")
                : "Auto-generated from the title"}
            </span>
            <div className="flex shrink-0 gap-space-1">
              {value.ogImageKey ? (
                <Button
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => {
                    update({ ogImageKey: null });
                    onFieldBlur("ogImageKey");
                  }}
                >
                  Remove
                </Button>
              ) : null}
              <Button
                variant="outline"
                leadingIcon="upload-04"
                className="min-w-[102px]"
                disabled={uploadsDisabled || ogUploading}
                onClick={() => ogInput.current?.click()}
              >
                {ogUploading ? "Uploading…" : value.ogImageKey ? "Replace" : "Upload"}
              </Button>
            </div>
          </div>
          {storageMissing ? (
            <p className="text-caption text-warning-foreground">
              Storage isn&apos;t configured yet.{" "}
              <Link href="/admin/settings#storage" className="underline underline-offset-2">
                Configure Storage
              </Link>
            </p>
          ) : null}
          <input
            ref={ogInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            data-slot="blog-og-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPickOg(file);
              e.target.value = "";
            }}
          />
        </div>
      </section>

      <BeforePublishing checks={checks} highlighted={checksHighlighted} />
    </Root>
  );
}
