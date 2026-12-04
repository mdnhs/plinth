// client: renders the interactive desktop Sections & layout screen
"use client";

import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Switch } from "@/shared/ui/switch";
import { formatSavedTimestamp, HERO_META, SECTION_META } from "../lib/section-meta";
import { useSectionsLayout } from "../lib/use-sections-layout";
import type { HomepageLayout, SectionSummary, SectionType } from "../schemas/sections";

export type SectionsEditorProps = {
  initialLayout: HomepageLayout;
  initialSummaries?: Partial<Record<SectionType, SectionSummary>>;
};

/**
 * Interactive Sections & layout page (`SEC-010..025, 046`, Figma `91:1178`).
 * Combines the locked Hero row, 6 reorderable/toggleable section rows, live homepage order preview,
 * and automatic 500 ms coalesced persistence.
 */
export function SectionsEditor({ initialLayout, initialSummaries = {} }: SectionsEditorProps) {
  const {
    sections,
    saveState,
    updatedAt,
    movingType,
    keyboardMovingType,
    pointerDraggingType,
    liveAnnouncement,
    toggleVisible,
    handleReorderKeyDown,
    startPointerDrag,
    registerRowRef,
  } = useSectionsLayout(initialLayout);

  const movingLabel = movingType ? SECTION_META[movingType].label : null;
  const visibleSections = sections.filter((section) => section.visible);

  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-wrap items-start justify-between gap-space-4">
        <div className="flex min-w-px flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">Sections &amp; layout</h1>
          <p className="text-body-small text-muted-foreground">
            Choose which sections appear on your homepage and in what order. Changes save
            automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-3">
          <p
            role="status"
            data-slot="sections-save-status"
            className="flex items-center gap-space-1-5 text-caption text-muted-foreground"
          >
            {saveState === "saving" ? (
              <>
                <Icon name="refresh" size={16} className="text-muted-foreground" />
                <span>Saving…</span>
              </>
            ) : saveState === "error" ? (
              <>
                <Icon name="alert-circle" size={16} className="text-destructive" />
                <span className="text-destructive">Changes couldn&apos;t save</span>
              </>
            ) : (
              <>
                <Icon name="checkmark-circle-02" size={16} className="text-brand" />
                <span>Saved automatically · {formatSavedTimestamp(updatedAt)}</span>
              </>
            )}
          </p>

          <Button asChild variant="outline">
            <a href="/" target="_blank" rel="noopener noreferrer">
              <Icon name="view" size={16} />
              Preview homepage
            </a>
          </Button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </p>

      <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section
          aria-label="Homepage sections"
          className="overflow-hidden rounded-xl border border-border bg-background"
        >
          <div className="flex min-h-[41px] items-center justify-between gap-space-3 border-b border-border px-space-5 py-space-2 text-caption text-muted-foreground">
            <span>
              {movingLabel
                ? `Moving “${movingLabel}” — drag, or use ↑ ↓ then Space to drop · Esc cancels`
                : "Drag handles to reorder, or focus a handle and press Space then ↑ ↓"}
            </span>
            <span className="shrink-0">Visible</span>
          </div>

          <ol className="divide-y divide-border">
            <li
              data-slot="section-row"
              data-section="hero"
              className="flex items-center gap-space-3-5 bg-background px-space-3 py-space-3"
            >
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center text-muted-foreground"
              >
                <Icon name="lock" size={18} />
              </span>
              <span className="w-5 shrink-0 text-mono-xsmall text-muted-foreground tabular-nums">
                01
              </span>
              <span
                aria-hidden="true"
                className="flex size-[34px] shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
              >
                <Icon name={HERO_META.icon} size={18} />
              </span>
              <div className="flex min-w-px flex-1 flex-col">
                <span className="text-label-strong leading-[19px] text-foreground">
                  {HERO_META.label}
                </span>
                <span className="truncate text-caption leading-4 text-muted-foreground">
                  {HERO_META.summary}
                </span>
              </div>
              <span className="hidden rounded-md bg-muted px-space-2 py-space-1 text-caption leading-4 text-muted-foreground sm:inline-flex">
                Always shown
              </span>
              <Button asChild variant="ghost" className="shrink-0">
                <Link href={HERO_META.editHref}>
                  Edit
                  <Icon name="arrow-right-02" size={16} />
                </Link>
              </Button>
            </li>

            {sections.map((section, index) => {
              const meta = SECTION_META[section.type];
              const summary = initialSummaries[section.type];
              const isMoving = movingType === section.type;
              const isPointerDragged = pointerDraggingType === section.type;
              const isKeyboardMoving = keyboardMovingType === section.type;
              const orderLabel = String(index + 2).padStart(2, "0");

              return (
                <li
                  key={section.type}
                  ref={registerRowRef(section.type)}
                  data-slot="section-row"
                  data-section={section.type}
                  data-moving={isMoving ? "true" : "false"}
                  className={[
                    "flex items-center gap-space-3-5 px-space-3 py-space-3 transition-shadow motion-reduce:transition-none",
                    isPointerDragged || isKeyboardMoving
                      ? "relative z-10 rounded-lg border border-dashed border-brand bg-background shadow-md"
                      : "bg-background",
                  ].join(" ")}
                >
                  <button
                    type="button"
                    aria-label={`Reorder ${meta.label}`}
                    aria-pressed={isKeyboardMoving}
                    data-slot="section-handle"
                    onPointerDown={(event) => startPointerDrag(section.type, event)}
                    onKeyDown={(event) => handleReorderKeyDown(section.type, event)}
                    className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring focus-visible:focus-forced active:cursor-grabbing"
                  >
                    <Icon name="drag-drop-vertical" size={18} />
                  </button>

                  <span className="w-5 shrink-0 text-mono-xsmall text-muted-foreground tabular-nums">
                    {orderLabel}
                  </span>

                  <span
                    aria-hidden="true"
                    className={[
                      "flex size-[34px] shrink-0 items-center justify-center rounded-lg bg-muted text-foreground",
                      !section.visible ? "opacity-50" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <Icon name={meta.icon} size={18} />
                  </span>

                  <div className="flex min-w-px flex-1 flex-col">
                    <span
                      className={[
                        "text-label-strong leading-[19px]",
                        section.visible ? "text-foreground" : "text-muted-foreground",
                      ].join(" ")}
                    >
                      {meta.label}
                    </span>
                    {summary ? (
                      <span
                        className={[
                          "flex items-center gap-space-1 truncate text-caption leading-4",
                          summary.tone === "error"
                            ? "text-destructive"
                            : "text-muted-foreground",
                        ].join(" ")}
                      >
                        {summary.tone === "error" ? (
                          <Icon name="alert-circle" size={14} />
                        ) : null}
                        <span className="truncate">{summary.text}</span>
                      </span>
                    ) : null}
                  </div>

                  <Switch
                    checked={section.visible}
                    onCheckedChange={(checked) => toggleVisible(section.type, checked)}
                    label={`Show ${meta.label} on the homepage`}
                    labelHidden
                  />

                  <Button asChild variant="ghost" className="shrink-0">
                    <Link href={meta.editHref}>
                      Edit
                      <Icon name="arrow-right-02" size={16} />
                    </Link>
                  </Button>
                </li>
              );
            })}
          </ol>
        </section>

        <aside aria-label="Live homepage preview" className="flex flex-col gap-space-4">
          <div
            data-slot="sections-live-preview"
            className="flex flex-col gap-space-4 rounded-xl border border-border bg-background p-space-5"
          >
            <div className="flex flex-col gap-space-1">
              <h2 className="text-label-strong text-foreground">How your homepage reads</h2>
              <p className="text-caption leading-4 text-muted-foreground">
                Top to bottom, as visitors scroll. Updates while you drag.
              </p>
            </div>

            <div className="flex flex-col gap-space-1-5 rounded-xl border border-border bg-surface-subtle p-space-3">
              <div
                aria-hidden="true"
                className="mb-space-1 flex items-center justify-between rounded-md bg-background px-space-2-5 py-space-1-5"
              >
                <span className="h-1.5 w-10 rounded-full bg-border" />
                <span className="h-1.5 w-6 rounded-full bg-foreground" />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-background px-space-2-5 py-space-2 text-caption">
                <span className="flex items-center gap-space-2 text-foreground">
                  <span className="text-mono-xsmall text-muted-foreground tabular-nums">01</span>
                  <span className="font-medium">Hero</span>
                </span>
              </div>

              {visibleSections.map((section, idx) => {
                const meta = SECTION_META[section.type];
                const isMoving = movingType === section.type;
                const displayIndex = String(idx + 2).padStart(2, "0");

                return (
                  <div
                    key={section.type}
                    data-slot="preview-row"
                    data-section={section.type}
                    className={[
                      "flex items-center justify-between rounded-lg border px-space-2-5 py-space-2 text-caption",
                      isMoving
                        ? "border-brand bg-brand-subtle text-brand-foreground"
                        : "border-border bg-background text-foreground",
                    ].join(" ")}
                  >
                    <span className="flex items-center gap-space-2">
                      <span className="text-mono-xsmall text-muted-foreground tabular-nums">
                        {displayIndex}
                      </span>
                      <span className="font-medium">{meta.shortLabel}</span>
                    </span>
                    {isMoving ? (
                      <span className="rounded-full bg-brand-muted px-space-2 py-px text-label-badge-small text-brand-foreground">
                        Moving
                      </span>
                    ) : null}
                  </div>
                );
              })}

              <p className="pt-space-1 text-center text-caption leading-4 text-muted-foreground">
                Footer · menu lists visible sections only
              </p>
            </div>
          </div>

          <div className="flex items-start gap-space-2-5 rounded-xl border border-brand-muted bg-brand-subtle p-space-3-5 text-caption leading-4 text-brand-foreground">
            <Icon name="alert-circle" size={16} className="mt-px shrink-0" />
            <p>
              Hidden sections are also removed from the footer menu, so visitors never land on an
              empty page.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
